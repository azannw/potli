// A bill you paid and split, then a friend sending their part back: what each
// figure shows. Also: what Back keeps for an alert still in To check.
import { balances, byCategory, monthFigures, totals } from '../src/book/calc';
import { cleanSeen } from '../src/book/capture';
import type { Txn } from '../src/book/model';

const day = '2026-12-04';

// Rs 2,000 of food, paid from NayaPay and split: your part is Rs 1,000.
const dinner: Txn = {
  id: 'dinner',
  kind: 'expense',
  amount: 200000,
  date: day,
  account: 'nayapay',
  cat: 'food',
  note: 'Dinner',
  created: 1,
  split: { gid: 'G1', eid: 'E1', group: 'Hostel', share: 100000 },
};

// The friend sends his Rs 1,000 back, marked Paid back (or saved from the group's payment screen).
const paidBack: Txn = {
  id: 'back',
  kind: 'income',
  amount: 100000,
  date: day,
  account: 'nayapay',
  note: 'Ali paid back, Hostel',
  created: 2,
  adjust: true,
  pay: { gid: 'G1', eid: 'E2', group: 'Hostel' },
};

// The same money left as plain income: what an alert becomes when it is not marked.
const asIncome: Txn = { ...paidBack, id: 'plain', adjust: undefined, pay: undefined, cat: 'other-in' };

describe('a split bill, paid back', () => {
  test('food counts your share, Rs 1,000, from the moment it is split', () => {
    expect(totals([dinner], day, day)).toEqual({ income: 0, expense: 100000 });
  });

  test('the account pays the whole bill, Rs 2,000', () => {
    expect(balances({ accounts: [{ id: 'nayapay', name: 'NayaPay', group: 'cash', start: 500000 }], txns: [dinner] }).nayapay).toBe(300000);
  });

  test('paid back: food stays Rs 1,000, income stays 0, the account gets Rs 1,000 back', () => {
    const txns = [dinner, paidBack];
    expect(totals(txns, day, day)).toEqual({ income: 0, expense: 100000 });
    expect(monthFigures(txns, day, day).left).toBe(-100000);
    expect(balances({ accounts: [{ id: 'nayapay', name: 'NayaPay', group: 'cash', start: 500000 }], txns }).nayapay).toBe(400000);
  });

  test('the category list shows food at Rs 1,000', () => {
    const rows = byCategory([dinner, paidBack], 'expense', day, day);
    expect(rows.map((r) => [r.cat, r.amount])).toEqual([['food', 100000]]);
  });

  test('not marked Paid back, the same money reads as Rs 1,000 of income: why the option is there', () => {
    expect(totals([dinner, asIncome], day, day)).toEqual({ income: 100000, expense: 100000 });
  });
});

describe('Back on an alert in To check', () => {
  const row = { id: 'c1', at: 1, pkg: 'com.easypaisa', state: 'check' };

  test('what was typed is kept with it', () => {
    const draft = { kind: 'expense', expr: '850+120', note: 'Chai with Ali', desc: 'At the dhaba', cat: 'e0', account: 'a-cash', date: day };
    expect(cleanSeen([{ ...row, draft }])[0].draft).toEqual(draft);
  });

  test('bad parts of a draft are dropped, the rest stays', () => {
    const out = cleanSeen([{ ...row, draft: { kind: 'gift', expr: 'drop table', note: 'Lunch', date: 'yesterday' } }]);
    expect(out[0].draft).toEqual({ note: 'Lunch' });
  });

  test('an empty draft is no draft', () => {
    expect(cleanSeen([{ ...row, draft: { kind: 'nope' } }])[0].draft).toBeUndefined();
    expect(cleanSeen([{ ...row, draft: 'note' }])[0].draft).toBeUndefined();
  });
});
