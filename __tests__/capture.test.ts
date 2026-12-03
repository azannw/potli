// Bank and wallet notifications into entries. The messages are written in each
// bank's own format with made-up names, numbers and amounts.
import { applyCaptures, cleanSeen, decide, findAmount, findWhen, guessCat, learnFrom, readCapture, type Capture } from '../src/book/capture';
import { cleanBook } from '../src/book/store';
import { freshBook, type Book } from '../src/book/model';

const SMS = 'com.samsung.android.messaging';
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
let n = 0;
const cap = (pkg: string, title: string, text: string, when: number): Capture => ({ id: `c${++n}`, pkg, title, text, at: when });

const ALFALAH_CARD = 'Your Bank Alfalah card (2222) used for PKR 1,234.50 on 04/10/2025 at 19:00 at SAVOUR FOODS MALL ROAD LAHORE PK. Avl Limit: 321,000.25';
const HBL_CARD = 'Your HBL Debit Card has been charged for a Transaction of PKR 4,200.00 on 27/09/2025 10:01:32.';
const HBL_ATM = 'Your HBL A/C 0000*****13333 has been debited with PKR 12,500.00 on 14/09/2025 20:02:33 for ATM Cash Withdrawal.';
const BAF_RAAST_OUT = 'PKR 1400 sent to ALI RAZA Raast ID PK***4444 from your BAF A/C *1111 on 03-Oct-25 23:35 Tx ID FT2527600AB12';
const BAF_RAAST_IN = 'PKR 123400 received from SARA KHAN UNILPKKARTG in your BAF A/C *1111 via your Raast ID on 03-10-25 at 15:42 Tx ID FT2527600CD34';

function book(extra: Partial<Book> = {}): Book {
  const b = freshBook();
  return {
    ...b,
    accounts: [...b.accounts, { id: 'a-alf', name: 'Alfalah', group: 'bank', start: 0 }, { id: 'a-hbl', name: 'HBL', group: 'bank', start: 0 }],
    ...extra,
  };
}

describe('reading one message', () => {
  test('a card payment: amount, shop, own card, the date and time in the message', () => {
    const r = readCapture(cap(SMS, '8287', ALFALAH_CARD, at(2025, 10, 4, 19, 1)));
    expect(r).toMatchObject({
      kind: 'expense',
      amount: 123450,
      currency: 'PKR',
      source: 'alfalah',
      sure: true,
      merchant: 'Savour Foods Mall Road Lahore PK',
      last4: '2222',
      date: '2025-10-04',
      time: '19:00',
    });
    expect(r.ignore).toBeUndefined();
  });

  test('a text read from the SMS itself counts as a text from its sender', () => {
    expect(readCapture(cap('sms', '8287', ALFALAH_CARD, at(2025, 10, 4, 19, 1)))).toMatchObject({ source: 'alfalah', sure: true, kind: 'expense' });
    expect(readCapture(cap('sms', '+923001234567', 'You have received Rs 5,000 in your account', at(2025, 10, 4))).ignore).toBe('personal number');
  });

  test('HBL card and ATM alerts', () => {
    expect(readCapture(cap(SMS, 'HBL', HBL_CARD, at(2025, 9, 27, 10, 2)))).toMatchObject({ kind: 'expense', amount: 420000, source: 'hbl', date: '2025-09-27' });
    expect(readCapture(cap(SMS, 'HBL', HBL_ATM, at(2025, 9, 14, 20, 3)))).toMatchObject({ kind: 'expense', amount: 1250000, last4: '3333' });
  });

  test('a Raast transfer out takes your account, not the other person Raast id', () => {
    const r = readCapture(cap(SMS, '8287', BAF_RAAST_OUT, at(2025, 10, 3, 23, 36)));
    expect(r).toMatchObject({ kind: 'expense', amount: 140000, last4: '1111', merchant: 'Ali Raza', ref: 'FT2527600AB12', time: '23:35' });
  });

  test('money in, with a day-first date', () => {
    const r = readCapture(cap(SMS, '8287', BAF_RAAST_IN, at(2025, 10, 3, 15, 43)));
    expect(r).toMatchObject({ kind: 'income', amount: 12340000, date: '2025-10-03', time: '15:42', merchant: 'Sara Khan Unilpkkartg' });
  });

  test('a wallet app: the name in brackets after a phone number', () => {
    const r = readCapture(cap('pk.com.telenor.phoenix', 'easypaisa', 'You have sent Rs.1,000 to 03451234567 (ZAIN ALI) on 16-Jan-2025 12:00 PM', at(2025, 1, 16, 12, 1)));
    expect(r).toMatchObject({ kind: 'expense', amount: 100000, source: 'easypaisa', sure: true, merchant: 'Zain Ali', time: '12:00' });
  });

  test('salary from a bank app title', () => {
    const r = readCapture(cap('com.hbl.android.hblmobilebanking', 'Funds Received', 'PKR 85,000.00 credited to your A/C 1234 as Salary from ACME LTD', at(2025, 3, 1, 9)));
    expect(r).toMatchObject({ kind: 'income', amount: 8500000, source: 'hbl', last4: '1234' });
  });
});

