import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { C, F } from '../../theme';
import { Choices, Donut, Empty, Fab, Head, Icon, Row, Screen, Sheet, T, Tabs, Track } from '../../ui';
import { useBook, useToday } from '../../book/store';
import { addDays, budgetView, byCategory, MON, monthDiff, namedPeriod, parts, periodAt, shiftPeriod, totals, weekday } from '../../book/calc';
import { MonthSheet, PeriodBar, PeriodPicker, PillButton, useFmt, useNames } from '../../parts';
import type { Stack } from '../../nav';

type Range = 'week' | 'month' | 'year' | 'period';
const RANGES: Array<{ key: Range; label: string; sub?: string }> = [
  { key: 'week', label: 'Weekly' },
  { key: 'month', label: 'Monthly' },
  { key: 'year', label: 'Annually' },
  { key: 'period', label: 'Period', sub: 'Your own first and last day' },
];

// A colour for each slice, warm to cool, as Money Manager does; past the ninth they share grey.
const PALETTE = ['#f87171', '#fb923c', '#fbbf24', '#a3e635', '#34d399', '#22d3ee', '#60a5fa', '#a78bfa', '#f472b6'];
const REST = '#6b7280';
const colorOf = (i: number) => PALETTE[i] ?? REST;

const monday = (d: string) => addDays(d, -((weekday(d) + 6) % 7));
const dayMon = (d: string) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}`;

export default function Stats({ navigation }: { navigation: NativeStackNavigationProp<Stack, 'Main'> }) {
  const book = useBook();
  const names = useNames();
  const { f, r: rm, hide } = useFmt();
  const startDay = book.settings.monthStart;
  const now = useToday();
  const [range, setRange] = useState<Range>('month');
  const [offset, setOffset] = useState(0);
  const [weekOff, setWeekOff] = useState(0);
  const [yearPick, setYearPick] = useState<number | null>(null);
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [picker, setPicker] = useState(false);
  const [sheet, setSheet] = useState<null | 'ranges' | 'own'>(null);
  // Period: your own first and last day.
  const [own, setOwn] = useState<{ start: string; end: string } | null>(null);

  const p = useMemo(() => shiftPeriod(periodAt(now, startDay), offset, startDay), [now, startDay, offset]);
  const year = yearPick ?? +now.slice(0, 4);
  const wk = addDays(monday(now), 7 * weekOff);

  // The span shown, and the one before it, for "more or less than".
  const span = useMemo(() => {
    if (range === 'period' && own) {
      const days = Math.round((Date.parse(own.end) - Date.parse(own.start)) / 86400000) + 1;
      const prevEnd = addDays(own.start, -1);
      return { start: own.start, end: own.end, prevStart: addDays(prevEnd, 1 - days), prevEnd, prevName: days === 1 ? 'the day before' : `the ${days} days before` };
    }
    if (range === 'week') return { start: wk, end: addDays(wk, 6), prevStart: addDays(wk, -7), prevEnd: addDays(wk, -1), prevName: 'the week before' };
    if (range === 'year') return { start: `${year}-01-01`, end: `${year}-12-31`, prevStart: `${year - 1}-01-01`, prevEnd: `${year - 1}-12-31`, prevName: String(year - 1) };
    const prev = shiftPeriod(p, -1, startDay);
    return { start: p.start, end: p.end, prevStart: prev.start, prevEnd: prev.end, prevName: prev.label.slice(0, 3) };
  }, [range, own, wk, year, p, startDay]);

  const both = useMemo(() => totals(book.txns, span.start, span.end), [book.txns, span]);
  const rows = useMemo(() => byCategory(book.txns, kind, span.start, span.end), [book.txns, kind, span]);
  const slices = rows.length > PALETTE.length + 1 ? [...rows.slice(0, PALETTE.length).map((r) => r.amount), rows.slice(PALETTE.length).reduce((s, r) => s + r.amount, 0)] : rows.map((r) => r.amount);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  // Whole percents that add up to exactly 100 (87 and 14 once made 101).
  const pcts = useMemo(() => {
    if (!total) return rows.map(() => 0);
    const raw = rows.map((r) => (r.amount / total) * 100);
    const out = raw.map(Math.floor);
    let left = 100 - out.reduce((a, b) => a + b, 0);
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
  const prev = useMemo(() => totals(book.txns, span.prevStart, span.prevEnd)[kind], [book.txns, span, kind]);
  const diff = total - prev;
  const compare =
    hide || prev === 0 || total === 0 ? '' : diff === 0 ? `Same as ${span.prevName}` : `${f(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${span.prevName}`;

  const budget = useMemo(() => (range === 'month' && kind === 'expense' ? budgetView(book.budget, book.txns, p, now) : null), [book, range, kind, p, now]);

  const thisYear = +now.slice(0, 4);
  const step = (n: number) => {
    if (range === 'week') setWeekOff((o) => o + n);
    else if (range === 'month') setOffset((o) => o + n);
    else setYearPick(year + n === thisYear ? null : year + n);
  };
  const tint = kind === 'income' ? C.income : C.expense;
  const unit = range === 'week' ? 'week' : range === 'year' ? 'year' : 'month';
  // "1 Dec – 7 Dec", with the year only when it is not this one.
  const days = (a: string, b: string) => {
    const yr = (d: string) => (d.slice(0, 4) === now.slice(0, 4) ? '' : ` ${d.slice(0, 4)}`);
    if (a === b) return `${dayMon(a)}${yr(a)}`;
    return a.slice(0, 4) === b.slice(0, 4) ? `${dayMon(a)} – ${dayMon(b)}${yr(b)}` : `${dayMon(a)} ${a.slice(0, 4)} – ${dayMon(b)} ${b.slice(0, 4)}`;
  };
  const label =
    range === 'month' ? `${p.label.slice(0, 3)} ${p.year}` : range === 'year' ? String(year) : days(span.start, span.end);
  const rangeName = RANGES.find((r) => r.key === range)?.label ?? '';

  return (
    <Screen>
      <PeriodBar
        label={label}
        sub={range === 'month' && p.range ? p.range : undefined}
        unit={unit}
        onPrev={range === 'period' ? undefined : () => step(-1)}
        onNext={range === 'period' ? undefined : () => step(1)}
        onPick={() => (range === 'period' ? setSheet('own') : setPicker(true))}
        lead={range === 'period' ? <Icon name="cal" size={17} color={C.fg2} /> : undefined}
        right={<PillButton label={rangeName} a11y={`Showing ${rangeName}. Change`} onPress={() => setSheet('ranges')} />}
      />
      {/* Both totals in the tabs, as Money Manager shows them; the chosen one takes its colour. */}
      <Tabs
        tabs={[
          { key: 'income', label: `Income  ${f(both.income)}` },
          { key: 'expense', label: `Expenses  ${f(both.expense)}` },
        ]}
        value={kind}
        onChange={setKind}
        tint={tint}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
        {rows.length === 0 ? (
          <Empty title={kind === 'expense' ? 'Nothing spent in this period' : 'No income in this period'} />
        ) : (
          <>
            <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 22, paddingBottom: 14 }}>
              <Donut values={slices} colors={slices.map((_, i) => colorOf(i))} size={196} width={26} />
              <View style={{ position: 'absolute', alignItems: 'center', width: 124 }} pointerEvents="none">
                <T v="label">{kind === 'expense' ? 'Spent' : 'Earned'}</T>
                <T v="fig" style={{ fontSize: f(total).length > 10 ? 17 : 21, lineHeight: 27, letterSpacing: -0.6, color: tint }} lines={1}>
                  {f(total)}
                </T>
                {compare ? (
                  <Text style={{ fontFamily: F.regular, fontSize: 11.5, lineHeight: 14, color: C.fg2, textAlign: 'center' }} numberOfLines={3} maxFontSizeMultiplier={1.1}>
                    {compare}
                  </Text>
                ) : null}
              </View>
            </View>
            <View style={{ borderTopWidth: 0.5, borderTopColor: C.line }}>
              {rows.map((r, i) => {
                const pct = pcts[i];
                return (
                  <Row
                    key={r.cat}
                    left={
                      // The slice's colour, with its share in it.
                      <View style={{ minWidth: 50, height: 26, paddingHorizontal: 6, borderRadius: 6, backgroundColor: colorOf(Math.min(i, PALETTE.length)), alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontFamily: F.semibold, fontSize: 12.5, color: C.on, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.15}>
                          {pct === 0 ? '<1' : pct}%
                        </Text>
                      </View>
                    }
                    title={names.cat(r.cat)}
                    value={rm(r.amount)}
                    style={{ minHeight: 54 }}
                    last={i === rows.length - 1}
                    onPress={() =>
                      navigation.navigate('Cat', {
                        cat: r.cat,
                        kind,
                        // From the week or the year view: the month it falls in (the latest one, for a past year).
                        start:
                          range === 'month'
                            ? p.start
                            : range === 'week'
                              ? periodAt(span.start, startDay).start
                              : range === 'period'
                                ? periodAt(span.end, startDay).start
                                : year === thisYear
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
        value={range === 'year' ? `${year}-06-15` : range === 'week' ? span.start : startDay > 15 ? p.end : p.start}
        onClose={() => setPicker(false)}
        onPick={(d) => {
          const [y, m] = parts(d);
          if (range === 'year') setYearPick(d === now ? null : y);
          else if (range === 'week') setWeekOff(d === now ? 0 : Math.round((Date.parse(monday(d)) - Date.parse(monday(now))) / (7 * 86400000)));
          else {
            const cur = periodAt(now, startDay);
            setOffset(d === now ? 0 : monthDiff(cur.start, namedPeriod(y, m, startDay).start));
          }
          setPicker(false);
        }}
      />
      {/* One sheet: the choice of range, and Period's days in the same place, so no second sheet slides in. */}
      <Sheet open={sheet !== null} onClose={() => setSheet(null)} title={sheet === 'own' ? 'Pick the dates' : 'Show'}>
        {sheet === 'own' ? (
          <PeriodPicker
            start={own?.start ?? periodAt(now, startDay).start}
            end={own?.end ?? now}
            onPick={(a, b) => {
              setOwn({ start: a, end: b });
              setRange('period');
              setSheet(null);
            }}
          />
        ) : (
          <Choices
            items={RANGES}
            value={range}
            onPick={(k) => {
              if (k === 'period') setSheet('own');
              else {
                setRange(k);
                setSheet(null);
              }
            }}
          />
        )}
      </Sheet>
    </Screen>
  );
}
