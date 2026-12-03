// Real-world alerts, end to end through decide(): what the phone does with each
// one. Written in each app's and bank's own style, with made-up names, numbers
// and amounts. "recorded" adds an entry, "check" puts it in the list with the
// dot, "ignored" lets it go.
import { applyCaptures, decide, learnFrom, type Capture } from '../src/book/capture';
import { freshBook, type Book } from '../src/book/model';

const SMS = 'com.samsung.android.messaging';
const NAYAPAY = 'com.nayapay.app';
const SADAPAY = 'com.sadapay.app';
const JAZZCASH = 'com.techlogix.mobilinkcustomer';
const AMAZON = 'com.amazon.mShop.android.shopping';
const DARAZ = 'com.daraz.android';
const FOODPANDA = 'com.global.foodpanda.android';
const CAREEM = 'com.careem.acma';
const GWALLET = 'com.google.android.apps.walletnfcrel';

type Want = { state: 'recorded' | 'check' | 'ignored'; kind?: 'expense' | 'income'; rs?: number; who?: string; why?: string };
type Case = [name: string, pkg: string, title: string, text: string, want: Want];

const CASES: Case[] = [
  // ---- NayaPay
  ['NayaPay sent', NAYAPAY, 'Money sent', 'You sent Rs. 1,500 to Ali Khan', { state: 'recorded', kind: 'expense', rs: 1500, who: 'Ali Khan' }],
  ['NayaPay received', NAYAPAY, 'Money received', 'You received Rs. 2,000 from Sara Ahmed', { state: 'recorded', kind: 'income', rs: 2000, who: 'Sara Ahmed' }],
  ['NayaPay card at a shop', NAYAPAY, 'Payment successful', 'Rs. 850 paid at FOODPANDA via NayaPay Card', { state: 'recorded', kind: 'expense', rs: 850, who: 'Foodpanda' }],
  ['NayaPay card online', NAYAPAY, 'Card payment', 'Rs 3,450 spent at DARAZ.PK using your NayaPay Visa card ending 1234', { state: 'recorded', kind: 'expense', rs: 3450, who: 'Daraz.pk' }],
  ['NayaPay request', NAYAPAY, 'Money request', 'Ali Khan requested Rs. 500 from you', { state: 'ignored' }],
  ['NayaPay top-up from own bank', NAYAPAY, 'Wallet topped up', 'Rs. 5,000 has been added to your NayaPay wallet from Meezan Bank', { state: 'recorded', kind: 'income', rs: 5000 }],
  ['NayaPay "sent you"', NAYAPAY, 'Money received', 'Ali Khan sent you Rs. 800', { state: 'recorded', kind: 'income', rs: 800, who: 'Ali Khan' }],
  ['NayaPay "you paid"', NAYAPAY, 'Payment', 'You paid Rs. 1,200 to Foodpanda', { state: 'recorded', kind: 'expense', rs: 1200, who: 'Foodpanda' }],
  ['NayaPay cashback', NAYAPAY, 'Cashback', 'You have received Rs. 50 cashback on your card payment', { state: 'recorded', kind: 'income', rs: 50 }],

  // ---- SadaPay
  ['SadaPay "you\'ve sent"', SADAPAY, 'SadaPay', "You've sent Rs 500 to Ahmed Raza", { state: 'recorded', kind: 'expense', rs: 500, who: 'Ahmed Raza' }],
  ['SadaPay received', SADAPAY, 'SadaPay', 'Rs 2,000 received from Sara Khan', { state: 'recorded', kind: 'income', rs: 2000, who: 'Sara Khan' }],
  ['SadaPay card', SADAPAY, 'SadaPay', 'Card payment of Rs 3,450 at DARAZ', { state: 'recorded', kind: 'expense', rs: 3450, who: 'Daraz' }],
  ['SadaPay Raast in', SADAPAY, 'SadaPay', 'You received Rs. 10,000 from MUHAMMAD ALI via Raast', { state: 'recorded', kind: 'income', rs: 10000, who: 'Muhammad Ali' }],
  ['SadaPay request paid', SADAPAY, 'SadaPay', 'Ali Khan paid your request of Rs 500', { state: 'recorded', kind: 'income', rs: 500, who: 'Ali Khan' }],
  ['SadaPay abroad', SADAPAY, 'SadaPay', 'You spent USD 12.99 at NETFLIX.COM', { state: 'check', kind: 'expense', who: 'Netflix.com', why: 'currency' }],

  // ---- Easypaisa (SMS) and JazzCash (app)
  ['Easypaisa in', SMS, '3737', 'You have received Rs.2,500 from 03001234567 (SARA KHAN) on 02-Dec-2026 01:10 PM.', { state: 'recorded', kind: 'income', rs: 2500, who: 'Sara Khan' }],
  ['Easypaisa out', SMS, '3737', 'Rs. 500 sent to 03331234567 (AHMED) successfully. Fee Rs 0. TID 123456789', { state: 'recorded', kind: 'expense', rs: 500, who: 'Ahmed' }],
  ['Easypaisa bill', SMS, '3737', 'Dear Customer, your bill payment of Rs. 3,200 for K-Electric is successful. TID: 9876', { state: 'recorded', kind: 'expense', rs: 3200, who: 'K-Electric' }],
  ['JazzCash out', JAZZCASH, 'JazzCash', 'You have successfully sent Rs.1,000 to Ali Raza (03001234567). TID: 123', { state: 'recorded', kind: 'expense', rs: 1000, who: 'Ali Raza' }],
  ['JazzCash in', JAZZCASH, 'JazzCash', 'Rs 1,000 received from Ali Raza 03001234567 in your JazzCash account', { state: 'recorded', kind: 'income', rs: 1000, who: 'Ali Raza' }],
  ['JazzCash load', JAZZCASH, 'JazzCash', 'Mobile load of Rs. 500 to 03001234567 successful', { state: 'recorded', kind: 'expense', rs: 500 }],

  // ---- Banks, by SMS
  ['HBL IBFT in', SMS, 'HBL', 'PKR 15,000.00 has been credited to your A/C **1234 via IBFT from MUHAMMAD AHMED on 02-12-2026. Avl Bal PKR 120,345.00', { state: 'recorded', kind: 'income', rs: 15000, who: 'Muhammad Ahmed' }],
  ['Meezan Raast out', SMS, 'MEEZAN', 'Dear Customer, Rs.25,000.00 has been debited from your A/C ****5678 for Raast transfer to ALI KHAN on 02-DEC-26. Ref# 123456', { state: 'recorded', kind: 'expense', rs: 25000, who: 'Ali Khan' }],
  ['HBL ATM', SMS, 'HBL', 'Cash withdrawal of Rs.10,000.00 from ATM at Main Market on 02/12/26', { state: 'recorded', kind: 'expense', rs: 10000, who: 'Main Market' }],
  ['HBL salary', SMS, 'HBL', 'Your A/C ****1234 has been credited with PKR 150,000.00 (Salary Dec 2026).', { state: 'recorded', kind: 'income', rs: 150000 }],
  ['HBL balance', SMS, 'HBL', 'Your available balance is PKR 12,345.00 as of 02-12-2026', { state: 'ignored' }],
  ['Alfalah OTP', SMS, '8287', 'Your OTP for transaction of PKR 4,200 at DARAZ is 123456. Do not share.', { state: 'ignored' }],
  ['HBL failed', SMS, 'HBL', 'Your transaction of Rs. 5,000 has failed due to insufficient balance.', { state: 'ignored' }],
  ['HBL reversal', SMS, 'HBL', 'Rs. 1,200 has been reversed to your A/C ****1234', { state: 'check', rs: 1200 }],
  ['Alfalah bill due', SMS, '8287', 'Your credit card bill of Rs. 25,000 is due on 05-Dec-2026', { state: 'ignored' }],
  ['MCB purchase', SMS, 'MCB', 'Purchase of PKR 2,345.00 at IMTIAZ SUPER MARKET from Debit Card ending 4321 on 02-DEC-2026', { state: 'recorded', kind: 'expense', rs: 2345, who: 'Imtiaz Super Market' }],
  ['Meezan bill', SMS, 'MEEZAN', 'Bill payment of Rs. 4,560 to IESCO for Ref No 1234567 is successful', { state: 'recorded', kind: 'expense', rs: 4560, who: 'IESCO' }],
  ['HBL profit', SMS, 'HBL', 'Profit of Rs. 1,234 credited to your account', { state: 'recorded', kind: 'income', rs: 1234 }],
  ['HBL IBFT out with a fee', SMS, 'HBL', 'PKR 2,000 debited for IBFT to ALI KHAN. Charges PKR 15', { state: 'recorded', kind: 'expense', rs: 2000, who: 'Ali Khan' }],
  ['HBL Raast in', SMS, 'HBL', 'Raast: You have received PKR 7,500 from AHMED ALI (IBAN ****4567) in your account ****1234 on 02-Dec-2026', { state: 'recorded', kind: 'income', rs: 7500, who: 'Ahmed Ali' }],
  ['Meezan Raast out', SMS, 'MEEZAN', 'Raast payment of PKR 2,000 to SARA KHAN successful. Ref 123456', { state: 'recorded', kind: 'expense', rs: 2000, who: 'Sara Khan' }],
  ['HBL to own NayaPay', SMS, 'HBL', 'Rs.3,000 transferred from your A/C ****1234 to your NayaPay wallet 0300****567', { state: 'recorded', kind: 'expense', rs: 3000 }],

  // ---- Google Wallet, after a tap with the phone
  ['Google Wallet tap', GWALLET, 'KFC', 'PKR 1,399 with Meezan Bank', { state: 'recorded', kind: 'expense', rs: 1399, who: 'KFC' }],
  ['Google Wallet tap, other bank', GWALLET, 'Imtiaz Super Market', 'Rs 2,345.50 with HBL Debit', { state: 'recorded', kind: 'expense', rs: 2345.5, who: 'Imtiaz Super Market' }],
  ['Google Wallet refund', GWALLET, 'KFC', 'Refund of PKR 1,399 to Meezan Bank', { state: 'recorded', kind: 'income', rs: 1399 }],

  // ---- Shops and rides: the bank's or wallet's own alert is the payment
  ['Amazon order', AMAZON, 'Order placed', 'Your order for Wireless Mouse has been placed. Total: $25.99', { state: 'ignored' }],
  ['Amazon shipped', AMAZON, 'Shipped', 'Your package with Wireless Mouse has shipped', { state: 'ignored' }],
  ['Amazon refund', AMAZON, 'Refund issued', 'Refund of $25.99 has been issued to your card', { state: 'check', kind: 'income' }],
  ['Daraz order', DARAZ, 'Daraz', 'Your order #12345 has been confirmed. Total: Rs. 1,299', { state: 'ignored' }],
  ['Foodpanda offer', FOODPANDA, 'foodpanda', 'Flat 50% off up to Rs. 500 on your next order!', { state: 'ignored' }],
  ['Foodpanda order', FOODPANDA, 'foodpanda', 'Your order from KFC is on the way! Total Rs. 1,450', { state: 'ignored' }],
  ['Careem cash ride', CAREEM, 'Careem', 'Your ride cost PKR 450. Paid with cash.', { state: 'ignored' }],

  // ---- Chats and scams
  ['scam from a number', SMS, '+923001234567', 'Congratulations! You have received Rs 25,000 from BISP. Click here', { state: 'ignored' }],
  ['prize from a short code', SMS, '8558', 'Congratulations! You have won Rs 50,000 in lucky draw. Click here to claim', { state: 'ignored' }],
  ['a friend texting', SMS, '+92 300 1234567', 'Bhai I sent you Rs 500 yesterday, check kar lo', { state: 'ignored' }],
];

