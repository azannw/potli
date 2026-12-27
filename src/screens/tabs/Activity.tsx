import React, { useMemo, useRef, useState } from 'react';
import { Alert, Animated, FlatList, PanResponder, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { C, F } from '../../theme';
import { Choices, Empty, Fab, FabSide, Figures, IconBtn, Screen, Sheet, T } from '../../ui';
import { didLoadFail, dismissCapture, useBook, useToday } from '../../book/store';
import { sourceName, WHY_LABEL, type Seen } from '../../book/capture';
import { plain, rsx } from '../../money';
import type { Txn } from '../../book/model';
import { addDays, byDay, counts, DAYS, inRange, iso, MONTHS, monthDiff, monthFigures, namedPeriod, parts, periodAt, shiftPeriod, statAmount, weekday } from '../../book/calc';
import { CalendarGrid, cellAmount, MonthSheet, PeriodBar, PillButton, TxnRow, UpdateBanner, useFigureHide, useFmt, type DayMark } from '../../parts';
import type { Stack, TabKey } from '../../nav';

type View3 = 'daily' | 'cal' | 'monthly';

/** The day a bank alert belongs to: its own date when the message gave one, else the day it came. */
function dayOf(s: Seen): string {
  if (s.date) return s.date;
  const d = new Date(s.at);
  return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** Money in and money out between two days, as the totals count them. */
function sums(txns: Txn[], start: string, end: string) {
  let inn = 0;
  let out = 0;
  for (const t of txns) {
    if (t.date < start || t.date > end || !counts(t)) continue;
    if (t.kind === 'income') inn += statAmount(t);
    else if (t.kind === 'expense') out += statAmount(t);
  }
  return { in: inn, out };
}

const dm = (s: string) => `${s.slice(8, 10)}.${s.slice(5, 7)}`;

/**
 * A day's header, as Money Manager draws it: the date big, the weekday in a
 * chip (Saturday blue, Sunday red), the month and year small, then what came in
 * (blue) and what went out (red) in two columns that line up down the list.
 */
/** A day's strip. Tapping it adds an entry on that day, as in Money Manager. */
export function DayHead({ date, inn, out, first, onPress }: { date: string; inn: number; out: number; first: boolean; onPress: () => void }) {
  const { f, r } = useFmt();
  const wd = weekday(date);
  const chip = wd === 0 ? C.expense : wd === 6 ? C.income : C.line2;
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: C.s2 }}
      accessibilityRole="button"
      accessibilityHint="Adds an entry on this day"
      style={({ pressed }) => [day.head, !first && day.headTop, pressed && { opacity: 0.7 }]}
      accessibilityLabel={`${+date.slice(8)} ${MONTHS[+date.slice(5, 7) - 1]}, in ${f(inn)}, out ${f(out)}`}>
      <Text style={day.num} maxFontSizeMultiplier={1.2}>
        {date.slice(8, 10)}
      </Text>
      <View style={[day.chip, { backgroundColor: chip }]}>
        <Text style={[day.chipText, { color: wd === 0 || wd === 6 ? C.on : C.fg2 }]} maxFontSizeMultiplier={1.2}>
          {DAYS[wd]}
        </Text>
      </View>
      <Text style={day.my} maxFontSizeMultiplier={1.2}>
        {`${date.slice(5, 7)}.${date.slice(0, 4)}`}
      </Text>
      <View style={{ flex: 1 }} />
      <Text style={[day.fig, { color: C.income }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
        {r(inn)}
      </Text>
      <Text style={[day.fig, { color: C.expense }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
        {r(out)}
      </Text>
    </Pressable>
  );
}

/**
 * A bank alert Potli was not sure about (which account, which way, a second
 * copy): it waits on its day, with the dot, until it is added as an entry (tap)
 * or let go (press and hold). It is in no total until it is added.
 */
export function CheckRow({ s, onPress }: { s: Seen; onPress: () => void }) {
  const { hide } = useFmt();
  const from = sourceName(s.source);
  const title = s.merchant || from || 'Payment';
  const amount = !s.amount ? '' : hide ? '****' : s.currency && s.currency !== 'PKR' ? `${s.currency} ${plain(s.amount)}` : rsx(s.amount);
  const tone = s.kind === 'income' ? C.income : s.kind === 'expense' ? C.expense : C.fg;
  const sub = [s.why ? WHY_LABEL[s.why] : '', from && from !== title ? from : ''].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      onLongPress={() =>
        Alert.alert('Not a payment?', 'It leaves the list. Nothing is added.', [
          { text: 'Keep', style: 'cancel' },
          { text: 'Let it go', style: 'destructive', onPress: () => dismissCapture(s.id) },
        ])
      }
      accessibilityRole="button"
      accessibilityLabel={`To check: ${title}${sub ? `, ${sub}` : ''}${amount ? `, ${amount}` : ''}`}
      style={({ pressed }) => [day.row, pressed && { backgroundColor: C.s2 }]}>
      <T lines={1} style={{ width: 84, color: C.fg3, fontSize: 14.5 }}>
        To check
      </T>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T lines={1} style={{ flexShrink: 1 }}>
            {title}
          </T>
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.fg }} />
        </View>
        {sub ? (
          <T v="sub" lines={1} style={{ marginTop: 2 }}>
            {sub}
          </T>
        ) : null}
      </View>
      {amount ? (
        <T lines={1} style={{ color: tone }}>
          {amount}
        </T>
      ) : null}
    </Pressable>
  );
}

