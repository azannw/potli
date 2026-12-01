// Money kept from earlier months: an expense paid from savings, and carry-over.
import { budgetView, byCategory, monthFigures, periodAt } from '../src/book/calc';
import { cleanBook } from '../src/book/store';
import { freshBook, type Txn } from '../src/book/model';

let n = 0;
const t = (p: Partial<Txn> & Pick<Txn, 'kind' | 'amount' | 'date'>): Txn => ({
  id: `t${++n}`,
  account: 'a-bank',
  note: '',
  created: n,
  ...p,
});

const p = periodAt('2026-12-10');
const txns: Txn[] = [
  // October and November leave Rs 30,000 and Rs 20,000.
  t({ kind: 'income', amount: 10000000, date: '2026-10-01', cat: 'i0' }),
  t({ kind: 'expense', amount: 7000000, date: '2026-10-15', cat: 'e0' }),
  t({ kind: 'income', amount: 10000000, date: '2026-11-01', cat: 'i0' }),
  t({ kind: 'expense', amount: 8000000, date: '2026-11-20', cat: 'e0' }),
  // December: salary, everyday spending, and a laptop paid from savings.
  t({ kind: 'income', amount: 10000000, date: '2026-12-01', cat: 'i0' }),
  t({ kind: 'expense', amount: 6000000, date: '2026-12-05', cat: 'e0' }),
  t({ kind: 'expense', amount: 15000000, date: '2026-12-06', cat: 'e5', savings: true }),
  // A transfer and a balance fix are never income or spending.
  t({ kind: 'transfer', amount: 500000, date: '2026-12-07', to: 'a-cash' }),
  t({ kind: 'expense', amount: 99900, date: '2026-12-08', adjust: true }),
  // January is outside December.
  t({ kind: 'expense', amount: 100000, date: '2027-01-02', cat: 'e0' }),
];

describe('a month with a purchase paid from savings', () => {
  test('without carry-over the net leaves the purchase out, so it does not go below zero', () => {
    const f = monthFigures(txns, p.start, p.end);
    expect(f).toEqual({ income: 10000000, expense: 6000000, savings: 15000000, carried: 0, left: 4000000 });
  });

  test('with carry-over, the months before are added and the purchase comes off', () => {
    const f = monthFigures(txns, p.start, p.end, true);
    expect(f.carried).toBe(5000000);
    expect(f.left).toBe(5000000 + 10000000 - 6000000 - 15000000);
  });

  test('carry-over takes savings spent in earlier months off the leftover too', () => {
    const before = [...txns, t({ kind: 'expense', amount: 1000000, date: '2026-11-25', cat: 'e5', savings: true })];
    expect(monthFigures(before, p.start, p.end, true).carried).toBe(4000000);
  });

  test('the budget counts only the month own spending', () => {
    const v = budgetView({ total: 7000000, cats: {} }, txns, p, '2026-12-10')!;
    expect(v.spent).toBe(6000000);
    expect(v.over).toBe(0);
  });

  test('stats by category still show where the money went', () => {
    const rows = byCategory(txns, 'expense', p.start, p.end);
    expect(rows.map((r) => [r.cat, r.amount])).toEqual([
      ['e5', 15000000],
      ['e0', 6000000],
    ]);
    expect(byCategory(txns, 'expense', p.start, p.end, true).map((r) => r.cat)).toEqual(['e0']);
  });
});

describe('saving and reading the mark', () => {
  const book = (extra: Partial<Txn>) => ({
    ...freshBook(),
    txns: [{ id: 'x', kind: 'expense', amount: 100, date: '2026-12-01', account: 'a-bank', note: '', created: 1, ...extra }],
  });

  test('an expense keeps it', () => {
    expect(cleanBook(book({ savings: true }))!.txns[0].savings).toBe(true);
  });

  test('income, a balance fix, or anything but true drops it', () => {
    expect(cleanBook(book({ kind: 'income', savings: true }))!.txns[0].savings).toBeUndefined();
    expect(cleanBook(book({ adjust: true, savings: true }))!.txns[0].savings).toBeUndefined();
    expect(cleanBook(book({ savings: 'yes' as unknown as boolean }))!.txns[0].savings).toBeUndefined();
  });

  test('the carry-over switch survives a backup, and is off by default', () => {
    expect(cleanBook({ ...freshBook(), settings: { ...freshBook().settings, carry: true } })!.settings.carry).toBe(true);
    expect(cleanBook(freshBook())!.settings.carry).toBeUndefined();
  });
});
