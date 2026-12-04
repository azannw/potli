// Potli's money rules, the same as the app's (src/book/calc.ts), so Claude's sums
// and the phone's sums are the same sums. Pure: takes the book PC Manager sends.

/** Money is whole paisa everywhere; Claude reads and writes rupees. */
export const toRupees = (paisa) => Math.round(paisa) / 100;
export function toPaisa(rupees) {
  const p = Math.round(Number(rupees) * 100);
  return Number.isSafeInteger(p) ? p : NaN;
}

const pad = (n) => String(n).padStart(2, '0');
export const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export function today(now = new Date()) {
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}
export const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

function parts(s) {
  return [+s.slice(0, 4), +s.slice(5, 7), +s.slice(8, 10)];
}
function addMonths(s, n) {
  const [y, m, d] = parts(s);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, Math.min(d, last));
}
function addDays(s, n) {
  const [y, m, d] = parts(s);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** The money month a day is in: from the day it starts (Settings, 1 to 28) to the day before the next. */
export function monthOf(day, startDay = 1) {
  const sd = Math.min(Math.max(Math.round(startDay) || 1, 1), 28);
  const [y, m, d] = parts(day);
  const start = d >= sd ? iso(y, m, sd) : addMonths(iso(y, m, sd), -1);
  return { from: start, to: addDays(addMonths(start, 1), -1) };
}

/** Counted as spending or income: not a transfer, not a balance adjustment or a group pay-back. */
export const counts = (t) => t.kind !== 'transfer' && !t.adjust;
/** A bill split with a group counts only your share. */
export const counted = (t) => (t.split ? t.split.share : t.amount);

/** What each account holds now: its start, plus money in, minus money out. */
export function balances(book) {
  const out = Object.create(null);
  for (const a of book.accounts) out[a.id] = a.start;
  for (const t of book.txns) {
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

export function names(book) {
  const acc = new Map(book.accounts.map((a) => [a.id, a.name]));
  const cat = new Map(book.cats.map((c) => [c.id, c.name]));
  return { account: (id) => acc.get(id) ?? (id ? 'Unknown account' : ''), cat: (id) => cat.get(id) ?? 'Other' };
}

/** One entry as Claude reads it. */
export function show(book, t, n = names(book)) {
  const out = { id: t.id, date: t.date, kind: t.kind, amount: toRupees(t.amount) };
  if (t.split) out.your_share = toRupees(t.split.share);
  if (t.kind === 'transfer') {
    out.from_account = n.account(t.account);
    out.to_account = n.account(t.to);
  } else {
    out.account = n.account(t.account);
    if (t.adjust) out.type = t.pay ? 'paid back (not counted)' : 'balance adjustment (not counted)';
    else out.category = n.cat(t.cat);
  }
  if (t.note) out.note = t.note;
  if (t.desc) out.description = t.desc;
  if (t.savings) out.from_savings = true;
  if (t.split) out.group = t.split.group;
  if (t.pay) out.group = t.pay.group;
  if (t.repeat) out.repeats = true;
  if (t.fresh) out.new_from_notification = true;
  return out;
}

const inRange = (t, from, to) => (!from || t.date >= from) && (!to || t.date <= to);
const byNewest = (a, b) => (a.date === b.date ? (b.created ?? 0) - (a.created ?? 0) : a.date < b.date ? 1 : -1);

/** The month (or any range) in numbers: what came in, what went out, by category, and the accounts now. */
export function overview(book, from, to) {
  const n = names(book);
  let income = 0;
  let spent = 0;
  const cats = new Map();
  const incomeCats = new Map();
  for (const t of book.txns) {
    if (!counts(t) || !inRange(t, from, to)) continue;
    const v = counted(t);
    const key = t.cat ?? '';
    if (t.kind === 'income') {
      income += v;
      incomeCats.set(key, (incomeCats.get(key) ?? 0) + v);
    } else {
      spent += v;
      cats.set(key, (cats.get(key) ?? 0) + v);
    }
  }
  const rows = (m, total) =>
    [...m.entries()]
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id, v]) => ({ category: n.cat(id || undefined), amount: toRupees(v), share: total ? `${Math.round((v / total) * 100)}%` : '0%' }));
  const bal = balances(book);
  const budget = book.budget ?? { cats: {} };
  const spentBy = new Map([...cats.entries()].map(([id, v]) => [id, v]));
  const budgets = [];
  if (budget.total) budgets.push({ category: 'Whole month', budget: toRupees(budget.total), spent: toRupees(spent), left: toRupees(budget.total - spent) });
  for (const [id, b] of Object.entries(budget.cats ?? {})) {
    const s = spentBy.get(id) ?? 0;
    budgets.push({ category: n.cat(id), budget: toRupees(b), spent: toRupees(s), left: toRupees(b - s) });
  }
  return {
    from,
    to,
    income: toRupees(income),
    spent: toRupees(spent),
    left: toRupees(income - spent),
    spending_by_category: rows(cats, spent),
    income_by_category: rows(incomeCats, income),
    ...(budgets.length ? { budgets } : {}),
    accounts_now: book.accounts.filter((a) => !a.hidden).map((a) => ({ account: a.name, balance: toRupees(bal[a.id] ?? 0) })),
    note: 'Transfers, balance adjustments and group pay-backs are not counted. A split bill counts only your share.',
  };
}