describe('what is not money moving', () => {
  const ignored = (title: string, text: string, pkg = SMS) => readCapture(cap(pkg, title, text, at(2025, 1, 15))).ignore;

  test.each([
    ['an OTP with an amount', 'HBL', 'Your OTP for the purchase of PKR 5,000 is 447123. Do not share it.'],
    ['an offer', 'ALFB', 'Enjoy 20% cashback up to Rs.1,000 on Foodpanda with your Bank Alfalah card. T&C apply.'],
    ['a failed payment', 'ALFB', 'Your transaction of Rs.5,000 could not be debited. Insufficient funds.'],
    ['a balance', 'HBL', 'Your available balance is Rs 5,000.00 as of 15-Jan-2025.'],
    ['a bill reminder', 'PTCL', 'Dear Customer, view your PTCL bill of Rs.9,870. Due date 19-08-25.'],
    ['a challan', '8070', 'Your Traffic Challan PSID:123456789012345678 is generated for payment of Rs.2000.'],
    ['a text from a person', '+923001234567', 'I sent you Rs 500 yesterday, check your account'],
    ['a prize with no payment', 'WINNER', 'Congratulations! You have won Rs.50,000. Click here to claim.'],
    ['a card statement', '8287', 'Your Bank Alfalah Card Stmt.Summary. Amt Due: 101,234.56 Min Pmt: 3,210.00 Due Date: 05/11/2025.'],
  ])('%s', (_name, title, text) => {
    expect(ignored(title, text)).toBeTruthy();
  });

  test('an alert that ends with "see our offers" is still a payment, but waits for a look', () => {
    const b = book();
    const out = decide(b, cap(SMS, 'HBL', 'PKR 700 debited from your HBL A/C 5555 on 15-Jan-2025 11:00. See our offers on the app.', at(2025, 1, 15, 11)), 'x', at(2025, 1, 15, 11));
    expect(out?.seen).toMatchObject({ state: 'check', why: 'unsure' });
  });
});

describe('the figures', () => {
  test('a balance, a limit or a fee is never the amount', () => {
    expect(findAmount('Rs 500.00 has been debited from your account XX4567. Available balance is Rs 99,900.00')?.amount).toBe(50000);
    expect(findAmount('A/C debited Rs.1,250.00 towards UBER, Avl Bal: Rs.54,892.10')?.amount).toBe(125000);
    expect(findAmount('Fee Rs 25 and PKR 12,000 transferred')?.amount).toBe(1200000);
  });

  test('numbers without a currency are not money', () => {
    expect(findAmount('Trx ID: 90000000001 for your account')).toBeNull();
    expect(findAmount('For transfers 2 times a day, PKR 500.00 was debited')?.amount).toBe(50000);
    expect(findAmount('Rs.500 1st instalment paid')?.amount).toBe(50000);
  });

  test('dates: day first, no 31 April, two-digit years', () => {
    expect(findWhen('on 03-10-26 at 15:42')).toEqual({ date: '2026-10-03', time: '15:42' });
    expect(findWhen('on 31-Apr-25').date).toBeUndefined();
    expect(findWhen('on 2025-02-10 09:05 via PayAny')).toEqual({ date: '2025-02-10', time: '09:05' });
    expect(findWhen('at 10:30 PM')).toEqual({ date: undefined, time: '22:30' });
  });

  test('a date far from when it arrived was misread: the arrival day is used', () => {
    const r = readCapture(cap(SMS, 'HBL', 'PKR 900 debited from your HBL A/C 1234 on 01/02/2020 10:00', at(2025, 6, 10, 10)));
    expect(r.date).toBe('2025-06-10');
  });

  test('whole words only: "abl" is not Allied Bank inside "available"', () => {
    const r = readCapture(cap(SMS, 'WALLET', 'Rs.500 debited from your wallet. Available balance Rs.1,000', at(2025, 1, 15)));
    expect(r.source).toBeUndefined();
  });
});

