// Edge cases for the group maths (src/money.ts): splitting, balances, settling up.
// A failing test here documents a bug; see the comment on each one.
import { balances, computeSplit, settleUp, type Entry, type Member } from '../src/money';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX = 99999999999;
const sum = (o: Record<string, number>) => Object.values(o).reduce((s, v) => s + v, 0);
const ids = (k: number) => Array.from({ length: k }, (_, i) => `m${i}`);

describe('equal split', () => {
  test('every total from 1 to 600 paisa over 1-12 people: adds up, differs by at most 1 paisa, extra paisa to the first people', () => {
    const bad: string[] = [];
    for (let k = 1; k <= 12; k++) {
      const people = ids(k);
      for (let total = 1; total <= 600; total++) {
        const { owed, ok } = computeSplit(total, 'equal', people, {});
        const base = Math.floor(total / k);
        const extra = total % k;
        const want = people.map((_, i) => base + (i < extra ? 1 : 0));
        if (!ok || sum(owed) !== total || people.some((p, i) => owed[p] !== want[i])) bad.push(`${total} over ${k}: ${JSON.stringify(owed)}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  test('the largest amount over 7 people', () => {
    const { owed } = computeSplit(MAX, 'equal', ids(7), {});
    expect(sum(owed)).toBe(MAX);
    expect(Object.values(owed)).toEqual([14285714286, 14285714286, 14285714286, 14285714286, 14285714285, 14285714285, 14285714285]);
  });

  test('1 paisa over 3 people: one pays it, two pay nothing', () => {
    expect(computeSplit(1, 'equal', ['a', 'b', 'c'], {}).owed).toEqual({ a: 1, b: 0, c: 0 });
  });

  test('zero, negative and no people are not ok', () => {
    expect(computeSplit(0, 'equal', ['a'], {}).ok).toBe(false);
    expect(computeSplit(-100, 'equal', ['a'], {}).ok).toBe(false);
    expect(computeSplit(-100, 'exact', ['a'], { a: -100 }).ok).toBe(false);
    expect(computeSplit(100, 'exact', [], {}).ok).toBe(false);
  });

  // BUG (hardening; the screens build `people` from unique member ids): computeSplit
  // does not de-duplicate `people`. allocate() writes the same key twice (the last
  // write wins) and exact mode adds the same value twice to the sum, so `owed` no
  // longer adds up to the total while ok is true.
  test('a repeated id in people does not break the total', () => {
    const eq = computeSplit(100, 'equal', ['a', 'a', 'b'], {});
    const ex = computeSplit(100, 'exact', ['a', 'a'], { a: 50 });
    expect({ equal: sum(eq.owed), exact: ex.ok ? sum(ex.owed) : 100 }).toEqual({ equal: 100, exact: 100 });
  });
});

describe('exact split', () => {
  test('left and too much, down to one paisa', () => {
    expect(computeSplit(100000, 'exact', ['a', 'b'], { a: 33333, b: 33333 }).status).toBe('Rs 333.34 left');
    expect(computeSplit(100000, 'exact', ['a', 'b'], { a: 50001, b: 50000 }).status).toBe('Rs 0.01 too much');
    expect(computeSplit(100000, 'exact', ['a', 'b'], { a: 50000, b: 49999 }).status).toBe('Rs 0.01 left');
    expect(computeSplit(MAX, 'exact', ['a', 'b'], { a: MAX - 1, b: 1 })).toEqual({ owed: { a: MAX - 1, b: 1 }, ok: true, status: '' });
  });

  test('missing values are 0, negative values are 0, values of people not chosen are ignored', () => {
    expect(computeSplit(100, 'exact', ['a', 'b'], { a: 100 })).toEqual({ owed: { a: 100, b: 0 }, ok: true, status: '' });
    expect(computeSplit(100, 'exact', ['a', 'b'], { a: 100, b: -50 }).owed).toEqual({ a: 100, b: 0 });
    expect(computeSplit(100, 'exact', ['a'], { a: 100, z: 999 })).toEqual({ owed: { a: 100 }, ok: true, status: '' });
  });

  test('one person can owe all of it, or nothing', () => {
    expect(computeSplit(500, 'exact', ['a', 'b', 'c'], { a: 0, b: 500, c: 0 }).ok).toBe(true);
  });
});

describe('balances', () => {
  const members: Member[] = ids(8).map((id, order) => ({ id, name: id, order }));

  test('random equal and exact expenses and payments always sum to exactly zero', () => {
    const r = rng(99);
    for (let round = 0; round < 50; round++) {
      const entries: Entry[] = [];
      for (let i = 0; i < 60; i++) {
        const amount = 1 + Math.floor(r() * (r() < 0.1 ? MAX : 100000));
        const who = members.filter(() => r() < 0.6).map((m) => m.id);
        const people = who.length ? who : [members[0].id];
        const payer = members[Math.floor(r() * members.length)].id;
        if (r() < 0.2) {
          const to = members[Math.floor(r() * members.length)].id;
          entries.push({ id: `p${i}`, type: 'payment', amount, from: payer, to, date: '2026-11-30' });
          continue;
        }
        let owed: Record<string, number>;
        let mode: 'equal' | 'exact' = 'equal';
        if (r() < 0.5) {
          owed = computeSplit(amount, 'equal', people, {}).owed;
        } else {
          // exact: random cut points, then check computeSplit agrees it adds up
          mode = 'exact';
          const values: Record<string, number> = {};
          let left = amount;
          people.forEach((p, k) => {
            const v = k === people.length - 1 ? left : Math.floor(r() * (left + 1));
            values[p] = v;
            left -= v;
          });
          const res = computeSplit(amount, 'exact', people, values);
          expect(res.ok).toBe(true);
          owed = res.owed;
        }
        entries.push({ id: `e${i}`, type: 'expense', title: '', amount, paidBy: payer, mode, values: {}, owed, date: '2026-11-30' });
      }
      expect(sum(balances(members, entries))).toBe(0);
    }
  });

  test('someone who left the group still counts, and the total stays zero', () => {
    const e: Entry = { id: 'e', type: 'expense', title: '', amount: 300, paidBy: 'm0', mode: 'equal', values: {}, owed: { m0: 100, ghost: 200 }, date: '2026-11-30' };
    const b = balances(members.slice(0, 2), [e]);
    expect(b).toEqual({ m0: 200, m1: 0, ghost: -200 });
    expect(sum(b)).toBe(0);
  });

  test('paying yourself changes nothing', () => {
    const p: Entry = { id: 'p', type: 'payment', amount: 500, from: 'm0', to: 'm0', date: '2026-11-30' };
    expect(balances(members.slice(0, 1), [p])).toEqual({ m0: 0 });
  });
});

describe('settle up', () => {
  test('random groups settle exactly, in at most (people with a balance - 1) payments', () => {
    const r = rng(1234);
    const bad: string[] = [];
    for (let round = 0; round < 500; round++) {
      const k = 2 + Math.floor(r() * 11);
      const bal: Record<string, number> = {};
      let total = 0;
      ids(k).forEach((id, i) => {
        if (i === k - 1) bal[id] = -total;
        else {
          const v = r() < 0.2 ? 0 : Math.floor((r() - 0.5) * 2 * (r() < 0.2 ? MAX : 100000));
          bal[id] = v;
          total += v;
        }
      });
      const transfers = settleUp(bal, ids(k));
      const after = { ...bal };
      for (const x of transfers) {
        if (!(Number.isInteger(x.amount) && x.amount > 0)) bad.push(`round ${round}: amount ${x.amount}`);
        if (!(bal[x.from] < 0 && bal[x.to] > 0)) bad.push(`round ${round}: ${x.from} -> ${x.to} goes the wrong way`);
        after[x.from] += x.amount;
        after[x.to] -= x.amount;
      }
      if (Object.values(after).some((v) => v !== 0)) bad.push(`round ${round}: not settled ${JSON.stringify(after)}`);
      const nonZero = Object.values(bal).filter((v) => v !== 0).length;
      if (transfers.length > Math.max(0, nonZero - 1)) bad.push(`round ${round}: ${transfers.length} payments for ${nonZero} people`);
    }
    expect(bad.slice(0, 5)).toEqual([]);
  });

  test('nobody owes anything: no payments', () => {
    expect(settleUp({ a: 0, b: 0 })).toEqual([]);
    expect(settleUp({})).toEqual([]);
  });

  test('one paisa', () => {
    expect(settleUp({ a: 1, b: -1 })).toEqual([{ from: 'b', to: 'a', amount: 1 }]);
  });

  test('balances that do not add up (bad data) still finish', () => {
    expect(settleUp({ a: 100, b: -50 })).toEqual([{ from: 'b', to: 'a', amount: 50 }]);
    expect(settleUp({ a: 50, b: -100 })).toEqual([{ from: 'b', to: 'a', amount: 50 }]);
  });

  test('the same balances always give the same payments', () => {
    const bal = { a: 300, b: 300, c: -200, d: -200, e: -200 };
    expect(settleUp(bal, ['a', 'b', 'c', 'd', 'e'])).toEqual(settleUp({ ...bal }, ['a', 'b', 'c', 'd', 'e']));
    expect(settleUp(bal, ['a', 'b', 'c', 'd', 'e'])[0]).toEqual({ from: 'c', to: 'a', amount: 200 });
  });
});
