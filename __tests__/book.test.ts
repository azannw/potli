import {
  addMonths,
  balances,
  budgetView,
  byCategory,
  byDay,
  dueRepeats,
  netWorth,
  nextDue,
  periodAt,
  rankCats,
  shiftPeriod,
  totals,
} from '../src/book/calc';
import { evalExpr, pressKey, showExpr } from '../src/book/keypad';
import type { Account, Repeat, Txn } from '../src/book/model';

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

describe('dates and periods', () => {
  test('month end clamps', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-12-15', 1)).toBe('2027-01-15');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
  });

  test('calendar month', () => {
    const p = periodAt('2026-11-30');
    expect(p).toMatchObject({ start: '2026-11-01', end: '2026-11-30', label: 'November', year: 2026, range: '' });
    expect(shiftPeriod(p, 1).start).toBe('2026-12-01');
    expect(shiftPeriod(p, 1).end).toBe('2026-12-31');
  });

  test('salary month starting on the 25th is named after the month it ends in', () => {
    const p = periodAt('2026-12-01', 25);
    expect(p.start).toBe('2026-11-25');
    expect(p.end).toBe('2026-12-24');
    expect(p.label).toBe('December');
    expect(periodAt('2026-12-25', 25).label).toBe('January');
    expect(periodAt('2026-12-25', 25).year).toBe(2027);
  });

  test('month starting on the 5th is named after the month it starts in', () => {
    const p = periodAt('2026-03-04', 5);
    expect(p.start).toBe('2026-02-05');
    expect(p.end).toBe('2026-03-04');
    expect(p.label).toBe('February');
  });

  test('card due date', () => {
    expect(nextDue(15, '2026-11-30')).toBe('2026-12-15');
    expect(nextDue(15, '2026-12-10')).toBe('2026-12-15');
    expect(nextDue(31, '2027-02-01')).toBe('2027-02-28');
  });
});

