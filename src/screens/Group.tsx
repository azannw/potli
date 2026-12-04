import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, FlatList, Keyboard, PanResponder, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { C, F } from '../theme';
import { Big, Button, Empty, Fab, Field, Head, Icon, Label, Nav, Row, Screen, SideBar, T, Tabs, toast } from '../ui';
import { currentUid, NewEntry, registerDevice, removeEntry, saveEntry, useEntries, useGroup } from '../data';
import { balances, Entry, entryFindable, settleUp } from '../money';
import { finds, readQuery } from '../book/find';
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
      // Only a swipe to the left, or one that closes it: a swipe to the right goes back to Balances.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8 && (g.dx < 0 || open.current),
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
  // Searching the payments: null when the search bar is closed.
  const [q, setQ] = useState<string | null>(null);
  const searching = q !== null;
  // Balances and Payments sit side by side, both drawn, and the pair slides: a swipe
  // drags it with the finger and lets go on one page or the other; a tap on a tab
  // slides it there. Nothing is drawn mid-slide, so nothing jumps.
  const { width: screenW } = useWindowDimensions();
  const index = tab === 'balances' ? 0 : 1;
  const pos = useRef(new Animated.Value(0)).current;
  const pager = useRef({ index, searching, width: screenW });
  pager.current = { index, searching, width: screenW };
  useEffect(() => {
    Animated.spring(pos, { toValue: -index * screenW, useNativeDriver: true, bounciness: 0, speed: 16 }).start();
  }, [index, screenW, pos]);
  const pageSwipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => !pager.current.searching && Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderGrant: () => pos.stopAnimation(),
      onPanResponderMove: (_, g) => {
        const { index: i, width: w } = pager.current;
        // Past either end it gives a little and no more.
        const at = -i * w + g.dx;
        pos.setValue(at > 0 ? at * 0.15 : at < -w ? -w + (at + w) * 0.15 : at);
      },
      onPanResponderRelease: (_, g) => {
        const { index: i, width: w } = pager.current;
        const to = i === 0 && (g.dx < -w * 0.25 || g.vx < -0.5) ? 1 : i === 1 && (g.dx > w * 0.25 || g.vx > 0.5) ? 0 : i;
        Animated.spring(pos, { toValue: -to * w, useNativeDriver: true, bounciness: 0, speed: 16 }).start();
        if (to !== i) setTab(to === 0 ? 'balances' : 'expenses');
      },
      onPanResponderTerminate: () => {
        const { index: i, width: w } = pager.current;
        Animated.spring(pos, { toValue: -i * w, useNativeDriver: true, bounciness: 0, speed: 16 }).start();
      },
    }),
  ).current;
  // 0 closed, 1 open: the search icon grows to the left into a bar over the group's name.
  const opening = useRef(new Animated.Value(0)).current;
  const [tabsH, setTabsH] = useState(48);
  const openSearch = () => {
    setTab('expenses');
    setQ((v) => v ?? '');
    Animated.timing(opening, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  };
  const closeSearch = () => {
    Keyboard.dismiss();
    setQ('');
    Animated.timing(opening, { toValue: 0, duration: 220, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
      if (finished) setQ(null);
    });
  };
  const closer = useRef(closeSearch);
  closer.current = closeSearch;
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

  // The payments that match what is typed in the search bar, or all of them.
  const typed = q?.trim() ?? '';
  const found = useMemo(() => {
    if (!typed) return entries;
    const who = (id: string) => (id === me?.id ? 'You' : members.find((m) => m.id === id)?.name ?? '');
    const parts = readQuery(typed);
    return entries.filter((e) => finds(parts, entryFindable(e, who, me?.id)));
  }, [entries, typed, members, me]);

  // Back closes the search bar before it leaves the group.
  useEffect(() => {
    if (!searching) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closer.current();
      return true;
    });
    return () => sub.remove();
  }, [searching]);

  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    let i = 0;
    while (i < found.length) {
      const date = found[i].date;
      const day: Entry[] = [];
      while (i < found.length && found[i].date === date) day.push(found[i++]);
      out.push({ type: 'head', date, spent: day.reduce((s, e) => (e.type === 'expense' ? s + e.amount : s), 0) });
      day.forEach((e, j) => out.push({ type: 'entry', e, last: j === day.length - 1 }));
    }
    return out;
  }, [found]);
  const foundSpent = found.reduce((sum, e) => (e.type === 'expense' ? sum + e.amount : sum), 0);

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
      ListHeaderComponent={
        ready && typed && found.length ? (
          <Head left={`${found.length} ${found.length === 1 ? 'payment' : 'payments'}`} right={foundSpent ? `Spent ${f(foundSpent)}` : undefined} />
        ) : undefined
      }
      ListEmptyComponent={ready ? <Empty title={typed ? 'Nothing found' : 'No payments yet'} /> : undefined}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: 100 }}
    />
  );

  // The search bar's frame, from the search icon's own spot (left of Invite) to the
  // whole strip. The nav is 52 high, its icons 44 wide, 6 from the edge.
  const grow = (from: number, to: number) => opening.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const fade = (from: number, to: number, a = 0, b = 1) => opening.interpolate({ inputRange: [a, b], outputRange: [from, to], extrapolate: 'clamp' });

  return (
    <Screen>
      <View>
        <Nav
          back={() => (searching ? closeSearch() : navigation.goBack())}
          title={title}
          right={[
            // Search is for the Payments list only. While the bar is out, its own icon
            // stands in for this one, so there are never two.
            ...(tab === 'expenses' || searching ? [{ icon: 'search' as const, a11y: 'Search payments', onPress: openSearch, hidden: searching }] : []),
            { icon: 'uplus', a11y: 'Invite people', onPress: () => navigation.navigate('Invite', { gid }) },
          ]}
        />
        {searching ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            {/* The back arrow, the group's name and Invite fade under the page colour as the bar comes over them. */}
            <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: C.bg, opacity: fade(0, 1, 0, 0.5) }} />
            <Animated.View
              style={{
                position: 'absolute',
                top: 4,
                height: 44,
                left: grow(screenW - 94, 12),
                right: grow(50, 12),
                borderRadius: grow(22, 12),
                overflow: 'hidden',
                flexDirection: 'row',
                alignItems: 'center',
              }}>
              <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.s1, opacity: fade(0, 1, 0, 0.35) }]} />
              {/* The search icon itself: it rides the bar's left edge. */}
              <View style={{ width: 44, alignItems: 'center' }} pointerEvents="none">
                <Icon name="search" size={22} color={C.fg} stroke={1.8} />
              </View>
              <Animated.View style={{ flex: 1, opacity: fade(0, 1, 0.55, 1) }}>
                <Field
                  value={q ?? ''}
                  onChangeText={setQ}
                  placeholder="Note, amount, date or time"
                  focusDelay={60}
                  returnKeyType="search"
                  accessibilityLabel="Search payments"
                  style={{ height: 44, paddingVertical: 0, borderBottomWidth: 0 }}
                />
              </Animated.View>
              {/* The one way out of the search: it shrinks back into the icon. */}
              <Animated.View style={{ opacity: fade(0, 1, 0.55, 1) }}>
                <Pressable
                  onPress={closeSearch}
                  accessibilityRole="button"
                  accessibilityLabel="Close search"
                  style={({ pressed }) => [{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.5 }]}>
                  <Icon name="x" size={20} color={C.fg2} />
                </Pressable>
              </Animated.View>
            </Animated.View>
          </View>
        ) : null}
      </View>
      {/* The tabs fold away while searching: the search covers Payments only. */}
      <Animated.View
        onLayout={(e) => {
          if (!searching) setTabsH(e.nativeEvent.layout.height);
        }}
        style={searching ? { height: grow(tabsH, 0), opacity: fade(1, 0, 0, 0.5), overflow: 'hidden' } : undefined}>
        <Tabs
          tabs={[
            { key: 'balances', label: 'Balances' },
            { key: 'expenses', label: 'Payments' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </Animated.View>
      <View style={{ flex: 1, overflow: 'hidden' }} {...pageSwipe.panHandlers}>
        <Animated.View style={{ flex: 1, width: screenW * 2, flexDirection: 'row', transform: [{ translateX: pos }] }}>
          <View style={{ width: screenW }} importantForAccessibility={index === 0 ? 'auto' : 'no-hide-descendants'}>
            {balancesView}
          </View>
          <View style={{ width: screenW }} importantForAccessibility={index === 1 ? 'auto' : 'no-hide-descendants'}>
            {expensesView}
          </View>
        </Animated.View>
      </View>
      <Fab onPress={() => navigation.navigate('Expense', { gid })} a11y="Add a group expense" bottom={16} />
    </Screen>
  );
}
