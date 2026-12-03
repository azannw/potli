import { noteHints, noteIndex } from '../src/book/notes';
import type { Txn } from '../src/book/model';

let n = 0;
const t = (note: string, cat?: string, kind: Txn['kind'] = 'expense'): Txn => ({
  id: `t${++n}`,
  kind,
  amount: 50000,
  date: '2026-12-01',
  account: 'a-cash',
  note,
  created: n,
  ...(cat ? { cat } : {}),
});

const txns = [
  t('Lunch at office', 'food'),
  t('Lunch at office', 'food'),
  t('Lunch at office', 'other'),
  t('Lunch', 'food'),
  t('Laundry', 'bills'),
  t('Milk', 'groceries'),
  t('Salary', 'salary', 'income'),
  t('lunch AT office', 'food'),
];

describe('note suggestions', () => {
  const idx = noteIndex(txns, 'expense');

  test('notes that start like what you type: the most used first, then the latest', () => {
    expect(noteHints(idx, 'l').map((h) => h.note)).toEqual(['lunch AT office', 'Laundry', 'Lunch']);
  });

  test('a word inside a note counts too, after the ones that start with it', () => {
    expect(noteHints(idx, 'off').map((h) => h.note)).toEqual(['lunch AT office']);
  });

  test('the same note in other capitals is one, written as you wrote it last, with its usual category', () => {
    expect(noteHints(idx, 'lunch a')).toEqual([{ note: 'lunch AT office', cat: 'food' }]);
  });

  test('what you typed in full is not offered back', () => {
    expect(noteHints(idx, 'Milk')).toEqual([]);
  });

  test('only notes of the same kind of entry', () => {
    expect(noteHints(idx, 'sal')).toEqual([]);
    expect(noteHints(noteIndex(txns, 'income'), 'sal')).toEqual([{ note: 'Salary', cat: 'salary' }]);
  });

  test('nothing typed, nothing offered; at most four', () => {
    expect(noteHints(idx, '  ')).toEqual([]);
    const many = noteIndex(['Tea 1', 'Tea 2', 'Tea 3', 'Tea 4', 'Tea 5'].map((x) => t(x)), 'expense');
    expect(noteHints(many, 'tea')).toHaveLength(4);
  });
});