describe('deciding', () => {
  test('a known bank, a clear direction, an account by name: recorded with a dot', () => {
    const b = book();
    const out = decide(b, cap(SMS, '8287', ALFALAH_CARD, at(2025, 10, 4, 19, 1)), 't1', at(2025, 10, 4, 19, 2))!;
    expect(out.seen.state).toBe('recorded');
    expect(out.txn).toMatchObject({ id: 't1', kind: 'expense', amount: 123450, account: 'a-alf', date: '2025-10-04', note: 'Savour Foods Mall Road Lahore PK', fresh: true });
    expect(out.txn!.auto).toBe(out.seen.id);
  });

  test('no account that matches the bank: it waits, and the account you pick is used next time', () => {
    const b = book({ accounts: freshBook().accounts });
    const first = decide(b, cap(SMS, 'HBL', HBL_CARD, at(2025, 9, 27, 10, 2)), 't1', at(2025, 9, 27, 10, 3))!;
    expect(first.seen).toMatchObject({ state: 'check', why: 'account' });
    const settings = learnFrom(b.settings, first.seen, { id: 't1', kind: 'expense', amount: 420000, date: '2025-09-27', account: 'a-bank', note: '', created: 0 });
    const next = decide({ ...b, settings }, cap(SMS, 'HBL', HBL_ATM, at(2025, 9, 28, 20, 3)), 't2', at(2025, 9, 28, 20, 4))!;
    expect(next.seen.state).toBe('recorded');
    expect(next.txn!.account).toBe('a-bank');
  });

  test('an entry you typed yourself for the same amount that day: it asks instead of adding twice', () => {
    const now = at(2025, 9, 27, 10, 3);
    const b = book({ txns: [{ id: 'm1', kind: 'expense', amount: 420000, date: '2025-09-27', account: 'a-hbl', note: 'shoes', created: now - 3600000 }] });
    expect(decide(b, cap(SMS, 'HBL', HBL_CARD, at(2025, 9, 27, 10, 2)), 't1', now)!.seen).toMatchObject({ state: 'check', why: 'maybeAdded' });
  });

  test('a sender it does not know, or a bank only named in the text: it asks', () => {
    const b = book();
    expect(decide(b, cap('com.daraz.android', 'Daraz', 'Payment of Rs. 2,499 received for order 1234567', at(2025, 1, 15)), 't', at(2025, 1, 15))!.seen).toMatchObject({
      state: 'check',
      why: 'source',
    });
    expect(decide(b, cap(SMS, 'BANKSMS', 'PKR 700 debited from your HBL A/C 1234', at(2025, 1, 15)), 't', at(2025, 1, 15))!.seen).toMatchObject({
      state: 'check',
      why: 'source',
    });
  });

  test('dollars wait: the book is in rupees', () => {
    const b = book();
    const text = 'Your Bank Alfalah card (2222) used for USD 8.64 on 02/10/2025 at 01:42 at CLOUDHOST SG SG. Avl Limit: 323,000.75';
    expect(decide(b, cap(SMS, '8287', text, at(2025, 10, 2, 1, 43)), 't', at(2025, 10, 2, 1, 44))!.seen).toMatchObject({ state: 'check', why: 'currency' });
  });

  test('the same notification posted again is not read twice', () => {
    const b = book();
    const c = cap(SMS, '8287', ALFALAH_CARD, at(2025, 10, 4, 19, 1));
    const { book: after } = applyCaptures(b, [c], at(2025, 10, 4, 19, 2), () => 'x1');
    expect(decide(after, c, 'x2', at(2025, 10, 4, 19, 3))).toBeNull();
  });
});

