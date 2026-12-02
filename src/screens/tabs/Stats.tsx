import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { F } from '../../theme';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { C } from '../../theme';
import { Choices, Donut, Empty, Fab, Head, Icon, Row, Screen, Sheet, T, Tabs, Tap, Track } from '../../ui';
import { useBook, useToday } from '../../book/store';
import { budgetView, byCategory, monthDiff, namedPeriod, parts, periodAt, shiftPeriod, totals } from '../../book/calc';
import { MonthBar, MonthSheet, useFmt, useNames } from '../../parts';
import type { Stack } from '../../nav';

export default function Stats({ navigation }: { navigation: NativeStackNavigationProp<Stack, 'Main'> }) {
  const book = useBook();
  const names = useNames();
  const { f, hide } = useFmt();
  const startDay = book.settings.monthStart;
  const now = useToday();
  const [offset, setOffset] = useState(0);
  const [yearPick, setYearPick] = useState<number | null>(null);
  const [range, setRange] = useState<'month' | 'year'>('month');
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [picker, setPicker] = useState(false);
  const [rangeSheet, setRangeSheet] = useState(false);

  const p = useMemo(() => shiftPeriod(periodAt(now, startDay), offset, startDay), [now, startDay, offset]);
  const year = yearPick ?? +now.slice(0, 4);
  const span =
    range === 'month'
      ? { start: p.start, end: p.end, prev: shiftPeriod(p, -1, startDay) }
      : null;
  const start = span ? span.start : `${year}-01-01`;
  const end = span ? span.end : `${year}-12-31`;
  const prevStart = span ? span.prev.start : `${year - 1}-01-01`;
  const prevEnd = span ? span.prev.end : `${year - 1}-12-31`;
  const prevName = span ? span.prev.label.slice(0, 3) : String(year - 1);

  const rows = useMemo(() => byCategory(book.txns, kind, start, end), [book.txns, kind, start, end]);
  // Five greys far enough apart to tell; everything after the fifth shares the darkest.
  const SHADES = ['#ececee', '#aeb1b7', '#7f838b', '#5c5f66', '#43464c', '#33353a'];
  const shade = (i: number) => SHADES[Math.min(i, SHADES.length - 1)];
  const slices = rows.length > 6 ? [...rows.slice(0, 5).map((r) => r.amount), rows.slice(5).reduce((s, r) => s + r.amount, 0)] : rows.map((r) => r.amount);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  // Tenths of a percent that add up to exactly 100.0.
  const pcts = useMemo(() => {
    if (!total) return rows.map(() => 0);
    const raw = rows.map((r) => (r.amount / total) * 1000);
    const out = raw.map(Math.floor);
    let left = 1000 - out.reduce((a, b) => a + b, 0);
    raw
      .map((v, i) => ({ i, rest: v - Math.floor(v) }))
      .sort((a, b) => b.rest - a.rest)
      .forEach(({ i }) => {
        if (left > 0) {
          out[i] += 1;
          left -= 1;
        }
      });
    return out;
  }, [rows, total]);
  const prev = useMemo(() => totals(book.txns, prevStart, prevEnd)[kind], [book.txns, prevStart, prevEnd, kind]);
  const diff = total - prev;
  const compare =
    hide || prev === 0 || total === 0
      ? ''
      : diff === 0
        ? `Same as ${prevName}`
        : `${f(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${prevName}`;

  const budget = useMemo(() => (range === 'month' && kind === 'expense' ? budgetView(book.budget, book.txns, p, now) : null), [book, range, kind, p, now]);

  const thisYear = +now.slice(0, 4);
  const step = (n: number) => {
    if (range === 'month') setOffset((o) => o + n);
    else setYearPick(year + n === thisYear ? null : year + n);
  };

  return (
    <Screen>
      <MonthBar
        label={range === 'month' ? p.label : String(year)}
        year={range === 'month' ? p.year : undefined}
        range={range === 'month' ? p.range : undefined}
        unit={range}
        side={68}
        onPrev={() => step(-1)}
        onNext={() => step(1)}
        onPick={() => setPicker(true)}
        right={
          <Tap
            onPress={() => setRangeSheet(true)}
            a11y={`Showing a ${range}. Change`}
            scale={0.95}
            style={{ height: 44, paddingHorizontal: 10, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 2 }}
            pressed={{ backgroundColor: C.s1 }}>
            <T style={{ color: C.fg2, fontSize: 15 }}>{range === 'month' ? 'Month' : 'Year'}</T>
            <Icon name="down" size={14} color={C.fg3} />
          </Tap>
        }
      />
      <Tabs
        tabs={[
          { key: 'expense', label: 'Expenses' },
          { key: 'income', label: 'Income' },
        ]}
        value={kind}
        onChange={setKind}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
        {rows.length === 0 ? (
          <Empty title={kind === 'expense' ? 'Nothing spent in this period' : 'No income in this period'} />
        ) : (
          <>
            <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 18, paddingBottom: 8 }}>
              <Donut values={slices} colors={SHADES} size={184} width={12} />
              <View style={{ position: 'absolute', alignItems: 'center', width: 140 }} pointerEvents="none">
                <T v="label">{kind === 'expense' ? 'Spent' : 'Earned'}</T>
                <T v="fig" style={{ fontSize: f(total).length > 10 ? 18 : 22, lineHeight: 28, letterSpacing: -0.6 }} lines={1}>
                  {f(total)}
                </T>
                {compare ? (
                  <Text style={{ fontFamily: F.regular, fontSize: 12, lineHeight: 15, color: C.fg2, textAlign: 'center' }} numberOfLines={3} maxFontSizeMultiplier={1.1}>
                    {compare}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={{ marginTop: 8 }}>
              {rows.map((r, i) => {
                const pct = pcts[i] / 10;
                return (
                  <Row
                    key={r.cat}
                    left={<View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: shade(i) }} />}
                    title={names.cat(r.cat)}
                    value={
                      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
                        <T v="sub" style={{ minWidth: 44, textAlign: 'right' }}>
                          {pct === 0 ? '<0.1' : pct.toFixed(1)}%
                        </T>
                        <T style={{ minWidth: 70, textAlign: 'right' }}>{f(r.amount)}</T>
                      </View>
                    }
                    style={{ minHeight: 50 }}
                    last={i === rows.length - 1}
                    onPress={() =>
                      navigation.navigate('Cat', {
                        cat: r.cat,
                        kind,
                        // From the year view: that year's latest month.
                        start:
                          range === 'month'
                            ? p.start
                            : year === +now.slice(0, 4)
                              ? periodAt(now, startDay).start
                              : namedPeriod(year, 12, startDay).start,
                      })
                    }
                  />
                );
              })}
            </View>
          </>
        )}
        {range === 'month' && kind === 'expense' ? (
          budget ? (
            <View style={{ marginTop: 10 }}>
              <Head left="Budget" right={budget.over > 0 ? `${f(budget.over)} over` : `${f(budget.left)} left`} />
              <Pressable onPress={() => navigation.navigate('Budget')} style={({ pressed }) => [{ paddingHorizontal: 16, paddingVertical: 14 }, pressed && { backgroundColor: C.s1 }]}>
                <Track pct={budget.spent / budget.limit} over={budget.over > 0} height={5} />
                <T v="sub" style={{ marginTop: 8 }}>
                  {budget.left > 0 && budget.daysLeft > 0
                    ? `${f(budget.perDay)} a day for ${budget.daysLeft} ${budget.daysLeft === 1 ? 'day' : 'days'}`
                    : `${f(budget.spent)} of ${f(budget.limit)} spent`}
                </T>
              </Pressable>
            </View>
          ) : (
            <Row title="Set a budget" muted chevron onPress={() => navigation.navigate('Budget')} style={{ marginTop: 10 }} last />
          )
        ) : null}
      </ScrollView>
      <Fab onPress={() => navigation.navigate('Add', { kind })} a11y="Add an entry" />
      <MonthSheet
        open={picker}
        value={range === 'year' ? `${year}-06-15` : startDay > 15 ? p.end : p.start}
        onClose={() => setPicker(false)}
        onPick={(d) => {
          const [y, m] = parts(d);
          if (range === 'year') setYearPick(d === now ? null : y);
          else {
            const cur = periodAt(now, startDay);
            setOffset(d === now ? 0 : monthDiff(cur.start, namedPeriod(y, m, startDay).start));
          }
          setPicker(false);
        }}
      />
      <Sheet open={rangeSheet} onClose={() => setRangeSheet(false)} title="Show">
        <Choices
          items={[
            { key: 'month', label: 'Month' },
            { key: 'year', label: 'Year' },
          ]}
          value={range}
          onPick={(k) => {
            setRange(k as 'month' | 'year');
            setRangeSheet(false);
          }}
        />
      </Sheet>
    </Screen>
  );
}
