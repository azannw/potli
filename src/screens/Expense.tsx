import React, { useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { Bottom, Button, Card, Header, IconButton, Input, People, Person, Screen, Segmented, T } from '../ui';
import { C, F } from '../theme';
import { currentUid, removeEntry, saveEntry, useEntry, useGroup } from '../data';
import { addDays, computeSplit, dayLabel, isoDay, parseRupees, plain, SplitMode, typingAmount } from '../money';
import type { Props } from '../nav';

export default function Expense({ navigation, route }: Props<'Expense'>) {
  const { gid, id } = route.params;
  const group = useGroup(gid);
  const existing = useEntry(gid, id);
  const uid = currentUid();
  const members = useMemo(() => group?.members ?? [], [group]);
  const me = members.find((m) => m.uid === uid);
  // You first, then everyone else in the group's order.
  const people = useMemo(() => (me ? [me, ...members.filter((m) => m.id !== me.id)] : members), [me, members]);
  const label = (mid: string, name: string) => (mid === me?.id ? 'You' : name);

  const [amountText, setAmountText] = useState('');
  const [title, setTitle] = useState('');
  const [paidBy, setPaidBy] = useState<string | null>(null);
  const [forIds, setForIds] = useState<string[] | null>(null); // null until chosen: everyone
  const [mode, setMode] = useState<SplitMode>('equal');
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [date, setDate] = useState(isoDay(new Date()));
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (loaded || !existing || existing.type !== 'expense') return;
    setAmountText(plain(existing.amount));
    setTitle(existing.title);
    setPaidBy(existing.paidBy);
    setForIds(Object.keys(existing.owed).filter((k) => existing.mode === 'exact' || existing.owed[k] > 0));
    setMode(existing.mode);
    if (existing.mode === 'exact') {
      const typed: Record<string, string> = {};
      Object.entries(existing.owed).forEach(([k, v]) => (typed[k] = v ? plain(v) : ''));
      setCustom(typed);
    }
    setNote(existing.note ?? '');
    setDate(existing.date);
    setLoaded(true);
  }, [existing, loaded]);

  const total = parseRupees(amountText) ?? 0;
  const payer = paidBy ?? me?.id ?? people[0]?.id ?? null;
  const chosen = people.map((p) => p.id).filter((mid) => (forIds ? forIds.includes(mid) : true));

  const typed: Record<string, number> = {};
  let typedOk = true;
  if (mode === 'exact') {
    chosen.forEach((mid) => {
      const v = (custom[mid] ?? '').trim() === '' ? 0 : parseRupees(custom[mid]);
      if (v === null) typedOk = false;
      typed[mid] = v ?? 0;
    });
  }
  const split = computeSplit(total, mode, chosen, typed);
  const canSave = loaded && total > 0 && !!title.trim() && !!payer && split.ok && typedOk;

  const toggleFor = (mid: string) => {
    const list = forIds ?? people.map((p) => p.id);
    setForIds(list.includes(mid) ? list.filter((x) => x !== mid) : [...list, mid]);
  };

  const switchMode = (m: SplitMode) => {
    if (m === 'exact' && mode === 'equal' && total > 0 && chosen.length) {
      // Start from the equal split, so only the amounts that differ need typing.
      const even = computeSplit(total, 'equal', chosen, {}).owed;
      const start: Record<string, string> = {};
      chosen.forEach((mid) => (start[mid] = plain(even[mid] ?? 0)));
      setCustom(start);
    }
    setMode(m);
  };

  const save = () => {
    if (!canSave || !payer) return;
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

  return (
    <Screen>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Header
          onBack={() => navigation.goBack()}
          closeIcon
          right={id ? <IconButton name="trash" label="Delete expense" onPress={remove} color={C.danger} /> : null}
        />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T v="title" style={{ fontSize: 24, color: C.mute, fontFamily: F.medium }}>
              Rs
            </T>
            <Input
              big
              value={amountText}
              onChangeText={(t) => setAmountText(typingAmount(t))}
              placeholder="0"
              keyboardType="decimal-pad"
              autoFocus={!id}
              accessibilityLabel="Amount in rupees"
              style={{ flex: 1 }}
            />
          </View>

          <Input
            value={title}
            onChangeText={setTitle}
            placeholder="Expense name"
            maxLength={60}
            accessibilityLabel="Expense name"
            style={{ marginTop: 8 }}
          />

          <T v="label" style={{ paddingTop: 24, paddingBottom: 12 }}>
            Paid by
          </T>
          <People>
            {people.map((p) => (
              <Person key={p.id} name={label(p.id, p.name)} on={payer === p.id} onPress={() => setPaidBy(p.id)} />
            ))}
          </People>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 26, paddingBottom: 12 }}>
            <T v="label">For</T>
            <View style={{ width: 196 }}>
              <Segmented
                options={[
                  { key: 'equal', label: 'Equally', a11y: 'Split equally' },
                  { key: 'exact', label: 'Custom', a11y: 'Type each amount' },
                ]}
                value={mode}
                onChange={switchMode}
              />
            </View>
          </View>
          <People>
            {people.map((p) => {
              const on = chosen.includes(p.id);
              return (
                <Person
                  key={p.id}
                  name={label(p.id, p.name)}
                  on={on}
                  onPress={() => toggleFor(p.id)}
                  sub={mode === 'equal' && on && total > 0 ? plain(split.owed[p.id] ?? 0) : ''}
                />
              );
            })}
          </People>

          {mode === 'exact' && chosen.length ? (
            <Card style={{ marginTop: 16 }}>
              {chosen.map((mid, i) => {
                const p = people.find((x) => x.id === mid)!;
                return (
                  <View
                    key={mid}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      minHeight: 54,
                      borderBottomWidth: i === chosen.length - 1 ? 0 : 1,
                      borderBottomColor: C.line,
                    }}>
                    <T v="bodyMedium" style={{ flex: 1 }} numberOfLines={1}>
                      {label(p.id, p.name)}
                    </T>
                    <T v="body" style={{ color: C.mute, marginRight: 6 }}>
                      Rs
                    </T>
                    <Input
                      value={custom[mid] ?? ''}
                      onChangeText={(t) => setCustom((c) => ({ ...c, [mid]: typingAmount(t) }))}
                      placeholder="0"
                      keyboardType="decimal-pad"
                      accessibilityLabel={`${label(p.id, p.name)} pays`}
                      style={{ width: 120, height: 40, textAlign: 'right', backgroundColor: C.card2, paddingHorizontal: 12 }}
                    />
                  </View>
                );
              })}
            </Card>
          ) : null}

          {split.status && total > 0 ? (
            <T v="meta" style={{ paddingTop: 10, color: split.status.endsWith('too much') ? C.danger : C.mute }}>
              {split.status}
            </T>
          ) : null}

          <Input
            value={note}
            onChangeText={setNote}
            placeholder="Note (optional)"
            maxLength={200}
            accessibilityLabel="Note"
            style={{ marginTop: 24 }}
          />

          <Card style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, marginTop: 10 }}>
            <T v="body" style={{ flex: 1, color: C.mute, fontSize: 15 }}>
              Date
            </T>
            <IconButton name="back" label="Day before" onPress={() => setDate(addDays(date, -1))} />
            <T v="bodyMedium" style={{ minWidth: 92, textAlign: 'center' }}>
              {dayLabel(date)}
            </T>
            <IconButton name="chevron" label="Day after" onPress={() => setDate(addDays(date, 1))} />
          </Card>
        </ScrollView>
        <Bottom>
          <Button label="Save" onPress={save} disabled={!canSave} />
        </Bottom>
      </KeyboardAvoidingView>
    </Screen>
  );
}
