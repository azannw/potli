import React, { useMemo, useRef, useState } from 'react';
import { FlatList, PanResponder, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { C } from '../../theme';
import { Empty, Fab, Figures, Head, Icon, Nav, Potli, Screen, T, Tap } from '../../ui';
import { didLoadFail, setSettings, useBook, useToday } from '../../book/store';
import type { Txn } from '../../book/model';
import { byDay, dayHead, inRange, periodAt, shiftPeriod, monthFigures, counts, statAmount, parts, namedPeriod, monthDiff } from '../../book/calc';
import { CalendarGrid, compact, MonthSheet, MonthTitle, TxnRow, useFmt } from '../../parts';
import type { Stack, TabKey } from '../../nav';

/** A small line under the month's figures: what came in from before, or was paid from savings. */
function FigLine({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 10 }} accessible accessibilityLabel={`${label} ${value}`}>
      {icon}
      <T v="label" style={{ flex: 1, color: C.fg2 }} lines={1}>
        {label}
      </T>
      <T v="label" style={{ color: C.fg2 }} lines={1}>
        {value}
      </T>
    </View>
  );
}

type Item = { type: 'head'; date: string; out: number; in: number } | { type: 'txn'; t: Txn; last: boolean };

export default function Activity({
  navigation,
  goTab,
}: {
  navigation: NativeStackNavigationProp<Stack, 'Main'>;
  goTab: (k: TabKey) => void;
}) {
  const book = useBook();
  const { f, signed, hide } = useFmt();
  const carry = !!book.settings.carry;
  const startDay = book.settings.monthStart;
  const now = useToday();
  // Months back from the current one, so the screen moves on by itself at a new month.
  const [offset, setOffset] = useState(0);
  const [view, setView] = useState<'list' | 'cal'>('list');
  const [picked, setPicked] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const p = useMemo(() => shiftPeriod(periodAt(now, startDay), offset, startDay), [now, startDay, offset]);
  // The chosen calendar day: today in the current month, else the last day, unless one was tapped.
  const day = picked && picked >= p.start && picked <= p.end ? picked : now >= p.start && now <= p.end ? now : p.end;
  const setDay = setPicked;

  const inP = useMemo(() => book.txns.filter((t) => inRange(t, p.start, p.end)), [book.txns, p]);
  // Carry-over reads every entry before the month, so it takes the whole list.
  const tot = useMemo(() => monthFigures(carry ? book.txns : inP, p.start, p.end, carry), [carry, book.txns, inP, p]);
  const before = useMemo(() => shiftPeriod(p, -1, startDay).label, [p, startDay]);

  // Calendar: exactly the days of this period (25 Nov - 24 Dec when the month starts on the 25th).
  const calMonth = useMemo(() => ({ first: p.start, last: p.end }), [p]);
  const marks = useMemo(() => {
    if (view !== 'cal') return {};
    const out: Record<string, { out?: string; in?: string }> = {};
    const sums: Record<string, { o: number; i: number }> = {};
    for (const t of book.txns) {
      if (t.date < calMonth.first || t.date > calMonth.last || !counts(t)) continue;
      const s = (sums[t.date] ??= { o: 0, i: 0 });
      if (t.kind === 'expense') s.o += statAmount(t);
      else if (t.kind === 'income') s.i += statAmount(t);
    }
    for (const [d, s] of Object.entries(sums)) {
      out[d] = { out: s.o && !hide ? `\u2212${compact(s.o)}` : undefined, in: s.i && !hide ? `+${compact(s.i)}` : undefined };
    }
    return out;
  }, [book.txns, calMonth, view, hide]);

  const items: Item[] = useMemo(() => {
    const source = view === 'cal' ? book.txns.filter((t) => t.date === day) : inP;
    const list: Item[] = [];
    for (const d of byDay(source)) {
      list.push({ type: 'head', date: d.date, out: d.out, in: d.in });
      d.items.forEach((t, i) => list.push({ type: 'txn', t, last: i === d.items.length - 1 }));
    }
    return list;
  }, [view, book.txns, day, inP]);

  const shift = (n: number) => {
    setOffset((o) => o + n);
    setPicked(null);
  };

  // Swipe left or right for the next or previous month.
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 28 && Math.abs(g.dx) > Math.abs(g.dy) * 2.2,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -70) shiftRef.current(1);
        else if (g.dx > 70) shiftRef.current(-1);
      },
    }),
  ).current;
  const shiftRef = useRef(shift);
  shiftRef.current = shift;

  const empty = book.txns.length === 0;
  const checks = useMemo(() => (book.captures ?? []).filter((s) => s.state === 'check').length, [book.captures]);

  const header = (
    <View>
      <Figures
        items={[
          { label: 'Income', value: f(tot.income) },
          { label: 'Expenses', value: f(tot.expense) },
          { label: carry ? 'Left' : 'Net', value: f(tot.left) },
        ]}
        style={(carry && tot.carried !== 0) || tot.savings ? { paddingBottom: 8 } : undefined}
      />
      {carry && tot.carried !== 0 ? (
        <FigLine icon={<Icon name="carry" size={15} color={C.fg3} />} label={`From ${before}`} value={signed(tot.carried)} />
      ) : null}
      {tot.savings ? <FigLine icon={<Potli size={14} color={C.fg3} />} label="From savings" value={signed(-tot.savings)} /> : null}
      {checks > 0 ? (
        // Notifications that look like money but need a look.
        <Tap
          onPress={() => navigation.navigate('Check')}
          a11y={`${checks} to check`}
          scale={0.98}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            marginHorizontal: 16,
            marginBottom: 12,
            paddingHorizontal: 14,
            height: 44,
            borderRadius: 14,
            backgroundColor: C.s1,
          }}
          pressed={{ backgroundColor: C.s2 }}>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.fg }} />
          <T style={{ flex: 1 }} lines={1}>
            {checks} to check
          </T>
          <Icon name="chevR" size={18} color={C.fg3} />
        </Tap>
      ) : null}
      {view === 'cal' ? (
        <View style={{ borderTopWidth: 0.5, borderTopColor: C.line, paddingTop: 4 }}>
          <CalendarGrid month={p.start} from={p.start} to={p.end} selected={day} onPick={setDay} marks={marks} />
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen>
      <Nav
        root
        titleNode={<MonthTitle label={p.label} year={p.year} range={p.range} onPress={() => setPicker(true)} />}
        right={[
          { icon: 'search', a11y: 'Search', onPress: () => navigation.navigate('Search') },
          { icon: hide ? 'eyeOff' : 'eye', a11y: hide ? 'Show amounts' : 'Hide amounts', onPress: () => setSettings({ hide: !hide }) },
          {
            icon: view === 'list' ? 'cal' : 'list',
            a11y: view === 'list' ? 'Calendar' : 'List',
            onPress: () => {
              setView(view === 'list' ? 'cal' : 'list');
              setPicked(null);
            },
          },
        ]}
      />
      <View style={{ flex: 1 }} {...swipe.panHandlers}>
        <FlatList
          data={items}
          keyExtractor={(it) => (it.type === 'head' ? `h${it.date}` : it.t.id)}
          ListHeaderComponent={header}
          renderItem={({ item }) =>
            item.type === 'head' ? (
              <Head
                left={dayHead(item.date, now)}
                // What went out and what came in that day, each with its sign.
                right={
                  hide
                    ? undefined
                    : [item.out ? `\u2212${f(item.out)}` : '', item.in ? `+${f(item.in)}` : ''].filter(Boolean).join('   ') || undefined
                }
              />
            ) : (
              <TxnRow t={item.t} last={item.last} onPress={() => navigation.navigate('Add', { id: item.t.id })} />
            )
          }
          ListEmptyComponent={
            didLoadFail() ? (
              <Empty title="Your saved entries could not be opened" sub="Nothing was changed. Close the app fully and open it again." />
            ) : empty ? (
              <Empty
                title="No entries yet"
                sub="Set your account balances first so the totals match."
                action={{ label: 'Set account balances', onPress: () => goTab('accounts') }}
              />
            ) : view === 'cal' ? (
              <Empty title="Nothing on this day" />
            ) : (
              <Empty title={`Nothing in ${p.label}`} />
            )
          }
          contentContainerStyle={{ paddingBottom: 96 }}
          initialNumToRender={20}
          windowSize={9}
        />
      </View>
      <Fab
        onPress={() => navigation.navigate('Add', view === 'cal' && day !== now ? { date: day } : undefined)}
        a11y="Add an entry"
      />
      <MonthSheet
        open={picker}
        value={startDay > 15 ? p.end : p.start}
        onClose={() => setPicker(false)}
        onPick={(d) => {
          const [y, m] = parts(d);
          const cur = periodAt(now, startDay);
          const next = d === now ? cur : namedPeriod(y, m, startDay);
          setOffset(monthDiff(cur.start, next.start));
          setPicked(null);
          setPicker(false);
        }}
      />
    </Screen>
  );
}