describe('the same payment twice', () => {
  const now = at(2025, 10, 4, 19, 30);
  let id = 0;
  const run = (b: Book, list: Capture[]) => applyCaptures(b, list, now, () => `t${++id}`);

  test('the SMS and the bank app for one card payment: one entry', () => {
    const app = 'Card (2222) used for PKR 1,234.50 at SAVOUR FOODS on 04/10/2025 19:00';
    const { book: after, recorded } = run(book(), [
      cap(SMS, '8287', ALFALAH_CARD, at(2025, 10, 4, 19, 1)),
      cap('com.base.bankalfalah', 'Bank Alfalah', app, at(2025, 10, 4, 19, 6)),
    ]);
    expect(recorded).toBe(1);
    expect(after.txns).toHaveLength(1);
  });

  test('a bank app alert half an hour after its SMS is still the same payment (same time in the text)', () => {
    const app = 'PKR 1,234.50 spent with card 2222 on 04/10/2025 at 19:00 at SAVOUR FOODS';
    const { recorded } = run(book(), [cap(SMS, '8287', ALFALAH_CARD, at(2025, 10, 4, 19, 1)), cap('com.base.bankalfalah', 'Bank Alfalah', app, at(2025, 10, 4, 19, 31))]);
    expect(recorded).toBe(1);
  });

  test('two real Rs 500 payments 40 minutes apart: two entries', () => {
    const one = 'Your Bank Alfalah card (2222) used for PKR 500.00 on 19/09/2025 at 22:22 at PSO PUMP 1 PK. Avl Limit: 50,000.00';
    const two = 'Your Bank Alfalah card (2222) used for PKR 500.00 on 19/09/2025 at 23:02 at PSO PUMP 2 PK. Avl Limit: 49,500.00';
    const { recorded } = run(book(), [cap(SMS, '8287', one, at(2025, 9, 19, 22, 23)), cap(SMS, '8287', two, at(2025, 9, 19, 23, 3))]);
    expect(recorded).toBe(2);
  });

  test('the SMS itself and the SMS app notification for it: one entry', () => {
    const { recorded } = run(book(), [cap('sms', 'HBL', HBL_CARD, at(2025, 9, 27, 10, 2)), cap(SMS, 'HBL', HBL_CARD, at(2025, 9, 27, 10, 2))]);
    expect(recorded).toBe(1);
  });

  test('the same SMS delivered twice a minute apart: one entry', () => {
    const { recorded } = run(book(), [cap(SMS, 'HBL', HBL_CARD, at(2025, 9, 27, 10, 2)), cap(SMS, 'HBL', HBL_CARD, at(2025, 9, 27, 10, 3))]);
    expect(recorded).toBe(1);
  });

  test('the same alert again three hours later (a slow SMS, no signal): one entry', () => {
    const tap = 'com.google.android.apps.walletnfcrel';
    const { recorded } = run(book(), [cap(tap, 'KFC', 'PKR 1,399 with Bank Alfalah', at(2025, 10, 4, 13, 0)), cap(tap, 'KFC', 'PKR 1,399 with Bank Alfalah', at(2025, 10, 4, 16, 0))]);
    expect(recorded).toBe(1);
  });

  test('the same shop and amount from the app, then by SMS five hours later: one entry', () => {
    const app = 'Rs. 850 paid at FOODPANDA via Bank Alfalah card';
    const sms = 'PKR 850.00 spent at FOODPANDA from your Bank Alfalah card';
    const { recorded } = run(book(), [cap('com.base.bankalfalah', 'Bank Alfalah', app, at(2025, 10, 4, 12, 0)), cap(SMS, '8287', sms, at(2025, 10, 4, 17, 0))]);
    expect(recorded).toBe(1);
  });

  test('two fills at the same pump with their own times in the text: two entries', () => {
    const one = 'Your Bank Alfalah card (2222) used for PKR 500.00 on 19/09/2025 at 22:22 at PSO PUMP PK.';
    const two = 'Your Bank Alfalah card (2222) used for PKR 500.00 on 19/09/2025 at 23:02 at PSO PUMP PK.';
    const { recorded } = run(book(), [cap(SMS, '8287', one, at(2025, 9, 19, 22, 23)), cap(SMS, '8287', two, at(2025, 9, 19, 23, 3))]);
    expect(recorded).toBe(2);
  });

  test('the same alert again after seven hours is a new payment', () => {
    const tap = 'com.google.android.apps.walletnfcrel';
    const { recorded } = run(book(), [cap(tap, 'KFC', 'PKR 1,399 with Bank Alfalah', at(2025, 10, 4, 9, 0)), cap(tap, 'KFC', 'PKR 1,399 with Bank Alfalah', at(2025, 10, 4, 16, 0))]);
    expect(recorded).toBe(2);
  });

  test('different reference numbers are different payments, whatever the time', () => {
    const a = 'PKR 2,000 sent to ALI RAZA from your BAF A/C *1111 on 03-Oct-25 23:35 Tx ID FT1111';
    const b = 'PKR 2,000 sent to ALI RAZA from A/C *1111 on 03-Oct-25 23:35 Tx ID FT2222';
    const { recorded } = run(book(), [cap(SMS, '8287', a, at(2025, 10, 3, 23, 36)), cap('com.base.bankalfalah', 'Bank Alfalah', b, at(2025, 10, 3, 23, 36))]);
    expect(recorded).toBe(2);
  });
});