const VIEWS: Array<{ key: 'daily' | 'cal' | 'monthly'; label: string }> = [
  { key: 'daily', label: 'Daily' },
  { key: 'cal', label: 'Calendar' },
  { key: 'monthly', label: 'Monthly' },
];

type Item = { type: 'head'; date: string; out: number; in: number; first: boolean } | { type: 'check'; s: Seen; last: boolean } | { type: 'txn'; t: Txn; last: boolean };

type MonthRow = {
  m: number;
  start: string;
  end: string;
  label: string;
  in: number;
  out: number;
  weeks?: Array<{ start: string; end: string; in: number; out: number; now: boolean }>;
};

export default function Activity({
  navigation,
  goTab,
  onWrite,
}: {
  navigation: NativeStackNavigationProp<Stack, 'Main'>;
  goTab: (k: TabKey) => void;
  /** Opens the writing bar, for a day other than today. */
  onWrite: (date?: string) => void;
}) {
  const book = useBook();
  const { width } = useWindowDimensions();
  const { f, hide } = useFmt();
  const top = useFigureHide();
  const carry = !!book.settings.carry;
  const startDay = book.settings.monthStart;
  const now = useToday();
  // Months back from the current one, so the screen moves on by itself at a new month.
  const [offset, setOffset] = useState(0);
  const [view, setView] = useState<View3>('daily');
  const [picked, setPicked] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [viewSheet, setViewSheet] = useState(false);
  const p = useMemo(() => shiftPeriod(periodAt(now, startDay), offset, startDay), [now, startDay, offset]);
  // Monthly shows a whole year: the year of the month in view.
  const year = p.year;
  // The chosen calendar day: today in the current month, else the last day, unless one was tapped.
  const day = picked && picked >= p.start && picked <= p.end ? picked : now >= p.start && now <= p.end ? now : p.end;

  const inP = useMemo(() => book.txns.filter((t) => inRange(t, p.start, p.end)), [book.txns, p]);
  // Carry-over reads every entry before the month, so it takes the whole list.
  const tot = useMemo(() => monthFigures(carry ? book.txns : inP, p.start, p.end, carry), [carry, book.txns, inP, p]);

  // ---- Calendar: what came in, what went out, and the net when a day has both
  const marks = useMemo(() => {
    const out: Record<string, DayMark> = {};
    if (view !== 'cal' || hide) return out;
    const sumsBy: Record<string, { o: number; i: number }> = {};
    for (const t of book.txns) {
      if (t.date < p.start || t.date > p.end || !counts(t)) continue;
      const s = (sumsBy[t.date] ??= { o: 0, i: 0 });
      if (t.kind === 'expense') s.o += statAmount(t);
      else if (t.kind === 'income') s.i += statAmount(t);
    }
    for (const [d, s] of Object.entries(sumsBy)) {
      const net = s.i - s.o;
      out[d] = {
        in: s.i ? cellAmount(s.i) : undefined,
        out: s.o ? cellAmount(s.o) : undefined,
        net: s.i && s.o ? `${net < 0 ? '−' : ''}${cellAmount(net)}` : undefined,
      };
    }
    return out;
  }, [book.txns, p, view, hide]);

  // ---- Daily, and the chosen day under the calendar: days as blocks, alerts to check first
  const toCheck = useMemo(() => (book.captures ?? []).filter((s) => s.state === 'check'), [book.captures]);
  const items: Item[] = useMemo(() => {
    if (view === 'monthly') return [];
    const source = view === 'cal' ? book.txns.filter((t) => t.date === day) : inP;
    const checks = toCheck.filter((s) => {
      const d = dayOf(s);
      return view === 'cal' ? d === day : d >= p.start && d <= p.end;
    });
    const days = byDay(source);
    for (const s of checks) {
      const d = dayOf(s);
      if (!days.some((x) => x.date === d)) days.push({ date: d, items: [], out: 0, in: 0 });
    }
    days.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
    const list: Item[] = [];
    days.forEach((d, i) => {
      list.push({ type: 'head', date: d.date, out: d.out, in: d.in, first: i === 0 });
      // A hairline under every row of a day but its last.
      const cs = checks.filter((s) => dayOf(s) === d.date).sort((a, b) => b.at - a.at);
      cs.forEach((s, k) => list.push({ type: 'check', s, last: d.items.length === 0 && k === cs.length - 1 }));
      d.items.forEach((t, k) => list.push({ type: 'txn', t, last: k === d.items.length - 1 }));
    });
    return list;
  }, [view, book.txns, day, inP, toCheck, p]);

  // ---- Monthly: each month of the year, the current one opened into weeks
  const months = useMemo(() => {
    const out: MonthRow[] = [];
    if (view !== 'monthly') return out;
    const cur = periodAt(now, startDay);
    for (let m = 12; m >= 1; m--) {
      const per = namedPeriod(year, m, startDay);
      if (per.start > cur.end) continue; // not here yet
      const row: MonthRow = { m, start: per.start, end: per.end, label: per.label, ...sums(book.txns, per.start, per.end) };
      if (per.start === cur.start) {
        // Monday to Sunday, cut to the month; the newest week first, as the months run.
        row.weeks = [];
        let a = per.start;
        while (a <= per.end) {
          const sunday = addDays(a, (7 - weekday(a)) % 7);
          const b = sunday > per.end ? per.end : sunday;
          row.weeks.unshift({ start: a, end: b, ...sums(book.txns, a, b), now: now >= a && now <= b });
          a = addDays(b, 1);
        }
      }
      out.push(row);
    }
    return out;
  }, [view, book.txns, year, startDay, now]);
  const yearSums = useMemo(() => (view === 'monthly' ? sums(book.txns, `${year}-01-01`, `${year}-12-31`) : { in: 0, out: 0 }), [view, book.txns, year]);

  const shift = (n: number) => {
    // Monthly moves a year at a time.
    setOffset((o) => o + (view === 'monthly' ? n * 12 : n));
    setPicked(null);
  };
  const openMonth = (start: string) => {
    setOffset(monthDiff(periodAt(now, startDay).start, periodAt(start, startDay).start));
    setPicked(null);
    setView('daily');
  };

  // Swipe left or right for the next or previous month (a year on Monthly). The page
  // follows the finger, slides out, and the next month slides in from the other side.
  const slide = useRef(new Animated.Value(0)).current;
  const widthRef = useRef(width);
  widthRef.current = width;
  const back = () => Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 18 }).start();
  const swipe = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 20 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderMove: (_, g) => slide.setValue(g.dx),
      onPanResponderRelease: (_, g) => {
        const dir = g.dx < -70 || g.vx < -0.6 ? 1 : g.dx > 70 || g.vx > 0.6 ? -1 : 0;
        if (!dir) return back();
        const w = widthRef.current;
        Animated.timing(slide, { toValue: -dir * w, duration: 150, useNativeDriver: true }).start(() => {
          shiftRef.current(dir);
          slide.setValue(dir * w * 0.35);
          Animated.spring(slide, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 16 }).start();
        });
      },
      onPanResponderTerminate: back,
    }),
  ).current;
  const shiftRef = useRef(shift);
  shiftRef.current = shift;

  const empty = book.txns.length === 0;
  // The day chosen on the calendar: a new entry goes there.
  const otherDay = view === 'cal' && day !== now ? day : undefined;
  const viewName = VIEWS.find((v) => v.key === view)?.label ?? '';
  // Money put in a potli is money out here, as it is on each day and on the calendar.
  const spent = tot.expense + tot.savings;
  const left = view === 'monthly' ? yearSums.in - yearSums.out : carry ? tot.left : tot.income - spent;
  const figures = (
    <Figures
      {...top}
      items={[
        { label: 'Income', value: f(view === 'monthly' ? yearSums.in : tot.income), color: C.income },
        { label: 'Expenses', value: f(view === 'monthly' ? yearSums.out : spent), color: C.expense },
        // Red when below zero: the colour says it, so no minus sign.
        { label: carry && view !== 'monthly' ? 'Left' : 'Total', value: f(Math.abs(left)), color: left < 0 ? C.expense : undefined },
      ]}
      style={{ borderBottomWidth: 1, borderBottomColor: C.line3 }}
    />
  );

  const header = (
    <View>
      {figures}
      {view === 'cal' ? (
        <View style={{ borderBottomWidth: 1, borderBottomColor: C.line3 }}>
          <CalendarGrid month={p.start} from={p.start} to={p.end} selected={day} onPick={setPicked} marks={marks} />
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen>
      {/* Money Manager's top: the month on the left, search and what to show on the right. */}
      <PeriodBar
        label={view === 'monthly' ? String(year) : `${p.label.slice(0, 3)} ${p.year}`}
        sub={view === 'monthly' ? undefined : p.range || undefined}
        unit={view === 'monthly' ? 'year' : 'month'}
        onPrev={() => shift(-1)}
        onNext={() => shift(1)}
        onPick={() => setPicker(true)}
        right={
          <>
            <IconBtn icon="search" a11y="Search" color={C.fg2} onPress={() => navigation.navigate('Search')} />
            <PillButton label={viewName} a11y={`Showing ${viewName}. Change`} onPress={() => setViewSheet(true)} />
          </>
        }
      />
      <UpdateBanner />
      <Animated.View
        style={{
          flex: 1,
          transform: [{ translateX: slide }],
          opacity: slide.interpolate({ inputRange: [-width, 0, width], outputRange: [0.4, 1, 0.4], extrapolate: 'clamp' }),
        }}
        {...swipe.panHandlers}>
        {view === 'monthly' ? (
          <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
            {figures}
            {months.map((mo) => (
              <View key={mo.m}>
                <Pressable
                  onPress={() => openMonth(mo.start)}
                  style={({ pressed }) => [mon.row, pressed && { backgroundColor: C.s2 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${mo.label}, in ${f(mo.in)}, out ${f(mo.out)}`}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={mon.name} maxFontSizeMultiplier={1.2}>
                      {mo.label.slice(0, 3)}
                    </Text>
                    <T v="label">{`${dm(mo.start)} ~ ${dm(mo.end)}`}</T>
                  </View>
                  <Figs inn={mo.in} out={mo.out} />
                </Pressable>
                {mo.weeks?.map((w) => (
                  <Pressable
                    key={w.start}
                    onPress={() => openMonth(mo.start)}
                    style={({ pressed }) => [mon.week, w.now && { backgroundColor: 'rgba(248,113,113,0.12)' }, pressed && { backgroundColor: C.s2 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${dm(w.start)} to ${dm(w.end)}, in ${f(w.in)}, out ${f(w.out)}`}>
                    <T style={{ flex: 1, color: C.fg2, fontSize: 14.5 }}>{`${dm(w.start)} ~ ${dm(w.end)}`}</T>
                    <Figs inn={w.in} out={w.out} />
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(it) => (it.type === 'head' ? `h${it.date}` : it.type === 'check' ? `c${it.s.id}` : it.t.id)}
            ListHeaderComponent={header}
            renderItem={({ item }) =>
              item.type === 'head' ? (
                // One clear line between days and one under each day's strip; none
                // between the entries of a day, and no gap, as in Money Manager.
                <DayHead date={item.date} inn={item.in} out={item.out} first={item.first} onPress={() => navigation.navigate('Add', { date: item.date })} />
              ) : item.type === 'check' ? (
                <CheckRow s={item.s} onPress={() => navigation.navigate('Add', { capture: item.s.id })} />
              ) : (
                <TxnRow t={item.t} flat last={item.last} onPress={() => navigation.navigate('Add', { id: item.t.id })} />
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
        )}
      </Animated.View>
      <FabSide icon="pen" onPress={() => onWrite(otherDay)} a11y="Write an entry" />
      <Fab onPress={() => navigation.navigate('Add', otherDay ? { date: otherDay } : undefined)} a11y="Add an entry" />
      <Sheet open={viewSheet} onClose={() => setViewSheet(false)} title="Show">
        <Choices
          items={VIEWS}
          value={view}
          onPick={(v) => {
            setView(v);
            setPicked(null);
            setViewSheet(false);
          }}
        />
      </Sheet>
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

/** A month's or a week's in (blue) and out (red), with the net under them. */
function Figs({ inn, out }: { inn: number; out: number }) {
  const { r } = useFmt();
  const net = inn - out;
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {/* A nothing needs no colour. */}
        <Text style={[day.fig, { color: inn ? C.income : C.fg3 }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
          {r(inn)}
        </Text>
        <Text style={[day.fig, { color: out ? C.expense : C.fg3 }]} numberOfLines={1} maxFontSizeMultiplier={1.15}>
          {r(out)}
        </Text>
      </View>
      <Text style={{ fontFamily: F.regular, fontSize: 12.5, color: C.fg3, marginTop: 2, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.15}>
        {r(net)}
      </Text>
    </View>
  );
}

const day = {
  head: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    minHeight: 50,
    paddingHorizontal: 16,
    backgroundColor: C.s1,
    borderBottomWidth: 1,
    borderBottomColor: C.line3,
  },
  headTop: { borderTopWidth: 1, borderTopColor: C.line3 },
  num: { fontFamily: F.semibold, fontSize: 22, color: C.fg, fontVariant: ['tabular-nums' as const] },
  chip: { height: 20, paddingHorizontal: 6, borderRadius: 5, justifyContent: 'center' as const },
  chipText: { fontFamily: F.medium, fontSize: 12 },
  my: { fontFamily: F.regular, fontSize: 12.5, color: C.fg3 },
  fig: { minWidth: 92, textAlign: 'right' as const, fontFamily: F.regular, fontSize: 13.5, fontVariant: ['tabular-nums' as const] },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 60, paddingVertical: 9, paddingHorizontal: 16, backgroundColor: C.s1 },
};

const mon = {
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, minHeight: 64, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line2 },
  name: { fontFamily: F.semibold, fontSize: 18, color: C.fg },
  week: { flexDirection: 'row' as const, alignItems: 'center' as const, minHeight: 56, paddingLeft: 32, paddingRight: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line2 },
};
