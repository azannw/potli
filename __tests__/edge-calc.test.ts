// Edge cases for the book maths (src/book/calc.ts) and the keypad (src/book/keypad.ts).
// A failing test here documents a bug; see the comment on each one.
import {
  addDays,
  addMonths,
  balances,
  budgetView,
  byCategory,
  byDay,
  daysBetween,
  dueRepeats,
  effectOn,
  MONTHS,
  matches,
  netWorth,
  nextDue,
  nthDate,
  periodAt,
  rankCats,
  shiftPeriod,
  sortTxns,
  totals,
} from '../src/book/calc';
import { dividesByZero, evalExpr, pressKey, showExpr, toKeys, type Key } from '../src/book/keypad';
import type { Account, Repeat, Txn } from '../src/book/model';
import { plain } from '../src/money';

let n = 0;
const t = (p: Partial<Txn> & Pick<Txn, 'kind' | 'amount' | 'date'>): Txn => ({
  id: `t${++n}`,
  account: 'cash',
  note: '',
  created: n,
  ...p,
});

const accounts: Account[] = [
  { id: 'cash', name: 'Cash', group: 'cash', start: 10000 },
  { id: 'bank', name: 'Bank', group: 'bank', start: 500000 },
  { id: 'card', name: 'Card', group: 'card', start: -20000 },
];

// Small deterministic random numbers, so a failure is reproducible.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX = 99999999999; // Rs 999,999,999.99, the largest amount the book keeps

describe('dates', () => {
  test('addDays across year ends and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2025-02-28', 1)).toBe('2025-03-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2100-02-28', 1)).toBe('2100-03-01'); // 2100 is not a leap year
    expect(addDays('2000-02-28', 1)).toBe('2000-02-29'); // 2000 is
    expect(addDays('2026-01-01', 365)).toBe('2027-01-01');
    expect(addDays('2024-01-01', 366)).toBe('2025-01-01');
    expect(addDays('2026-06-15', 0)).toBe('2026-06-15');
  });

  test('addMonths clamps the day and crosses years both ways', () => {
    expect(addMonths('2026-12-31', 2)).toBe('2027-02-28');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2024-03-31', -1)).toBe('2024-02-29');
    expect(addMonths('2026-05-31', 1)).toBe('2026-06-30');
    expect(addMonths('2024-02-29', 12)).toBe('2025-02-28');
    expect(addMonths('2024-02-29', 48)).toBe('2028-02-29');
    expect(addMonths('2026-01-15', -13)).toBe('2024-12-15');
    expect(addMonths('2026-01-15', 0)).toBe('2026-01-15');
    expect(addMonths('2026-12-01', -12 * 30)).toBe('1996-12-01');
  });

  test('daysBetween', () => {
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2027-01-01', '2026-12-31')).toBe(-1);
    expect(daysBetween('2024-02-28', '2024-03-01')).toBe(2);
    expect(daysBetween('2025-02-28', '2025-03-01')).toBe(1);
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365);
    expect(daysBetween('2026-03-29', '2026-03-30')).toBe(1); // a DST date in Europe: no effect
    expect(daysBetween('2026-11-30', '2026-11-30')).toBe(0);
  });

  // BUG (low): cleanBook accepts any 4-digit year, but Date.UTC maps years 0-99 to
  // 1900-1999 and iso() does not pad the year to 4 digits.
  test('dates in years 0001-0099 keep their year', () => {
    expect([addDays('0050-01-01', 1), addMonths('0050-01-31', 1)]).toEqual(['0050-01-02', '0050-02-28']);
  });
});