function book(): Book {
  const b = freshBook();
  const acc = (id: string, name: string) => ({ id, name, group: 'bank' as const, start: 0 });
  return {
    ...b,
    accounts: [
      ...b.accounts,
      acc('a-nay', 'NayaPay'),
      acc('a-sada', 'SadaPay'),
      acc('a-ep', 'Easypaisa'),
      acc('a-jc', 'JazzCash'),
      acc('a-hbl', 'HBL'),
      acc('a-mzn', 'Meezan'),
      acc('a-alf', 'Alfalah'),
      acc('a-mcb', 'MCB'),
    ],
  };
}

const AT = new Date(2026, 11, 2, 13, 0).getTime();

describe('real-world alerts, end to end', () => {
  const b = book();
  const rows = CASES.map(([name, pkg, title, text, want], i) => {
    const c: Capture = { id: `r${i}`, pkg, title, text, at: AT };
    const out = decide(b, c, `t${i}`, AT);
    const s = out?.seen;
    const got = {
      state: s?.state === 'recorded' || s?.state === 'check' ? s.state : 'ignored',
      kind: s?.kind,
      rs: s?.amount ? s.amount / 100 : undefined,
      who: out?.txn?.note || s?.merchant || undefined,
      why: s?.why,
    };
    const ok =
      got.state === want.state &&
      (want.kind === undefined || got.kind === want.kind) &&
      (want.rs === undefined || got.rs === want.rs) &&
      (want.who === undefined || got.who === want.who) &&
      (want.why === undefined || got.why === want.why);
    return { name, want, got, ok };
  });

  test('each alert is read the way a person would read it', () => {
    const bad = rows.filter((r) => !r.ok).map((r) => `${r.name}: want ${JSON.stringify(r.want)} got ${JSON.stringify(r.got)}`);
    expect(bad).toEqual([]);
  });
});

