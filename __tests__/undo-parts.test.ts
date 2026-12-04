// "Show my part in Activity" was tried on one phone and taken back: what it changed in
// that phone's book goes back to how it was when the book is read.
import { cleanBook } from '../src/book/store';
import { freshBook } from '../src/book/model';

const day = '2026-12-04';
const OTHER = 'e13';

test('its group parts go, and the alert it marked Paid back is a plain entry again', () => {
  const raw = {
    ...freshBook(),
    txns: [
      // The NayaPay alert for the 550 sent to settle up, as it had become.
      { id: 'a', kind: 'expense', amount: 55000, date: day, account: 'a-bank', note: 'Paid back Ali, Flat Roommates', created: 1, auto: 'c1', adjust: true, pay: { gid: 'G', eid: 'P', group: 'Flat Roommates', auto: true } },
      // Your part of what a friend paid, and one you paid with no account: no account, so gone.
      { id: 'b', kind: 'expense', amount: 62000, date: day, account: '', note: 'Fruit and chai', cat: 'e0', created: 2, owe: { gid: 'G', eid: 'E1', group: 'Flat Roommates', by: 'Ali', total: 62000 } },
      { id: 'c', kind: 'expense', amount: 22000, date: day, account: '', note: 'Water', cat: 'e0', created: 3, split: { gid: 'G', eid: 'E2', group: 'Flat Roommates', share: 15000, auto: true } },
      // An alert it had joined to a group expense: the whole bill again.
      { id: 'd', kind: 'expense', amount: 5000, date: day, account: 'a-cash', note: 'Biscuits', cat: 'e0', created: 4, split: { gid: 'G', eid: 'E3', group: 'Flat Roommates', share: 2500, auto: true } },
      // A Split you made yourself, and a Paid back you marked: untouched.
      { id: 'e', kind: 'expense', amount: 8000, date: day, account: 'a-cash', note: 'Dinner', cat: 'e0', created: 5, split: { gid: 'G', eid: 'E4', group: 'Flat Roommates', share: 4000 } },
      { id: 'f', kind: 'income', amount: 3000, date: day, account: 'a-cash', note: 'Ali paid back, Flat Roommates', created: 6, adjust: true, pay: { gid: 'G', eid: 'P2', group: 'Flat Roommates' } },
    ],
  };
  const book = cleanBook(JSON.parse(JSON.stringify(raw)))!;
  expect(book.txns.map((t) => t.id)).toEqual(['a', 'd', 'e', 'f']);
  const a = book.txns[0];
  expect(a).toMatchObject({ note: '', cat: OTHER, account: 'a-bank', amount: 55000 });
  expect(a.adjust).toBeUndefined();
  expect(a.pay).toBeUndefined();
  expect(book.txns[1].split).toBeUndefined();
  expect(book.txns[2].split?.share).toBe(4000);
  expect(book.txns[3]).toMatchObject({ adjust: true, pay: { eid: 'P2' } });
});
