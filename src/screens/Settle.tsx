import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Share, View } from 'react-native';
import { C } from '../theme';
import { Empty, Nav, Row, Screen, T, TextAction } from '../ui';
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
    Share.share({ message: `${group?.name ?? 'Hisaab'}: you owe ${me?.name ?? 'me'} Rs ${plain(amount)}` }).catch(() => {});

  const shareAll = () =>
    Share.share({
      message: [
        `${group?.name ?? 'Hisaab'}: to settle up`,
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
    setSent((s) => ({ ...s, [from]: 'sending' }));
    const result = await sendReminder(gid, from, amount);
    if (result === 'sent' || result === 'too-soon') {
      setSent((s) => ({ ...s, [from]: 'sent' }));
      return;
    }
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
            <T v="sub" style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
              Tap a line when it is paid.
            </T>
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
                  right={
                    mine ? (
                      <View style={{ minWidth: 64, alignItems: 'flex-end' }}>
                        {state === 'sending' ? (
                          <ActivityIndicator size="small" color={C.fg3} />
                        ) : state === 'sent' ? (
                          <T v="sub">Sent</T>
                        ) : (
                          <TextAction label="Remind" onPress={() => remind(t.from, t.amount)} />
                        )}
                      </View>
                    ) : null
                  }
                />
              );
            })}
          </>
        ) : (
          <Empty title="Everyone is settled up" />
        )}
        <TextAction
          label="Record another payment"
          muted
          onPress={() => navigation.navigate('Pay', { gid })}
          style={{ paddingHorizontal: 16, marginTop: 12, alignSelf: 'flex-start' }}
        />
      </ScrollView>
    </Screen>
  );
}
