import {
  allocate,
  balances,
  computeSplit,
  parseRupees,
  plain,
  settleUp,
  signed,
  dayLabel,
  addDays,
  Entry,
  Member,
} from '../src/money';

describe('parse and format', () => {
  it('parses rupees to paisa', () => {
    expect(parseRupees('3,600')).toBe(360000);
    expect(parseRupees('12.5')).toBe(1250);
    expect(parseRupees('0.05')).toBe(5);
    expect(parseRupees('')).toBeNull();
    expect(parseRupees('1.234')).toBeNull();
    expect(parseRupees('abc')).toBeNull();
  });
  it('formats paisa', () => {
    expect(plain(5080000)).toBe('50,800');
    expect(plain(33334)).toBe('333.34');
    expect(signed(-990000)).toBe('−9,900');
    expect(signed(0)).toBe('0');
  });
});

describe('allocate', () => {
  it('always adds up to the total', () => {
    const r = allocate(100000, [['a', 1], ['b', 1], ['c', 1]]);
    expect(r.a + r.b + r.c).toBe(100000);
    expect(r).toEqual({ a: 33334, b: 33333, c: 33333 });
  });
  it('handles weights', () => {
    expect(allocate(360000, [['a', 2], ['b', 1], ['c', 1], ['d', 1]])).toEqual({ a: 144000, b: 72000, c: 72000, d: 72000 });
  });
});

describe('computeSplit', () => {
  it('equal', () => {
    const r = computeSplit(360000, 'equal', ['a', 'b', 'c'], {});
    expect(r.ok).toBe(true);
    expect(Object.values(r.owed).reduce((s, v) => s + v, 0)).toBe(360000);
  });
  it('exact must add up', () => {
    expect(computeSplit(360000, 'exact', ['a', 'b'], { a: 120000, b: 120000 }).ok).toBe(false);
    expect(computeSplit(360000, 'exact', ['a', 'b'], { a: 240000, b: 120000 }).ok).toBe(true);
  });
  it('exact says what is left or too much', () => {
    expect(computeSplit(360000, 'exact', ['a', 'b'], { a: 120000, b: 120000 }).status).toBe('Rs 1,200 left');
    expect(computeSplit(360000, 'exact', ['a', 'b'], { a: 300000, b: 120000 }).status).toBe('Rs 600 too much');
  });
  it('no people is not ok', () => {
    expect(computeSplit(1000, 'equal', [], {}).ok).toBe(false);
  });
});

describe('balances and settle up', () => {
  const members: Member[] = ['zara', 'omar', 'hina', 'imran'].map((id, order) => ({ id, name: id, order }));
  const all = ['zara', 'omar', 'hina', 'imran'];
  const eq = (amount: number, paidBy: string, people = all): Entry => ({
    id: Math.random().toString(),
    type: 'expense',
    title: '',
    amount,
    paidBy,
    mode: 'equal',
    values: {},
    owed: computeSplit(amount, 'equal', people, {}).owed,
    date: '2026-11-01',
  });
  const entries: Entry[] = [
    eq(8000000, 'zara'),
    eq(1480000, 'omar'),
    eq(240000, 'hina'),
    eq(440000, 'hina'),
    eq(920000, 'imran'),
    eq(450000, 'omar', ['zara', 'omar', 'hina']),
  ];

  it('matches the design numbers', () => {
    const b = balances(members, entries);
    expect(b).toEqual({ zara: 5080000, omar: -990000, hina: -2240000, imran: -1850000 });
    expect(Object.values(b).reduce((s, v) => s + v, 0)).toBe(0);
  });

  it('settles in 3 payments, all to Zara', () => {
    const t = settleUp(balances(members, entries), all);
    expect(t).toEqual([
      { from: 'hina', to: 'zara', amount: 2240000 },
      { from: 'imran', to: 'zara', amount: 1850000 },
      { from: 'omar', to: 'zara', amount: 990000 },
    ]);
  });

  it('a payment moves the balance', () => {
    const paid: Entry[] = [...entries, { id: 'p', type: 'payment', amount: 2240000, from: 'hina', to: 'zara', date: '2026-11-30' }];
    const b = balances(members, paid);
    expect(b.hina).toBe(0);
    expect(b.zara).toBe(5080000 - 2240000);
    expect(settleUp(b, all)).toHaveLength(2);
  });
});

