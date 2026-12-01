import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Share, View } from 'react-native';
import { C } from '../theme';
import { Big, Empty, Fab, Figures, Head, Label, Nav, Row, Screen, SideBar, T, Tabs, TextAction } from '../ui';
import { currentUid, registerDevice, useEntries, useGroup } from '../data';
import { balances, dayLabel, Entry, isoDay, monthName, plain, settleUp } from '../money';
import { summaryText } from '../summary';
import { MINUS } from '../parts';
import { rememberGroup } from '../book/store';
import type { Props } from '../nav';

type Item = { type: 'head'; date: string; spent: number } | { type: 'entry'; e: Entry; last: boolean };

export default function Group({ navigation, route }: Props<'Group'>) {
  const { gid } = route.params;
  const group = useGroup(gid);
  const { entries, loading } = useEntries(gid);
  const [tab, setTab] = useState<'balances' | 'expenses'>('balances');
  const uid = currentUid();

  useEffect(() => {
    registerDevice();
  }, []);

  // The app opens here next time, until a money tab is chosen.
  useEffect(() => {
    rememberGroup(gid);
    return navigation.addListener('focus', () => rememberGroup(gid));
  }, [gid, navigation]);

  // A group that never loads (left, removed, or no internet the first time).
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (group) return;
    const t = setTimeout(() => setGaveUp(true), 5000);
    return () => clearTimeout(t);
  }, [group]);

  const members = useMemo(() => group?.members ?? [], [group]);
  const me = members.find((m) => m.uid === uid);
  const bal = useMemo(() => balances(members, entries), [members, entries]);
  const transfers = useMemo(() => settleUp(bal, members.map((m) => m.id)), [bal, members]);

  const month = isoDay(new Date()).slice(0, 7);
  const thisMonth = entries.filter((e) => e.type === 'expense' && e.date.startsWith(month));
  const spent = thisMonth.reduce((s, e) => s + e.amount, 0);
  const myPart = me ? thisMonth.reduce((s, e) => s + (e.type === 'expense' ? e.owed[me.id] ?? 0 : 0), 0) : 0;

  const name = (id: string) => (id === me?.id ? 'You' : members.find((m) => m.id === id)?.name ?? 'Someone');
  const obj = (id: string) => (id === me?.id ? 'you' : name(id));

  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    let i = 0;
    while (i < entries.length) {
      const date = entries[i].date;
      const day: Entry[] = [];
      while (i < entries.length && entries[i].date === date) day.push(entries[i++]);
      out.push({ type: 'head', date, spent: day.reduce((s, e) => (e.type === 'expense' ? s + e.amount : s), 0) });
      day.forEach((e, j) => out.push({ type: 'entry', e, last: j === day.length - 1 }));
    }
    return out;
  }, [entries]);

  if (!group) {
    return (
      <Screen>
        <Nav back={() => navigation.goBack()} />
        {gaveUp ? (
          <Empty
            title="This group could not be opened"
            sub="Check the internet. If you were removed from it, it no longer shows here."
            action={{
              label: 'Go to Groups',
              onPress: () => {
                rememberGroup(null);
                navigation.goBack();
              },
            }}
          />
        ) : null}
      </Screen>
    );
  }

  const myBal = me ? bal[me.id] ?? 0 : 0;
  const max = Math.max(1, ...members.map((m) => Math.abs(bal[m.id] ?? 0)));
  const ordered = [...members].sort((a, b) => (a.id === me?.id ? -1 : b.id === me?.id ? 1 : (bal[b.id] ?? 0) - (bal[a.id] ?? 0)));
  const share = () => Share.share({ message: summaryText(group, entries) }).catch(() => {});
  const open = (e: Entry) => navigation.navigate(e.type === 'expense' ? 'Expense' : 'Pay', { gid, id: e.id });

  const balancesView = (
    <FlatList
      data={ordered}
      keyExtractor={(m) => m.id}
      ListHeaderComponent={
        <View>
          <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
            <T v="label">{myBal > 0 ? 'You get back' : myBal < 0 ? 'You owe' : "You're settled up"}</T>
            <Big value={plain(myBal)} />
          </View>
          <Label>Everyone</Label>
        </View>
      }
      renderItem={({ item: m, index }) => {
        const v = bal[m.id] ?? 0;
        return (
          <View
            style={{
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderBottomWidth: index === ordered.length - 1 ? 0 : 0.5,
              borderBottomColor: C.line,
            }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
              <T lines={1} style={{ flex: 1, color: m.uid || m.id === me?.id ? C.fg : C.fg2 }}>
                {m.id === me?.id ? 'You' : m.name}
              </T>
              <T style={{ color: v === 0 ? C.fg3 : C.fg }}>{v > 0 ? `+${plain(v)}` : v < 0 ? `${MINUS}${plain(v)}` : '0'}</T>
            </View>
            <SideBar value={v} max={max} />
          </View>
        );
      }}
      ListFooterComponent={
        <View style={{ flexDirection: 'row', gap: 24, paddingHorizontal: 16, paddingTop: 16 }}>
          {transfers.length ? <TextAction label="Settle up" onPress={() => navigation.navigate('Settle', { gid })} /> : null}
          <TextAction label="Record a payment" muted onPress={() => navigation.navigate('Pay', { gid })} />
        </View>
      }
      contentContainerStyle={{ paddingBottom: 100 }}
    />
  );

  const expensesView = (
    <FlatList
      data={items}
      keyExtractor={(it) => (it.type === 'head' ? `h${it.date}` : it.e.id)}
      ListHeaderComponent={
        <Figures
          items={[
            { label: `${monthName(month + '-01')}, everyone`, value: plain(spent) },
            { label: 'Your part', value: plain(myPart) },
          ]}
        />
      }
      renderItem={({ item }) =>
        item.type === 'head' ? (
          <Head left={dayLabel(item.date)} right={item.spent ? plain(item.spent) : undefined} />
        ) : item.e.type === 'expense' ? (
          <Row
            title={item.e.title}
            sub={`${name(item.e.paidBy)} paid${me && item.e.owed[me.id] ? ` · your part ${plain(item.e.owed[me.id])}` : ''}`}
            value={plain(item.e.amount)}
            onPress={() => open(item.e)}
            last={item.last}
          />
        ) : (
          <Row
            title={`${name(item.e.from)} paid ${obj(item.e.to)}`}
            sub={item.e.note || 'Payment'}
            value={<T style={{ color: C.fg3 }}>{plain(item.e.amount)}</T>}
            muted
            onPress={() => open(item.e)}
            last={item.last}
          />
        )
      }
      ListEmptyComponent={!loading ? <Empty title="No expenses yet" sub="Tap + to add the first one." /> : undefined}
      contentContainerStyle={{ paddingBottom: 100 }}
    />
  );

  return (
    <Screen>
      <Nav
        back={() => navigation.goBack()}
        title={group.name}
        right={[
          { icon: 'share', a11y: 'Share a summary', onPress: share },
          { label: 'Invite', strong: true, onPress: () => navigation.navigate('Invite', { gid }) },
        ]}
      />
      <Tabs
        tabs={[
          { key: 'balances', label: 'Balances' },
          { key: 'expenses', label: 'Expenses' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <View style={{ flex: 1 }}>{tab === 'balances' ? balancesView : expensesView}</View>
      <Fab onPress={() => navigation.navigate('Expense', { gid })} a11y="Add a group expense" bottom={16} />
    </Screen>
  );
}