describe('learning from what you entered before', () => {
  const food = (b: Book) => b.cats.find((c) => c.name === 'Food')!.id;
  const past = (b: Book, note: string, created: number) => ({
    id: `p${created}`,
    kind: 'expense' as const,
    amount: 50000,
    date: '2026-11-20',
    account: 'a-hbl',
    cat: food(b),
    note,
    created,
  });
  const KFC = 'Your HBL Debit Card has been charged for a Transaction of PKR 1,250.00 at KFC MALL ROAD LAHORE PK on 02/12/2026 13:05:10.';

  test('an alert from a place you have been copies your note and category from there', () => {
    const b = book();
    b.txns = [past(b, 'Kfc', 1), past(b, 'Kfc', 2), past(b, 'Kfc snackbox', 3)];
    // Filed elsewhere by hand this once, to show the most used category wins.
    b.txns[2] = { ...b.txns[2], cat: b.cats.find((c) => c.name === 'Other')!.id };
    const out = decide(b, { id: 'h1', pkg: SMS, title: 'HBL', text: KFC, at: AT }, 'th1', AT);
    expect(out?.seen.state).toBe('recorded');
    expect(out?.txn).toMatchObject({ note: 'Kfc', cat: food(b), amount: 125000 });
  });

  test('a place never seen keeps the name from the alert', () => {
    const out = decide(book(), { id: 'h2', pkg: SMS, title: 'HBL', text: KFC, at: AT }, 'th2', AT);
    expect(out?.txn?.note).toBe('KFC Mall Road Lahore PK');
  });

  test("Meezan's texts come from 8079", () => {
    const out = decide(book(), { id: 'h3', pkg: SMS, title: '8079', text: 'Dear Customer, Rs.2,500.00 has been debited from your A/C ****5678 for Raast transfer to ALI KHAN on 02-DEC-26.', at: AT }, 'th3', AT);
    expect(out?.seen).toMatchObject({ state: 'recorded', source: 'meezan', sure: true });
  });

  test('with "Add them by themselves" off, even a sure alert waits in the list', () => {
    const b = book();
    b.settings = { ...b.settings, captureManual: true };
    const out = decide(b, { id: 'h4', pkg: SMS, title: 'HBL', text: KFC, at: AT }, 'th4', AT);
    expect(out?.seen.state).toBe('check');
    expect(out?.txn).toBeUndefined();
  });
});

