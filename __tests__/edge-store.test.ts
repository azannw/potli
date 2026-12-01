// Edge cases for reading a saved book or a backup (cleanBook in src/book/store.ts).
// A failing test here documents a bug; see the comment on each one.
import { cleanBook } from '../src/book/store';
import { balances, netWorth } from '../src/book/calc';
import { evalExpr } from '../src/book/keypad';
import { freshBook, type Book } from '../src/book/model';

const valid = (): Book => ({
  v: 1,
  accounts: [
    { id: 'a-cash', name: 'Cash', group: 'cash', start: 10000 },
    { id: 'a-bank', name: 'Bank', group: 'bank', start: 500000 },
    { id: 'a-card', name: 'Card', group: 'card', start: -20000, due: 31 },
    { id: 'a-old', name: 'Old', group: 'other', start: 0, hidden: true },
  ],
  cats: [
    { id: 'e0', name: 'Food', kind: 'expense' },
    { id: 'i0', name: 'Salary', kind: 'income' },
    { id: 'e1', name: 'Gone', kind: 'expense', hidden: true },
  ],
  txns: [
    { id: 't1', kind: 'expense', amount: 85000, date: '2026-11-30', account: 'a-cash', cat: 'e0', note: 'Lunch', created: 1 },
    { id: 't2', kind: 'income', amount: 3500000, date: '2026-11-25', account: 'a-bank', cat: 'i0', note: '', created: 2 },
    { id: 't3', kind: 'transfer', amount: 2000000, date: '2026-11-26', account: 'a-bank', to: 'a-card', note: 'Bill', created: 3 },
    {
      id: 't4',
      kind: 'expense',
      amount: 360000,
      date: '2026-11-27',
      account: 'a-bank',
      cat: 'e0',
      note: 'Groceries',
      created: 4,
      split: { gid: 'G', eid: 'E', group: 'Flat', share: 0 },
    },
    { id: 't5', kind: 'expense', amount: 5000, date: '2024-02-29', account: 'a-cash', note: 'fix', created: 5, adjust: true },
    { id: 't6', kind: 'expense', amount: 4000000, date: '2026-11-01', account: 'a-bank', cat: 'e0', note: 'Rent', created: 6, repeat: 'r1' },
    { id: 't7', kind: 'expense', amount: 99999999999, date: '2026-11-02', account: 'a-bank', note: 'max', created: 7 },
    { id: 't8', kind: 'expense', amount: 1, date: '2026-11-02', account: 'a-bank', note: 'min', created: 8 },
  ],
  budget: { total: 5000000, cats: { e0: 2000000 } },
  repeats: [
    { id: 'r1', every: 'month', anchor: '2026-08-31', done: 4, t: { kind: 'expense', amount: 4000000, account: 'a-bank', cat: 'e0', note: 'Rent' } },
  ],
  saved: [{ id: 's1', t: { kind: 'transfer', amount: 100000, account: 'a-bank', to: 'a-cash', note: 'ATM' } }],
  settings: {
    monthStart: 25,
    quickAdd: false,
    lock: true,
    hide: true,
    reminder: true,
    remindAt: [22, 0],
    last: { expense: { account: 'a-cash', cat: 'e0' } },
  },
});

/** A minimal book around one raw entry. */
const withTxn = (txn: unknown) => ({ ...valid(), txns: [txn] });
const keptTxns = (raw: unknown) => cleanBook(raw)!.txns;