describe('categories', () => {
  test('from the shop name, then from what you chose before', () => {
    const b = book();
    expect(b.cats.find((c) => c.id === guessCat(b, { kind: 'expense', merchant: 'FOODPANDA PK' }))?.name).toBe('Food');
    expect(b.cats.find((c) => c.id === guessCat(b, { kind: 'expense', merchant: 'Careem Rides' }))?.name).toBe('Transport');
    expect(b.cats.find((c) => c.id === guessCat(b, { kind: 'expense', merchant: 'Ali Raza' }))?.name).toBe('Other');
    const learned = { ...b, settings: { ...b.settings, merchantCats: { 'ali raza': 'e4' } } };
    expect(guessCat(learned, { kind: 'expense', merchant: 'ALI RAZA' })).toBe('e4');
  });
});

describe('saving', () => {
  test('the list of read notifications and the learned choices survive a backup', () => {
    const { book: after } = applyCaptures(book(), [cap(SMS, '8287', ALFALAH_CARD, at(2025, 10, 4, 19, 1))], at(2025, 10, 4, 19, 2), () => 'tx1');
    const withLearned = {
      ...after,
      settings: { ...after.settings, capture: true, captureAccounts: { hbl: 'a-hbl' }, merchantCats: { 'savour foods': 'e0' } },
    };
    const back = cleanBook(JSON.parse(JSON.stringify(withLearned)))!;
    expect(back.captures).toHaveLength(1);
    expect(back.captures![0]).toMatchObject({ state: 'recorded', txn: 'tx1', amount: 123450, source: 'alfalah' });
    expect(back.txns[0]).toMatchObject({ auto: back.captures![0].id, fresh: true });
    expect(back.settings).toMatchObject({ capture: true, captureAccounts: { hbl: 'a-hbl' }, merchantCats: { 'savour foods': 'e0' } });
  });

  test('junk rows are dropped', () => {
    expect(cleanSeen([{ id: 'a', at: 1, pkg: 'x', state: 'nonsense' }, { id: '', at: 1, pkg: 'x', state: 'check' }, 'x', null])).toEqual([]);
  });
});

describe('a transfer the phone recorded', () => {
  test('keeps its link to the alert and its dot through a save and load', () => {
    const b = freshBook();
    const t = { id: 'm1', kind: 'transfer' as const, amount: 3000, date: '2026-12-03', account: 'a-bank', to: 'a-cash', note: '', created: 1, auto: 'c1', fresh: true };
    const back = cleanBook(JSON.parse(JSON.stringify({ ...b, txns: [t] })));
    expect(back?.txns[0]).toMatchObject({ kind: 'transfer', auto: 'c1', fresh: true });
  });
});