/** Entries that match every filter given, newest first. */
export function find(book, f = {}) {
  const n = names(book);
  const text = (f.text ?? '').trim().toLowerCase();
  const cat = f.category ? matchName(book.cats, f.category) : null;
  const acc = f.account ? matchName(book.accounts, f.account) : null;
  if (f.category && !cat) return { error: `No category called "${f.category}". Categories: ${book.cats.filter((c) => !c.hidden).map((c) => c.name).join(', ')}` };
  if (f.account && !acc) return { error: `No account called "${f.account}". Accounts: ${book.accounts.filter((a) => !a.hidden).map((a) => a.name).join(', ')}` };
  const min = f.min_amount != null ? toPaisa(f.min_amount) : null;
  const max = f.max_amount != null ? toPaisa(f.max_amount) : null;
  const hits = book.txns
    .filter((t) => inRange(t, f.from, f.to))
    .filter((t) => !f.kind || t.kind === f.kind)
    .filter((t) => !cat || t.cat === cat.id)
    .filter((t) => !acc || t.account === acc.id || t.to === acc.id)
    .filter((t) => min == null || t.amount >= min)
    .filter((t) => max == null || t.amount <= max)
    .filter((t) => !text || [t.note, t.desc ?? '', n.cat(t.cat), n.account(t.account), t.split?.group ?? '', t.pay?.group ?? ''].join(' ').toLowerCase().includes(text))
    .sort(byNewest);
  const limit = Math.min(Math.max(f.limit ?? 50, 1), 500);
  return { found: hits.length, shown: Math.min(hits.length, limit), entries: hits.slice(0, limit).map((t) => show(book, t, n)) };
}

/** A name as people type it: any case, or the start of a name when only one fits. */
export function matchName(list, typed) {
  const q = String(typed).trim().toLowerCase();
  if (!q) return null;
  const live = list.filter((x) => !x.hidden);
  const exact = live.find((x) => x.name.toLowerCase() === q) ?? list.find((x) => x.name.toLowerCase() === q);
  if (exact) return exact;
  const starts = live.filter((x) => x.name.toLowerCase().startsWith(q));
  return starts.length === 1 ? starts[0] : null;
}

/**
 * What to send the phone for a new or changed entry, from what Claude asked for.
 * Returns { body } or { error } in words Claude can pass on.
 */
export function entryBody(book, a, cur) {
  const kind = a.kind ?? cur?.kind;
  if (!['expense', 'income', 'transfer'].includes(kind)) return { error: 'kind must be expense, income or transfer' };
  const body = {};
  if (a.kind) body.kind = a.kind;
  if (a.amount != null) {
    const p = toPaisa(a.amount);
    if (!(p > 0)) return { error: 'amount must be a number above 0, in rupees' };
    body.amount = p;
  } else if (!cur) return { error: 'amount is needed' };
  if (a.date != null) {
    if (!isDay(a.date)) return { error: 'date must look like 2026-12-05' };
    body.date = a.date;
  } else if (!cur) body.date = today();
  const accountList = () => book.accounts.filter((x) => !x.hidden).map((x) => x.name).join(', ');
  const acc = kind === 'transfer' ? a.from_account ?? a.account : a.account;
  if (acc != null) {
    const found = matchName(book.accounts, acc);
    if (!found) return { error: `No account called "${acc}". Accounts: ${accountList()}` };
    body.account = found.id;
  } else if (!cur) return { error: `account is needed. Accounts: ${accountList()}` };
  if (kind === 'transfer') {
    if (a.to_account != null) {
      const to = matchName(book.accounts, a.to_account);
      if (!to) return { error: `No account called "${a.to_account}". Accounts: ${accountList()}` };
      body.to = to.id;
    } else if (!cur || cur.kind !== 'transfer') return { error: `to_account is needed for a transfer. Accounts: ${accountList()}` };
    const from = body.account ?? cur?.account;
    if ((body.to ?? cur?.to) === from) return { error: 'A transfer needs two different accounts' };
  } else {
    const cats = book.cats.filter((c) => c.kind === kind);
    if (a.category != null) {
      const c = matchName(cats, a.category);
      if (!c) return { error: `No ${kind} category called "${a.category}". Categories: ${cats.filter((x) => !x.hidden).map((x) => x.name).join(', ')}` };
      body.cat = c.id;
    } else if (!cur || cur.kind !== kind) {
      // No category given: Other, as the phone does.
      const other = matchName(cats, 'Other') ?? cats[cats.length - 1];
      if (other) body.cat = other.id;
    }
  }
  if (a.note != null) body.note = String(a.note).slice(0, 200);
  else if (!cur) body.note = '';
  return { body };
}