describe('money', () => {
  const txns = [
    t({ kind: 'income', amount: 3500000, date: '2026-11-29', account: 'bank', cat: 'salary' }),
    t({ kind: 'expense', amount: 85000, date: '2026-11-30', cat: 'food' }),
    t({ kind: 'transfer', amount: 2000000, date: '2026-11-29', account: 'bank', to: 'card' }),
    // Split: paid 3,600 from the bank, my share 900.
    t({ kind: 'expense', amount: 360000, date: '2026-11-30', account: 'bank', cat: 'groceries', split: { gid: 'G', eid: 'E', group: 'Flat', share: 90000 } }),
    // Balance fix: neither spending nor income.
    t({ kind: 'expense', amount: 5000, date: '2026-11-30', adjust: true }),
  ];

  test('account balances move by the whole bill', () => {
    const b = balances({ accounts, txns });
    expect(b.cash).toBe(10000 - 85000 - 5000);
    expect(b.bank).toBe(500000 + 3500000 - 2000000 - 360000);
    expect(b.card).toBe(-20000 + 2000000);
  });

  test('balances on a past date leave out later entries', () => {
    const b = balances({ accounts, txns }, '2026-11-29');
    expect(b.cash).toBe(10000);
  });

  test('spending counts your share only; transfers and fixes do not count', () => {
    const tot = totals(txns, '2026-11-01', '2026-11-30');
    expect(tot.income).toBe(3500000);
    expect(tot.expense).toBe(85000 + 90000);
  });

  test('net worth keeps cards as debts', () => {
    const nw = netWorth(accounts, { cash: 100, bank: 1000, card: -300 });
    expect(nw).toEqual({ assets: 1100, debts: 300, net: 800 });
  });

  test('categories, biggest first', () => {
    const rows = byCategory(txns, 'expense', '2026-11-01', '2026-11-30');
    expect(rows.map((r) => [r.cat, r.amount])).toEqual([
      ['groceries', 90000],
      ['food', 85000],
    ]);
  });

  test('a split you were not part of is not spending', () => {
    const only = [t({ kind: 'expense', amount: 1000, date: '2026-11-30', cat: 'x', split: { gid: 'G', eid: 'E', group: 'F', share: 0 } })];
    expect(totals(only, '2026-11-01', '2026-11-30').expense).toBe(0);
    expect(byCategory(only, 'expense', '2026-11-01', '2026-11-30')).toEqual([]);
  });

  test('days: newest first, what went out each day', () => {
    const days = byDay(txns);
    expect(days.map((d) => d.date)).toEqual(['2026-11-30', '2026-11-29']);
    expect(days[0].out).toBe(85000 + 90000);
    expect(days[1].in).toBe(3500000);
  });

  test('most used categories first', () => {
    const cats = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const used = [t({ kind: 'expense', amount: 1, date: '2026-11-30', cat: 'c' }), t({ kind: 'expense', amount: 1, date: '2026-11-29', cat: 'c' })];
    expect(rankCats(cats, used, '2026-11-30').map((c) => c.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('budget', () => {
  const p = periodAt('2026-11-20');
  const txns = [
    t({ kind: 'expense', amount: 1845000, date: '2026-11-10', cat: 'food' }),
    t({ kind: 'expense', amount: 1230000, date: '2026-11-11', cat: 'groceries' }),
    t({ kind: 'expense', amount: 500000, date: '2026-11-12', cat: 'other' }),
  ];

  test('per category: left, over and per day', () => {
    const v = budgetView({ cats: { food: 2000000, groceries: 1200000 } }, txns, p, '2026-11-20')!;
    expect(v.limit).toBe(3200000);
    expect(v.spent).toBe(1845000 + 1230000);
    // Food has 155,000 left; groceries is 30,000 over, which does not eat Food's room.
    expect(v.left).toBe(155000);
    expect(v.over).toBe(30000);
    expect(v.daysLeft).toBe(11);
    expect(v.perDay).toBe(14000); // 1,550 over 11 days, in whole rupees
    expect(v.lines[0].cat).toBe('groceries'); // most used up first
  });

  test('whole month covers all spending', () => {
    const v = budgetView({ total: 3000000, cats: {} }, txns, p, '2026-11-20')!;
    expect(v.spent).toBe(3575000);
    expect(v.left).toBe(0);
    expect(v.over).toBe(575000);
    expect(v.perDay).toBe(0);
  });

  test('no budget, nothing to show', () => {
    expect(budgetView({ cats: {} }, txns, p)).toBeNull();
  });

  test('a finished month has no days left', () => {
    const v = budgetView({ total: 1, cats: {} }, txns, p, '2026-12-03')!;
    expect(v.daysLeft).toBe(0);
  });
});

describe('repeating entries', () => {
  const rule: Repeat = {
    id: 'r1',
    every: 'month',
    anchor: '2026-08-31',
    done: 1,
    t: { kind: 'expense', amount: 4000000, account: 'bank', cat: 'rent', note: 'Rent' },
  };
  const make = (r: Repeat, date: string) => ({ ...r.t, id: date, date, created: 0, repeat: r.id }) as Txn;

  test('catches up missed months, keeps the month end', () => {
    const { txns, repeats } = dueRepeats([rule], '2026-12-01', make);
    expect(txns.map((x) => x.date)).toEqual(['2026-09-30', '2026-10-31', '2026-11-30']);
    expect(repeats[0].done).toBe(4);
  });

  test('nothing due, nothing changes', () => {
    const r = { ...rule, done: 4 };
    const out = dueRepeats([r], '2026-12-01', make);
    expect(out.txns).toEqual([]);
    expect(out.repeats[0]).toBe(r);
  });

  test('a daily rule left for years is capped', () => {
    const daily: Repeat = { ...rule, every: 'day', anchor: '2020-01-01' };
    expect(dueRepeats([daily], '2026-12-01', make).txns.length).toBe(400);
  });
});

describe('keypad', () => {
  const type = (keys: string) => keys.split('').reduce((e, k) => pressKey(e, (k === 'D' ? 'del' : k) as any), '');

  test('sums', () => {
    expect(evalExpr('850')).toBe(85000);
    expect(evalExpr('850+120-50')).toBe(92000);
    expect(evalExpr('850+')).toBe(85000);
    expect(evalExpr('12.5')).toBe(1250);
    expect(evalExpr('0.05')).toBe(5);
    expect(evalExpr('')).toBeNull();
  });

  test('typing rules', () => {
    expect(type('007')).toBe('7');
    expect(type('.5')).toBe('0.5');
    expect(type('1.234')).toBe('1.23');
    expect(type('1..2')).toBe('1.2');
    expect(type('+5')).toBe('5');
    expect(type('5+-3')).toBe('5-3');
    expect(type('1234567890')).toBe('123456789');
    expect(type('12D')).toBe('1');
  });

  test('display', () => {
    expect(showExpr('')).toBe('0');
    expect(showExpr('1200+50')).toBe('1,200 + 50');
    expect(showExpr('1200-50.5')).toBe('1,200 − 50.5');
  });
});
