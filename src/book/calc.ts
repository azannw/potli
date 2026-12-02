// Pure money maths for your own book: dates, periods, balances, totals,
// categories, budgets, repeating entries and search. No React, no storage.
import type { Account, Book, Budget, CatKind, Every, Repeat, Txn } from './model';
import { clock } from '../money';

// ---------------------------------------------------------------- dates (YYYY-MM-DD, no time zones)

const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (y: number, m: number, d: number) => `${String(y).padStart(4, '0')}-${pad(m)}-${pad(d)}`;
export const parts = (s: string): [number, number, number] => [+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)];
export const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function today(now = new Date()): string {
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addDays(s: string, n: number): string {
  const [y, m, d] = parts(s);
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d + n); // setUTCFullYear keeps years 0-99 as they are
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Same day n months later; the 31st becomes the month's last day. */
export function addMonths(s: string, n: number): string {
  const [y, m, d] = parts(s);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  return iso(ny, nm, Math.min(d, daysIn(ny, nm)));
}

export const daysBetween = (a: string, b: string) => {
  const [y1, m1, d1] = parts(a);
  const [y2, m2, d2] = parts(b);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
};

export const weekday = (s: string) => {
  const [y, m, d] = parts(s);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const MON = MONTHS.map((m) => m.slice(0, 3));
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "30 Nov", or "30 Nov 2025" when not this year. */
export function shortDate(s: string, now = today()): string {
  const [y, m, d] = parts(s);
  return y === +now.slice(0, 4) ? `${d} ${MON[m - 1]}` : `${d} ${MON[m - 1]} ${y}`;
}

/**
 * "2 Dec, 11:27 pm": the entry's day as a date (never "Today"), and its time when it
 * was made on that day. `anyDay` (a new entry) shows the time now on whatever day was
 * picked, as Money Manager does.
 */
export function whenLabel(date: string, madeAt?: number, now = today(), anyDay = false): string {
  const day = shortDate(date, now);
  return madeAt && (anyDay || today(new Date(madeAt)) === date) ? `${day}, ${clock(madeAt)}` : day;
}

/** "03/12/2026 (Thu)", as Money Manager writes an entry's date. */
export function mmDate(s: string): string {
  return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} (${DAYS[weekday(s)]})`;
}

/** The moment a day's clock shows hour:minute, on this phone's time. */
export function atTime(date: string, hour: number, minute: number): number {
  const [y, m, d] = parts(date);
  return new Date(y, m - 1, d, hour, minute).getTime();
}

/** "Today", "Yesterday", or "Sun 30". */
export function dayHead(s: string, now = today()): string {
  if (s === now) return 'Today';
  if (s === addDays(now, -1)) return 'Yesterday';
  return `${DAYS[weekday(s)]} ${+s.slice(8, 10)}`;
}

// ---------------------------------------------------------------- periods (your "month")

export interface Period {
  start: string;
  end: string;
  /** "November" */
  label: string;
  year: number;
  /** "25 Oct – 24 Nov" when the month does not start on the 1st, else "". */
  range: string;
}

/** The period that contains `s`, for a month that starts on day `startDay` (1-28). */
export function periodAt(s: string, startDay = 1): Period {
  const sd = Math.min(Math.max(Math.round(startDay) || 1, 1), 28);
  const [y, m, d] = parts(s);
  const start = d >= sd ? iso(y, m, sd) : addMonths(iso(y, m, sd), -1);
  const end = addDays(addMonths(start, 1), -1);
  // Up to the 15th the period is named after the month it starts in, after that
  // after the month it ends in (salary on the 25th pays for the next month).
  const named = sd > 15 ? end : start;
  const [ny, nm] = parts(named);
  return {
    start,
    end,
    label: MONTHS[nm - 1],
    year: ny,
    range: sd === 1 ? '' : `${shortDate(start, start)} – ${shortDate(end, end)}`,
  };
}

export const shiftPeriod = (p: Period, n: number, startDay = 1) => periodAt(addMonths(p.start, n), startDay);

/** The period named after month m (1-12) of year y. */
export function namedPeriod(y: number, m: number, startDay = 1): Period {
  const sd = Math.min(Math.max(Math.round(startDay) || 1, 1), 28);
  return periodAt(iso(y, m, sd > 15 ? sd - 1 : sd), sd);
}

/** Whole months from the month of a to the month of b. */
export function monthDiff(a: string, b: string): number {
  const [ya, ma] = parts(a);
  const [yb, mb] = parts(b);
  return yb * 12 + mb - (ya * 12 + ma);
}

export const inRange = (t: { date: string }, start: string, end: string) => t.date >= start && t.date <= end;

// ---------------------------------------------------------------- amounts

/** What an entry adds to spending or income: your share for a split. */
export const statAmount = (t: Txn) => (t.split ? t.split.share : t.amount);

/** Transfers and balance fixes move money between your own pockets: not spending, not income. */
export const counts = (t: Txn) => t.kind !== 'transfer' && !t.adjust;

export function totals(txns: Txn[], start: string, end: string): { income: number; expense: number } {
  let income = 0;
  let expense = 0;
  for (const t of txns) {
    if (!counts(t) || !inRange(t, start, end)) continue;
    if (t.kind === 'income') income += statAmount(t);
    else expense += statAmount(t);
  }
  return { income, expense };
}

export interface MonthFigures {
  income: number;
  /** The month's own spending: every expense except those paid from savings. */
  expense: number;
  /** Spent this month from money kept from earlier months. */
  savings: number;
  /** Left over from all months before this one. 0 unless carry-over is on. */
  carried: number;
  /**
   * Without carry-over: income minus the month's own spending, so a purchase paid
   * from savings never turns the month negative. With it: carried + income - all spending.
   */
  left: number;
}

/** The figures at the top of a month. */
export function monthFigures(txns: Txn[], start: string, end: string, carry = false): MonthFigures {
  let income = 0;
  let expense = 0;
  let savings = 0;
  let carried = 0;
  for (const t of txns) {
    if (!counts(t) || t.date > end) continue;
    const v = statAmount(t);
    if (t.date < start) {
      if (carry) carried += t.kind === 'income' ? v : -v;
    } else if (t.kind === 'income') income += v;
    else if (t.savings) savings += v;
    else expense += v;
  }
  return { income, expense, savings, carried, left: carry ? carried + income - expense - savings : income - expense };
}

/** How an entry moves one account (0 if it does not touch it). */
export function effectOn(t: Txn, accountId: string): number {
  if (t.kind === 'income') return t.account === accountId ? t.amount : 0;
  if (t.kind === 'expense') return t.account === accountId ? -t.amount : 0;
  let v = 0;
  if (t.account === accountId) v -= t.amount;
  if (t.to === accountId) v += t.amount;
  return v;
}

export function balances(book: Pick<Book, 'accounts' | 'txns'>, until?: string): Record<string, number> {
  // No prototype, so an id like "__proto__" or "toString" is just a key.
  const out: Record<string, number> = Object.create(null);
  for (const a of book.accounts) out[a.id] = a.start;
  for (const t of book.txns) {
    if (until && t.date > until) continue;
    if (t.kind === 'income') {
      if (t.account in out) out[t.account] += t.amount;
    } else if (t.kind === 'expense') {
      if (t.account in out) out[t.account] -= t.amount;
    } else {
      if (t.account in out) out[t.account] -= t.amount;
      if (t.to && t.to in out) out[t.to] += t.amount;
    }
  }
  return out;
}

export function netWorth(accounts: Account[], bal: Record<string, number>) {
  let assets = 0;
  let debts = 0;
  // Hidden accounts still count: hiding is about lists, not about what you own or owe.
  for (const a of accounts) {
    const v = bal[a.id] ?? 0;
    if (v >= 0) assets += v;
    else debts += -v;
  }
  return { assets, debts, net: assets - debts };
}

/** The next due date for a card due on `day`, on or after today. */
export function nextDue(day: number, now = today()): string {
  const [y, m] = parts(now);
  const thisMonth = iso(y, m, Math.min(day, daysIn(y, m)));
  if (thisMonth >= now) return thisMonth;
  const nm = addMonths(iso(y, m, 1), 1);
  const [ny, nmm] = parts(nm);
  return iso(ny, nmm, Math.min(day, daysIn(ny, nmm)));
}

// ---------------------------------------------------------------- lists

export interface Day {
  date: string;
  items: Txn[];
  out: number;
  in: number;
}

const newestFirst = (a: Txn, b: Txn) => (a.date === b.date ? b.created - a.created : a.date < b.date ? 1 : -1);

export function sortTxns(txns: Txn[]): Txn[] {
  return [...txns].sort(newestFirst);
}

/** Entries grouped by day, newest first, with what went out and came in. */
export function byDay(txns: Txn[]): Day[] {
  const days: Day[] = [];
  let cur: Day | null = null;
  for (const t of sortTxns(txns)) {
    if (!cur || cur.date !== t.date) {
      cur = { date: t.date, items: [], out: 0, in: 0 };
      days.push(cur);
    }
    cur.items.push(t);
    if (counts(t)) {
      if (t.kind === 'expense') cur.out += statAmount(t);
      else if (t.kind === 'income') cur.in += statAmount(t);
    }
  }
  return days;
}

export interface CatTotal {
  cat: string;
  amount: number;
  count: number;
}

/** `ownOnly` leaves out what was paid from savings (budgets count only the month's own spending). */
export function byCategory(txns: Txn[], kind: CatKind, start: string, end: string, ownOnly = false): CatTotal[] {
  const map = new Map<string, CatTotal>();
  for (const t of txns) {
    if (t.kind !== kind || !counts(t) || !inRange(t, start, end) || (ownOnly && t.savings)) continue;
    const key = t.cat ?? '';
    const row = map.get(key) ?? { cat: key, amount: 0, count: 0 };
    row.amount += statAmount(t);
    row.count += 1;
    map.set(key, row);
  }
  return [...map.values()].filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount || a.cat.localeCompare(b.cat));
}

/** Categories ordered by how often they were used in the last 90 days, then by their list order. */
export function rankCats<T extends { id: string }>(cats: T[], txns: Txn[], now = today()): T[] {
  const since = addDays(now, -90);
  const uses = new Map<string, number>();
  for (const t of txns) if (t.cat && t.date >= since) uses.set(t.cat, (uses.get(t.cat) ?? 0) + 1);
  return cats
    .map((c, i) => ({ c, i, n: uses.get(c.id) ?? 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map((x) => x.c);
}

// ---------------------------------------------------------------- budget

export interface BudgetLine {
  cat: string;
  limit: number;
  spent: number;
}

export interface BudgetView {
  /** true: one limit for all spending; false: only the categories with a budget. */
  whole: boolean;
  limit: number;
  spent: number;
  /** What can still be spent. Per category, one category's overspend never eats another's room. */
  left: number;
  /** Total spent over the limits. */
  over: number;
  /** Days left in the period, today included. 0 when the period is over. */
  daysLeft: number;
  perDay: number;
  lines: BudgetLine[];
}

export function budgetView(budget: Budget, txns: Txn[], p: Period, now = today()): BudgetView | null {
  const cats = Object.entries(budget.cats).filter(([, v]) => v > 0);
  if (!budget.total && cats.length === 0) return null;
  const spentBy = new Map(byCategory(txns, 'expense', p.start, p.end, true).map((c) => [c.cat, c.amount]));
  const lines = cats
    .map(([cat, limit]) => ({ cat, limit, spent: spentBy.get(cat) ?? 0 }))
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit);
  const whole = !!budget.total;
  const limit = whole ? budget.total! : cats.reduce((s, [, v]) => s + v, 0);
  const spent = whole ? [...spentBy.values()].reduce((s, v) => s + v, 0) : lines.reduce((s, l) => s + l.spent, 0);
  const left = whole ? Math.max(0, limit - spent) : lines.reduce((s, l) => s + Math.max(0, l.limit - l.spent), 0);
  const over = whole ? Math.max(0, spent - limit) : lines.reduce((s, l) => s + Math.max(0, l.spent - l.limit), 0);
  const daysLeft = now > p.end ? 0 : now < p.start ? daysBetween(p.start, p.end) + 1 : daysBetween(now, p.end) + 1;
  // Whole rupees: "80.64 a day" is noise.
  const perDay = daysLeft > 0 && left > 0 ? Math.floor(left / daysLeft / 100) * 100 : 0;
  return { whole, limit, spent, left, over, daysLeft, perDay, lines };
}

// ---------------------------------------------------------------- repeating entries

export function nthDate(r: Pick<Repeat, 'anchor' | 'every'>, n: number): string {
  switch (r.every) {
    case 'day':
      return addDays(r.anchor, n);
    case 'week':
      return addDays(r.anchor, 7 * n);
    case 'month':
      return addMonths(r.anchor, n);
    case 'year':
      return addMonths(r.anchor, 12 * n);
  }
}

export const nextOf = (r: Repeat) => nthDate(r, r.done);

/**
 * Entries that came due since the app last ran, up to and including `now`.
 * Returns the new entries and the rules with their counts moved on.
 * At most 400 entries per rule, so a daily rule left for years cannot flood the list.
 */
export function dueRepeats(
  repeats: Repeat[],
  now: string,
  make: (r: Repeat, date: string, i: number) => Txn,
): { txns: Txn[]; repeats: Repeat[] } {
  const txns: Txn[] = [];
  let changed = false;
  const next = repeats.map((r) => {
    let done = r.done;
    let guard = 0;
    // Dates past year 9999 stop being 10 characters and would sort wrongly.
    while (nthDate(r, done) <= now && nthDate(r, done).length === 10 && guard < 400) {
      txns.push(make(r, nthDate(r, done), guard));
      done += 1;
      guard += 1;
    }
    if (done === r.done) return r;
    changed = true;
    return { ...r, done };
  });
  return { txns, repeats: changed ? next : repeats };
}

export const everyLabel = (e: Every) =>
  ({ day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Yearly' })[e];

// ---------------------------------------------------------------- search

export function matches(t: Txn, q: string, names: { cat: (id?: string) => string; account: (id: string) => string }) {
  if (!q) return true;
  const needle = q.toLowerCase();
  const hay = [t.note, t.desc ?? '', names.cat(t.cat), names.account(t.account), t.to ? names.account(t.to) : '', t.split?.group ?? '', t.place?.name ?? '']
    .join(' ')
    .toLowerCase();
  if (hay.includes(needle)) return true;
  // "850" or "1,200" finds the amount
  const digits = needle.replace(/[,\s]/g, '');
  if (/^\d+(\.\d{1,2})?$/.test(digits)) {
    const paisa = Math.round(parseFloat(digits) * 100);
    if (t.amount === paisa || statAmount(t) === paisa) return true;
    // A whole number also finds amounts with paisa: "5000" finds 5,000.50.
    if (!digits.includes('.')) return Math.floor(t.amount / 100) === paisa / 100 || Math.floor(statAmount(t) / 100) === paisa / 100;
  }
  return false;
}
