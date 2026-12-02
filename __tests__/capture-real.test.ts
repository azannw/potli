// Real-world alerts, end to end through decide(): what the phone does with each
// one. Written in each app's and bank's own style, with made-up names, numbers
// and amounts. "recorded" adds an entry, "check" puts it in the list with the
// dot, "ignored" lets it go.
import { decide, type Capture } from '../src/book/capture';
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
  ['NayaPay top-up from own bank', NAYAPAY, 'Wallet topped up', 'Rs. 5,000 has been added to your NayaPay wallet from Meezan Bank', { state: 'check', kind: 'income', rs: 5000, why: 'transfer' }],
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
  ['HBL to own NayaPay', SMS, 'HBL', 'Rs.3,000 transferred from your A/C ****1234 to your NayaPay wallet 0300****567', { state: 'check', kind: 'expense', rs: 3000, why: 'transfer' }],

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
