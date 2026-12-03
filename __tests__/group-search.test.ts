import { entryMatches, type Entry } from '../src/money';

const names: Record<string, string> = { m1: 'You', m2: 'Ali', m3: 'Sara' };
const name = (id: string) => names[id] ?? 'Someone';
const lunch: Entry = { id: 'e1', type: 'expense', title: 'Biryani lunch', amount: 120050, paidBy: 'm2', mode: 'equal', values: {}, owed: {}, date: '2026-12-01' };
const fuel: Entry = { id: 'e2', type: 'expense', title: 'Petrol', note: 'Trip to Murree', amount: 500000, paidBy: 'm1', mode: 'equal', values: {}, owed: {}, date: '2026-12-02' };
const paid: Entry = { id: 'p1', type: 'payment', amount: 40000, from: 'm3', to: 'm1', note: 'Rent share', date: '2026-12-03' };
const find = (q: string) => [lunch, fuel, paid].filter((e) => entryMatches(e, q, name)).map((e) => e.id);

describe('searching a group\'s payments', () => {
  test('nothing typed shows everything', () => expect(find('  ')).toEqual(['e1', 'e2', 'p1']));
  test('by the note, any case, any part of it', () => expect(find('biry')).toEqual(['e1']));
  test('by the extra note on an expense', () => expect(find('murree')).toEqual(['e2']));
  test('by the note on a payment', () => expect(find('rent')).toEqual(['p1']));
  test('by who paid', () => expect(find('ali')).toEqual(['e1']));
  test('by who paid or was paid', () => expect(find('sara')).toEqual(['p1']));
  test('by the amount, with or without commas', () => {
    expect(find('5,000')).toEqual(['e2']);
    expect(find('400')).toEqual(['p1']);
  });
  test('a whole number finds an amount with paisa', () => expect(find('1200')).toEqual(['e1']));
  test('an exact amount with paisa', () => expect(find('1200.50')).toEqual(['e1']));
  test('nothing found', () => expect(find('pizza')).toEqual([]));
});
