import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, Share, View } from 'react-native';
import { Button, Empty, IconBtn, Nav, Row, Screen, toast } from '../ui';
import { currentUid, sendReminder, useEntries, useGroup } from '../data';
import { balances, plain, settleUp } from '../money';
import { useFmt } from '../parts';
import type { Props } from '../nav';

type Sent = Record<string, 'sending' | 'sent'>;

export default function Settle({ navigation, route }: Props<'Settle'>) {
  const { gid } = route.params;
  const group = useGroup(gid);
  const { entries } = useEntries(gid);
  const [sent, setSent] = useState<Sent>({});
  const uid = currentUid();
  const { f } = useFmt();

  const members = useMemo(() => group?.members ?? [], [group]);
  const me = members.find((m) => m.uid === uid);
  const transfers = useMemo(() => settleUp(balances(members, entries), members.map((m) => m.id)), [members, entries]);
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? 'Someone';

  const line = (from: string, to: string) =>
    from === me?.id ? `You pay ${name(to)}` : to === me?.id ? `${name(from)} pays you` : `${name(from)} pays ${name(to)}`;

  const whatsapp = (amount: number) =>
    Share.share({ message: `${group?.name ?? 'Potli'}: you owe ${me?.name ?? 'me'} Rs ${plain(amount)}` }).catch(() => {});

  const shareAll = () =>
    Share.share({
      message: [
        `${group?.name ?? 'Potli'}: to settle up`,
        ...transfers.map((t) => `${name(t.from)} pays ${name(t.to)} Rs ${plain(t.amount)}`),
      ].join('\n'),
    }).catch(() => {});

  const remind = async (from: string, amount: number) => {
    const target = members.find((m) => m.id === from);
    if (!target?.uid) {
      // Not on the app yet: nothing to notify, so send it on WhatsApp.
      whatsapp(amount);
      return;
    }
    // Answers at once and sends in the background; only a failure says anything more.
    setSent((s) => ({ ...s, [from]: 'sent' }));
    toast(`Reminder sent to ${target.name}`);
    const result = await sendReminder(gid, from, amount);
    if (result === 'sent' || result === 'too-soon') return;
    setSent((s) => {
      const next = { ...s };
      delete next[from];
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

  return (
    <Screen>
      <Nav
        back={() => navigation.goBack()}
        title="Settle up"
        right={transfers.length ? [{ icon: 'share', a11y: 'Share on WhatsApp', onPress: shareAll }] : []}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        {transfers.length ? (
          <>
            {transfers.map((t, i) => {
              const state = sent[t.from];
              const mine = t.to === me?.id;
              return (
                <Row
                  key={`${t.from}-${t.to}`}
                  title={line(t.from, t.to)}
                  value={f(t.amount)}
                  last={i === transfers.length - 1}
                  onPress={() => navigation.navigate('Pay', { gid, from: t.from, to: t.to, amount: t.amount })}
                  style={{ minHeight: 64, paddingRight: 12 }}
                  right={
                    // A bell to remind (dim once sent), a tick to mark it paid.
                    <View style={{ flexDirection: 'row', gap: 8, marginLeft: 4 }}>
                      {mine ? (
                        <IconBtn
                          icon="bell"
                          kind="tile"
                          a11y={state === 'sent' ? `Reminder sent to ${name(t.from)}` : `Remind ${name(t.from)}`}
                          busy={state === 'sending'}
                          dim={state === 'sent'}
                          onPress={() => (state === 'sent' ? undefined : remind(t.from, t.amount))}
                        />
                      ) : null}
                      <IconBtn
                        icon="ok"
                        kind="tile"
                        a11y="Mark as paid"
                        onPress={() => navigation.navigate('Pay', { gid, from: t.from, to: t.to, amount: t.amount })}
                      />
                    </View>
                  }
                />
              );
            })}
          </>
        ) : (
          <Empty title="Everyone is settled up" />
        )}
        <Button
          label="Other payment"
          icon="plus"
          kind="sec"
          onPress={() => navigation.navigate('Pay', { gid })}
          style={{ marginHorizontal: 16, marginTop: 20 }}
        />
      </ScrollView>
    </Screen>
  );
}