describe('periods', () => {
  test('calendar months across Dec -> Jan', () => {
    expect(periodAt('2026-12-31')).toMatchObject({ start: '2026-12-01', end: '2026-12-31', label: 'December', year: 2026, range: '' });
    expect(periodAt('2027-01-01')).toMatchObject({ start: '2027-01-01', end: '2027-01-31', label: 'January', year: 2027 });
    expect(periodAt('2024-02-29')).toMatchObject({ start: '2024-02-01', end: '2024-02-29', label: 'February' });
  });

  test('a month starting on the 25th, around New Year', () => {
    expect(periodAt('2027-01-01', 25)).toEqual({
      start: '2026-12-25',
      end: '2027-01-24',
      label: 'January',
      year: 2027,
      range: '25 Dec – 24 Jan',
    });
    expect(periodAt('2026-12-24', 25)).toMatchObject({ start: '2026-11-25', end: '2026-12-24', label: 'December', year: 2026 });
    expect(periodAt('2026-12-20', 20)).toMatchObject({ start: '2026-12-20', end: '2027-01-19', label: 'January', year: 2027 });
  });

  test('a month starting on the 5th is named after its first month, even across New Year', () => {
    expect(periodAt('2027-01-03', 5)).toMatchObject({ start: '2026-12-05', end: '2027-01-04', label: 'December', year: 2026, range: '5 Dec – 4 Jan' });
  });

  test('a month starting on the 28th, in February of a normal and a leap year', () => {
    expect(periodAt('2026-02-27', 28)).toMatchObject({ start: '2026-01-28', end: '2026-02-27', label: 'February', year: 2026 });
    expect(periodAt('2026-02-28', 28)).toMatchObject({ start: '2026-02-28', end: '2026-03-27', label: 'March' });
    expect(periodAt('2024-02-28', 28)).toMatchObject({ start: '2024-02-28', end: '2024-03-27', label: 'March' });
    expect(periodAt('2024-02-29', 28)).toMatchObject({ start: '2024-02-28', end: '2024-03-27' });
    expect(periodAt('2024-02-27', 28)).toMatchObject({ start: '2024-01-28', end: '2024-02-27', label: 'February' });
  });

  test('start days outside 1-28 are clamped', () => {
    const at = (sd: number) => periodAt('2026-03-15', sd).start;
    expect(at(0)).toBe('2026-03-01');
    expect(at(-3)).toBe('2026-03-01');
    expect(at(NaN)).toBe('2026-03-01');
    expect(at(1.4)).toBe('2026-03-01');
    expect(at(29)).toBe('2026-02-28');
    expect(at(31)).toBe('2026-02-28');
    expect(at(27.6)).toBe('2026-02-28');
  });

  test('every start day 1-28: each date sits in its period, periods tile with no gap or overlap, one label per month', () => {
    const bad: string[] = [];
    const monthIndex = (year: number, label: string) => year * 12 + MONTHS.indexOf(label);
    for (let sd = 1; sd <= 28; sd++) {
      for (let d = '2023-01-01'; d <= '2028-12-31'; d = addDays(d, 1)) {
        const p = periodAt(d, sd);
        if (!(p.start <= d && d <= p.end)) bad.push(`${sd} ${d}: outside ${p.start}..${p.end}`);
        if (+p.start.slice(8) !== sd) bad.push(`${sd} ${d}: starts on ${p.start}`);
      }
      let p = periodAt('2023-12-15', sd);
      for (let i = 0; i < 60; i++) {
        const q = shiftPeriod(p, 1, sd);
        if (q.start !== addDays(p.end, 1)) bad.push(`${sd}: gap/overlap ${p.end} -> ${q.start}`);
        const len = daysBetween(q.start, q.end) + 1;
        if (len < 28 || len > 31) bad.push(`${sd}: ${q.start} is ${len} days`);
        if (monthIndex(q.year, q.label) !== monthIndex(p.year, p.label) + 1) bad.push(`${sd}: ${p.label} ${p.year} -> ${q.label} ${q.year}`);
        if (shiftPeriod(q, -1, sd).start !== p.start) bad.push(`${sd}: back from ${q.start} is not ${p.start}`);
        p = q;
      }
    }
    expect(bad).toEqual([]);
  });

  test('range text', () => {
    expect(periodAt('2026-11-30', 1).range).toBe('');
    expect(periodAt('2026-11-30', 2).range).toBe('2 Nov – 1 Dec');
    expect(periodAt('2026-12-30', 25).range).toBe('25 Dec – 24 Jan');
  });

  test('shiftPeriod back across New Year and by a whole year', () => {
    expect(shiftPeriod(periodAt('2027-01-10', 25), -1, 25)).toMatchObject({ start: '2026-11-25', label: 'December', year: 2026 });
    expect(shiftPeriod(periodAt('2027-01-10'), -1)).toMatchObject({ start: '2026-12-01', end: '2026-12-31', year: 2026 });
    expect(shiftPeriod(periodAt('2027-01-10', 25), -12, 25)).toMatchObject({ start: '2025-12-25', label: 'January', year: 2026 });
  });
});

