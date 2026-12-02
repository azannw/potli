// Pieces shared by several screens: money text that respects "hide amounts",
// the one-line entry row, the calendar grid, the month picker and the
// people-rows picker (group expenses and Split).
import React, { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { C, F } from './theme';
import { Check, Icon, IconBtn, Potli, Row, Sheet, T, Tabs } from './ui';
import { useBookValue } from './book/store';
import type { Book, Txn } from './book/model';
import {
  addDays,
  addMonths,
  daysIn,
  iso,
  MON,
  MONTHS,
  parts,
  shortDate,
  statAmount,
  today,
  weekday,
} from './book/calc';
import { plain, typingAmount, parseRupees } from './money';

// ---------------------------------------------------------------- money text

export const MINUS = '−';
export const HIDDEN = '****';

/** Formatting that follows the "hide amounts" switch. */
export function useFmt() {
  const hide = useBookValue((b) => b.settings.hide);
  return useMemo(() => {
    // A minus stays a minus: a card's debt must never read like money you have.
    const f = (paisa: number) => (hide ? HIDDEN : paisa < 0 ? `${MINUS}${plain(paisa)}` : plain(paisa));
    const signed = (paisa: number) => (hide ? HIDDEN : paisa > 0 ? `+${plain(paisa)}` : paisa < 0 ? `${MINUS}${plain(paisa)}` : '0');
    return { f, signed, hide };
  }, [hide]);
}

// ---------------------------------------------------------------- names

export function namesOf(book: Pick<Book, 'cats' | 'accounts'>) {
  const cats = new Map(book.cats.map((c) => [c.id, c.name]));
  const accounts = new Map(book.accounts.map((a) => [a.id, a.name]));
  return {
    cat: (id?: string) => (id ? cats.get(id) ?? 'Other' : 'Other'),
    account: (id?: string) => (id ? accounts.get(id) ?? 'Removed account' : ''),
  };
}

export function useNames() {
  const cats = useBookValue((b) => b.cats);
  const accounts = useBookValue((b) => b.accounts);
  return useMemo(() => namesOf({ cats, accounts }), [cats, accounts]);
}

type Names = ReturnType<typeof namesOf>;

export function txnTitle(t: Txn, n: Names): string {
  if (t.kind === 'transfer') return t.note || `${n.account(t.account)} → ${n.account(t.to)}`;
  if (t.adjust) return t.note || 'Balance adjusted';
  return t.note || n.cat(t.cat);
}

export function txnSub(t: Txn, n: Names, opts: { date?: boolean; account?: boolean } = { account: true }): string {
  const bits: string[] = [];
  if (opts.date) bits.push(shortDate(t.date));
  if (t.kind === 'transfer') {
    bits.push(t.note ? `${n.account(t.account)} → ${n.account(t.to)}` : 'Transfer');
  } else if (t.adjust) {
    if (opts.account !== false) bits.push(n.account(t.account));
  } else {
    if (t.note) bits.push(n.cat(t.cat));
    if (opts.account !== false) bits.push(n.account(t.account));
  }
  if (t.split) bits.push(t.split.group);
  if (t.repeat) bits.push('Repeats');
  // Where it was spent: the neighbourhood is enough in a list ("Main Market").
  if (t.place?.name) bits.push(t.place.name.split(',')[0]);
  return bits.join(' · ');
}

/** One entry: title and details on the left, the amount on the right. */
export function TxnRow({
  t,
  onPress,
  date,
  accountView,
  last,
}: {
  t: Txn;
  onPress: () => void;
  date?: boolean;
  /** In an account's own list: show how it moved that account. */
  accountView?: string;
  last?: boolean;
}) {
  const n = useNames();
  const { f, hide } = useFmt();
  let value: string;
  let valueSub: string | undefined;
  let muted = false;
  if (accountView) {
    const v = t.kind === 'income' ? t.amount : t.kind === 'expense' ? -t.amount : t.account === accountView ? -t.amount : t.amount;
    value = hide ? f(v) : v > 0 ? `+${plain(v)}` : `${MINUS}${plain(v)}`;
  } else if (t.kind === 'transfer') {
    value = f(t.amount);
    muted = true;
  } else if (t.kind === 'income') {
    value = hide ? f(0) : `+${plain(t.amount)}`;
    muted = !!t.adjust;
  } else {
    value = hide ? f(0) : `${MINUS}${plain(statAmount(t))}`;
    if (t.split && !hide) valueSub = `of ${plain(t.amount)}`;
    muted = !!t.adjust;
  }
  const title = txnTitle(t, n);
  return (
    <Row
      title={
        t.fresh ? (
          // Added from a notification and not opened yet.
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessible accessibilityLabel={`${title}, new`}>
            <T lines={1} style={{ flexShrink: 1 }}>
              {title}
            </T>
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.fg }} />
          </View>
        ) : (
          title
        )
      }
      sub={txnSub(t, n, { date, account: !accountView })}
      value={
        t.savings ? (
          // Paid from savings: a small potli before the amount says so without words.
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`${value}, from savings`}>
            <Potli size={13} color={C.fg3} />
            <T lines={1} style={{ color: muted ? C.fg3 : C.fg }}>
              {value}
            </T>
          </View>
        ) : (
          <T lines={1} style={{ color: muted ? C.fg3 : C.fg }}>
            {value}
          </T>
        )
      }
      valueSub={valueSub}
      onPress={onPress}
      last={last}
    />
  );
}

