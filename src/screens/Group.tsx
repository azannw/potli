import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, FlatList, PanResponder, Pressable, useWindowDimensions, View } from 'react-native';
import { C, F } from '../theme';
import { Big, Button, Empty, Fab, Icon, Label, Nav, Row, Screen, SideBar, T, Tabs, toast } from '../ui';
import { currentUid, NewEntry, registerDevice, removeEntry, saveEntry, useEntries, useGroup } from '../data';
import { balances, Entry, settleUp } from '../money';
import { DAYS, shortDate, weekday } from '../book/calc';
import { useFmt } from '../parts';
import { deleteTxn, getBook, rememberGroup, restoreTxn, updateTxn } from '../book/store';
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

/** A round badge on every row, so expenses and payments start at one edge. */
function Badge({ icon }: { icon: 'split' | 'xfer' }) {
  return (
    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={17} color={C.fg2} />
    </View>
  );
}

const ACTION = 88;

/**
 * A row that slides left: a short swipe shows a red Delete, a long one deletes at once.
 * A vertical drag still scrolls the list, and a tap still opens the row.
 */
function SwipeDelete({ children, onDelete }: { children: React.ReactNode; onDelete: () => void }) {
  const { width } = useWindowDimensions();
  const x = useRef(new Animated.Value(0)).current;
  const open = useRef(false);
  const del = useRef(onDelete);
  del.current = onDelete;
  const go = (to: number) => Animated.spring(x, { toValue: to, useNativeDriver: true, bounciness: 0, speed: 20 }).start();
  const gone = () => Animated.timing(x, { toValue: -width, duration: 180, useNativeDriver: true }).start(() => del.current());
  const pr = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
      onPanResponderMove: (_, g) => x.setValue(Math.min(0, (open.current ? -ACTION : 0) + g.dx)),
      onPanResponderRelease: (_, g) => {
        const at = (open.current ? -ACTION : 0) + g.dx;
        if (at < -width * 0.55 || (g.vx < -1.4 && at < -ACTION)) return gone();
        open.current = at < -ACTION / 2;
        go(open.current ? -ACTION : 0);
      },
      onPanResponderTerminate: () => go(open.current ? -ACTION : 0),
    }),
  ).current;
  return (
    <View>
      <View style={{ position: 'absolute', top: 0, bottom: 0, right: 0, left: 0, backgroundColor: C.expense, alignItems: 'flex-end', justifyContent: 'center' }}>
        <Pressable onPress={gone} accessibilityRole="button" accessibilityLabel="Delete" style={{ width: ACTION, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' }}>
          <Icon name="trash" size={20} color={C.on} />
        </Pressable>
      </View>
      <Animated.View {...pr.panHandlers} style={{ backgroundColor: C.bg, transform: [{ translateX: x }] }}>
        {children}
      </Animated.View>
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
  const open = (e: Entry) => navigation.navigate('Entry', { gid, id: e.id });

  // Swiped away: gone for everyone in the group, with your own linked entry (as Edit's
  // delete does). Undo puts both back.
  const remove = (e: Entry) => {
    const mine = getBook().txns.find((t) => (t.split?.gid === gid && t.split.eid === e.id) || (t.pay?.gid === gid && t.pay.eid === e.id));
    removeEntry(gid, e.id);
    const lost = mine ? deleteTxn(mine.id) : null;
    toast(`${e.type === 'expense' ? e.title : 'Payment'} deleted`, {
      label: 'Undo',
      onPress: () => {
        const { id: _id, createdAt: _at, ...rest } = e;
        const eid = saveEntry(gid, rest as NewEntry);
        if (!lost) return;
        restoreTxn(lost);
        updateTxn({
          ...lost,
          ...(lost.split ? { split: { ...lost.split, eid } } : {}),
          ...(lost.pay ? { pay: { ...lost.pay, eid } } : {}),
        });
      },
    });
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

  // What an expense means for you, as one signed number: + blue, what the others owe
  // you back; - red, your part of what someone else paid. Nothing when it is not yours.
  const effect = (e: Entry) => {
    if (e.type !== 'expense' || !me) return undefined;
    const mine = e.owed[me.id] ?? 0;
    if (e.paidBy === me.id) {
      const back = e.amount - mine;
      return back > 0 ? <T style={{ color: C.income }}>+ {f(back)}</T> : undefined;
    }
    return mine > 0 ? <T style={{ color: C.expense }}>− {f(mine)}</T> : undefined;
  };

  const expensesView = (
    <FlatList
      data={ready ? items : []}
      keyExtractor={(it) => (it.type === 'head' ? `h${it.date}` : it.e.id)}
      renderItem={({ item }) =>
        item.type === 'head' ? (
          // A small date over each day, "WED, 3 DEC": no band, no lines.
          <T style={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 4, fontSize: 12, letterSpacing: 0.6, color: C.fg3, fontFamily: F.medium }}>
            {`${DAYS[weekday(item.date)]}, ${shortDate(item.date)}`.toUpperCase()}
          </T>
        ) : item.e.type === 'expense' ? (
          <SwipeDelete onDelete={() => remove(item.e)}>
            <Row left={<Badge icon="split" />} title={item.e.title} sub={`${name(item.e.paidBy)} paid ${f(item.e.amount)}`} value={effect(item.e)} onPress={() => open(item.e)} last />
          </SwipeDelete>
        ) : (
          <SwipeDelete onDelete={() => remove(item.e)}>
            <Row
              left={<Badge icon="xfer" />}
              title={`${name(item.e.from)} paid ${obj(item.e.to)}`}
              sub={item.e.note && item.e.note !== 'Payment' ? item.e.note : undefined}
              value={<T>{f(item.e.amount)}</T>}
              onPress={() => open(item.e)}
              last
            />
          </SwipeDelete>
        )
      }
      ListEmptyComponent={ready ? <Empty title="No payments yet" /> : undefined}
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
          { key: 'expenses', label: 'Payments' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <View style={{ flex: 1 }}>{tab === 'balances' ? balancesView : expensesView}</View>
      <Fab onPress={() => navigation.navigate('Expense', { gid })} a11y="Add a group expense" bottom={16} />
    </Screen>
  );
}
