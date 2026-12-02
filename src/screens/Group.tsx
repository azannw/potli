import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { C, F } from '../theme';
import { Big, Button, Empty, Fab, Figures, Head, Icon, Label, Nav, Row, Screen, SideBar, T, Tabs } from '../ui';
import { currentUid, registerDevice, useEntries, useGroup } from '../data';
import { balances, clock, dayLabel, Entry, isoDay, monthName, settleUp } from '../money';
import { useFmt } from '../parts';
import { getBook, rememberGroup } from '../book/store';
import type { Props } from '../nav';

type Item = { type: 'head'; date: string; spent: number } | { type: 'entry'; e: Entry; last: boolean };

/** Keeps its place but stays blank until `show`, so a figure never reads 0 and then changes. */
function Hold({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <View
      style={show ? undefined : { opacity: 0 }}
      accessibilityElementsHidden={!show}
      importantForAccessibility={show ? 'auto' : 'no-hide-descendants'}>
      {children}
    </View>
  );
}

/** The time it was added, when it was added on its own day: " · 5:40 pm". */
const at = (e: Entry) => (e.createdAt && isoDay(new Date(e.createdAt)) === e.date ? ` · ${clock(e.createdAt)}` : '');

/** Two lines on the right of a row: a small word over an amount, in one colour. */
function Mine({ word, amount, color }: { word: string; amount?: string; color: string }) {
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <T v="sub" lines={1} style={{ color, fontSize: 12 }}>
        {word}
      </T>
      {amount ? (
        <T lines={1} style={{ color, fontFamily: F.medium }}>
          {amount}
        </T>
      ) : null}
    </View>
  );
}

export default function Group({ navigation, route }: Props<'Group'>) {
  const { gid } = route.params;
  const group = useGroup(gid);
  const { entries, loading } = useEntries(gid);
  const [tab, setTab] = useState<'balances' | 'expenses'>('balances');
  const uid = currentUid();
  const { f, r } = useFmt();
  const title = route.params.name ?? group?.name;
  // Balances need the members and every entry: until both arrive, nothing is shown.
  const ready = !!group && !loading;

  // The notification permission dialog waits until the screen has slid in.
  useEffect(() => {
    let asked = false;
    const ask = () => {
      if (asked) return;
      asked = true;
      registerDevice();
    };
    const off = navigation.addListener('transitionEnd', (e) => {
      if (!e.data.closing) ask();
    });
    const t = setTimeout(ask, 1500); // opened without a slide
    return () => {
      off();
      clearTimeout(t);
    };
  }, [navigation]);

  // Once it has loaded (so you are in it), the notification's Groups icon comes back here.
  useEffect(() => {
    if (group) rememberGroup(gid);
  }, [group, gid]);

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

  if (!group && gaveUp) {
    return (
      <Screen>
        <Nav back={() => navigation.goBack()} title={title} />
        <Empty
          title="This group could not be opened"
          sub="Check the internet. If you were removed from it, it no longer shows here."
          action={{
            label: 'Go to Groups',
            onPress: () => navigation.goBack(),
          }}
        />
      </Screen>
    );
  }

  const myBal = me ? bal[me.id] ?? 0 : 0;
  const max = Math.max(1, ...members.map((m) => Math.abs(bal[m.id] ?? 0)));
  const ordered = [...members].sort((a, b) => (a.id === me?.id ? -1 : b.id === me?.id ? 1 : (bal[b.id] ?? 0) - (bal[a.id] ?? 0)));
  // Your own split opens straight in Add, where your account and share change with it.
  const open = (e: Entry) => {
    if (e.type === 'payment') return navigation.navigate('Pay', { gid, id: e.id });
    const mine = getBook().txns.find((t) => t.split?.gid === gid && t.split.eid === e.id);
    if (mine) navigation.navigate('Add', { id: mine.id });
    else navigation.navigate('Expense', { gid, id: e.id });
  };

  const balancesView = (
    <FlatList
      data={ready ? ordered : []}
      keyExtractor={(m) => m.id}
      ListHeaderComponent={
        <Hold show={ready}>
          {/* Your balance in the middle, the one figure this screen is about. */}
          <View style={{ paddingHorizontal: 16, paddingTop: 22, paddingBottom: 10, alignItems: 'center' }}>
            <T v="label">{myBal > 0 ? 'You get back' : myBal < 0 ? 'You owe' : 'Settled up'}</T>
            <Big value={f(Math.abs(myBal))} style={myBal > 0 ? { color: C.income } : myBal < 0 ? { color: C.expense } : undefined} />
          </View>
          <Label>Everyone</Label>
        </Hold>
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
              <T style={{ color: v === 0 ? C.fg3 : v > 0 ? C.income : C.expense }}>{r(Math.abs(v))}</T>
            </View>
            <SideBar value={v} max={max} />
          </View>
        );
      }}
      ListFooterComponent={
        ready ? (
          // One way to pay: Settle up, which also holds "Other payment". The + adds an expense.
          <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>
            <Button label="Settle up" icon="xfer" kind={transfers.length ? 'pri' : 'sec'} onPress={() => navigation.navigate('Settle', { gid })} />
          </View>
        ) : undefined
      }
      contentContainerStyle={{ paddingBottom: 100 }}
    />
  );

  // What an expense means for you: blue, what the others owe you back; red, your part of
  // what someone else paid; grey when you are not in it.
  const effect = (e: Entry) => {
    if (e.type !== 'expense') return undefined;
    if (!me) return r(e.amount);
    const mine = e.owed[me.id] ?? 0;
    if (e.paidBy === me.id) {
      const back = e.amount - mine;
      return back > 0 ? <Mine word="you get back" amount={r(back)} color={C.income} /> : <Mine word="just you" color={C.fg3} />;
    }
    return mine > 0 ? <Mine word="you owe" amount={r(mine)} color={C.expense} /> : <Mine word="not yours" color={C.fg3} />;
  };

  const expensesView = (
    <FlatList
      data={ready ? items : []}
      keyExtractor={(it) => (it.type === 'head' ? `h${it.date}` : it.e.id)}
      ListHeaderComponent={
        <Hold show={ready}>
          <Figures
            items={[
              { label: `Spent in ${monthName(month + '-01')}`, value: f(spent) },
              { label: 'Your part', value: f(myPart) },
            ]}
          />
        </Hold>
      }
      renderItem={({ item }) =>
        item.type === 'head' ? (
          // A day band, as in Activity.
          <Head
            left={dayLabel(item.date)}
            right={item.spent ? r(item.spent) : undefined}
            style={{ backgroundColor: C.s1, borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line3 }}
          />
        ) : item.e.type === 'expense' ? (
          <Row
            title={item.e.title}
            sub={`${name(item.e.paidBy)} paid ${r(item.e.amount)}${at(item.e)}`}
            value={effect(item.e)}
            onPress={() => open(item.e)}
            last={item.last}
          />
        ) : (
          <Row
            left={
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="xfer" size={16} color={C.fg2} />
              </View>
            }
            title={`${name(item.e.from)} paid ${obj(item.e.to)}`}
            sub={`${item.e.note || 'Payment'}${at(item.e)}`}
            value={r(item.e.amount)}
            onPress={() => open(item.e)}
            last={item.last}
          />
        )
      }
      ListEmptyComponent={ready ? <Empty title="No expenses yet" /> : undefined}
      contentContainerStyle={{ paddingBottom: 100 }}
    />
  );

  return (
    <Screen>
      <Nav
        back={() => navigation.goBack()}
        title={title}
        right={[
          { icon: 'uplus', a11y: 'Invite people', onPress: () => navigation.navigate('Invite', { gid }) },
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