describe('dates', () => {
  it('labels days', () => {
    expect(dayLabel('2026-11-30', '2026-11-30')).toBe('Today');
    expect(dayLabel('2026-11-29', '2026-11-30')).toBe('Yesterday');
    expect(dayLabel('2026-11-28', '2026-11-30')).toBe('28 Nov');
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30');
  });
});

describe('the examples from the spec', () => {
  const members: Member[] = ['me', 'a', 'b', 'c'].map((id, order) => ({ id, name: id, order }));
  const expense = (amount: number, paidBy: string, owed: Record<string, number>, mode: 'equal' | 'exact' = 'equal'): Entry => ({
    id: Math.random().toString(),
    type: 'expense',
    title: 'x',
    amount,
    paidBy,
    mode,
    values: {},
    owed,
    date: '2026-11-30',
  });

  it('I pay 600 for me, A and B: A and B owe me 200 each, 400 in all', () => {
    const owed = computeSplit(60000, 'equal', ['me', 'a', 'b'], {}).owed;
    expect(owed).toEqual({ me: 20000, a: 20000, b: 20000 });
    const b = balances(members, [expense(60000, 'me', owed)]);
    expect(b).toEqual({ me: 40000, a: -20000, b: -20000, c: 0 });
    expect(settleUp(b, ['me', 'a', 'b', 'c'])).toEqual([
      { from: 'a', to: 'me', amount: 20000 },
      { from: 'b', to: 'me', amount: 20000 },
    ]);
  });

  it('I pay for others only: I am not charged', () => {
    const owed = computeSplit(60000, 'equal', ['a', 'b'], {}).owed;
    expect(balances(members, [expense(60000, 'me', owed)])).toEqual({ me: 60000, a: -30000, b: -30000, c: 0 });
  });

  it('typed amounts: 1000 as me 100, A 500, B 400', () => {
    const r = computeSplit(100000, 'exact', ['me', 'a', 'b'], { me: 10000, a: 50000, b: 40000 });
    expect(r.ok).toBe(true);
    expect(balances(members, [expense(100000, 'me', r.owed, 'exact')])).toEqual({ me: 90000, a: -50000, b: -40000, c: 0 });
  });

  it('a payment clears what was owed', () => {
    const owed = computeSplit(60000, 'equal', ['me', 'a', 'b'], {}).owed;
    const pay: Entry = { id: 'p', type: 'payment', amount: 20000, from: 'a', to: 'me', date: '2026-11-30' };
    const b = balances(members, [expense(60000, 'me', owed), pay]);
    expect(b).toEqual({ me: 20000, a: 0, b: -20000, c: 0 });
    expect(settleUp(b, ['me', 'a', 'b', 'c'])).toEqual([{ from: 'b', to: 'me', amount: 20000 }]);
  });

  it('odd paisa still add up: 1000 over 3', () => {
    const owed = computeSplit(100000, 'equal', ['me', 'a', 'b'], {}).owed;
    expect(owed.me + owed.a + owed.b).toBe(100000);
    const b = balances(members, [expense(100000, 'me', owed)]);
    expect(Object.values(b).reduce((s, v) => s + v, 0)).toBe(0);
  });
});

describe('limits', () => {
  it('refuses amounts over Rs 999,999,999', () => {
    expect(parseRupees('999,999,999.99')).toBe(99999999999);
    expect(parseRupees('1,000,000,000')).toBeNull();
    expect(parseRupees('0001000')).toBe(100000);
  });
});
