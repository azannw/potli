import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, View } from 'react-native';
import { Bottom, Button, Card, Header, IconButton, Row, Screen, T } from '../ui';
import { C, F } from '../theme';
import { currentUid, sendReminder, useEntries, useGroup } from '../data';
import { balances, plain, settleUp } from '../money';
import type { Props } from '../nav';

type Sent = Record<string, 'sending' | 'sent'>;

export default function Settle({ navigation, route }: Props<'Settle'>) {
  const { gid } = route.params;
  const group = useGroup(gid);
  const { entries } = useEntries(gid);
  const [sent, setSent] = useState<Sent>({});
  const uid = currentUid();
  const members = useMemo(() => group?.members ?? [], [group]);
  const me = members.find((m) => m.uid === uid);
  const transfers = useMemo(() => settleUp(balances(members, entries), members.map((m) => m.id)), [members, entries]);

  const name = (id: string) => members.find((m) => m.id === id)?.name ?? 'Someone';
  const line = (from: string, to: string) =>
    from === me?.id ? `You owe ${name(to)}` : to === me?.id ? `${name(from)} owes you` : `${name(from)} owes ${name(to)}`;

  const whatsapp = (amount: number) =>
    Share.share({ message: `${group?.name ?? 'Hisaab'}: you owe ${me?.name ?? 'me'} Rs ${plain(amount)}` }).catch(() => {});

  const shareAll = () =>
    Share.share({
      message: [`${group?.name ?? 'Hisaab'}: to settle up`, ...transfers.map((t) => `${name(t.from)} owes ${name(t.to)} Rs ${plain(t.amount)}`)].join('\n'),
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
      <Header
        title="Settle up"
        onBack={() => navigation.goBack()}
        right={transfers.length ? <IconButton name="share" label="Share on WhatsApp" onPress={shareAll} /> : null}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 }}>
        {transfers.length ? (
          <Card>
            {transfers.map((t, i) => {
              const state = sent[t.from];
              const canRemind = t.to === me?.id;
              return (
                <Row
                  key={`${t.from}-${t.to}`}
                  last={i === transfers.length - 1}
                  onPress={() => navigation.navigate('Pay', { gid, from: t.from, to: t.to, amount: t.amount })}
                  style={{ minHeight: 60 }}>
                  <T v="bodyMedium" style={{ flex: 1 }} numberOfLines={1}>
                    {line(t.from, t.to)}
                  </T>
                  <T v="bodyMedium">{plain(t.amount)}</T>
                  {canRemind ? (
                    <Pressable
                      onPress={() => remind(t.from, t.amount)}
                      disabled={!!state}
                      accessibilityRole="button"
                      accessibilityLabel={state === 'sent' ? 'Reminder sent' : `Remind ${name(t.from)}`}
                      hitSlop={6}
                      style={({ pressed }) => [
                        {
                          height: 32,
                          minWidth: 76,
                          paddingHorizontal: 12,
                          borderRadius: 16,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: state ? C.card2 : C.fg,
                        },
                        pressed && { opacity: 0.8 },
                      ]}>
                      {state === 'sending' ? (
                        <ActivityIndicator size="small" color={C.mute} />
                      ) : (
                        <T v="label" style={{ fontFamily: F.semibold, color: state ? C.mute : C.on }}>
                          {state === 'sent' ? 'Sent' : 'Remind'}
                        </T>
                      )}
                    </Pressable>
                  ) : null}
                </Row>
              );
            })}
          </Card>
        ) : (
          <View style={{ paddingHorizontal: 4, paddingTop: 12 }}>
            <T v="title">Everyone is settled up</T>
          </View>
        )}
      </ScrollView>
      <Bottom>
        <Button label="Record a payment" kind="secondary" onPress={() => navigation.navigate('Pay', { gid })} />
      </Bottom>
    </Screen>
  );
}
