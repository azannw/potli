import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { C, F } from '../theme';
import { Box, Button, Choices, Field, Footer, Item, Label, Nav, Screen, Sheet, T, toast } from '../ui';
import type { InputRef } from '../ui';
import { currentUid, removeEntry, saveEntry, useEntry, useGroup } from '../data';
import { computeSplit, isoDay, parseRupees, plain, SplitMode, typingAmount } from '../money';
import { whenLabel } from '../book/calc';
import { DateSheet, parseTyped, PeopleRows } from '../parts';
import { useBook } from '../book/store';
import type { Props } from '../nav';

export default function Expense({ navigation, route }: Props<'Expense'>) {
  const { gid, id } = route.params;
  const group = useGroup(gid);
  const existing = useEntry(gid, id);
  const uid = currentUid();
  const book = useBook();
  const saving = useRef(false);
  // Split from your own entry: open it there, so your account and share change with it.
  const mine = id ? book.txns.find((t) => t.split?.gid === gid && t.split.eid === id) : undefined;
  useEffect(() => {
    if (mine) navigation.replace('Add', { id: mine.id });
  }, [mine?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const members = useMemo(() => group?.members ?? [], [group]);
  const me = members.find((m) => m.uid === uid);
  // You first, then everyone else in the group's order.
  const people = useMemo(
    () => (me ? [me, ...members.filter((m) => m.id !== me.id)] : members).map((m) => ({ id: m.id, name: m.id === me?.id ? 'You' : m.name })),
    [me, members],
  );

  const [amountText, setAmountText] = useState('');
  const [title, setTitle] = useState('');
  const [paidBy, setPaidBy] = useState<string | null>(null);
  const [forIds, setForIds] = useState<string[] | null>(null); // null until chosen: everyone
  const [mode, setMode] = useState<SplitMode>('equal');
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [date, setDate] = useState(isoDay(new Date()));
  const [loaded, setLoaded] = useState(!id);
  const [sheet, setSheet] = useState<null | 'paid' | 'date'>(null);

  useEffect(() => {
    if (loaded || !existing || existing.type !== 'expense') return;
    setAmountText(plain(existing.amount).replace(/,/g, ''));
    setTitle(existing.title);
    setPaidBy(existing.paidBy);
    setForIds(Object.keys(existing.owed).filter((k) => existing.mode === 'exact' || existing.owed[k] > 0));
    setMode(existing.mode);
    if (existing.mode === 'exact') {
      const t: Record<string, string> = {};
      Object.entries(existing.owed).forEach(([k, v]) => (t[k] = v ? plain(v).replace(/,/g, '') : ''));
      setTyped(t);
    }
    setNote(existing.note ?? '');
    setDate(existing.date);
    setLoaded(true);
  }, [existing, loaded]);

  const total = parseRupees(amountText) ?? 0;
  const payer = paidBy ?? me?.id ?? people[0]?.id ?? null;
  const chosen = people.map((p) => p.id).filter((mid) => (forIds ? forIds.includes(mid) : true));
  const parsed = parseTyped(chosen, typed);
  const split = computeSplit(total, mode, chosen, mode === 'exact' ? parsed.values : {});
  const amountRef = useRef<InputRef>(null);
  const titleRef = useRef<InputRef>(null);

  const toggle = (mid: string) => {
    const list = forIds ?? people.map((p) => p.id);
    setForIds(list.includes(mid) ? list.filter((x) => x !== mid) : [...list, mid]);
  };

  const switchMode = (m: SplitMode) => {
    if (m === 'exact' && mode === 'equal' && total > 0 && chosen.length) {
      // Start from the equal split, so only the amounts that differ need typing.
      const even = computeSplit(total, 'equal', chosen, {}).owed;
      const start: Record<string, string> = {};
      chosen.forEach((mid) => (start[mid] = plain(even[mid] ?? 0).replace(/,/g, '')));
      setTyped(start);
    }
    setMode(m);
  };

  // Save always answers: it saves, or it says what is missing and goes there.
  const save = () => {
    if (!loaded || saving.current) return;
    if (total <= 0) {
      toast('Enter the amount');
      amountRef.current?.focus();
      return;
    }
    if (!title.trim()) {
      toast('Add what it was for');
      titleRef.current?.focus();
      return;
    }
    if (!payer) return setSheet('paid');
    if (!split.ok || !parsed.ok) {
      toast(chosen.length ? split.status ?? 'Check the amounts' : 'Choose who it was for');
      return;
    }
    saving.current = true;
    saveEntry(
      gid,
      {
        type: 'expense',
        title: title.trim(),
        amount: total,
        paidBy: payer,
        mode,
        values: mode === 'exact' ? split.owed : {},
        owed: split.owed,
        note,
        date,
      },
      id,
    );
    navigation.goBack();
  };

  const remove = () =>
    Alert.alert('Delete this expense?', 'Balances go back to how they were before it.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (id) removeEntry(gid, id);
          navigation.goBack();
        },
      },
    ]);

  const payerName = people.find((p) => p.id === payer)?.name ?? 'Choose';

  return (
    <Screen>
      <Nav
        left={{ icon: 'x', a11y: 'Close', onPress: () => navigation.goBack() }}
        title={id ? 'Edit expense' : 'New expense'}
        sub={group?.name}
        right={id ? [{ icon: 'trash' as const, a11y: 'Delete expense', onPress: remove }] : []}
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingHorizontal: 16, paddingTop: 10 }}>
            <T style={{ fontFamily: F.medium, fontSize: 19, color: C.fg3 }}>Rs</T>
            <Field
              ref={amountRef}
              value={amountText}
              onChangeText={(t) => setAmountText(typingAmount(t))}
              placeholder="0"
              keyboardType="decimal-pad"
              focusDelay={id ? undefined : 350}
              maxFontSizeMultiplier={1.15}
              accessibilityLabel="Amount in rupees"
              style={{ flex: 1, fontFamily: F.semibold, fontSize: 40, letterSpacing: -1, padding: 0, paddingVertical: 0, borderBottomWidth: 0 }}
            />
          </View>
          <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
            <Field ref={titleRef} value={title} onChangeText={setTitle} placeholder="What was it, for example Groceries" maxLength={60} accessibilityLabel="Expense name" />
          </View>
          <Box style={{ marginTop: 16 }}>
            <Item label="Paid by" value={payerName} chevron onPress={() => setSheet('paid')} />
            <Item label="Date" value={whenLabel(date, existing?.createdAt ?? (id ? undefined : Date.now()))} chevron onPress={() => setSheet('date')} />
          </Box>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingRight: 16 }}>
            <Label>For</Label>
            {split.status && total > 0 ? (
              <T v="sub" style={{ paddingTop: 20, paddingBottom: 8, color: split.status.endsWith('too much') ? C.warn : C.fg2 }}>
                {split.status}
              </T>
            ) : null}
          </View>
          <PeopleRows
            people={people}
            chosen={chosen}
            onToggle={toggle}
            mode={mode}
            onMode={switchMode}
            owed={split.owed}
            typed={typed}
            onType={(mid, t) => setTyped((c) => ({ ...c, [mid]: t }))}
          />
          <View style={{ paddingHorizontal: 16, paddingTop: 18 }}>
            <Field value={note} onChangeText={setNote} placeholder="Note" maxLength={200} accessibilityLabel="Note" />
          </View>
        </ScrollView>
        <Footer>
          <Button label="Save" onPress={save} disabled={!loaded} style={{ flex: 1 }} />
        </Footer>
      </KeyboardAvoidingView>
      <Sheet open={sheet === 'paid'} onClose={() => setSheet(null)} title="Paid by">
        <ScrollView style={{ maxHeight: 440 }}>
          <Choices
            items={people.map((p) => ({ key: p.id, label: p.name }))}
            value={payer ?? undefined}
            onPick={(k) => {
              setPaidBy(k);
              setSheet(null);
            }}
          />
        </ScrollView>
      </Sheet>
      <DateSheet
        open={sheet === 'date'}
        value={date}
        onClose={() => setSheet(null)}
        onPick={(d) => {
          setDate(d);
          setSheet(null);
        }}
      />
    </Screen>
  );
}
