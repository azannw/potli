import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, View } from 'react-native';
import { C } from '../theme';
import { Big, Button, Footer, Icon, Nav, Screen, T, toast } from '../ui';
import { currentUid, sendReminder, useEntryState, useGroup } from '../data';
import { clock, isoDay, plain } from '../money';
import { shortDate } from '../book/calc';
import { useFmt } from '../parts';
import { getBook } from '../book/store';
import type { Props } from '../nav';

type Sent = Record<string, 'sending' | 'sent'>;

/** One group expense or payment: how much, who paid, and who owes whom for it. */
export default function Entry({ navigation, route }: Props<'Entry'>) {
  const { gid, id } = route.params;
  const group = useGroup(gid);
  const { entry: e, state } = useEntryState(gid, id);
  const uid = currentUid();
  const { f, r } = useFmt();
  const [sent, setSent] = useState<Sent>({});

  // Deleted from its edit screen (or by someone else): nothing left to show. Only once
  // it was shown: the first answer can come from the phone's cache before the server's.
  const shown = useRef(false);
  useEffect(() => {
    if (state === 'found') shown.current = true;
    else if (state === 'missing' && shown.current) navigation.goBack();
  }, [state, navigation]);

  const members = useMemo(() => group?.members ?? [], [group]);
  const me = members.find((m) => m.uid === uid);
  const name = (mid: string) => (mid === me?.id ? 'You' : members.find((m) => m.id === mid)?.name ?? 'Someone');
  const obj = (mid: string) => (mid === me?.id ? 'you' : name(mid));

  if (!e) {
    return (
      <Screen>
        <Nav back={() => navigation.goBack()} />
        <ActivityIndicator color={C.fg3} style={{ marginTop: 40 }} />
      </Screen>
    );
  }

  const time = e.createdAt && isoDay(new Date(e.createdAt)) === e.date ? `, ${clock(e.createdAt)}` : '';
  const when = `${shortDate(e.date)}${time}`;

  // Edit opens what it always opened: your own split in Add, else the group's form.
  const edit = () => {
    if (e.type === 'payment') return navigation.navigate('Pay', { gid, id: e.id });
    const mine = getBook().txns.find((t) => t.split?.gid === gid && t.split.eid === e.id);
    if (mine) navigation.navigate('Add', { id: mine.id });
    else navigation.navigate('Expense', { gid, id: e.id });
  };

  const whatsapp = (amount: number) =>
    Share.share({ message: `${group?.name ?? 'Potli'}: you owe ${me?.name ?? 'me'} Rs ${plain(amount)}` }).catch(() => {});

  // The bell: a push to someone on the app, WhatsApp for anyone else. It answers at
  // once and sends in the background; only a failure says anything more.
  const remind = async (mid: string, amount: number) => {
    const target = members.find((m) => m.id === mid);
    if (!target?.uid) return whatsapp(amount);
    setSent((s) => ({ ...s, [mid]: 'sent' }));
    toast(`Reminder sent to ${target.name}`);
    const result = await sendReminder(gid, mid, amount);
    if (result === 'sent' || result === 'too-soon') return;
    setSent((s) => {
      const next = { ...s };
      delete next[mid];
      return next;
    });
    if (result === 'off' || result === 'not-joined') whatsapp(amount);
    else if (result === 'no-device')
      Alert.alert(`${target.name} has notifications off`, 'Send the reminder on WhatsApp instead?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'WhatsApp', onPress: () => whatsapp(amount) },
      ]);
    else if (result === 'offline') Alert.alert('No internet', 'Connect and try again.');
    else Alert.alert('Could not send the reminder', 'Try again in a moment.');
  };

  const isExpense = e.type === 'expense';
  const title = isExpense ? e.title : `${name(e.from)} paid ${obj(e.to)}`;
  const sub = isExpense ? `${name(e.paidBy)} paid · ${when}` : when;

  // Who owes whom: your own line first, the payer's own part last, nobody with nothing.
  type Line = { key: string; text: string; amount: number; color: string; bell?: boolean };
  const lines: Line[] = [];
  if (isExpense) {
    const payer = e.paidBy;
    const parts = Object.entries(e.owed).filter(([, v]) => v > 0);
    parts.forEach(([mid, v]) => {
      if (mid === payer) return;
      if (payer === me?.id) lines.push({ key: mid, text: `${name(mid)} owes you`, amount: v, color: C.income, bell: true });
      else if (mid === me?.id) lines.unshift({ key: mid, text: `You owe ${name(payer)}`, amount: v, color: C.expense });
      else lines.push({ key: mid, text: `${name(mid)} owes ${name(payer)}`, amount: v, color: C.fg });
    });
    const own = e.owed[payer] ?? 0;
    if (own > 0) lines.push({ key: payer, text: payer === me?.id ? 'Your part' : `${name(payer)}'s part`, amount: own, color: C.fg3 });
  }

  const myPart = isExpense && me ? e.owed[me.id] ?? 0 : 0;
  const iPaid = isExpense && e.paidBy === me?.id;
  const others = isExpense ? Object.entries(e.owed).some(([mid, v]) => mid !== e.paidBy && v > 0) : false;
  const primary =
    iPaid && others
      ? { label: 'Settle up', onPress: () => navigation.navigate('Settle', { gid }) }
      : isExpense && me && !iPaid && myPart > 0
        ? { label: `Pay ${name(e.paidBy)}`, onPress: () => navigation.navigate('Pay', { gid, from: me.id, to: e.paidBy, amount: myPart }) }
        : null;

  return (
    <Screen>
      <Nav back={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        <View style={{ alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 22 }}>
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={isExpense ? 'split' : 'xfer'} size={26} color={C.fg2} />
          </View>
          <T lines={2} style={{ color: C.fg2, fontSize: 17, textAlign: 'center', marginTop: 4 }}>
            {title}
          </T>
          <Big value={f(e.amount)} />
          <T v="sub" style={{ textAlign: 'center' }}>
            {sub}
          </T>
          {e.note && e.note !== 'Payment' ? (
            <T v="sub" lines={3} style={{ textAlign: 'center' }}>
              {e.note}
            </T>
          ) : null}
        </View>
        {lines.length ? (
          <View style={{ marginHorizontal: 16, backgroundColor: C.s1, borderRadius: 14, overflow: 'hidden' }}>
            {lines.map((l, i) => (
              <View
                key={l.key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  minHeight: 52,
                  paddingHorizontal: 14,
                  borderTopWidth: i ? 1 : 0,
                  borderTopColor: C.line,
                }}>
                <T lines={1} style={{ flex: 1 }}>
                  {l.text}
                </T>
                <T style={{ color: l.color }}>{r(l.amount)}</T>
                {l.bell ? (
                  <Pressable
                    onPress={() => (sent[l.key] ? undefined : remind(l.key, l.amount))}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel={sent[l.key] === 'sent' ? `Reminder sent to ${name(l.key)}` : `Remind ${name(l.key)}`}
                    style={({ pressed }) => ({
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: C.s2,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: sent[l.key] ? 0.4 : pressed ? 0.6 : 1,
                    })}>
                    {sent[l.key] === 'sending' ? <ActivityIndicator size="small" color={C.fg2} /> : <Icon name="bell" size={17} color={C.fg2} />}
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <Footer>
        <Button label="Edit" kind="sec" onPress={edit} style={{ flex: 1 }} />
        {primary ? <Button label={primary.label} onPress={primary.onPress} style={{ flex: 1 }} /> : null}
      </Footer>
    </Screen>
  );
}
