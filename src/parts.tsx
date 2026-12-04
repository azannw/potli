// Pieces shared by several screens: money text that respects "hide amounts",
// the one-line entry row, the calendar grid, the month picker and the
// people-rows picker (group expenses and Split).
import React, { useEffect, useMemo, useState } from 'react';
import { AppState, DeviceEventEmitter, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { C, F } from './theme';
import { Button, Check, Icon, IconBtn, Potli, Row, Sheet, T, Tabs, Tap, toast } from './ui';
import type { InputRef } from './ui';
import { Native, setSettings, useBookValue } from './book/store';
import type { Book, Txn } from './book/model';
import {
  addDays,
  addMonths,
  daysIn,
  iso,
  mmDate,
  MON,
  MONTHS,
  parts,
  shortDate,
  statAmount,
  today,
  weekday,
} from './book/calc';
import { clock, plain, rsx, typingAmount, parseRupees } from './money';
import { newsFor } from './news';

// ---------------------------------------------------------------- money text

export const MINUS = '−';
export const HIDDEN = '****';

/** Money formatting. Amounts in rows always show; only the top figures hide (useFigureHide). */
export function useFmt() {
  const hide = false;
  return useMemo(() => {
    // A minus stays a minus: a card's debt must never read like money you have.
    const f = (paisa: number) => (hide ? HIDDEN : paisa < 0 ? `${MINUS}${plain(paisa)}` : plain(paisa));
    // Rows show money as Money Manager does ("Rs. 2,500.00"); the figures at the top do not.
    const r = (paisa: number) => (hide ? HIDDEN : rsx(paisa));
    const signed = (paisa: number) => (hide ? HIDDEN : paisa > 0 ? `+${plain(paisa)}` : paisa < 0 ? `${MINUS}${plain(paisa)}` : '0');
    return { f, r, signed, hide };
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

/**
 * One entry in three columns, as Money Manager lays them out: what it was for
 * (the category) on the left, the note with the account under it in the middle,
 * the amount on the right in its colour. A transfer reads "Transfer" and
 * "Meezan → Nayapay", in white. `flat` sets it on the day block's ground with no
 * line under it: a day's entries are not split by lines, as in Money Manager.
 */
export function TxnRow({
  t,
  onPress,
  date,
  accountView,
  last,
  flat,
  showCat = true,
}: {
  t: Txn;
  onPress: () => void;
  date?: boolean;
  /** In an account's own list: show how it moved that account. */
  accountView?: string;
  last?: boolean;
  flat?: boolean;
  /** Off on a category's own page, where every row has the same one. */
  showCat?: boolean;
}) {
  const n = useNames();
  const { f, r: rm, hide } = useFmt();
  let value: string;
  let valueSub: string | undefined;
  let muted = false;
  // Money in is blue, money out is red, so no + or - sign; a transfer stays white.
  let tone: string = C.fg;
  if (accountView) {
    const v = t.kind === 'income' ? t.amount : t.kind === 'expense' ? -t.amount : t.account === accountView ? -t.amount : t.amount;
    value = hide ? f(v) : rm(Math.abs(v));
    tone = v > 0 ? C.income : v < 0 ? C.expense : C.fg;
  } else if (t.kind === 'transfer') {
    value = rm(t.amount);
  } else if (t.kind === 'income') {
    value = hide ? f(0) : t.adjust ? `+${rm(t.amount)}` : rm(t.amount);
    muted = !!t.adjust;
    tone = C.income;
  } else {
    value = hide ? f(0) : t.adjust ? `${MINUS}${rm(statAmount(t))}` : rm(statAmount(t));
    if (t.split && !hide) valueSub = `of ${rm(t.amount)}`;
    muted = !!t.adjust;
    tone = C.expense;
  }
  // Money a friend sent back for a split (a group payment to you) says so; other adjustments are just that.
  const what = t.kind === 'transfer' ? 'Transfer' : t.adjust ? (t.pay && t.kind === 'income' ? 'Paid back' : 'Adjusted') : n.cat(t.cat);
  const note = t.note.trim();
  const where = t.kind === 'transfer' ? `${n.account(t.account)} → ${n.account(t.to)}` : accountView ? '' : n.account(t.account);
  const extras = [date ? shortDate(t.date) : '', t.split?.group ?? '', t.repeat ? 'Repeats' : '', t.place?.name?.split(',')[0] ?? ''].filter(Boolean);
  // No note: the account (or the category, where there is no column for it) takes its place.
  const title = note || where || what;
  const sub = [note ? where : '', ...extras].filter(Boolean).join(' · ');
  const amount = (
    <T lines={1} style={{ color: muted ? C.fg3 : tone }}>
      {value}
    </T>
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${showCat ? `${what}, ` : ''}${title}${sub ? `, ${sub}` : ''}, ${value}${t.fresh ? ', new' : ''}`}
      style={({ pressed }) => [txnRow.row, flat && { backgroundColor: C.s1 }, pressed && { backgroundColor: C.s2 }]}>
      {showCat ? (
        <T lines={1} style={txnRow.cat}>
          {what}
        </T>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T lines={1} style={{ flexShrink: 1 }}>
            {title}
          </T>
          {t.fresh ? <View style={txnRow.dot} /> : null}
        </View>
        {sub ? (
          <T v="sub" lines={1} style={{ marginTop: 2 }}>
            {sub}
          </T>
        ) : null}
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2, flexShrink: 0, maxWidth: '40%' }}>
        {t.savings ? (
          // Paid from savings: a small potli before the amount says so without words.
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Potli size={13} color={C.fg3} />
            {amount}
          </View>
        ) : (
          amount
        )}
        {valueSub ? (
          <T v="sub" lines={1}>
            {valueSub}
          </T>
        ) : null}
      </View>
      {!flat && !last ? <View style={txnRow.line} /> : null}
    </Pressable>
  );
}

const txnRow = {
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 60, paddingVertical: 9, paddingHorizontal: 16 },
  cat: { width: 84, color: C.fg3, fontSize: 14.5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.fg },
  line: { position: 'absolute' as const, left: 16, right: 0, bottom: 0, height: 0.5, backgroundColor: C.line },
};

// ---------------------------------------------------------------- calendar

/** What a calendar day shows: money in (blue), money out (red), and the net in white when it has both. */
export interface DayMark {
  in?: string;
  out?: string;
  net?: string;
}

/**
 * A month grid, or the days from `from` to `to` (a month that starts on the 25th).
 * `marks` gives the small figures under a day. Weeks start on Monday; Saturday is
 * blue and Sunday red, as on a wall calendar.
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
  span,
}: {
  /** Any date inside the month to show. */
  month: string;
  from?: string;
  to?: string;
  selected?: string;
  onPick: (day: string) => void;
  marks?: Record<string, DayMark>;
  min?: string;
  max?: string;
  /** A first and last day to show joined by a band (the last can still be missing). */
  span?: { start: string; end?: string };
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
  const H = tall ? 76 : 44;
  // Column 5 is Saturday, 6 Sunday.
  const dayTone = (j: number) => (j === 5 ? C.income : j === 6 ? C.expense : undefined);
  return (
    <View style={{ paddingHorizontal: tall ? 0 : 8 }}>
      <View style={{ flexDirection: 'row' }}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, j) => (
          <T key={d} v="label" style={{ width: COL, textAlign: 'center', fontSize: 11.5, paddingVertical: 6, color: dayTone(j) ?? C.fg3 }}>
            {d.slice(0, 2)}
          </T>
        ))}
      </View>
      {weeks.map((w, i) => (
        <View key={i} style={{ flexDirection: 'row', borderTopWidth: tall ? 0.5 : 0, borderTopColor: C.line }}>
          {w.map((d, j) => {
            const edge = tall && j < 6 ? { borderRightWidth: 0.5, borderRightColor: C.line } : null;
            if (!d) return <View key={j} style={[{ width: COL, height: H }, edge]} />;
            const off = (min && d < min) || (max && d > max);
            const ends = !!span?.end && span.end > span.start;
            const on = d === selected || d === span?.start || d === span?.end;
            // The band runs from the middle of the first day to the middle of the last.
            const band = !ends || !span?.end ? null : d === span.start ? 'start' : d === span.end ? 'end' : d > span.start && d < span.end ? 'mid' : null;
            const isToday = d === now;
            const mk = marks?.[d];
            return (
              <Pressable
                key={j}
                disabled={!!off}
                onPress={() => onPick(d)}
                accessibilityRole="button"
                accessibilityLabel={`${+d.slice(8)} ${MONTHS[+d.slice(5, 7) - 1]}${mk?.in ? `, in ${mk.in}` : ''}${mk?.out ? `, out ${mk.out}` : ''}`}
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [
                  {
                    width: COL,
                    height: H,
                    alignItems: tall ? 'stretch' : 'center',
                    paddingTop: tall ? 4 : 0,
                    paddingHorizontal: tall ? 3 : 0,
                    justifyContent: tall ? 'flex-start' : 'center',
                    opacity: pressed ? 0.55 : 1,
                  },
                  edge,
                  tall && on && { backgroundColor: C.s2 },
                ]}>
                {band ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: (H - 28) / 2,
                      height: 28,
                      left: band === 'start' ? '50%' : 0,
                      right: band === 'end' ? '50%' : 0,
                      backgroundColor: C.s2,
                    }}
                  />
                ) : null}
                <View
                  collapsable={false}
                  style={[
                    {
                      minWidth: tall ? 24 : 28,
                      height: tall ? 22 : 28,
                      paddingHorizontal: 4,
                      borderRadius: tall ? 6 : 14,
                      alignItems: 'center',
                      justifyContent: 'center',
                      alignSelf: tall ? 'flex-start' : 'center',
                      backgroundColor: on ? C.fg : 'rgba(0,0,0,0)',
                      borderWidth: 1,
                      borderColor: isToday && !on ? C.fg3 : 'rgba(0,0,0,0)',
                    },
                  ]}>
                  <Text
                    style={{
                      fontFamily: on ? F.semibold : F.regular,
                      fontSize: tall ? 12.5 : 13.5,
                      color: on ? C.on : off ? C.line2 : dayTone(j) ?? C.fg2,
                    }}
                    maxFontSizeMultiplier={1.2}>
                    {spans && +d.slice(8) === 1 ? `1 ${MON[+d.slice(5, 7) - 1]}` : +d.slice(8)}
                  </Text>
                </View>
                {mk?.in ? (
                  <Text style={[cell.fig, { color: C.income, marginTop: 3 }]} numberOfLines={1} maxFontSizeMultiplier={1}>
                    {mk.in}
                  </Text>
                ) : null}
                {mk?.out ? (
                  <Text style={[cell.fig, { color: C.expense, marginTop: mk.in ? 0 : 3 }]} numberOfLines={1} maxFontSizeMultiplier={1}>
                    {mk.out}
                  </Text>
                ) : null}
                {mk?.net ? (
                  <Text style={[cell.fig, { color: C.fg }]} numberOfLines={1} maxFontSizeMultiplier={1}>
                    {mk.net}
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

// Every column the same width. With flex: 1 a cell's padding and border were
// added on top of its share, so a week with empty days drew its lines off the
// lines of the week above.
const COL = '14.2857%';

const cell = {
  fig: { fontFamily: F.regular, fontSize: 10, lineHeight: 13, textAlign: 'right' as const, fontVariant: ['tabular-nums' as const] },
};

/** Short figure for a calendar cell: 850, 2.1k, 35k, 1.2m. */
export function compact(paisa: number): string {
  const r = Math.round(paisa / 100);
  if (r < 1000) return String(r);
  if (r < 10000) return `${(r / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  if (r < 1000000) return `${Math.round(r / 1000)}k`;
  return `${(r / 1000000).toFixed(1).replace(/\.0$/, '')}m`;
}

/** A calendar cell's figure: whole rupees with commas up to 99,999 (it fits), then 434k, 1.2m. */
export function cellAmount(paisa: number): string {
  const r = Math.round(Math.abs(paisa) / 100);
  return r < 100000 ? r.toLocaleString('en-US') : compact(Math.abs(paisa));
}

/** A sheet with a calendar, for an entry's date. Any day is one tap in the calendar, so no quick picks. */
export function DateSheet({ open, value, onClose, onPick }: { open: boolean; value: string; onClose: () => void; onPick: (d: string) => void }) {
  const [month, setMonth] = useState(value);
  const [y, m] = parts(month);
  return (
    <Sheet open={open} onClose={onClose} title="Date">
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

/**
 * Your own first and last day, for Stats. The first tap starts the span, the
 * second ends it; a tap after that starts a new one.
 */
export function PeriodPicker({ start, end, onPick }: { start: string; end: string; onPick: (start: string, end: string) => void }) {
  const [a, setA] = useState(start);
  const [b, setB] = useState<string | null>(end);
  const [month, setMonth] = useState(end);
  const [y, m] = parts(month);
  const thisYear = today().slice(0, 4);
  const name = (d: string) => `${+d.slice(8)} ${MON[+d.slice(5, 7) - 1]}${d.slice(0, 4) === thisYear ? '' : ` ${d.slice(0, 4)}`}`;
  const tap = (d: string) => {
    if (b || d < a) {
      setA(d);
      setB(null);
    } else setB(d);
  };
  return (
    <View>
      <T style={{ paddingHorizontal: 16, paddingBottom: 6, color: b ? C.fg : C.fg2 }}>{b ? (a === b ? name(a) : `${name(a)} – ${name(b)}`) : `${name(a)} – now tap the last day`}</T>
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
      <CalendarGrid month={month} span={{ start: a, end: b ?? undefined }} onPick={tap} />
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <Button label="Show" disabled={!b} onPress={() => b && onPick(a, b)} />
      </View>
    </View>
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

/**
 * The top of Activity and Stats, as Money Manager has it: the dates on the left
 * with an arrow either side to step them (a tap on them opens a picker), and on
 * the right what to show.
 */
/**
 * "Date   03/12/2026 (Thu)   2:17 am", as Money Manager writes it. The date and the
 * time are two taps; with no onTime the time shows but cannot change.
 */
export function DateTimeRow({ date, ms, onDate, onTime }: { date: string; ms?: number; onDate: () => void; onTime?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingLeft: 14, paddingRight: 8 }}>
      <T style={{ flex: 1 }}>Date</T>
      <Pressable
        onPress={onDate}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`Date ${mmDate(date)}. Change`}
        style={({ pressed }) => ({ paddingVertical: 12, paddingHorizontal: 6, opacity: pressed ? 0.5 : 1 })}>
        <T style={{ color: C.fg2 }}>{mmDate(date)}</T>
      </Pressable>
      {ms !== undefined ? (
        <Pressable
          onPress={onTime}
          disabled={!onTime}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={`Time ${clock(ms)}${onTime ? '. Change' : ''}`}
          style={({ pressed }) => ({ paddingVertical: 12, paddingHorizontal: 6, opacity: pressed ? 0.5 : 1 })}>
          <T style={{ color: C.fg, fontSize: 17 }}>{clock(ms)}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The note as the last line of a details box, as on your own entries and group expenses. */
export function NoteRow({
  inputRef,
  value,
  onChange,
  onFocus,
  maxLength = 200,
}: {
  inputRef?: React.Ref<InputRef>;
  value: string;
  onChange: (t: string) => void;
  onFocus?: () => void;
  maxLength?: number;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingLeft: 14, paddingRight: 14 }}>
      <T style={{ width: 64 }}>Note</T>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={onChange}
        onFocus={onFocus}
        placeholder="Add a note"
        placeholderTextColor={C.fg3}
        maxLength={maxLength}
        returnKeyType="done"
        accessibilityLabel="Note"
        style={{ flex: 1, textAlign: 'left', fontFamily: F.regular, fontSize: 16, color: C.fg, paddingVertical: 12, paddingHorizontal: 0 }}
      />
    </View>
  );
}

/** The top figures of a page: a tap hides them, a tap on the eye shows them. Remembered. */
export function useFigureHide() {
  const hidden = useBookValue((b) => b.settings.hide);
  return { hidden, onPress: () => setSettings({ hide: !hidden }) };
}

let toldUpdated = false;

/**
 * "1.0.2 is out · Get it": shown when GitHub has a newer Potli. It checks on
 * open and on coming back to the app, at most every 25 minutes (phone side).
 * Also says "Updated to 1.0.2" once, on the first start after an update.
 */
export function UpdateBanner() {
  const [found, setFound] = useState<{ version: string; url: string } | null>(null);
  useEffect(() => {
    // A release with notes says what is new in its own sheet (App.tsx); the rest get this line.
    if (Native?.updatedFrom && Native.version && !toldUpdated && !newsFor(Native.version)) {
      toldUpdated = true;
      // After the first frame: the toast host mounts after the screens.
      setTimeout(() => toast(`Updated to ${Native?.version}`), 700);
    }
    const look = () => Native?.updateCheck?.(false).then(setFound).catch(() => {});
    look();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    // The "updates" push while the app is open (listenForUpdates in data.ts).
    const pushed = DeviceEventEmitter.addListener('potliUpdate', look);
    return () => {
      sub.remove();
      pushed.remove();
    };
  }, []);
  if (!found) return null;
  const close = () => {
    Native?.updateDismiss?.(found.version);
    setFound(null);
  };
  return (
    <View style={pu.wrap}>
      <View style={pu.icon}>
        <Potli size={14} color={C.on} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={{ fontFamily: F.semibold }}>{found.version} is out</T>
        {Native?.version ? <T style={{ color: C.fg2, fontSize: 12 }}>You have {Native.version}</T> : null}
      </View>
      <Pressable onPress={() => Linking.openURL(found.url).catch(() => {})} style={pu.go} accessibilityRole="button" accessibilityLabel={`Get Potli ${found.version}`}>
        <T style={{ fontFamily: F.semibold, fontSize: 13, color: C.on }}>Get it</T>
      </Pressable>
      <IconBtn icon="x" a11y="Hide" color={C.fg3} onPress={close} />
    </View>
  );
}

const pu = {
  wrap: {
    marginHorizontal: 16,
    marginTop: 4,
    marginBottom: 8,
    backgroundColor: C.s1,
    borderWidth: 1,
    borderColor: C.line3,
    borderRadius: 14,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 8,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 10,
  },
  icon: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.fg, alignItems: 'center' as const, justifyContent: 'center' as const },
  go: { backgroundColor: C.fg, borderRadius: 9, paddingVertical: 6, paddingHorizontal: 11 },
};

export function PeriodBar({
  label,
  sub,
  unit,
  onPrev,
  onNext,
  onPick,
  lead,
  right,
}: {
  label: string;
  /** "25 Oct – 24 Nov" under the month, when months do not start on the 1st. */
  sub?: string;
  unit: string;
  /** No arrows for your own first and last day. */
  onPrev?: () => void;
  onNext?: () => void;
  onPick?: () => void;
  lead?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <View style={bar.row}>
      {onPrev ? <IconBtn icon="chevL" a11y={`Previous ${unit}`} onPress={onPrev} color={C.fg2} /> : null}
      <Pressable
        onPress={onPick}
        disabled={!onPick}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${label}. Change`}
        style={({ pressed }) => [bar.label, !onPrev && { paddingLeft: 12 }, pressed && { opacity: 0.6 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {lead}
          <Text style={bar.text} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {label}
          </Text>
        </View>
        {sub ? <T v="label">{sub}</T> : null}
      </Pressable>
      {onNext ? <IconBtn icon="chevR" a11y={`Next ${unit}`} onPress={onNext} color={C.fg2} /> : null}
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>{right}</View>
    </View>
  );
}

/** The outlined button on the right of PeriodBar: "Monthly ⌄". */
export function PillButton({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Tap onPress={onPress} a11y={a11y} scale={0.95} style={bar.pill} pressed={{ backgroundColor: C.s1 }}>
      <T style={{ color: C.fg2, fontSize: 14 }}>{label}</T>
      <Icon name="down" size={13} color={C.fg3} />
    </Tap>
  );
}

const bar = {
  row: { height: 56, flexDirection: 'row' as const, alignItems: 'center' as const, paddingLeft: 4, paddingRight: 16 },
  label: { minWidth: 0, flexShrink: 1, paddingHorizontal: 2, justifyContent: 'center' as const },
  text: { fontFamily: F.semibold, fontSize: 19, color: C.fg, letterSpacing: -0.2, fontVariant: ['tabular-nums' as const] },
  pill: { height: 34, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: C.line2, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 4 },
};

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
                    textAlign: 'left',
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