// Money moved between two accounts of yours: both apps post an alert, and Potli keeps one
// transfer. Wording copied from Meezan's and NayaPay's real alerts; names and numbers made up.
describe('between your own accounts', () => {
  const MEEZAN = 'invo8.meezan.mb';
  const LOAD_DEBIT = 'PKR 30.00 is debited as NAYAPAY - Load Wallet from your A/C xxx1234 on 03-Dec-2026 at 12:46 TID:123456 UAN 021111331331';
  const LOADED = 'Rs. 30 loaded through Meezan-1234 linked account. Just like that.';
  const SENT_TO_ME = "Rs. 30 sent to Sara Iqbal Khan. Your wallet's seen better days.";
  const RAAST_IN = 'PKR 30.00 received from S.IQBAL AC# xxxPYMT PK00NAYA0000000000 as RAAST payment to your AC# 0000001234 of MAIN BR KHI on 03-Dec-2026 at 12:44 ';
  const T = new Date(2026, 11, 3, 12, 46).getTime();
  const cap = (id: string, pkg: string, title: string, text: string, at: number): Capture => ({ id, pkg, title, text, at });
  let n = 0;
  const run = (b: Book, list: Capture[]) => applyCaptures(b, list, T + 60_000, () => `x${++n}`).book;
  const moves = (b: Book) => b.txns.filter((t) => t.auto);

  test('loading the wallet from the bank: one transfer, Meezan to NayaPay, however many alerts', () => {
    const b = run(book(), [
      cap('m1', MEEZAN, 'Meezan Bank Alert', LOAD_DEBIT, T),
      cap('s1', SMS, '8079', LOAD_DEBIT, T + 1_000),
      cap('n1', NAYAPAY, 'Money, meet wallet', LOADED, T + 3_000),
    ]);
    expect(moves(b)).toHaveLength(1);
    expect(moves(b)[0]).toMatchObject({ kind: 'transfer', amount: 3000, account: 'a-mzn', to: 'a-nay', note: '', fresh: true });
    expect(b.captures?.filter((s) => s.state === 'check')).toEqual([]);
  });

  test('the same load with the wallet first', () => {
    const b = run(book(), [cap('n1', NAYAPAY, 'Money, meet wallet', LOADED, T), cap('m1', MEEZAN, 'Meezan Bank Alert', LOAD_DEBIT, T + 2_000)]);
    expect(moves(b)).toHaveLength(1);
    expect(moves(b)[0]).toMatchObject({ kind: 'transfer', account: 'a-mzn', to: 'a-nay' });
  });

  test('sending to yourself by Raast: the spending already in becomes the transfer, NayaPay to Meezan', () => {
    const first = run(book(), [cap('n2', NAYAPAY, 'Off it goes', SENT_TO_ME, T)]);
    expect(moves(first)[0]).toMatchObject({ kind: 'expense', account: 'a-nay' });
    const b = run(first, [cap('m2', MEEZAN, 'Meezan Bank Alert', RAAST_IN, T + 500)]);
    expect(moves(b)).toHaveLength(1);
    expect(moves(b)[0]).toMatchObject({ kind: 'transfer', amount: 3000, account: 'a-nay', to: 'a-mzn', note: '' });
    expect(moves(b)[0].cat).toBeUndefined();
  });

  test('and the other way round, the bank first', () => {
    const b = run(book(), [cap('m2', MEEZAN, 'Meezan Bank Alert', RAAST_IN, T), cap('n2', NAYAPAY, 'Off it goes', SENT_TO_ME, T + 500)]);
    expect(moves(b)).toHaveLength(1);
    expect(moves(b)[0]).toMatchObject({ kind: 'transfer', account: 'a-nay', to: 'a-mzn' });
  });

  test('a friend paying you from NayaPay is still money in', () => {
    const b = run(book(), [cap('m3', MEEZAN, 'Meezan Bank Alert', RAAST_IN, T)]);
    expect(moves(b)[0]).toMatchObject({ kind: 'income', account: 'a-mzn' });
  });

  test('two people, the same amount, a minute apart: two entries, not a transfer', () => {
    const b = run(book(), [
      cap('n4', NAYAPAY, 'Money sent', 'You sent Rs. 500 to Ali Raza', T),
      cap('m4', MEEZAN, 'Meezan Bank Alert', 'PKR 500.00 received from HAMID SAEED as RAAST payment to your AC# 0000001234 on 03-Dec-2026 at 12:47', T + 60_000),
    ]);
    expect(moves(b).map((t) => t.kind).sort()).toEqual(['expense', 'income']);
  });

  test('an entry you already opened is left as you saw it', () => {
    const first = run(book(), [cap('n5', NAYAPAY, 'Off it goes', SENT_TO_ME, T)]);
    const seen = { ...first, txns: first.txns.map((t) => ({ ...t, fresh: undefined })) };
    const b = run(seen, [cap('m5', MEEZAN, 'Meezan Bank Alert', RAAST_IN, T + 500)]);
    expect(moves(b).map((t) => t.kind).sort()).toEqual(['expense', 'income']);
  });

  test('a mobile load is spending, not a wallet transfer', () => {
    const b = run(book(), [cap('j1', JAZZCASH, 'JazzCash', 'Mobile load of Rs. 500 to 03001234567 successful', T)]);
    expect(moves(b)[0]).toMatchObject({ kind: 'expense' });
  });
});

