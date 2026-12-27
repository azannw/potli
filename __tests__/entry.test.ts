// What a new entry starts with, and a sentence as an entry (src/book/entry.ts).
import { entryFrom, usualFor } from '../src/book/entry';
import { readSentence } from '../src/book/say';
import { freshBook, type Book } from '../src/book/model';

const NOW = '2026-12-25';

function book(extra: Partial<Book> = {}): Book {
  const b = freshBook();
  return {
    ...b,
    accounts: [
      { id: 'cash', name: 'Cash', group: 'cash', start: 0 },
      { id: 'hbl', name: 'HBL', group: 'bank', start: 0 },
      { id: 'naya', name: 'NayaPay', group: 'other', start: 0 },
    ],
    ...extra,
  };
}
const withLast = (last: Book['settings']['last'], b = book()): Book => ({ ...b, settings: { ...b.settings, last } });
const cat = (b: Book, name: string, kind = 'expense') => b.cats.find((c) => c.name === name && c.kind === kind)!.id;
const from = (text: string, b = book(), day?: string) => entryFrom(b, readSentence(text, b, NOW), NOW, day);

test('what the sentence says is in the entry', () => {
  const b = book();
  expect(from('to qasim 450 for shawarma from nayapay yesterday', b)).toEqual({
    kind: 'expense',
    amount: 45000,
    date: '2026-12-24',
    note: 'Qasim for shawarma',
    account: 'naya',
    cat: cat(b, 'Food'),
  });
  expect(from('received 50000 salary in hbl', b)).toMatchObject({ kind: 'income', amount: 5000000, account: 'hbl', cat: cat(b, 'Salary', 'income') });
});

test('what it does not say is as in the last entry', () => {
  const b = book();
  const last = withLast({ expense: { account: 'hbl', cat: cat(b, 'Transport') } }, b);
  expect(from('450', last)).toMatchObject({ kind: 'expense', account: 'hbl', cat: cat(b, 'Transport'), date: NOW, note: '' });
  // Its own category comes before the last one.
  expect(from('450 biryani', last)).toMatchObject({ account: 'hbl', cat: cat(b, 'Food') });
  // The account of the last income is its own.
  expect(from('got 900', withLast({ expense: { account: 'hbl' }, income: { account: 'naya' } }, b)).account).toBe('naya');
});

test('an account or a category that was hidden is not used', () => {
  const b = book();
  const food = cat(b, 'Food');
  const hidden = withLast({ expense: { account: 'hbl', cat: food } }, { ...b, accounts: b.accounts.map((a) => (a.id === 'hbl' ? { ...a, hidden: true } : a)), cats: b.cats.map((c) => (c.id === food ? { ...c, hidden: true } : c)) });
  const e = from('450', hidden);
  expect(e.account).toBe('cash');
  expect(e.cat).toBeTruthy();
  expect(e.cat).not.toBe(food);
});

test('a time that was said is when it was added', () => {
  const e = from('450 biryani yesterday at 9:30 pm');
  expect(e.date).toBe('2026-12-24');
  const t = new Date(e.created!);
  expect([t.getFullYear(), t.getMonth() + 1, t.getDate(), t.getHours(), t.getMinutes()]).toEqual([2026, 12, 24, 21, 30]);
  expect(from('450 biryani')).not.toHaveProperty('created');
});

test('the day chosen on the calendar, unless the sentence has one', () => {
  expect(from('450 biryani', book(), '2026-12-03').date).toBe('2026-12-03');
  expect(from('450 biryani yesterday', book(), '2026-12-03').date).toBe('2026-12-24');
});

describe('between two accounts', () => {
  test('both said', () => {
    const e = from('moved 5000 from hbl to cash');
    expect(e).toMatchObject({ kind: 'transfer', amount: 500000, account: 'hbl', to: 'cash' });
    expect(e).not.toHaveProperty('cat');
  });

  test('one said: the other is the usual one, never the same one twice', () => {
    expect(from('moved 5000 to nayapay', withLast({ transfer: { account: 'naya', to: 'hbl' }, expense: { account: 'hbl' } }))).toMatchObject({ account: 'hbl', to: 'naya' });
    expect(from('withdrew 5000 from hbl')).toMatchObject({ account: 'hbl', to: 'cash' });
    for (const b of [book(), withLast({ transfer: { account: 'cash', to: 'hbl' } }), withLast({ transfer: { account: 'hbl', to: 'hbl' } })]) {
      for (const text of ['moved 5000 to cash', 'moved 5000 to hbl', 'moved 5000 from cash', 'moved 5000 from hbl']) {
        const e = from(text, b);
        expect(e.to).toBeTruthy();
        expect(e.to).not.toBe(e.account);
      }
    }
  });

  test('with one account there is no other', () => {
    const b = book();
    const e = from('moved 5000 to savings', { ...b, accounts: b.accounts.slice(0, 1) });
    if (e.kind === 'transfer') expect(e.to).toBeUndefined();
  });
});

test('an account that is given comes before the last one', () => {
  const b = withLast({ expense: { account: 'hbl' }, transfer: { account: 'hbl', to: 'naya' } });
  const ranked = (kind: 'expense' | 'income') => b.cats.filter((c) => c.kind === kind);
  expect(usualFor(b, 'expense', ranked).account).toBe('hbl');
  expect(usualFor(b, 'expense', ranked, 'naya').account).toBe('naya');
  // Not to the account it comes from.
  expect(usualFor(b, 'transfer', ranked, 'naya')).toMatchObject({ account: 'naya', to: 'cash' });
});
