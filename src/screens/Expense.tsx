import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '../theme';
import { Box, Choices, Item, Label, Nav, Screen, Sheet, T, toast } from '../ui';
import { currentUid, removeEntry, saveEntry, useEntry, useGroup } from '../data';
import { computeSplit, fillBelow, isoDay, plain, SplitMode } from '../money';
import { evalExpr, pressKey, toKeys } from '../book/keypad';
import { AmountLine, CalcKeys, FullCalc } from '../calculator';
import { DateSheet, DateTimeRow, NoteRow, parseTyped, PeopleRows } from '../parts';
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

  // The amount as typed on the keys, a sum included ("850+120"), as on your own entries.
  const [expr, setExpr] = useState('');
  const [calcOpen, setCalcOpen] = useState(false);
  // A text box has the keyboard: the form moves up over the keys, which stay put.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [paidBy, setPaidBy] = useState<string | null>(null);
  const [forIds, setForIds] = useState<string[] | null>(null); // null until chosen: everyone
  const [mode, setMode] = useState<SplitMode>('equal');
  const [typed, setTyped] = useState<Record<string, string>>({});
  // An older expense's separate note: not shown any more, but kept when the expense is edited.
  const [note, setNote] = useState('');
  const [date, setDate] = useState(isoDay(new Date()));
  const [loaded, setLoaded] = useState(!id);
  const [sheet, setSheet] = useState<null | 'paid' | 'date'>(null);

  useEffect(() => {
    if (loaded || !existing || existing.type !== 'expense') return;
    setExpr(toKeys(existing.amount));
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

  const total = evalExpr(expr) ?? 0;
  const payer = paidBy ?? me?.id ?? people[0]?.id ?? null;
  const chosen = people.map((p) => p.id).filter((mid) => (forIds ? forIds.includes(mid) : true));
  const parsed = parseTyped(chosen, typed);
  const split = computeSplit(total, mode, chosen, mode === 'exact' ? parsed.values : {});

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
        // The note is the expense's name in the group; with none, it is just "Expense".
        title: title.trim() || 'Expense',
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
      <AmountLine expr={expr} tint={C.expense} onPress={() => Keyboard.dismiss()} caret={!typing} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" enabled={typing}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 14 }}>
          {/* As on your own entries: the note is the last line of the box, and the name in the list. */}
          <Box>
            <Item label="Paid by" value={payerName} chevron onPress={() => setSheet('paid')} />
            <DateTimeRow date={date} ms={existing?.createdAt ?? (id ? undefined : Date.now())} onDate={() => setSheet('date')} />
            <NoteRow value={title} onChange={setTitle} maxLength={60} />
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
            onType={(mid, t) => setTyped((c) => fillBelow(total, chosen, c, mid, t))}
          />
        </ScrollView>
      </KeyboardAvoidingView>
      {/* The same keys as your own entries: 1 2 3 on top, the calculator key, Save. */}
      <CalcKeys
        onKey={(k) => setExpr((e) => pressKey(e, k))}
        onCalc={() => setCalcOpen(true)}
        onDone={save}
        doneLabel="Save"
        doneColor={C.expense}
        canDone={loaded}
        keyHeight={Math.max(54, Math.min(66, Math.round((win.height - 640) / 5)))}
      />
      <View style={{ height: insets.bottom, backgroundColor: C.bg }} />
      <FullCalc
        open={calcOpen}
        start={expr}
        color={C.expense}
        onClose={() => setCalcOpen(false)}
        onUse={(v) => {
          setExpr(toKeys(v));
          setCalcOpen(false);
        }}
      />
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
