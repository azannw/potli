// Save where I spend: the place of an entry, from the Add screen or a bank alert.
import { applyCaptures, parseQueue } from '../src/book/capture';
import { cleanBook, cleanPlace } from '../src/book/store';
import { matches } from '../src/book/calc';
import { freshBook, type Book, type Txn } from '../src/book/model';
import { txnSub } from '../src/parts';

const names = { cat: (id?: string) => (id === 'e0' ? 'Food' : 'Other'), account: (id: string) => (id === 'a-bank' ? 'Bank' : 'Cash') };
const txn = (extra: Partial<Txn> = {}): Txn => ({ id: 't1', kind: 'expense', amount: 98000, date: '2026-12-02', account: 'a-bank', cat: 'e0', note: 'KFC', created: 1, ...extra });

describe('a saved place', () => {
  test('keeps the spot to about 10 cm and a tidy name', () => {
    expect(cleanPlace({ lat: 31.5101123456, lng: 74.3442987654, name: '  Main Market, Lahore  ' })).toEqual({ lat: 31.510112, lng: 74.344299, name: 'Main Market, Lahore' });
  });

  test('a spot without a name is still a place', () => {
    expect(cleanPlace({ lat: 31.51, lng: 74.34 })).toEqual({ lat: 31.51, lng: 74.34 });
  });

  test.each([[null], ['Main Market'], [{ lat: 91, lng: 0 }], [{ lat: 0, lng: 181 }], [{ lat: '33', lng: 73 }], [{ lat: NaN, lng: 1 }]])('%p is not a place', (p) => {
    expect(cleanPlace(p)).toBeUndefined();
  });

  test('survives a backup, and a broken one is dropped without losing the entry', () => {
    const book: Book = { ...freshBook(), txns: [txn({ place: { lat: 31.51, lng: 74.34, name: 'Main Market, Lahore' } }), txn({ id: 't2', place: { lat: 200, lng: 1 } as never })] };
    const back = cleanBook(JSON.parse(JSON.stringify(book)))!;
    expect(back.txns[0].place).toEqual({ lat: 31.51, lng: 74.34, name: 'Main Market, Lahore' });
    expect(back.txns[1].place).toBeUndefined();
    expect(back.txns).toHaveLength(2);
  });

  test('the setting is off unless turned on', () => {
    expect(cleanBook(freshBook())!.settings.place).toBeUndefined();
    expect(cleanBook({ ...freshBook(), settings: { ...freshBook().settings, place: true } })!.settings.place).toBe(true);
  });
});

describe('where it shows', () => {
  test('the list shows the neighbourhood after the account', () => {
    expect(txnSub(txn({ place: { lat: 1, lng: 1, name: 'Main Market, Lahore' } }), { ...names, group: () => '' } as never)).toBe('Food · Bank · Main Market');
  });

  test('search finds an entry by its place', () => {
    expect(matches(txn({ place: { lat: 1, lng: 1, name: 'Packages Mall, Lahore' } }), 'packages', names)).toBe(true);
    expect(matches(txn(), 'packages', names)).toBe(false);
  });
});

describe('a bank alert keeps the place of the moment it arrived', () => {
  const SMS = 'com.samsung.android.messaging';
  const text = 'Your HBL Debit Card has been charged for a Transaction of PKR 4,200.00 on 27/09/2025 10:01:32.';
  const at = new Date(2025, 8, 27, 10, 2).getTime();

  test('the phone queue carries the spot', () => {
    const [c] = parseQueue(JSON.stringify({ id: 'x1', pkg: SMS, title: 'HBL', text, at, lat: 31.51, lng: 74.34 }));
    expect(c).toMatchObject({ lat: 31.51, lng: 74.34 });
  });

  test('a recorded entry and a check item both get it', () => {
    const withAccount: Book = { ...freshBook(), accounts: [...freshBook().accounts, { id: 'a-hbl', name: 'HBL', group: 'bank', start: 0 }] };
    const rec = applyCaptures(withAccount, [{ id: 'x1', pkg: SMS, title: 'HBL', text, at, lat: 31.51, lng: 74.34 }], at, () => 'n1');
    expect(rec.book.txns[0].place).toEqual({ lat: 31.51, lng: 74.34 });
    const chk = applyCaptures(freshBook(), [{ id: 'x2', pkg: SMS, title: 'HBL', text, at, lat: 31.51, lng: 74.34 }], at, () => 'n2');
    expect(chk.book.captures![0]).toMatchObject({ state: 'check', place: { lat: 31.51, lng: 74.34 } });
  });

  test('no spot, no place', () => {
    const withAccount: Book = { ...freshBook(), accounts: [...freshBook().accounts, { id: 'a-hbl', name: 'HBL', group: 'bank', start: 0 }] };
    const rec = applyCaptures(withAccount, [{ id: 'x3', pkg: SMS, title: 'HBL', text, at }], at, () => 'n3');
    expect(rec.book.txns[0].place).toBeUndefined();
  });
});