// Cash from a machine is your money moving to Cash; only another bank's fee is spent.
// Only with "ATM cash to Cash" on: off, as it starts, a withdrawal is spending.
describe('cash from an ATM', () => {
  const MEEZAN = 'invo8.meezan.mb';
  const T = new Date(2026, 11, 3, 18, 10).getTime();
  const atm = (rs: string, what = 'ATM Cash Withdrawal') => `PKR ${rs} is debited as ${what} from your A/C xxx1234 on 03-Dec-2026 at 18:10 TID:123456`;
  const cap = (id: string, text: string, pkg = MEEZAN, title = 'Meezan Bank Alert'): Capture => ({ id, pkg, title, text, at: T });
  let n = 0;
  const on = (b: Book): Book => ({ ...b, settings: { ...b.settings, atmToCash: true } });
  const run = (b: Book, list: Capture[]) => applyCaptures(on(b), list, T + 60_000, () => `a${++n}`).book;
  const made = (b: Book) => b.txns.filter((t) => t.auto);
  const cat = (b: Book, id?: string) => b.cats.find((c) => c.id === id)?.name;

  test('off, as it starts: a withdrawal is spending, as before', () => {
    const b = applyCaptures(book(), [cap('w0', atm('1,034.94'))], T + 60_000, () => 'a0').book;
    expect(made(b)).toHaveLength(1);
    expect(made(b)[0]).toMatchObject({ kind: 'expense', amount: 103494 });
  });

  test("another bank's machine: Rs 1,000 to Cash and Rs 34.94 bank charges", () => {
    const b = run(book(), [cap('w1', atm('1,034.94')), cap('w1s', atm('1,034.94'), SMS, '8079')]);
    const [move, fee] = made(b);
    expect(made(b)).toHaveLength(2);
    expect(move).toMatchObject({ kind: 'transfer', amount: 100000, account: 'a-mzn', to: 'a-cash', note: 'ATM', fresh: true });
    expect(fee).toMatchObject({ kind: 'expense', amount: 3494, account: 'a-mzn', note: 'Bank charges', fresh: true });
    expect(cat(b, fee.cat)).toBe('Other');
  });

  test("your own bank's machine: all of it to Cash", () => {
    const b = run(book(), [cap('w2', atm('5,000.00'))]);
    expect(made(b)).toHaveLength(1);
    expect(made(b)[0]).toMatchObject({ kind: 'transfer', amount: 500000, to: 'a-cash' });
  });

  test('a category for charges is used when you have one', () => {
    const base = book();
    const b = run({ ...base, cats: [...base.cats, { id: 'bc', name: 'Bank charges', kind: 'expense' }] }, [cap('w3', atm('2,034.94'))]);
    expect(made(b)[1]).toMatchObject({ amount: 3494, cat: 'bc' });
  });

  test('the fee on its own alert is all bank charges', () => {
    const b = run(book(), [cap('w4', atm('34.94', 'ATM Withdrawal Charges'))]);
    expect(made(b)).toHaveLength(1);
    expect(made(b)[0]).toMatchObject({ kind: 'expense', amount: 3494, note: 'Bank charges' });
  });

  test('with no Cash account it stays spending', () => {
    const base = book();
    const b = run({ ...base, accounts: base.accounts.filter((a) => a.id !== 'a-cash') }, [cap('w5', atm('1,034.94'))]);
    expect(made(b)).toHaveLength(1);
    expect(made(b)[0]).toMatchObject({ kind: 'expense', amount: 103494 });
  });
});