// ---------------------------------------------------------------- calendar

/**
 * A month grid, or the days from `from` to `to` (a month that starts on the 25th).
 * `marks` gives the small figures under a day (spent, received). Weeks start on Monday.
 */
export function CalendarGrid({
  month,
  from,
  to,
  selected,
  onPick,
  marks,
  min,
  max,
}: {
  /** Any date inside the month to show. */
  month: string;
  from?: string;
  to?: string;
  selected?: string;
  onPick: (day: string) => void;
  marks?: Record<string, { out?: string; in?: string }>;
  min?: string;
  max?: string;
}) {
  const [y, m] = parts(month);
  const first = from ?? iso(y, m, 1);
  const last = to ?? iso(y, m, daysIn(y, m));
  const lead = (weekday(first) + 6) % 7; // Monday first
  const now = today();
  const cells: Array<string | null> = [...Array(lead).fill(null)];
  for (let d = first; d <= last; d = addDays(d, 1)) cells.push(d);
  // Across two months, the 1st carries its month's name.
  const spans = first.slice(0, 7) !== last.slice(0, 7);
  while (cells.length % 7) cells.push(null);
  const weeks: Array<Array<string | null>> = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const tall = !!marks;
  return (
    <View style={{ paddingHorizontal: 8 }}>
      <View style={{ flexDirection: 'row' }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <T key={d} v="label" style={{ flex: 1, textAlign: 'center', fontSize: 11.5, paddingVertical: 6 }}>
            {d.slice(0, 2)}
          </T>
        ))}
      </View>
      {weeks.map((w, i) => (
        <View key={i} style={{ flexDirection: 'row', borderTopWidth: tall ? 0.5 : 0, borderTopColor: C.line }}>
          {w.map((d, j) => {
            if (!d) return <View key={j} style={{ flex: 1, height: tall ? 64 : 44 }} />;
            const off = (min && d < min) || (max && d > max);
            const on = d === selected;
            const isToday = d === now;
            const mk = marks?.[d];
            return (
              <Pressable
                key={j}
                disabled={!!off}
                onPress={() => onPick(d)}
                accessibilityRole="button"
                accessibilityLabel={`${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}`}
                accessibilityState={{ selected: on }}
                style={({ pressed }) => ({
                  flex: 1,
                  height: tall ? 64 : 44,
                  alignItems: 'center',
                  paddingTop: tall ? 5 : 0,
                  justifyContent: tall ? 'flex-start' : 'center',
                  opacity: pressed ? 0.55 : 1,
                })}>
                <View
                  collapsable={false}
                  style={[
                    {
                      minWidth: 28,
                      height: 28,
                      paddingHorizontal: 4,
                      borderRadius: 14,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: on ? C.fg : 'rgba(0,0,0,0)',
                      borderWidth: 1,
                      borderColor: isToday && !on ? C.fg3 : 'rgba(0,0,0,0)',
                    },
                  ]}>
                  <Text
                    style={{
                      fontFamily: on ? F.semibold : F.regular,
                      fontSize: 13.5,
                      color: on ? C.on : off ? C.line2 : C.fg2,
                    }}
                    maxFontSizeMultiplier={1.2}>
                    {spans && +d.slice(8) === 1 ? `1 ${MON[+d.slice(5, 7) - 1]}` : +d.slice(8)}
                  </Text>
                </View>
                {mk?.out ? (
                  <Text style={{ fontFamily: F.regular, fontSize: 10, lineHeight: 13, color: C.fg, marginTop: 1 }} numberOfLines={1} maxFontSizeMultiplier={1}>
                    {mk.out}
                  </Text>
                ) : null}
                {mk?.in ? (
                  <Text style={{ fontFamily: F.regular, fontSize: 10, lineHeight: 13, color: C.fg3 }} numberOfLines={1} maxFontSizeMultiplier={1}>
                    {mk.in}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Short figure for a calendar cell: 850, 2.1k, 35k, 1.2m. */
export function compact(paisa: number): string {
  const r = Math.round(paisa / 100);
  if (r < 1000) return String(r);
  if (r < 10000) return `${(r / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (r < 1000000) return `${Math.round(r / 1000)}k`;
  return `${(r / 1000000).toFixed(1).replace(/\.0$/, '')}m`;
}

/** A sheet with a calendar and quick picks, for an entry's date. */
export function DateSheet({ open, value, onClose, onPick }: { open: boolean; value: string; onClose: () => void; onPick: (d: string) => void }) {
  const [month, setMonth] = useState(value);
  const now = today();
  const [y, m] = parts(month);
  return (
    <Sheet open={open} onClose={onClose} title="Date">
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
        {[
          { label: 'Today', d: now },
          { label: 'Yesterday', d: addDays(now, -1) },
        ].map((q) => (
          <Pressable
            key={q.label}
            onPress={() => onPick(q.d)}
            style={({ pressed }) => [
              { height: 34, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: q.d === value ? C.fg3 : C.line2, justifyContent: 'center' },
              q.d === value && { backgroundColor: C.s2 },
              pressed && { opacity: 0.6 },
            ]}>
            <T style={{ fontSize: 14, color: q.d === value ? C.fg : C.fg2 }}>{q.label}</T>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
        <Pressable onPress={() => setMonth(addMonths(month, -1))} hitSlop={8} style={({ pressed }) => ({ padding: 10, opacity: pressed ? 0.5 : 1 })} accessibilityLabel="Previous month">
          <Icon name="chevL" size={20} color={C.fg2} />
        </Pressable>
        <T v="medium" style={{ flex: 1, textAlign: 'center' }}>
          {MONTHS[m - 1]} {y}
        </T>
        <Pressable onPress={() => setMonth(addMonths(month, 1))} hitSlop={8} style={({ pressed }) => ({ padding: 10, opacity: pressed ? 0.5 : 1 })} accessibilityLabel="Next month">
          <Icon name="chevR" size={20} color={C.fg2} />
        </Pressable>
      </View>
      <CalendarGrid month={month} selected={value} onPick={onPick} />
    </Sheet>
  );
}

/** Pick a month (or a year) to look at. */
export function MonthSheet({
  open,
  value,
  onClose,
  onPick,
}: {
  open: boolean;
  /** A date inside the shown month. */
  value: string;
  onClose: () => void;
  onPick: (date: string) => void;
}) {
  const [year, setYear] = useState(+value.slice(0, 4));
  const now = today();
  const thisYear = +now.slice(0, 4);
  return (
    <Sheet open={open} onClose={onClose} title="Go to" right={{ label: 'This month', onPress: () => onPick(now) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 6 }}>
        <Pressable onPress={() => setYear(year - 1)} hitSlop={8} style={({ pressed }) => ({ padding: 10, opacity: pressed ? 0.5 : 1 })} accessibilityLabel="Previous year">
          <Icon name="chevL" size={20} color={C.fg2} />
        </Pressable>
        <T v="medium" style={{ flex: 1, textAlign: 'center' }}>
          {year}
        </T>
        <Pressable
          onPress={() => setYear(year + 1)}
          disabled={year >= thisYear + 1}
          hitSlop={8}
          style={({ pressed }) => ({ padding: 10, opacity: year >= thisYear + 1 ? 0.3 : pressed ? 0.5 : 1 })}
          accessibilityLabel="Next year">
          <Icon name="chevR" size={20} color={C.fg2} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 9 }}>
        {MON.map((name, i) => {
          const d = iso(year, i + 1, 15);
          const on = +value.slice(0, 4) === year && +value.slice(5, 7) === i + 1;
          return (
            <View key={name} style={{ width: '25%', padding: 3 }}>
              <Pressable
                onPress={() => onPick(d)}
                style={({ pressed }) => [
                  { height: 46, borderRadius: 10, backgroundColor: on ? C.fg : C.s2, alignItems: 'center', justifyContent: 'center' },
                  pressed && !on && { backgroundColor: C.line2 },
                ]}>
                <T style={{ fontSize: 14.5, color: on ? C.on : C.fg, fontFamily: on ? F.medium : F.regular }}>{name}</T>
              </Pressable>
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}

/** The title used on Activity and Stats: "December 2026" with a small arrow; opens MonthSheet. */
/**
 * The month at the top of Activity and Stats, in the middle: an arrow on each
 * side changes it in one tap, a tap on the name opens the month picker. One
 * slot on each side for an icon or a word; both slots are the same width, so
 * the month stays centred.
 */
export function MonthBar({
  label,
  year,
  range,
  onPrev,
  onNext,
  onPick,
  left,
  right,
  side = 48,
  unit = 'month',
}: {
  label: string;
  year?: number | string;
  range?: string;
  onPrev: () => void;
  onNext: () => void;
  onPick: () => void;
  left?: React.ReactNode;
  right?: React.ReactNode;
  side?: number;
  unit?: 'month' | 'year';
}) {
  return (
    <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 }}>
      <View style={{ width: side, alignItems: 'flex-start' }}>{left}</View>
      <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        <IconBtn icon="chevL" a11y={`Previous ${unit}`} onPress={onPrev} color={C.fg2} />
        <Pressable
          onPress={onPick}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`${label}${year ? ` ${year}` : ''}. Pick a ${unit}`}
          style={({ pressed }) => [{ alignItems: 'center', paddingHorizontal: 4, minWidth: 0, flexShrink: 1 }, pressed && { opacity: 0.6 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <T v="root" lines={1}>
              {label}
            </T>
            {year ? (
              <T v="sub" style={{ fontSize: 14 }}>
                {year}
              </T>
            ) : null}
          </View>
          {range ? (
            <T v="label" style={{ marginTop: -2 }}>
              {range}
            </T>
          ) : null}
        </Pressable>
        <IconBtn icon="chevR" a11y={`Next ${unit}`} onPress={onNext} color={C.fg2} />
      </View>
      <View style={{ width: side, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

// ---------------------------------------------------------------- people as rows

export interface PickPerson {
  id: string;
  name: string;
}

/**
 * Who an expense is for: one row per person with a tick and their amount.
 * Equally: ticks choose; By amount: each row takes a typed amount.
 */
export function PeopleRows({
  people,
  chosen,
  onToggle,
  mode,
  onMode,
  owed,
  typed,
  onType,
}: {
  people: PickPerson[];
  chosen: string[];
  onToggle: (id: string) => void;
  mode: 'equal' | 'exact';
  onMode: (m: 'equal' | 'exact') => void;
  owed: Record<string, number>;
  typed: Record<string, string>;
  onType: (id: string, text: string) => void;
}) {
  return (
    <View>
      <Tabs
        tabs={[
          { key: 'equal', label: 'Equally' },
          { key: 'exact', label: 'By amount' },
        ]}
        value={mode}
        onChange={onMode}
      />
      {people.map((p, i) => {
        const on = chosen.includes(p.id);
        return (
          <Row
            key={p.id}
            last={i === people.length - 1}
            onPress={() => onToggle(p.id)}
            a11y={`${p.name}, ${on ? 'included' : 'not included'}`}
            left={<Check on={on} />}
            title={
              <T lines={1} style={{ color: on ? C.fg : C.fg3 }}>
                {p.name}
              </T>
            }
            style={{ minHeight: 54 }}
            right={
              mode === 'exact' && on ? (
                <TextInput
                  value={typed[p.id] ?? ''}
                  onChangeText={(t) => onType(p.id, typingAmount(t))}
                  placeholder="0"
                  placeholderTextColor={C.fg3}
                  keyboardType="decimal-pad"
                  selectionColor={C.fg2}
                  cursorColor={C.fg}
                  maxFontSizeMultiplier={1.3}
                  accessibilityLabel={`${p.name}'s amount`}
                  style={{
                    minWidth: 96,
                    textAlign: 'right',
                    fontFamily: F.regular,
                    fontSize: 16,
                    color: C.fg,
                    paddingVertical: 4,
                    paddingHorizontal: 0,
                    borderBottomWidth: 1,
                    borderBottomColor: C.fg3,
                  }}
                />
              ) : (
                <T style={{ minWidth: 70, textAlign: 'right', color: on ? C.fg : C.fg3 }}>
                  {on && owed[p.id] !== undefined ? plain(owed[p.id]) : '0'}
                </T>
              )
            }
          />
        );
      })}
    </View>
  );
}

/** Typed per-person amounts -> paisa, plus whether every one parsed. */
export function parseTyped(chosen: string[], typed: Record<string, string>) {
  const out: Record<string, number> = {};
  let ok = true;
  chosen.forEach((id) => {
    const raw = (typed[id] ?? '').trim();
    const v = raw === '' ? 0 : parseRupees(raw);
    if (v === null) ok = false;
    out[id] = v ?? 0;
  });
  return { values: out, ok };
}