describe('accepts and rejects whole files', () => {
  test('a valid book comes back unchanged, also after a JSON round trip', () => {
    expect(cleanBook(valid())).toEqual(valid());
    expect(cleanBook(JSON.parse(JSON.stringify(valid())))).toEqual(valid());
  });

  test('cleaning is idempotent', () => {
    const messy = { ...valid(), txns: [...valid().txns, { kind: 'expense', amount: -1 }], settings: { monthStart: 99 } };
    const once = cleanBook(messy)!;
    expect(cleanBook(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });

  test.each([
    ['null', null],
    ['undefined', undefined],
    ['0', 0],
    ['empty string', ''],
    ['a JSON string', '{"v":1,"accounts":[],"txns":[]}'],
    ['an array', []],
    ['an empty object', {}],
    ['version 2', { ...valid(), v: 2 }],
    ['version "1"', { ...valid(), v: '1' }],
    ['accounts not an array', { ...valid(), accounts: {} }],
    ['txns not an array', { ...valid(), txns: 'x' }],
    ['txns missing', { v: 1, accounts: [] }],
    ['a group export', { members: [{ id: 'a' }], entries: [] }],
    ['a package.json', { name: 'x', version: '1.0.0', dependencies: {} }],
  ])('rejects %s', (_, raw) => {
    expect(cleanBook(raw)).toBeNull();
  });

  test('no accounts: the default accounts, and every entry is dropped (no account to belong to)', () => {
    const b = cleanBook({ v: 1, accounts: [], txns: valid().txns })!;
    expect(b.accounts).toEqual(freshBook().accounts);
    expect(b.txns).toEqual([]);
    expect(b.cats).toEqual(freshBook().cats);
    expect(b.settings).toEqual(freshBook().settings);
    expect(b.budget).toEqual({ cats: {} });
  });
});

describe('entries', () => {
  const base = { kind: 'expense', amount: 100, date: '2026-11-30', account: 'a-cash', note: '', created: 0, id: 'x' };

  test.each([
    ['amount 0', { amount: 0 }],
    ['amount -100', { amount: -100 }],
    ['amount 100.5', { amount: 100.5 }],
    ['amount "100"', { amount: '100' }],
    ['amount null', { amount: null }],
    ['amount true', { amount: true }],
    ['amount 1e11 (over Rs 999,999,999.99)', { amount: 1e11 }],
    ['amount 2^53', { amount: 2 ** 53 }],
    ['date 2026-1-05', { date: '2026-1-05' }],
    ['date 26-01-05', { date: '26-01-05' }],
    ['date 2026/01/05', { date: '2026/01/05' }],
    ['date with a time', { date: '2026-01-05T10:00' }],
    ['date with a space', { date: ' 2026-01-05' }],
    ['date as a number', { date: 20260105 }],
    ['date missing', { date: undefined }],
    ['unknown account', { account: 'nope' }],
    ['account as a number', { account: 5 }],
    ['unknown kind', { kind: 'refund' }],
    ['kind in capitals', { kind: 'Expense' }],
    ['transfer to the same account', { kind: 'transfer', to: 'a-cash' }],
    ['transfer with no to', { kind: 'transfer' }],
    ['transfer to an unknown account', { kind: 'transfer', to: 'nope' }],
  ])('drops an entry with %s', (_, patch) => {
    expect(keptTxns(withTxn({ ...base, ...patch }))).toEqual([]);
  });

  test.each([['null', null], ['a number', 5], ['a string', 'x'], ['an array', []], ['an empty object', {}]])('drops %s in the list', (_, junk) => {
    expect(keptTxns(withTxn(junk))).toEqual([]);
  });

  // BUG: the DATE check is only /^\d{4}-\d{2}-\d{2}$/, so impossible dates get in.
  // A "2026-13-01" entry sorts between 2026-12-31 and 2027-01-01: it moves the account
  // balance but is in no month, so no month's totals or budget ever show it.
  test.each(['2026-02-30', '2025-02-29', '2026-04-31', '2026-13-01', '2026-00-10', '2026-01-00'])('drops the impossible date %s', (date) => {
    expect(keptTxns(withTxn({ ...base, date }))).toEqual([]);
  });

  test('keeps real dates at the edges: leap day, New Year, Dec 31', () => {
    for (const date of ['2024-02-29', '2000-02-29', '2027-01-01', '2026-12-31']) expect(keptTxns(withTxn({ ...base, date }))).toHaveLength(1);
  });

  test('keeps the boundary amounts 1 and 99,999,999,999 paisa', () => {
    expect(keptTxns(withTxn({ ...base, amount: 1 }))[0].amount).toBe(1);
    expect(keptTxns(withTxn({ ...base, amount: 99999999999 }))[0].amount).toBe(99999999999);
  });

  test('split share: 0 and the whole bill are kept; anything else drops the split, not the entry', () => {
    const split = (share: unknown, extra = {}) => keptTxns(withTxn({ ...base, split: { gid: 'G', eid: 'E', group: 'Flat', share }, ...extra }));
    expect(split(0)[0].split).toEqual({ gid: 'G', eid: 'E', group: 'Flat', share: 0 });
    expect(split(100)[0].split?.share).toBe(100);
    for (const share of [101, -1, 1.5, '50', null]) {
      const out = split(share);
      expect(out).toHaveLength(1);
      expect(out[0].split).toBeUndefined();
    }
    expect(split(50, { kind: 'income' })[0].split).toBeUndefined();
    expect(keptTxns(withTxn({ ...base, split: { eid: 'E', share: 1 } }))[0].split).toBeUndefined();
    expect(keptTxns(withTxn({ ...base, split: { gid: 'G', eid: 'E', group: 'x'.repeat(99), share: 1 } }))[0].split?.group).toHaveLength(40);
  });

  test('fields that do not belong to the kind are removed; bad optional fields fall back', () => {
    const tr = keptTxns(withTxn({ ...base, kind: 'transfer', to: 'a-bank', cat: 'e0' }))[0];
    expect(tr.cat).toBeUndefined();
    expect(tr.to).toBe('a-bank');
    const ex = keptTxns(withTxn({ ...base, to: 'a-bank', cat: 5, note: 7, created: '5', adjust: 'yes', repeat: 9 }))[0];
    expect(ex).toEqual({ id: 'x', kind: 'expense', amount: 100, date: '2026-11-30', account: 'a-cash', note: '', created: 0 });
    expect(keptTxns(withTxn({ ...base, note: 'n'.repeat(500) }))[0].note).toHaveLength(200);
  });

  test('an entry with no id gets a fresh 12-character id', () => {
    const { id, ...noId } = base;
    const out = keptTxns(withTxn(noId));
    expect(out[0].id).toMatch(/^[0-9a-z]{12}$/);
  });

  // BUG (needs a crafted backup): ids are not de-duplicated. deleteTxn / updateTxn
  // work by id, so deleting one of two entries with the same id deletes both.
  test('two entries with the same id do not both survive with that id', () => {
    const out = keptTxns({ ...valid(), txns: [{ ...base, id: 'dup', amount: 100 }, { ...base, id: 'dup', amount: 200 }] });
    const repeated = out.map((x) => x.id).filter((id, i, list) => list.indexOf(id) !== i);
    expect(repeated).toEqual([]);
  });

  // BUG: the keypad lets a sum go over the book's maximum (each number is capped at
  // 9 whole digits, the total is not) and the Add screen saves any amount > 0, but
  // cleanBook drops amounts >= 1e11 on the next start: the entry is silently lost.
  test('an amount the keypad accepts survives a reload', () => {
    // Over the limit the keypad gives no amount at all; at the limit it is kept.
    expect(evalExpr('999999999.99+0.01')).toBeNull();
    const amount = evalExpr('999999999.98+0.01')!;
    expect(keptTxns(withTxn({ ...base, amount }))).toHaveLength(1);
  });
});

describe('accounts', () => {
  test('bad fields fall back; bad accounts are dropped', () => {
    const b = cleanBook({
      ...valid(),
      accounts: [
        { id: 'a', name: '', group: 'crypto', start: 1.5, hidden: 'yes', due: 0 },
        { id: 'b', name: 'n'.repeat(50), group: 'card', start: '100', due: 32 },
        { id: 'c', name: 'C', group: 'card', start: -5, due: 1.5 },
        { id: 'd', name: 'D', group: 'card', start: 0, due: 31 },
        { id: 5, name: 'x' },
        { id: 'e', name: 7 },
        null,
      ],
      txns: [],
    })!;
    expect(b.accounts).toEqual([
      { id: 'a', name: 'Account', group: 'other', start: 0 },
      { id: 'b', name: 'n'.repeat(30), group: 'card', start: 0 },
      { id: 'c', name: 'C', group: 'card', start: -5 },
      { id: 'd', name: 'D', group: 'card', start: 0, due: 31 },
    ]);
  });

  // BUG (needs a crafted backup): account ids are not de-duplicated. balances() is
  // keyed by id, while netWorth() walks the account list, so the same balance is
  // counted once per copy.
  test('two accounts with the same id: net worth is not counted twice', () => {
    const b = cleanBook({
      ...valid(),
      accounts: [
        { id: 'a', name: 'A', group: 'cash', start: 1000 },
        { id: 'a', name: 'A again', group: 'cash', start: 1000 },
      ],
      txns: [],
    })!;
    expect(netWorth(b.accounts, balances(b)).net).toBe(1000);
  });

  // BUG (low; app ids are 14 characters): account ids are cut to 40 characters but
  // entry.account is not, so every entry of a longer-id account is dropped as
  // "unknown account".
  test('an account with a 50-character id keeps its entries', () => {
    const id = 'x'.repeat(50);
    const b = cleanBook({
      ...valid(),
      accounts: [{ id, name: 'Long', group: 'cash', start: 0 }],
      txns: [{ id: 't', kind: 'expense', amount: 100, date: '2026-11-30', account: id, note: '', created: 0 }],
    })!;
    expect(b.txns).toHaveLength(1);
  });
});

describe('repeats and saved entries', () => {
  const draft = { kind: 'expense', amount: 100, account: 'a-cash', note: 'x' };
  const rep = (patch: object) => cleanBook({ ...valid(), repeats: [{ id: 'r', every: 'month', anchor: '2026-11-30', done: 1, t: draft, ...patch }] })!.repeats;

  test('bad rules are dropped', () => {
    expect(rep({ every: 'hour' })).toEqual([]);
    expect(rep({ anchor: '30-11-2026' })).toEqual([]);
    expect(rep({ anchor: undefined })).toEqual([]);
    expect(rep({ id: 7 })).toEqual([]);
    expect(rep({ t: { ...draft, amount: 0 } })).toEqual([]);
    expect(rep({ t: { ...draft, kind: 'transfer', to: 'a-cash' } })).toEqual([]);
    expect(rep({ t: null })).toEqual([]);
    expect(cleanBook({ ...valid(), repeats: [null, 5, 'x'] })!.repeats).toEqual([]);
  });

  test('a bad count becomes 1; a good one is kept', () => {
    expect([0, -3, 2.5, '4', null].map((done) => rep({ done })[0].done)).toEqual([1, 1, 1, 1, 1]);
    expect(rep({ done: 9 })[0].done).toBe(9);
  });

  test('saved entries: bad ones dropped', () => {
    const saved = (s: unknown[]) => cleanBook({ ...valid(), saved: s })!.saved;
    expect(saved([{ id: 's', t: { ...draft, account: 'nope' } }, { t: draft }, null, { id: 's2', t: draft }]).map((s) => s.id)).toEqual(['s2']);
  });
});

describe('budget', () => {
  test.each([0, -5, 1.5, '500', 1e11, null])('a total of %p is no total', (total) => {
    expect(cleanBook({ ...valid(), budget: { total, cats: {} } })!.budget).toEqual({ cats: {} });
  });

  test('category limits that are not amounts are dropped', () => {
    const b = cleanBook({ ...valid(), budget: { cats: { e0: 0, e1: -1, x: 1.5, y: '100', z: 500 } } })!;
    expect(b.budget).toEqual({ cats: { z: 500 } });
    expect(cleanBook({ ...valid(), budget: { cats: 'abc' } })!.budget).toEqual({ cats: {} });
    expect(cleanBook({ ...valid(), budget: 'x' })!.budget).toEqual({ cats: {} });
  });
});

describe('settings', () => {
  const settings = (s: unknown) => cleanBook({ ...valid(), settings: s })!.settings;

  test('missing or junk settings: the defaults', () => {
    expect(settings(undefined)).toEqual(freshBook().settings);
    expect(settings('x')).toEqual(freshBook().settings);
    expect(settings([])).toEqual(freshBook().settings);
  });

  test.each([0, 29, 31, -1, 1.5, '5', null, NaN])('month start %p becomes a whole day in 1-28', (monthStart) => {
    const v = settings({ monthStart }).monthStart;
    expect(Number.isInteger(v) && v >= 1 && v <= 28).toBe(true);
  });

  test('month start 1 and 28 are kept', () => {
    expect(settings({ monthStart: 1 }).monthStart).toBe(1);
    expect(settings({ monthStart: 28 }).monthStart).toBe(28);
  });

  test('switches only turn on with a real true; quick add defaults on', () => {
    expect(settings({ quickAdd: 'no', lock: 'true', hide: 1, reminder: 'yes' })).toMatchObject({ quickAdd: true, lock: false, hide: false, reminder: false });
    expect(settings({ quickAdd: false }).quickAdd).toBe(false);
  });

  test.each([
    ['[24, 0]', [24, 0]],
    ['[0, 60]', [0, 60]],
    ['[-1, 0]', [-1, 0]],
    ['[]', []],
    ['"21:30"', '21:30'],
  ])('reminder time %s falls back to 21:30', (_, remindAt) => {
    expect(settings({ remindAt }).remindAt).toEqual([21, 30]);
  });

  test('reminder times at the edges are kept', () => {
    expect(settings({ remindAt: [0, 0] }).remindAt).toEqual([0, 0]);
    expect(settings({ remindAt: [23, 59] }).remindAt).toEqual([23, 59]);
  });

  // BUG: remindAt only checks `>= 0` and `< 24/60`, which JS answers by coercion, so
  // strings, booleans, null and fractions pass. They go to Native.sync as hour/minute;
  // HisaabModule.kt reads them with info.getInt(), which does not accept a string or a
  // boolean, and timeLabel() shows "9.5:30 pm" or "12:null am".
  test.each([
    ['["21", "30"]', ['21', '30']],
    ['[true, false]', [true, false]],
    ['[null, null]', [null, null]],
    ['[21.5, 30]', [21.5, 30]],
    ['[23, 59.9]', [23, 59.9]],
  ])('reminder time %s becomes whole numbers', (_, remindAt) => {
    // Shows the value that got through when it is not a whole number.
    expect(settings({ remindAt }).remindAt.map((x: unknown) => (Number.isInteger(x) ? 'whole' : x))).toEqual(['whole', 'whole']);
  });
});