// "Sent to <your own name>": nothing in the alert says which account of yours. Made a
// transfer once by you, the name is learned on the phone, and the next one goes in by itself.
describe('your own name on an alert', () => {
  const EASYPAISA = 'pk.com.telenor.phoenix';
  const T = new Date(2026, 11, 3, 15, 0).getTime();
  const SENT = "Rs. 1000 sent to Zara Noor Khan. Your wallet's seen better days.";
  const GOT = 'You have received Rs. 1,000.00 from ZARA NOOR KHAN';
  const cap = (id: string, pkg: string, text: string, at: number): Capture => ({ id, pkg, title: 'Alert', text, at });
  let n = 0;
  const run = (b: Book, list: Capture[], now = T) => applyCaptures(b, list, now + 60_000, () => `s${++n}`).book;
  const made = (b: Book) => b.txns.filter((t) => t.auto);

  // The first one went in as spending; you made it a transfer to Easypaisa.
  function taught(): Book {
    const b = run(book(), [cap('n1', NAYAPAY, SENT, T)]);
    const t = made(b)[0];
    expect(t).toMatchObject({ kind: 'expense', account: 'a-nay' });
    const moved = { ...t, kind: 'transfer' as const, to: 'a-ep', note: '' };
    const settings = learnFrom(b.settings, b.captures!.find((x) => x.id === 'n1')!, moved);
    return { ...b, settings, txns: b.txns.map((x) => (x.id === t.id ? moved : x)) };
  }

  test('the next one is a transfer to that account by itself', () => {
    const b = run(taught(), [cap('n2', NAYAPAY, SENT, T + 86_400_000)], T + 86_400_000);
    expect(made(b)).toHaveLength(2);
    expect(made(b)[1]).toMatchObject({ kind: 'transfer', amount: 100000, account: 'a-nay', to: 'a-ep' });
  });

  test("and Easypaisa's own alert for it adds nothing more", () => {
    const later = T + 86_400_000;
    const b = run(taught(), [cap('n3', NAYAPAY, SENT, later), cap('e3', EASYPAISA, GOT, later + 2_000)], later);
    expect(made(b)).toHaveLength(2);
  });

  test("a wrong guess follows the wallet's own alert", () => {
    const base = taught();
    const wrong = { ...base, settings: { ...base.settings, selfNames: { 'zara noor khan': 'a-mzn' } } };
    const later = T + 86_400_000;
    const b = run(wrong, [cap('n4', NAYAPAY, SENT, later), cap('e4', EASYPAISA, GOT, later + 2_000)], later);
    expect(made(b)).toHaveLength(2);
    expect(made(b)[1]).toMatchObject({ kind: 'transfer', account: 'a-nay', to: 'a-ep' });
  });

  test('a name never taught stays spending', () => {
    const b = run(taught(), [cap('n5', NAYAPAY, 'Rs. 1000 sent to Bilal Ahmed Raza.', T + 86_400_000)], T + 86_400_000);
    expect(made(b)[1]).toMatchObject({ kind: 'expense' });
  });
});

