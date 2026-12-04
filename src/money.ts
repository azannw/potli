// Money is whole paisa (integers) everywhere. Decimals only exist at the edges:
// parsing what the user types and formatting what they read.
import { finds, readQuery, type Findable } from './book/find';

/** equal: the amount is shared evenly. exact: each person's amount is typed in. */
export type SplitMode = 'equal' | 'exact';

export interface Member {
  id: string;
  name: string;
  uid?: string;
  order: number;
}

export interface ExpenseEntry {
  id: string;
  type: 'expense';
  title: string;
  amount: number; // paisa
  paidBy: string; // member id
  mode: SplitMode;
  values: Record<string, number>; // exact mode: the paisa typed in per member
  owed: Record<string, number>; // paisa per member, sums to amount
  note?: string;
  date: string; // YYYY-MM-DD
  createdAt?: number;
}

export interface PaymentEntry {
  id: string;
  type: 'payment';
  amount: number; // paisa
  from: string; // member who paid
  to: string; // member who received
  note?: string;
  date: string;
  createdAt?: number;
}

export type Entry = ExpenseEntry | PaymentEntry;

/** "1,250.50" or "1250" -> paisa. Returns null for anything that is not a positive-or-zero amount. */
export function parseRupees(text: string): number | null {
  const clean = text.replace(/,/g, '').trim();
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null;
  const [whole, frac = ''] = clean.split('.');
  if (whole.replace(/^0+/, '').length > 9) return null; // over Rs 999,999,999: not a real amount
  return parseInt(whole, 10) * 100 + parseInt((frac + '00').slice(0, 2), 10);
}

/** 5080000 -> "50,800"; 33334 -> "333.34". */
export function plain(paisa: number): string {
  const abs = Math.abs(paisa);
  const rupees = Math.floor(abs / 100);
  const rest = abs % 100;
  const s = rupees.toLocaleString('en-US');
  return rest === 0 ? s : `${s}.${String(rest).padStart(2, '0')}`;
}

export const rs = (paisa: number) => `Rs ${plain(paisa)}`;

/** Money in a list, as Money Manager writes it: "Rs. 2,500.00", always with the paisa. */
export function rsx(paisa: number): string {
  const abs = Math.abs(paisa);
  return `Rs. ${paisa < 0 ? '−' : ''}${Math.floor(abs / 100).toLocaleString('en-US')}.${String(abs % 100).padStart(2, '0')}`;
}