describe('totals, balances, net worth', () => {
  test('period ends are inclusive; the day before and after are not', () => {
    const txns = [
      t({ kind: 'expense', amount: 1, date: '2026-10-31' }),
      t({ kind: 'expense', amount: 10, date: '2026-11-01' }),
      t({ kind: 'expense', amount: 100, date: '2026-11-30' }),
      t({ kind: 'expense', amount: 1000, date: '2026-12-01' }),
    ];
    expect(totals(txns, '2026-11-01', '2026-11-30')).toEqual({ income: 0, expense: 110 });
  });

  test('adjustments of either kind, and transfers, are never income or spending', () => {
    const txns = [
      t({ kind: 'income', amount: 500, date: '2026-11-05', adjust: true }),
      t({ kind: 'expense', amount: 700, date: '2026-11-05', adjust: true }),
      t({ kind: 'transfer', amount: 900, date: '2026-11-05', account: 'bank', to: 'cash' }),
    ];
    expect(totals(txns, '2026-11-01', '2026-11-30')).toEqual({ income: 0, expense: 0 });
    expect(byDay(txns)[0]).toMatchObject({ out: 0, in: 0 });
  });

  test('huge amounts add up exactly', () => {
    const txns = Array.from({ length: 1000 }, () => t({ kind: 'expense', amount: MAX, date: '2026-11-15' }));
    expect(totals(txns, '2026-11-01', '2026-11-30').expense).toBe(MAX * 1000);
    expect(balances({ accounts, txns }).cash).toBe(10000 - MAX * 1000);
  });

  test('effectOn agrees with balances for every account', () => {
    const r = rng(7);
    const ids = ['cash', 'bank', 'card'];
    const pick = () => ids[Math.floor(r() * 3)];
    const txns: Txn[] = [];
    for (let i = 0; i < 300; i++) {
      const kind = (['expense', 'income', 'transfer'] as const)[Math.floor(r() * 3)];
      const from = pick();
      let to = pick();
      if (to === from) to = ids[(ids.indexOf(from) + 1) % 3];
      txns.push(t({ kind, amount: 1 + Math.floor(r() * MAX), date: '2026-11-15', account: from, ...(kind === 'transfer' ? { to } : {}) }));
    }
    const b = balances({ accounts, txns });
    for (const a of accounts) expect(b[a.id]).toBe(a.start + txns.reduce((s, x) => s + effectOn(x, a.id), 0));
    // Transfers only move money: the total over all accounts is the start plus income minus spending.
    const startSum = accounts.reduce((s, a) => s + a.start, 0);
    const flow = txns.reduce((s, x) => s + (x.kind === 'income' ? x.amount : x.kind === 'expense' ? -x.amount : 0), 0);
    expect(b.cash + b.bank + b.card).toBe(startSum + flow);
  });

  test('a transfer to an unrelated account does not touch the others', () => {
    const x = t({ kind: 'transfer', amount: 500, date: '2026-11-01', account: 'bank', to: 'card' });
    expect(effectOn(x, 'cash')).toBe(0);
    expect(effectOn(x, 'bank')).toBe(-500);
    expect(effectOn(x, 'card')).toBe(500);
  });

  test('balances `until` is inclusive across New Year', () => {
    const txns = [
      t({ kind: 'expense', amount: 100, date: '2026-12-31' }),
      t({ kind: 'expense', amount: 1000, date: '2027-01-01' }),
    ];
    expect(balances({ accounts, txns }, '2026-12-31').cash).toBe(10000 - 100);
    expect(balances({ accounts, txns }, '2026-12-30').cash).toBe(10000);
    expect(balances({ accounts, txns }, '2027-01-01').cash).toBe(10000 - 1100);
  });

  test('entries on accounts that are not in the list are ignored', () => {
    const txns = [
      t({ kind: 'expense', amount: 100, date: '2026-12-31', account: 'gone' }),
      t({ kind: 'transfer', amount: 50, date: '2026-12-31', account: 'gone', to: 'cash' }),
    ];
    expect(balances({ accounts, txns })).toEqual({ cash: 10050, bank: 500000, card: -20000 });
  });

  // BUG (low, needs a crafted backup): balances() keeps results in a plain object and
  // tests membership with `in`, so an account id of "__proto__" (cleanBook accepts it)
  // hits Object.prototype instead of an own property. Net worth becomes NaN.
  test('an account with the id "__proto__" keeps a numeric balance', () => {
    const accs: Account[] = [{ id: '__proto__', name: 'X', group: 'cash', start: 5000 }];
    const b = balances({ accounts: accs, txns: [t({ kind: 'expense', amount: 1000, date: '2026-11-30', account: '__proto__' })] });
    expect({ balance: b.__proto__, netWorth: netWorth(accs, b) }).toEqual({
      balance: 4000,
      netWorth: { assets: 4000, debts: 0, net: 4000 },
    });
  });

  test('net worth: hidden accounts and missing balances', () => {
    const accs: Account[] = [...accounts, { id: 'old', name: 'Old', group: 'other', start: 0, hidden: true }];
    // Hidden accounts still count: hiding only takes them out of lists.
    expect(netWorth(accs, { cash: 0, bank: MAX, old: -999999 })).toEqual({ assets: MAX, debts: 999999, net: MAX - 999999 });
    expect(netWorth(accs, { cash: -1, bank: -1, card: -1 })).toEqual({ assets: 0, debts: 3, net: -3 });
  });
});

