// Import from Money Manager: a backup's rows (as MmBackup.kt reads them) into
// Potli. Made-up names and amounts, in the shapes a real backup has.
import { importMm, toPaisa, type MmData } from '../src/book/mm';
import { freshBook } from '../src/book/model';
import { cleanBook } from '../src/book/store';
import { balances } from '../src/book/calc';

const DATA: MmData = {
  groups: [
    { uid: 'g-cash', TYPE: '11' },
    { uid: 'g-acc', TYPE: '1' },
    { uid: 'g-card', TYPE: '2' },
  ],
  accounts: [
    { uid: '1', NIC_NAME: 'Cash', groupUid: 'g-cash' },
    { uid: 'a2', NIC_NAME: 'Meezan', groupUid: 'g-acc' },
    { uid: 'a3', NIC_NAME: 'Nayapay ', groupUid: 'g-acc' },
    { uid: 'a4', NIC_NAME: 'Card', groupUid: 'g-card' },
  ],
  cats: [
    { uid: 'c1', NAME: 'Food', TYPE: '1' },
    { uid: 'c2', NAME: 'Friends', TYPE: '0' },
    { uid: 'c3', NAME: 'Fast food', TYPE: '1', pUid: 'c1' },
    { uid: 'c4', NAME: 'Pocket Money', TYPE: '0' },
  ],
  currencies: [
    { uid: 'pk', ISO: 'PKR', IS_MAIN_CURRENCY: '1' },
    { uid: 'us', ISO: 'USD', IS_MAIN_CURRENCY: '0' },
  ],
  entries: [
    { uid: 'e1', DO_TYPE: '0', ZMONEY: '85.0', assetUid: 'a3', ctgUid: 'c2', ZCONTENT: 'Ali paid back', WDATE: '2026-11-30', ZDATE: '1796000000000', currencyUid: 'pk', IS_DEL: '0' },
    { uid: 'e2', DO_TYPE: '1', ZMONEY: '631.50', assetUid: 'a2', ctgUid: 'c3', ZCONTENT: 'Kfc', ZDATA: 'with Ali', WDATE: '2026-11-29', ZDATE: '1795900000000', currencyUid: 'pk', IS_DEL: '0' },
    { uid: 'e3', DO_TYPE: '3', ZMONEY: '1230.0', assetUid: 'a2', toAssetUid: 'a3', ZCONTENT: 'Random transfer', WDATE: '2026-11-29', ZDATE: '1795900000001', IS_DEL: '0' },
    { uid: 'e4', DO_TYPE: '4', ZMONEY: '1230.0', assetUid: 'a3', toAssetUid: 'a3', ZCONTENT: 'Random transfer', WDATE: '2026-11-29', ZDATE: '1795900000001', IS_DEL: '0' },
    { uid: 'e5', DO_TYPE: '1', ZMONEY: '50', assetUid: '1', ctgUid: 'c1', ZCONTENT: 'deleted', WDATE: '2026-11-28', IS_DEL: '1' },
    { uid: 'e6', DO_TYPE: '1', ZMONEY: '10', assetUid: 'a4', ctgUid: 'c1', ZCONTENT: 'Netflix', WDATE: '2026-11-28', currencyUid: 'us', IS_DEL: '0' },
    { uid: 'e7', DO_TYPE: '1', ZMONEY: '', assetUid: '1', ctgUid: 'c1', ZCONTENT: 'no amount', WDATE: '2026-11-28', IS_DEL: '0' },
    { uid: 'e8', DO_TYPE: '0', ZMONEY: '2500', assetUid: '1', ctgUid: 'c4', ZCONTENT: 'Pocket money', WDATE: '2026-11-29', IS_DEL: '0' },
  ],
};

const NOW = new Date(2026, 11, 2).getTime();

test('amounts in Money Manager text become paisa', () => {
  expect(toPaisa('1230.0')).toBe(123000);
  expect(toPaisa('631.5')).toBe(63150);
  expect(toPaisa('123456.78')).toBe(12345678);
  expect(toPaisa('5')).toBe(500);
  expect(toPaisa('')).toBeNull();
  expect(toPaisa('0')).toBeNull();
  expect(toPaisa('-5')).toBeNull();
});

describe('a backup into a fresh Potli', () => {
  const out = importMm(freshBook(), DATA, NOW);
  const acc = (name: string) => out.book.accounts.find((a) => a.name === name)!;
  const cat = (name: string) => out.book.cats.find((c) => c.name === name)!;

  test('what it adds, and what it leaves out', () => {
    expect(out).toMatchObject({ entries: 4, accounts: 3, cats: 2, again: 0, foreign: 1, skipped: 1 });
  });

  test('an account of the same name is the same account; a wallet sits with cash', () => {
    expect(out.book.accounts.filter((a) => a.name === 'Cash')).toHaveLength(1);
    expect(acc('Meezan').group).toBe('bank');
    expect(acc('Nayapay').group).toBe('cash');
    expect(acc('Card').group).toBe('card');
  });

  test('a subcategory entry goes to its parent; the description follows the note', () => {
    const kfc = out.book.txns.find((t) => t.id === 'mm-e2')!;
    expect(kfc).toMatchObject({ kind: 'expense', amount: 63150, cat: cat('Food').id, note: 'Kfc · with Ali', date: '2026-11-29' });
    expect(cat('Friends').kind).toBe('income');
  });

  test('a transfer comes in once, from its leaving half', () => {
    const moves = out.book.txns.filter((t) => t.kind === 'transfer');
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ account: acc('Meezan').id, to: acc('Nayapay').id, amount: 123000 });
  });

  test('the balances come out as Money Manager shows them', () => {
    const bal = balances(out.book);
    expect(bal[acc('Nayapay').id]).toBe(8500 + 123000);
    expect(bal[acc('Meezan').id]).toBe(-63150 - 123000);
    expect(bal[acc('Cash').id]).toBe(250000);
  });

  test('the book stays valid through a save and a load', () => {
    const again = cleanBook(JSON.parse(JSON.stringify(out.book)));
    expect(again?.txns).toHaveLength(out.book.txns.length);
    expect(again?.accounts).toHaveLength(out.book.accounts.length);
  });

  test('importing the same backup again adds nothing', () => {
    const twice = importMm(out.book, DATA, NOW);
    expect(twice).toMatchObject({ entries: 0, accounts: 0, cats: 0, again: 4 });
    expect(twice.book.txns).toHaveLength(out.book.txns.length);
  });
});