/** "5:40 pm" */
export function clock(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** Live formatting for an amount field: "12500.5" -> "12,500.5" while typing. */
export function typingAmount(text: string): string {
  const clean = text.replace(/[^0-9.]/g, '');
  const [whole, ...rest] = clean.split('.');
  const frac = rest.length ? '.' + rest.join('').slice(0, 2) : '';
  const w = whole.replace(/^0+(?=\d)/, '').slice(0, 9);
  return (w ? Number(w).toLocaleString('en-US') : frac ? '0' : '') + frac;
}

/** +50,800 / −22,400 / 0 (true minus sign, reads better than a hyphen). */
export function signed(paisa: number): string {
  if (paisa === 0) return '0';
  return (paisa > 0 ? '+' : '−') + plain(paisa);
}

/**
 * Split `total` by weights so the parts are whole paisa and add up exactly.
 * Largest remainder: floor everything, then hand the leftover paisa to the biggest
 * fractions (ties go to the earlier member, so the result never depends on luck).
 */
export function allocate(total: number, weights: Array<[string, number]>): Record<string, number> {
  const out: Record<string, number> = {};
  const sum = weights.reduce((s, [, w]) => s + w, 0);
  if (sum <= 0 || total <= 0) {
    weights.forEach(([id]) => (out[id] = 0));
    return out;
  }
  const parts = weights.map(([id, w], i) => {
    const raw = (total * w) / sum;
    return { id, i, floor: Math.floor(raw), frac: raw - Math.floor(raw) };
  });
  let left = total - parts.reduce((s, p) => s + p.floor, 0);
  [...parts]
    .sort((a, b) => b.frac - a.frac || a.i - b.i)
    .forEach((p) => {
      if (left > 0) {
        p.floor += 1;
        left -= 1;
      }
    });
  parts.forEach((p) => (out[p.id] = p.floor));
  return out;
}

export interface SplitResult {
  owed: Record<string, number>;
  ok: boolean;
  status: string;
}

/**
 * Work out each person's share of `total` (paisa) among `people`.
 * equal: shared evenly, leftover paisa go to the first people in the list.
 * exact: `values` holds the paisa typed in per person; they must add up to the total.
 * `status` is empty when there is nothing to say.
 */
export function computeSplit(
  total: number,
  mode: SplitMode,
  people: string[],
  values: Record<string, number>,
): SplitResult {
  people = [...new Set(people)]; // one share per person, even if a list repeats someone
  if (total <= 0) return { owed: {}, ok: false, status: '' };
  if (people.length === 0) return { owed: {}, ok: false, status: 'Pick who it was for' };

  if (mode === 'equal') {
    return { owed: allocate(total, people.map((id) => [id, 1])), ok: true, status: '' };
  }

  const owed: Record<string, number> = {};
  let sum = 0;
  people.forEach((id) => {
    owed[id] = Math.max(0, Math.round(values[id] ?? 0));
    sum += owed[id];
  });
  const left = total - sum;
  if (left === 0) return { owed, ok: true, status: '' };
  return { owed, ok: false, status: left > 0 ? `${rs(left)} left` : `${rs(-left)} too much` };
}

/**
 * By amount, typed top to bottom: one person's amount was typed, and what is left
 * after them and everyone above them is shared equally by everyone below. No one
 * above changes. `order` is the people chosen, in the order they are listed.
 */
export function fillBelow(total: number, order: string[], typed: Record<string, string>, id: string, text: string): Record<string, string> {
  const next = { ...typed, [id]: text };
  const at = order.indexOf(id);
  const below = order.slice(at + 1);
  if (total <= 0 || at < 0 || below.length === 0) return next;
  const above = order.slice(0, at + 1).reduce((sum, k) => sum + (parseRupees((next[k] ?? '').trim() || '0') ?? 0), 0);
  const left = Math.max(0, total - above);
  const shares = left > 0 ? computeSplit(left, 'equal', below, {}).owed : {};
  below.forEach((k) => (next[k] = plain(shares[k] ?? 0).replace(/,/g, '')));
  return next;
}

/** "Omar Ali" -> "Omar": the first word, for small spaces like the member circles. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

/** Net per member: positive = gets money back, negative = owes. Always sums to zero. */
export function balances(members: Member[], entries: Entry[]): Record<string, number> {
  const bal: Record<string, number> = {};
  members.forEach((m) => (bal[m.id] = 0));
  for (const e of entries) {
    if (e.type === 'expense') {
      bal[e.paidBy] = (bal[e.paidBy] ?? 0) + e.amount;
      for (const [id, share] of Object.entries(e.owed)) bal[id] = (bal[id] ?? 0) - share;
    } else {
      bal[e.from] = (bal[e.from] ?? 0) + e.amount;
      bal[e.to] = (bal[e.to] ?? 0) - e.amount;
    }
  }
  return bal;
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

/** Fewest-ish payments that settle everyone: biggest debtor pays biggest creditor, repeat. */
export function settleUp(bal: Record<string, number>, order: string[] = Object.keys(bal)): Transfer[] {
  const rank = (id: string) => order.indexOf(id);
  const debt = Object.entries(bal)
    .filter(([, v]) => v < 0)
    .map(([id, v]) => ({ id, v: -v }));
  const cred = Object.entries(bal)
    .filter(([, v]) => v > 0)
    .map(([id, v]) => ({ id, v }));
  const byBig = (a: { id: string; v: number }, b: { id: string; v: number }) => b.v - a.v || rank(a.id) - rank(b.id);
  const out: Transfer[] = [];
  debt.sort(byBig);
  cred.sort(byBig);
  while (debt.length && cred.length) {
    const d = debt[0];
    const c = cred[0];
    const amount = Math.min(d.v, c.v);
    if (amount > 0) out.push({ from: d.id, to: c.id, amount });
    d.v -= amount;
    c.v -= amount;
    if (d.v === 0) debt.shift();
    if (c.v === 0) cred.shift();
    debt.sort(byBig);
    cred.sort(byBig);
  }
  return out;
}

// ---- dates (local, YYYY-MM-DD) ----

export function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDay(new Date(y, m - 1, d + days));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function dayLabel(iso: string, today = isoDay(new Date())): string {
  if (iso === today) return 'Today';
  if (iso === addDays(today, -1)) return 'Yesterday';
  const [y, m, d] = iso.split('-').map(Number);
  const sameYear = today.slice(0, 4) === String(y);
  return `${d} ${MONTHS[m - 1]}${sameYear ? '' : ` ${y}`}`;
}

export function monthName(iso: string): string {
  return MONTHS_LONG[Number(iso.slice(5, 7)) - 1];
}

/** Typing an amount that may start with a minus: "-20000" stays negative. */
export function typingSigned(text: string): string {
  const neg = /^\s*[-\u2212]/.test(text);
  const rest = typingAmount(text.replace(/[-\u2212]/g, ''));
  return neg ? `-${rest}` : rest;
}

/** "-20,000.50" -> paisa, keeping the sign; null if not an amount. */
export function parseSigned(text: string): number | null {
  const t = text.trim();
  const neg = t.startsWith('-');
  const v = parseRupees(neg ? t.slice(1) : t);
  return v === null ? null : neg ? -v : v;
}

/**
 * What a group's payment search can see: the expense's title and note, who paid (or
 * who paid whom), every figure the row shows (the bill, your share, what you get back),
 * the date, and the time when it was entered that same day (as the entry shows it).
 */
export function entryFindable(e: Entry, name: (id: string) => string, me?: string): Findable {
  const at = e.createdAt && isoDay(new Date(e.createdAt)) === e.date ? e.createdAt : undefined;
  if (e.type === 'payment') return { texts: [e.note ?? '', name(e.from), name(e.to)], amounts: [e.amount], date: e.date, at };
  const mine = me ? e.owed[me] ?? 0 : 0;
  const amounts = [e.amount];
  if (mine) amounts.push(mine);
  if (me && e.paidBy === me && e.amount > mine) amounts.push(e.amount - mine);
  return { texts: [e.title, e.note ?? '', name(e.paidBy)], amounts, date: e.date, at };
}

/** One entry against what was typed. A list reads the query once with readQuery and calls finds. */
export function entryMatches(e: Entry, q: string, name: (id: string) => string, me?: string): boolean {
  return finds(readQuery(q), entryFindable(e, name, me));
}