// A bank's text from a short code Potli does not know: the bank's own app alert for the
// same payment goes in, and the sender is learned, so the next text, often the first
// to come, goes in by itself.
describe('a bank text from an unknown sender', () => {
  const HBL_APP = 'com.hbl.android.hblmobilebanking';
  const T = new Date(2026, 11, 3, 13, 20).getTime();
  const TEXT = 'PKR 2,970.00 has been debited from your HBL A/C ****1234 for PTCL bill payment on 03-Dec-2026';
  const APP = 'PKR 2,970.00 paid to PTCL from your account ****1234';
  const cap = (id: string, pkg: string, title: string, text: string, at: number): Capture => ({ id, pkg, title, text, at });
  let n = 0;
  const run = (b: Book, list: Capture[], at = T) => applyCaptures(b, list, at + 60_000, () => `u${++n}`).book;
  const made = (b: Book) => b.txns.filter((t) => t.auto);
  const waiting = (b: Book) => (b.captures ?? []).filter((s) => s.state === 'check');

  test('the text first: the app alert goes in, the text leaves the list, the sender is learned', () => {
    const b = run(book(), [cap('t1', SMS, '1234', TEXT, T), cap('a1', HBL_APP, 'HBL', APP, T + 20_000)]);
    expect(made(b)).toHaveLength(1);
    expect(made(b)[0]).toMatchObject({ kind: 'expense', amount: 297000, account: 'a-hbl' });
    expect(waiting(b)).toEqual([]);
    expect(b.settings.smsSenders).toEqual({ '1234': 'hbl' });
  });

  test('the app first: the text adds nothing, and the sender is learned', () => {
    const b = run(book(), [cap('a2', HBL_APP, 'HBL', APP, T), cap('t2', SMS, '1234', TEXT, T + 20_000)]);
    expect(made(b)).toHaveLength(1);
    expect(b.settings.smsSenders).toEqual({ '1234': 'hbl' });
  });

  test('once learned, the text goes in by itself and the app alert after it adds nothing', () => {
    const taught = run(book(), [cap('t3', SMS, '1234', TEXT, T), cap('a3', HBL_APP, 'HBL', APP, T + 20_000)]);
    const later = T + 86_400_000;
    const b = run(taught, [cap('t4', SMS, '1234', TEXT, later), cap('a4', HBL_APP, 'HBL', APP, later + 20_000)], later);
    expect(made(b)).toHaveLength(2);
    expect(b.captures?.find((s) => s.id === 't4')).toMatchObject({ state: 'recorded', sure: true });
  });

  test('a text that does not name the bank teaches nothing, and still adds no second entry', () => {
    const plain = 'PKR 2,970.00 debited from A/C ****1234 for PTCL bill payment';
    const b = run(book(), [cap('t5', SMS, '5678', plain, T), cap('a5', HBL_APP, 'HBL', APP, T + 20_000)]);
    expect(made(b)).toHaveLength(1);
    expect(b.settings.smsSenders).toBeUndefined();
  });

  test("MCB's alerts come from 6222", () => {
    const out = decide(book(), cap('m1', SMS, '6222', 'PKR 1,500.00 debited from your A/C ****1234 at KFC on 03-Dec-2026', T), 'tm1', T);
    expect(out?.seen).toMatchObject({ state: 'recorded', source: 'mcb', sure: true });
  });
});

