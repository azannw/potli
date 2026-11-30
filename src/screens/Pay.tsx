import React, { useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { Bottom, Button, Card, Header, IconButton, Input, People, Person, Screen, T } from '../ui';
import { C, F } from '../theme';
import { currentUid, removeEntry, saveEntry, useEntry, useGroup } from '../data';
import { addDays, dayLabel, isoDay, parseRupees, plain, typingAmount } from '../money';
import type { Props } from '../nav';

export default function Pay({ navigation, route }: Props<'Pay'>) {
  const { gid, id } = route.params;
  const group = useGroup(gid);
  const existing = useEntry(gid, id);
  const uid = currentUid();
  const members = useMemo(() => group?.members ?? [], [group]);
  const me = members.find((m) => m.uid === uid);
  const people = useMemo(() => (me ? [me, ...members.filter((m) => m.id !== me.id)] : members), [me, members]);
  const label = (mid: string, name: string) => (mid === me?.id ? 'You' : name);

  const [from, setFrom] = useState<string | null>(route.params.from ?? null);
  const [to, setTo] = useState<string | null>(route.params.to ?? null);
  const [amountText, setAmountText] = useState(route.params.amount ? plain(route.params.amount) : '');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(isoDay(new Date()));
  const [loaded, setLoaded] = useState(!id);

  useEffect(() => {
    if (loaded || !existing || existing.type !== 'payment') return;
    setFrom(existing.from);
    setTo(existing.to);
    setAmountText(plain(existing.amount));
    setNote(existing.note ?? '');
    setDate(existing.date);
    setLoaded(true);
  }, [existing, loaded]);

  const total = parseRupees(amountText) ?? 0;
  const canSave = loaded && total > 0 && !!from && !!to && from !== to;

  // One person cannot pay themselves: picking someone on one side clears them from the other.
  const pickFrom = (mid: string) => {
    setFrom(mid);
    if (to === mid) setTo(null);
  };
  const pickTo = (mid: string) => {
    setTo(mid);
    if (from === mid) setFrom(null);
  };

  const save = () => {
    if (!canSave || !from || !to) return;
    saveEntry(gid, { type: 'payment', amount: total, from, to, note, date }, id);
    // Back to where it was opened from: Settle up (the paid row is gone) or the list.
    navigation.goBack();
  };

  const remove = () =>
    Alert.alert('Delete this payment?', 'Balances go back to how they were before it.', [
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
          title="Payment"
          right={id ? <IconButton name="trash" label="Delete payment" onPress={remove} color={C.danger} /> : null}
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
              autoFocus={!id && !route.params.amount}
              accessibilityLabel="Amount in rupees"
              style={{ flex: 1 }}
            />
          </View>

          <T v="label" style={{ paddingTop: 20, paddingBottom: 12 }}>
            From
          </T>
          <People>
            {people.map((p) => (
              <Person key={p.id} name={label(p.id, p.name)} on={from === p.id} onPress={() => pickFrom(p.id)} />
            ))}
          </People>

          <T v="label" style={{ paddingTop: 24, paddingBottom: 12 }}>
            To
          </T>
          <People>
            {people.map((p) => (
              <Person key={p.id} name={label(p.id, p.name)} on={to === p.id} onPress={() => pickTo(p.id)} />
            ))}
          </People>

          <Input
            value={note}
            onChangeText={setNote}
            placeholder="Note (optional)"
            maxLength={200}
            accessibilityLabel="Note"
            style={{ marginTop: 28 }}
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
          <Button label="Save payment" onPress={save} disabled={!canSave} />
        </Bottom>
      </KeyboardAvoidingView>
    </Screen>
  );
}