describe('card due dates', () => {
  test('around month ends, New Year and leap years', () => {
    expect(nextDue(15, '2026-12-20')).toBe('2027-01-15');
    expect(nextDue(1, '2026-12-02')).toBe('2027-01-01');
    expect(nextDue(31, '2026-12-31')).toBe('2026-12-31');
    expect(nextDue(30, '2027-01-31')).toBe('2027-02-28');
    expect(nextDue(29, '2024-01-30')).toBe('2024-02-29');
    expect(nextDue(29, '2025-02-28')).toBe('2025-02-28');
    expect(nextDue(31, '2026-04-30')).toBe('2026-04-30');
    expect(nextDue(31, '2026-05-01')).toBe('2026-05-31');
  });
});

describe('lists', () => {
  test('same-day entries: newest created first; days newest first', () => {
    const a = t({ kind: 'expense', amount: 1, date: '2026-11-30', created: 100 });
    const b = t({ kind: 'expense', amount: 2, date: '2026-11-30', created: 200 });
    const c = t({ kind: 'income', amount: 4, date: '2027-01-01', created: 1 });
    const days = byDay([a, b, c]);
    expect(days.map((d) => d.date)).toEqual(['2027-01-01', '2026-11-30']);
    expect(days[1].items.map((x) => x.id)).toEqual([b.id, a.id]);
    expect(days[1].out).toBe(3);
    expect(days[0].in).toBe(4);
  });

  test('byCategory: no category, zero shares dropped, ties by name', () => {
    const txns = [
      t({ kind: 'expense', amount: 500, date: '2026-11-02' }),
      t({ kind: 'expense', amount: 500, date: '2026-11-02', cat: 'b' }),
      t({ kind: 'expense', amount: 500, date: '2026-11-02', cat: 'a' }),
      t({ kind: 'expense', amount: 9000, date: '2026-11-02', cat: 'z', split: { gid: 'G', eid: 'E', group: 'F', share: 0 } }),
      t({ kind: 'income', amount: 7000, date: '2026-11-02', cat: 'a' }),
    ];
    expect(byCategory(txns, 'expense', '2026-11-01', '2026-11-30')).toEqual([
      { cat: '', amount: 500, count: 1 },
      { cat: 'a', amount: 500, count: 1 },
      { cat: 'b', amount: 500, count: 1 },
    ]);
  });

  test('rankCats: only the last 90 days count, ties keep list order', () => {
    const cats = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const used = [
      t({ kind: 'expense', amount: 1, date: '2026-09-01', cat: 'c' }), // exactly 90 days before 11-30
      t({ kind: 'expense', amount: 1, date: '2026-08-31', cat: 'b' }), // 91 days
      t({ kind: 'expense', amount: 1, date: '2026-08-31', cat: 'b' }),
    ];
    expect(rankCats(cats, used, '2026-11-30').map((c) => c.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('budget', () => {
  const nov = periodAt('2026-11-15');

  test('perDay is the largest whole-rupee amount that fits in what is left', () => {
    const bad: string[] = [];
    const lefts = [1, 99, 100, 101, 2999, 3000, 3001, 29999, 30000, 123456789, MAX];
    for (const left of lefts) {
      for (let d = 1; d <= 30; d++) {
        const now = `2026-11-${String(d).padStart(2, '0')}`;
        const v = budgetView({ total: left, cats: {} }, [], nov, now)!;
        const ok =
          v.daysLeft === 31 - d && v.perDay % 100 === 0 && v.perDay * v.daysLeft <= left && (v.perDay + 100) * v.daysLeft > left;
        if (!ok) bad.push(`left ${left} on ${now}: daysLeft ${v.daysLeft} perDay ${v.perDay}`);
      }
    }
    expect(bad).toEqual([]);
  });

  test('daysLeft before, on the first day, on the last day, and after the period', () => {
    const feb = periodAt('2024-02-10');
    const days = (now: string) => budgetView({ total: 100, cats: {} }, [], feb, now)!.daysLeft;
    expect(days('2024-01-15')).toBe(29);
    expect(days('2024-02-01')).toBe(29);
    expect(days('2024-02-29')).toBe(1);
    expect(days('2024-03-01')).toBe(0);
  });

  test('whole month counts every expense; per-category counts only budgeted ones', () => {
    const txns = [
      t({ kind: 'expense', amount: 1000, date: '2026-11-02', cat: 'food' }),
      t({ kind: 'expense', amount: 2000, date: '2026-11-02' }),
      t({ kind: 'expense', amount: 4000, date: '2026-11-02', cat: 'other' }),
      t({ kind: 'expense', amount: 8000, date: '2026-11-02', cat: 'food', adjust: true }),
      t({ kind: 'expense', amount: 9000, date: '2026-11-02', cat: 'food', split: { gid: 'G', eid: 'E', group: 'F', share: 300 } }),
    ];
    expect(budgetView({ total: 100000, cats: { food: 5000 } }, txns, nov, '2026-11-02')).toMatchObject({ limit: 100000, spent: 7300 });
    expect(budgetView({ cats: { food: 5000 } }, txns, nov, '2026-11-02')).toMatchObject({ limit: 5000, spent: 1300, left: 3700 });
  });

  test('zero and negative category limits are no budget', () => {
    expect(budgetView({ cats: { food: 0, x: -100 } }, [], nov, '2026-11-02')).toBeNull();
  });

  // BUG (latent; setBudget and cleanBook never store total 0): budgetView treats
  // total 0 as "no total" in its null check and `spent`, but `limit = budget.total ?? ...`
  // keeps the 0, so limit and spent describe different budgets.
  test('a total of 0 is treated like no total', () => {
    const txns = [t({ kind: 'expense', amount: 1000, date: '2026-11-02', cat: 'food' })];
    expect(budgetView({ total: 0, cats: { food: 5000 } }, txns, nov, '2026-11-02')).toMatchObject({ limit: 5000, spent: 1000, left: 4000 });
  });
});

describe('repeating entries', () => {
  const rule = (every: Repeat['every'], anchor: string, done = 1): Repeat => ({
    id: 'r',
    every,
    anchor,
    done,
    t: { kind: 'expense', amount: 100, account: 'cash', note: '' },
  });
  const make = (r: Repeat, date: string, i: number) => ({ ...r.t, id: `${r.id}-${date}`, date, created: i, repeat: r.id }) as Txn;

  test('monthly from Jan 31 keeps the month end every month', () => {
    const r = rule('month', '2026-01-31');
    expect(Array.from({ length: 13 }, (_, i) => nthDate(r, i))).toEqual([
      '2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31', '2026-06-30', '2026-07-31',
      '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31',
    ]);
    expect(nthDate(rule('month', '2024-01-31'), 1)).toBe('2024-02-29');
    expect(nthDate(rule('month', '2024-02-29'), 1)).toBe('2024-03-29');
  });

  test('yearly from Feb 29 follows the leap-year rules, centuries included', () => {
    const r = rule('year', '2024-02-29');
    expect([1, 2, 3, 4].map((i) => nthDate(r, i))).toEqual(['2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']);
    expect(nthDate(r, 76)).toBe('2100-02-28');
    expect(nthDate(r, 400)).toBe('2424-02-29');
    expect(nthDate(rule('year', '1996-02-29'), 4)).toBe('2000-02-29');
  });

  test('weekly and daily across New Year and leap days', () => {
    expect(nthDate(rule('week', '2026-12-28'), 1)).toBe('2027-01-04');
    expect(nthDate(rule('week', '2026-12-28'), 52)).toBe('2027-12-27');
    expect([1, 2].map((i) => nthDate(rule('day', '2024-02-28'), i))).toEqual(['2024-02-29', '2024-03-01']);
  });

  test('due on the day itself; not before; a future anchor makes nothing', () => {
    const r = rule('month', '2026-10-15');
    expect(dueRepeats([r], '2026-11-14', make).txns).toEqual([]);
    expect(dueRepeats([r], '2026-11-15', make).txns.map((x) => x.date)).toEqual(['2026-11-15']);
    const future = rule('day', '2027-01-01');
    const out = dueRepeats([future], '2026-11-30', make);
    expect(out.txns).toEqual([]);
    expect(out.repeats[0]).toBe(future);
  });

  test('the 400 cap only delays: later runs continue with no gap and no duplicate', () => {
    let rules = [rule('day', '2020-01-01')];
    const dates: string[] = [];
    for (let run = 0; run < 20; run++) {
      const out = dueRepeats(rules, '2026-12-01', make);
      expect(out.txns.length).toBeLessThanOrEqual(400);
      dates.push(...out.txns.map((x) => x.date));
      rules = out.repeats;
      if (!out.txns.length) break;
    }
    expect(dates.length).toBe(daysBetween('2020-01-01', '2026-12-01'));
    expect(new Set(dates).size).toBe(dates.length);
    expect(dates[0]).toBe('2020-01-02');
    expect(dates[dates.length - 1]).toBe('2026-12-01');
  });

  test('two rules: each counts its own index from 0; an untouched rule keeps its identity', () => {
    const a = rule('week', '2026-11-01');
    const b = { ...rule('month', '2027-01-01'), id: 'b' };
    const out = dueRepeats([a, b], '2026-11-30', make);
    expect(out.txns.map((x) => [x.date, x.created])).toEqual([
      ['2026-11-08', 0],
      ['2026-11-15', 1],
      ['2026-11-22', 2],
      ['2026-11-29', 3],
    ]);
    expect(out.repeats[0].done).toBe(5);
    expect(out.repeats[1]).toBe(b);
  });

  // BUG (needs a crafted backup): cleanBook accepts the anchor 9999-12-31; the next date
  // is "10000-12-31", which compares as a string BELOW "2026-..." (the "1" sorts first),
  // so dueRepeats treats every 5-digit-year date as already due and adds 400 entries
  // on every start.
  test('a rule anchored at 9999-12-31 is not due in 2026', () => {
    expect(dueRepeats([rule('year', '9999-12-31')], '2026-12-01', make).txns.length).toBe(0);
  });
});

describe('search', () => {
  const names = {
    cat: (id?: string) => ({ food: 'Food', rent: 'Rent' } as Record<string, string>)[id ?? ''] ?? '',
    account: (id: string) => ({ cash: 'Cash', bank: 'Meezan Bank', card: 'Card' } as Record<string, string>)[id] ?? '',
  };

  test('by note, category, account, to-account and group, any case', () => {
    const x = t({ kind: 'expense', amount: 360000, date: '2026-11-30', account: 'bank', cat: 'food', note: 'Biryani night', split: { gid: 'G', eid: 'E', group: 'Flat 4B', share: 90000 } });
    const y = t({ kind: 'transfer', amount: 100, date: '2026-11-30', account: 'cash', to: 'card', note: '' });
    expect(['biryani', 'FOOD', 'meezan', 'flat 4b'].map((q) => matches(x, q, names))).toEqual([true, true, true, true]);
    expect(matches(y, 'card', names)).toBe(true);
    expect(matches(y, 'rent', names)).toBe(false);
    expect(matches(y, '', names)).toBe(true);
  });

  test('amounts: commas, spaces, decimals, the split share and the whole bill', () => {
    const x = t({ kind: 'expense', amount: 360000, date: '2026-11-30', split: { gid: 'G', eid: 'E', group: 'F', share: 85050 } });
    expect(matches(x, '3,600', names)).toBe(true);
    expect(matches(x, '850.5', names)).toBe(true);
    expect(matches(x, '850.50', names)).toBe(true);
    expect(matches(x, ' 3 600 ', names)).toBe(true);
    expect(matches(x, '36', names)).toBe(true); // what is typed so far is the start of a figure
    expect(matches(x, '37', names)).toBe(false);
    expect(matches(x, '850.505', names)).toBe(false);
    expect(matches(x, '-3600', names)).toBe(true); // the sign is not part of the figure
    expect(matches(t({ kind: 'expense', amount: MAX, date: '2026-11-30' }), '999,999,999.99', names)).toBe(true);
  });

  test('every amount up to Rs 1,000 is found by its formatted and its plain text (float traps like 0.29, 1.13, 4.35)', () => {
    const bad: number[] = [];
    for (let paisa = 1; paisa <= 100000; paisa++) {
      const x: Txn = { id: 'x', kind: 'expense', amount: paisa, date: '2026-11-30', account: 'zz', note: '', created: 0 };
      if (!matches(x, plain(paisa), names) || !matches(x, String(paisa / 100), names)) bad.push(paisa);
    }
    expect(bad).toEqual([]);
  });
});

describe('keypad', () => {
  const type = (keys: string) => keys.split('').reduce((e, k) => pressKey(e, (k === 'D' ? 'del' : k) as Key), '');

  test('sums are exact in paisa: no float drift', () => {
    expect(evalExpr('0.1+0.2')).toBe(30);
    expect(evalExpr('0.3-0.1')).toBe(20);
    expect(evalExpr(Array(100).fill('0.01').join('+'))).toBe(100);
    expect(evalExpr('1.1+2.2+3.3')).toBe(660);
    expect(evalExpr('999999999.99')).toBe(MAX);
    expect(evalExpr('1.')).toBe(100);
    expect(evalExpr('0')).toBe(0);
  });

  test('a result below zero comes back negative (the Add screen refuses amount <= 0)', () => {
    expect(evalExpr('50-100')).toBe(-5000);
    expect(evalExpr('5-5')).toBe(0);
  });

  test('not a sum', () => {
    expect(evalExpr('+')).toBeNull();
    expect(evalExpr('5+-3')).toBeNull();
    expect(evalExpr('1..2')).toBeNull();
    expect(evalExpr('1.234')).toBeNull();
    expect(evalExpr('.')).toBeNull();
    expect(evalExpr('5++')).toBeNull();
    expect(evalExpr('abc')).toBeNull();
  });

  // BUG: each number is capped at 9 whole digits, but the sum is not. The Add screen
  // saves any amount > 0, and cleanBook drops amounts >= 1e11 paisa on the next load,
  // so a sum over Rs 999,999,999.99 is saved and then silently lost.
  test('a sum never goes over Rs 999,999,999.99', () => {
    // null (refused) would also be fine; a number must be within the limit.
    expect(evalExpr('999999999.99+0.01') ?? 0).toBeLessThanOrEqual(MAX);
  });

  test('typing rules at the edges', () => {
    expect(type('5+.')).toBe('5+0.');
    expect(type('0.D')).toBe('0');
    expect(type('5+07')).toBe('5+7');
    expect(type('5+00')).toBe('5+0');
    expect(type('5.+')).toBe('5.+');
    expect(type('0.00')).toBe('0.00');
    expect(type('123456789.999')).toBe('123456789.99');
    expect(type('123456789+1234567890')).toBe('123456789+123456789');
    expect(type('-')).toBe('');
    expect(type('D')).toBe('');
  });

  test('random typing never makes something the keypad cannot read', () => {
    const r = rng(42);
    const keys: Key[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '-', 'del'];
    const operand = /^(0|[1-9]\d{0,8})(\.\d{0,2})?$/;
    const bad: string[] = [];
    for (let i = 0; i < 3000; i++) {
      let e = '';
      const len = 1 + Math.floor(r() * 25);
      for (let k = 0; k < len; k++) {
        e = pressKey(e, keys[Math.floor(r() * keys.length)]);
        if (e !== '' && evalExpr(e) === null) bad.push(`unreadable ${e}`);
        if (/^[+-]/.test(e) || /[+-]{2}/.test(e)) bad.push(`bad operators ${e}`);
        for (const p of e.split(/[+-]/)) if (p !== '' && !operand.test(p)) bad.push(`bad number ${p} in ${e}`);
        if (/NaN|undefined/.test(showExpr(e))) bad.push(`display ${e}`);
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });

  test('display', () => {
    expect(showExpr('999999999.99')).toBe('999,999,999.99');
    expect(showExpr('0.')).toBe('0.');
    expect(showExpr('5+')).toBe('5 + ');
    expect(showExpr('1000-0.5')).toBe('1,000 − 0.5');
    expect(showExpr('1234567.8+0')).toBe('1,234,567.8 + 0');
  });

  test('calculator: times and divide come before plus and minus', () => {
    expect(evalExpr('100+50*2')).toBe(20000);
    expect(evalExpr('100-50/2')).toBe(7500);
    expect(evalExpr('10/3*3')).toBe(1000);
    expect(evalExpr('10/3')).toBe(333);
    expect(evalExpr('2/3')).toBe(67);
    expect(evalExpr('12.5*4')).toBe(5000);
    expect(evalExpr('5*')).toBe(500);
    expect(evalExpr('999999999*2')).toBeNull();
  });

  test('calculator: a division by zero has no answer, and says so', () => {
    expect(evalExpr('5/0')).toBeNull();
    expect(dividesByZero('5/0')).toBe(true);
    expect(dividesByZero('5/0.')).toBe(true);
    expect(dividesByZero('5/0+1')).toBe(true);
    expect(dividesByZero('5/0.5')).toBe(false);
    expect(dividesByZero('5/10+1')).toBe(false);
    expect(dividesByZero('50')).toBe(false);
  });

  test('calculator: =, AC, 00 and a result below zero', () => {
    const keys = (...ks: Key[]) => ks.reduce((e, k) => pressKey(e, k), '');
    expect(keys('1', '2', '0', '0', '+', '3', '5', '0', '=')).toBe('1550');
    expect(keys('1', '0', '/', '4', '=')).toBe('2.5');
    expect(keys('5', '-', '8', '=')).toBe('-3');
    expect(keys('5', '-', '8', '=', 'del')).toBe('');
    expect(keys('5', '-', '8', '=', '+', '1', '=')).toBe('-2');
    expect(keys('5', '00')).toBe('500');
    expect(keys('00')).toBe('0');
    expect(keys('5', '.', '00')).toBe('5.00');
    expect(keys('5', '+', '3', 'ac')).toBe('');
    expect(keys('5', '/', '0', '=')).toBe('5/0');
    expect(keys('=')).toBe('');
    expect(showExpr('-3+2*4/2')).toBe('−3 + 2 × 4 ÷ 2');
    expect(toKeys(155000)).toBe('1550');
    expect(toKeys(1250)).toBe('12.5');
    expect(toKeys(1205)).toBe('12.05');
    expect(toKeys(-5)).toBe('-0.05');
    expect(toKeys(0)).toBe('0');
  });

  test('random typing with every calculator key never makes something it cannot read', () => {
    const r = rng(7);
    const keys: Key[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '.', '+', '-', '*', '/', 'del', 'ac', '='];
    const operand = /^(0|[1-9]\d{0,8})(\.\d{0,2})?$/;
    const bad: string[] = [];
    for (let i = 0; i < 4000; i++) {
      let e = '';
      const len = 1 + Math.floor(r() * 30);
      for (let k = 0; k < len; k++) {
        e = pressKey(e, keys[Math.floor(r() * keys.length)]);
        if (e !== '' && evalExpr(e) === null && !dividesByZero(e)) bad.push(`unreadable ${e}`);
        if (/^[+*/]/.test(e) || e === '-' || /[+\-*/]{2}/.test(e)) bad.push(`bad operators ${e}`);
        for (const p of e.replace(/^-/, '').split(/[+\-*/]/)) if (p !== '' && !operand.test(p)) bad.push(`bad number ${p} in ${e}`);
        if (/NaN|undefined|Infinity/.test(showExpr(e))) bad.push(`display ${e}`);
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
});

test('sortTxns does not change the input', () => {
  const list = [t({ kind: 'expense', amount: 1, date: '2026-01-01' }), t({ kind: 'expense', amount: 1, date: '2026-12-01' })];
  const copy = [...list];
  sortTxns(list);
  expect(list).toEqual(copy);
});