// Everyday Pakistani payments that name a wallet but are money to someone else:
// they stay spending, never a transfer to your own wallet.
describe('money to someone else\'s wallet', () => {
  const T = new Date(2026, 11, 3, 16, 0).getTime();
  const one = (pkg: string, title: string, text: string) => decide(book(), { id: 'x', pkg, title, text, at: T }, 'tx', T);

  test("to a friend's Easypaisa account from your bank", () => {
    const out = one('invo8.meezan.mb', 'Meezan Bank Alert', 'PKR 5,000.00 transferred to ALI RAZA Easypaisa A/C 0345****678 from your A/C ****1234 on 03-Dec-2026');
    expect(out?.txn).toMatchObject({ kind: 'expense', amount: 500000, account: 'a-mzn' });
  });

  test('a JazzCash load to a phone number', () => {
    const out = one(SMS, 'HBL', 'Rs.500.00 debited from your A/C ****1234 for JazzCash Wallet Load to 03001234567 on 03-Dec-26');
    expect(out?.txn).toMatchObject({ kind: 'expense', amount: 50000 });
  });

  test("a biller's receipt naming your bank teaches nothing about its sender", () => {
    const receipt = 'Dear customer, your payment of Rs. 2,970 for PTCL bill paid via HBL is received. Thank you';
    const app = 'PKR 2,970.00 paid to PTCL from your account ****1234';
    const b = applyCaptures(
      book(),
      [
        { id: 'p1', pkg: SMS, title: 'PTCL', text: receipt, at: T },
        { id: 'p2', pkg: 'com.hbl.android.hblmobilebanking', title: 'HBL', text: app, at: T + 10_000 },
      ],
      T + 60_000,
      () => 'tp',
    ).book;
    expect(b.settings.smsSenders).toBeUndefined();
    expect(b.txns.filter((t) => t.auto)).toHaveLength(1);
  });

  test('a learned sender is not trusted for a text that names another bank', () => {
    const base = book();
    const taught = { ...base, settings: { ...base.settings, smsSenders: { '1234': 'hbl' } } };
    const out = decide(taught, { id: 'y', pkg: SMS, title: '1234', text: 'PKR 800.00 debited from your Meezan A/C ****5678 at KFC on 03-Dec-2026', at: T }, 'ty', T);
    expect(out?.seen.source).toBe('meezan');
    expect(out?.seen.sure).toBe(false);
  });
});

// A card at a shop, seen by Google Wallet and by the bank's text a few seconds apart.
describe('one card payment, two alerts', () => {
  const T = new Date(2026, 11, 3, 16, 44).getTime();
  const MEEZAN = '8079';
  const TEXT = 'PKR 1,125.00 charged at KFC KARACHI for card used, from A/C xxx1234 (MAIN BR KHI) on 03-Dec-2026 at 16:44 TID:123456';
  // Worded in a way Potli cannot tell in from out.
  const VAGUE = 'PKR 1,125.00 card transaction at KFC KARACHI, A/C xxx1234 on 03-Dec-2026';
  const cap = (id: string, pkg: string, title: string, text: string, at: number): Capture => ({ id, pkg, title, text, at });
  const tap = (id: string, at: number) => cap(id, GWALLET, 'KFC', 'PKR 1,125 with Meezan Bank', at);
  let n = 0;
  const run = (list: Capture[]) => applyCaptures(book(), list, T + 120_000, () => `k${++n}`).book;
  const made = (b: Book) => b.txns.filter((t) => t.auto);
  const waiting = (b: Book) => (b.captures ?? []).filter((s) => s.state === 'check');

  test('"charged at" is money out', () => {
    const out = decide(book(), cap('c0', SMS, MEEZAN, TEXT, T), 'tc0', T);
    expect(out?.seen).toMatchObject({ state: 'recorded', kind: 'expense', amount: 112500, source: 'meezan' });
  });

  test('Wallet first, then the text: one entry, nothing to check', () => {
    const b = run([tap('w1', T), cap('s1', SMS, MEEZAN, TEXT, T + 4_000)]);
    expect(made(b)).toHaveLength(1);
    expect(waiting(b)).toEqual([]);
  });

  test('the text first, then Wallet: one entry', () => {
    const b = run([cap('s2', SMS, MEEZAN, TEXT, T), tap('w2', T + 4_000)]);
    expect(made(b)).toHaveLength(1);
    expect(waiting(b)).toEqual([]);
  });

  test('Wallet first, then a text that does not say in or out: one entry, nothing to check', () => {
    const b = run([tap('w3', T), cap('s3', SMS, MEEZAN, VAGUE, T + 4_000)]);
    expect(made(b)).toHaveLength(1);
    expect(waiting(b)).toEqual([]);
  });

  test('that vague text first: Wallet goes in and the text leaves the list', () => {
    const b = run([cap('s4', SMS, MEEZAN, VAGUE, T), tap('w4', T + 4_000)]);
    expect(made(b)).toHaveLength(1);
    expect(made(b)[0]).toMatchObject({ kind: 'expense', amount: 112500, account: 'a-mzn' });
    expect(waiting(b)).toEqual([]);
  });

  test('a vague text an hour after a Wallet payment is not taken for it', () => {
    const b = run([tap('w5', T), cap('s5', SMS, MEEZAN, VAGUE, T + 60 * 60_000)]);
    expect(made(b)).toHaveLength(1);
    expect(waiting(b)).toHaveLength(1);
  });
});
