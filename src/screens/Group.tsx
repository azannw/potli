import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Amount, BalanceChart, Button, Card, Header, Icon, IconButton, Row, Screen, SectionLabel, T } from '../ui';
import { C, F } from '../theme';
import { currentUid, registerDevice, useEntries, useGroup } from '../data';
import { balances, dayLabel, Entry, isoDay, monthName, plain, settleUp } from '../money';
import { summaryText } from '../summary';
import type { Props } from '../nav';

export default function Group({ navigation, route }: Props<'Group'>) {
  const { gid } = route.params;
  const group = useGroup(gid);
  const { entries, loading } = useEntries(gid);
  const [tab, setTab] = useState<'overview' | 'expenses'>('overview');
  const insets = useSafeAreaInsets();
  const uid = currentUid();

  useEffect(() => {
    registerDevice();
  }, []);

  const members = useMemo(() => group?.members ?? [], [group]);
  const me = members.find((m) => m.uid === uid);
  const bal = useMemo(() => balances(members, entries), [members, entries]);
  const transfers = useMemo(() => settleUp(bal, members.map((m) => m.id)), [bal, members]);

  const month = isoDay(new Date()).slice(0, 7);
  const spent = entries.filter((e) => e.type === 'expense' && e.date.startsWith(month)).reduce((s, e) => s + e.amount, 0);

  const name = (id: string) => (id === me?.id ? 'You' : members.find((m) => m.id === id)?.name ?? 'Someone');
  const obj = (id: string) => (id === me?.id ? 'you' : name(id));

  if (!group) {
    return (
      <Screen>
        <Header onBack={() => navigation.goBack()} />
      </Screen>
    );
  }

  const myBal = me ? bal[me.id] ?? 0 : 0;
  const chartRows = [...members]
    .sort((a, b) => (a.id === me?.id ? -1 : b.id === me?.id ? 1 : (bal[b.id] ?? 0) - (bal[a.id] ?? 0)))
    .map((m) => ({ id: m.id, name: m.id === me?.id ? 'You' : m.name, value: bal[m.id] ?? 0 }));

  const open = (e: Entry) => {
    if (e.type === 'expense') navigation.navigate('Expense', { gid, id: e.id });
    else navigation.navigate('Pay', { gid, id: e.id });
  };

  const share = () => Share.share({ message: summaryText(group, entries) }).catch(() => {});

  // ---- overview: your balance, everyone's plus and minus, settle up
  const overview = (
    <>
      <View style={{ paddingHorizontal: 4, paddingTop: 20, paddingBottom: 16 }}>
        <T v="label">{myBal > 0 ? 'You get back' : myBal < 0 ? 'You owe' : "You're settled up"}</T>
        <Amount text={plain(myBal)} />
      </View>
      <BalanceChart rows={chartRows} />
      <Button
        label="Settle up"
        kind={transfers.length ? 'primary' : 'secondary'}
        onPress={() => navigation.navigate('Settle', { gid })}
        style={{ marginTop: 12, height: 48 }}
      />
      {!entries.length && !loading ? (
        <T v="meta" style={{ paddingHorizontal: 4, paddingTop: 20 }}>
          No expenses yet
        </T>
      ) : null}
    </>
  );

  // ---- expenses: this month's total, then everything by day, one line each
  const days: Array<[string, Entry[]]> = [];
  entries.forEach((e) => {
    const last = days[days.length - 1];
    if (last && last[0] === e.date) last[1].push(e);
    else days.push([e.date, [e]]);
  });

  const expenses = (
    <>
      <View style={{ paddingHorizontal: 4, paddingTop: 20 }}>
        <T v="label">{monthName(month + '-01')}</T>
        <Amount text={plain(spent)} size={34} />
      </View>
      {days.map(([day, list]) => (
        <View key={day}>
          <SectionLabel>{dayLabel(day)}</SectionLabel>
          <Card>
            {list.map((e, i) => (
              <Row key={e.id} last={i === list.length - 1} onPress={() => open(e)} style={{ minHeight: 54 }}>
                <T v="bodyMedium" style={{ flex: 1, color: e.type === 'payment' ? C.mute : C.fg }} numberOfLines={1}>
                  {e.type === 'payment' ? `${name(e.from)} paid ${obj(e.to)}` : e.title}
                </T>
                <T v="bodyMedium" style={{ color: e.type === 'payment' ? C.mute : C.fg }}>
                  {plain(e.amount)}
                </T>
              </Row>
            ))}
          </Card>
        </View>
      ))}
      {!entries.length && !loading ? (
        <T v="meta" style={{ paddingHorizontal: 4, paddingTop: 20 }}>
          No expenses yet
        </T>
      ) : null}
    </>
  );

  return (
    <Screen>
      <Header
        onBack={() => navigation.goBack()}
        right={
          <>
            <Pressable
              onPress={() => navigation.navigate('Invite', { gid })}
              accessibilityRole="button"
              accessibilityLabel="Invite"
              style={({ pressed }) => ({
                height: 36,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 14,
                borderRadius: 18,
                marginRight: 4,
                backgroundColor: pressed ? C.card2 : C.card,
              })}>
              <Icon name="people" size={18} />
              <T v="bodyMedium" style={{ fontSize: 14, fontFamily: F.semibold }}>
                Invite
              </T>
            </Pressable>
            <IconButton name="share" label="Share a summary" onPress={share} />
          </>
        }
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <T v="h1" numberOfLines={1} style={{ paddingHorizontal: 4, paddingTop: 4 }}>
          {group.name}
        </T>
        {tab === 'overview' ? overview : expenses}
      </ScrollView>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 12) + 12,
          borderTopWidth: 1,
          borderTopColor: C.line,
          backgroundColor: C.bg,
        }}>
        <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 26, backgroundColor: C.card }} accessibilityRole="tablist">
          {(['overview', 'expenses'] as const).map((k) => {
            const on = tab === k;
            return (
              <Pressable
                key={k}
                onPress={() => setTab(k)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={{ height: 44, paddingHorizontal: 18, borderRadius: 22, justifyContent: 'center', backgroundColor: on ? C.soft : 'transparent' }}>
                <T v="bodyMedium" style={{ fontSize: 15, color: on ? C.fg : C.mute }}>
                  {k === 'overview' ? 'Overview' : 'Expenses'}
                </T>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={() => navigation.navigate('Expense', { gid })}
          accessibilityRole="button"
          accessibilityLabel="Add expense"
          style={({ pressed }) => [
            { width: 56, height: 56, borderRadius: 28, backgroundColor: C.fg, alignItems: 'center', justifyContent: 'center' },
            pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
          ]}>
          <Icon name="plus" size={24} color={C.on} stroke={2.2} />
        </Pressable>
      </View>
    </Screen>
  );
}
