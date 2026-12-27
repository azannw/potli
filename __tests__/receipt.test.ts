// The text of a photographed receipt into an entry (src/book/receipt.ts). Made-up receipts,
// laid out like the ones shops here print. Today is Friday, 25 December 2026.
import { readReceipt, receiptCat, toRows, type ReadLine } from '../src/book/receipt';
import { freshBook } from '../src/book/model';

const NOW = '2026-12-25';
const CHAR = 14; // pixels a letter is wide, as the phone sees a receipt held in one hand
const LINE = 34;

/**
 * Lines as the phone gives them. "a | b" is two pieces of text on one height, the second one
 * at the right edge; a row that starts with "#" is printed twice as large.
 */
function paper(text: string, { turn = 0, bend = 0, wide = 46 } = {}): ReadLine[] {
  const out: ReadLine[] = [];
  const a = (turn * Math.PI) / 180;
  const at = (x: number, y: number) => {
    const y2 = y + bend * Math.sin((Math.PI * x) / (wide * CHAR));
    return [900 + x * Math.cos(a) - y2 * Math.sin(a), 300 + x * Math.sin(a) + y2 * Math.cos(a)];
  };
  text
    .trim()
    .split('\n')
    .forEach((raw, i) => {
      const big = raw.trim().startsWith('#') ? 2 : 1;
      const bits = raw.replace('#', '').split('|').map((s) => s.trim());
      bits.forEach((t, k) => {
        if (!t) return;
        const w = t.length * CHAR * big;
        const x = k === 0 ? 0 : k === bits.length - 1 ? wide * CHAR - w : (wide * CHAR * k) / bits.length;
        const y = i * LINE + ((k * 7) % 5) - 2; // the pieces of a row are never at one exact height
        const h = 22 * big;
        out.push({ t, p: [...at(x, y), ...at(x + w, y), ...at(x + w, y + h), ...at(x, y + h)] });
      });
    });
  // The phone gives the lines block by block, not from top to bottom.
  return out.sort((p, q) => (p.t.length % 7) - (q.t.length % 7));
}
const read = (text: string, look = {}) => {
  const { amount, date, time, shop } = readReceipt(paper(text, look), NOW);
  return { amount: amount === undefined ? undefined : amount / 100, date, time, shop };
};

const STORE = `
#IMTIAZ SUPER MARKET
Shahrah-e-Faisal, Karachi
Tel: 021-34567890
NTN: 1234567-8 | STRN 1234567890123
SALES RECEIPT
Date: 24/12/2026 | Time: 07:42 PM
Invoice # 0012345678
Item | Qty | Price | Total
MILK PAK 1L | 2 | 340.00 | 680.00
DAWN BREAD LARGE | 1 | 220.00 | 220.00
EGGS 12 PCS | 1 | 330.00 | 330.00
SUFI SUNFLOWER OIL 1L | 1 | 610.00 | 610.00
Total Items: 5
Sub Total | 1,840.00
Discount | 40.00
Grand Total | 1,800.00
Cash Received | 2,000.00
Change | 200.00
Thank you for shopping`;

const CAFE = `
#KOLACHI
Do Darya, Phase 8, DHA
Order No: 451 | Table 12
18-12-2026 21:35
2 x Chicken Karahi | 5,600
4 x Roghni Naan | 480
Mineral Water | 240
Total | 6,320
GST 16% | 1,011
Service Charges 5% | 316
Net Payable | Rs. 7,647
Thank You!`;

const PUMP = `
#PSO
MADINA FILLING STATION
G.T. ROAD LAHORE
DATE 20-12-26 TIME 09:14
PRODUCT PREMIER EURO 5
RATE | 268.50
LITRES | 18.62
AMOUNT RS. | 5,000.00
VEHICLE LEA-1234
SHUKRIYA`;

const KFC = `
#KFC Pakistan
Cupola Pakistan (Pvt) Ltd
Gulberg III, Lahore
Order # 88
12/23/2026 1:05 PM
Zinger Burger | 650
Fries Large | 390
Pepsi 500ml | 160
SUBTOTAL | 1200
GST (16%) | 192
POS FEE | 1
TOTAL | 1393
Card | 1393`;

const PHARMACY = `
Servaid Pharmacy (Pvt) Ltd.
Model Town, Lahore
Bill No 55821 | 24-Dec-2026 18:20
Panadol Tab 500mg | 10 | 3.50 | 35.00
Augmentin 625mg | 6 | 62.00 | 372.00
Total Qty | 16.00
Gross Amount | 407.00
Disc | 7.00
Net Amount | 400.00
Expiry goods will not be returned after 21 Jan 2027`;

describe('receipts as shops print them', () => {
  test('a super market: grand total, not the sub total, the items or the cash given', () => {
    expect(read(STORE)).toEqual({ amount: 1800, date: '2026-12-24', time: [19, 42], shop: 'Imtiaz Super Market' });
  });
  test('a restaurant: what is payable after tax and service', () => {
    expect(read(CAFE)).toEqual({ amount: 7647, date: '2026-12-18', time: [21, 35], shop: 'Kolachi' });
  });
  test('a petrol pump: the amount, not the rate or the litres', () => {
    expect(read(PUMP)).toEqual({ amount: 5000, date: '2026-12-20', time: [9, 14], shop: 'PSO' });
  });
  test('a date with the month first is seen from a day above 12', () => {
    expect(read(KFC)).toEqual({ amount: 1393, date: '2026-12-23', time: [13, 5], shop: 'KFC Pakistan' });
  });
  test('a pharmacy: net amount, and a later date in the small print is not the date', () => {
    expect(read(PHARMACY)).toEqual({ amount: 400, date: '2026-12-24', time: [18, 20], shop: 'Servaid Pharmacy' });
  });
});

describe('photos as people take them', () => {
  test.each([-90, -25, -8, 3, 12, 30, 90, 180])('turned by %s degrees', (turn) => {
    expect(read(STORE, { turn })).toEqual({ amount: 1800, date: '2026-12-24', time: [19, 42], shop: 'Imtiaz Super Market' });
    expect(read(CAFE, { turn }).amount).toBe(7647);
  });

  // Paper from a roll curls: "TOTAL" and its price are then as far apart in height as two rows.
  test.each([-24, -14, -8, 8, 14, 24])('paper that curls by %s', (bend) => {
    for (const turn of [-12, 0, 5]) {
      expect(read(STORE, { bend, turn }).amount).toBe(1800);
      expect(read(CAFE, { bend, turn }).amount).toBe(7647);
      expect(read(KFC, { bend, turn }).amount).toBe(1393);
      expect(read(PUMP, { bend, turn }).amount).toBe(5000);
    }
  });

  test('the total under its word, not beside it', () => {
    expect(read(`#Tehzeeb Bakers\nBlue Area\nChocolate Cake 2 LBS\n2,450.00\nTOTAL\n2,450.00`)).toMatchObject({ amount: 2450, shop: 'Tehzeeb Bakers' });
  });

  test('letters the reader takes for others', () => {
    expect(read(`#SAVE MART\nT0TAL | 1,28O.OO`).amount).toBe(1280);
    expect(read(`#SAVE MART\nTOTA1 | 1, 280.00`).amount).toBe(1280);
    expect(read(`#SAVE MART\nT O T A L | 1.280.00`).amount).toBe(1280);
    expect(read(`#SAVE MART\nTotal: | Rs.l,280/-`).amount).toBe(1280);
    expect(read(`#SAVE MART\nTOTAL | RsI,28O`).amount).toBe(1280);
    expect(read(`#SAVE MART\nTOTAL | 1,280.5`).amount).toBe(1280.5);
    // A zero with a slash, as many tills print it.
    expect(read(`#PSO\nAMOUNT PKR | 5,eeø.eø`).amount).toBe(5000);
    expect(read(`#PSO\nAMOUNT PKR | 5, eøo.ee`).amount).toBe(5000);
    expect(read(`#Cafe\nTotal Due | 3,286.se`).amount).toBe(3286.5);
    expect(read(`#Metro\nDate 19.12.2e26 Time ø9:14\nTOTAL | 6,73ø.øø`)).toMatchObject({ amount: 6730, date: '2026-12-19', time: [9, 14] });
    // Not to be told apart: rather nothing than a wrong amount.
    expect(read(`#PSO\nTOTAL | 5,xe0.00`).amount).toBeUndefined();
    expect(read(`#Pharmacy\nGross Amount | 3,257.00\nDiscount | 162.85\nNet Amount\nThank you`).amount).toBeUndefined();
    expect(read(`#SAVE MART\nGRAND TOTAL: 12 500`).amount).toBeUndefined();
    expect(read(`#SAVE MART\nTOTAL | 1,28X.00`).amount).toBeUndefined();
    expect(read(`#SAVE MART\nTOTAL | 5 | 1800`).amount).toBe(1800);
  });

  test('the head of the table is not a total', () => {
    expect(read(`#Shop\nItem | Qty | Rate | Total\n1. Oil | 2 | 550 | 1,100\nBill Amount | 1,100`).amount).toBe(1100);
  });

  test('cash given less the change settles which total', () => {
    expect(read(`#Shop\nTotal | 950\nTotal | 900\nCash | 1,000\nChange | 100`).amount).toBe(900);
    expect(read(`#Shop\nSoap | 90\nTea | 310\nCash | 500.00\nChange | 100.00`).amount).toBe(400);
  });

  test('a number of a cashier and a rule of the shop are not the cash and the change', () => {
    expect(read(`#Shop\nCashier 2\nSoap | 90\nTea | 310\nCash | 500.00\nChange | 100.00`).amount).toBe(400);
    expect(read(`#Shop\nSoap | 90.00\nCash | 500.00\nExchange within 7 days`).amount).toBe(90);
  });

  test('a discount or a tax under the total, and then the sum', () => {
    expect(read(`#Shop\nTotal | 4,000\nDisc | 400\nNet | 3,600`).amount).toBe(3600);
    expect(read(`#Shop\nTotal | 4,000\nDiscount | 400\nAfter Discount | 3,600`).amount).toBe(3600);
    expect(read(`#Shop\nTotal | 4,000\nDiscount | 400\nCash | 3,600`).amount).toBe(3600);
    expect(read(`#Shop\nTotal | 4,000\nDiscount | 400\nCash | 4,000\nChange | 400`).amount).toBe(3600);
    expect(read(`#Cafe\nTotal | 6,320\nGST 16% | 1,011\nBill | 7,331`).amount).toBe(7331);
    // Told, but already in the total.
    expect(read(`#Shop\nTotal | 2,000\nTotal Discount | 350\nCash | 2,000`).amount).toBe(2000);
    expect(read(`#Shop\nTotal | 7,490.00\nTotal Sales Tax | 1,142.54`).amount).toBe(7490);
    expect(read(`#Shop\nTotal Amount Incl. Tax | 7,490.00\nTotal Amount Excl. Tax | 6,347.46`).amount).toBe(7490);
    // The sum is not there: a sub total is not what was paid.
    expect(read(`#Shop\nSub Total | 560.00\nDiscount | 60.00\nThank you`).amount).toBeUndefined();
  });

  test('more than one total', () => {
    expect(read(`#K-Electric\nPayable Within Due Date | 8,450\nLate Payment Surcharge | 470\nPayable After Due Date | 8,920`).amount).toBe(8450);
    expect(read(`#Cafe\nTotal | 6,320\nTotal per person | 1,580`).amount).toBe(6320);
    expect(read(`#Shop\nTotal PKR | 17,950.00\nTotal USD | 64.50`).amount).toBe(17950);
    expect(read(`#Shop\nTotal | 2,500.00\nPaid | 2,500.00\nBalance Due | 0.00`).amount).toBe(2500);
    expect(read(`#Shop\nTotal | 1,20,500.00`).amount).toBe(120500);
    expect(read(`#Cafe\nTotal Due | 3, 286\nThank you`).amount).toBe(3286);
    expect(readReceipt([{ t: 'Total Due', p: [0, 0, 130, 0, 130, 22, 0, 22] }, { t: '3, 286', p: [500, 0, 584, 0, 584, 22, 500, 22] }, { t: '.50', p: [586, 0, 626, 0, 626, 22, 586, 22] }], NOW).amount).toBe(328650);
  });

  test('a payment on a screen, with no word for total', () => {
    expect(read(`Transaction Successful\nRs. 2,500.00\nSent to\nHamza Sheikh\n24 Dec 2026 04:10 PM\nTID 123456789012`)).toMatchObject({ amount: 2500, date: '2026-12-24', time: [16, 10] });
  });
});

describe('when it cannot be sure, it says nothing', () => {
  test('no text, no price, a page of a book', () => {
    expect(readReceipt([], NOW)).toEqual({ things: [] });
    expect(readReceipt([{ t: 'x', p: [] }], NOW)).toEqual({ things: [] });
    expect(read('Chapter 4\nThe river was quiet that year\nand nobody came').amount).toBeUndefined();
  });
  test('phone, tax and invoice numbers are never the amount', () => {
    expect(read(`#Ali Traders\nPhone 0300 1234567\nNTN 7654321-0\nInvoice No 20261224001`).amount).toBeUndefined();
  });
  test('the dearest thing is not the total, when the total is torn off', () => {
    expect(read(`#Shop\nSoap | 300.00\nTea | 600.00`).amount).toBeUndefined();
    // Its word is not readable, but it is the sum.
    expect(read(`#Shop\nSoap | 300.00\nTea | 600.00\nTctal | 900.00`).amount).toBe(900);
  });
  test('counts are not the amount', () => {
    expect(read(`#Shop\nTotal Items 7\nTotal Qty 12`).amount).toBeUndefined();
  });
  test('an old date, a date to come and an expiry date are left out', () => {
    expect(read(`#Shop\nDate 24/12/2019\nTotal | 500`).date).toBeUndefined();
    expect(read(`#Shop\nDate 24/12/2027\nTotal | 500`).date).toBeUndefined();
    expect(read(`#Shop\nExpiry 20/12/2026\nTotal | 500`).date).toBeUndefined();
  });
});

describe('the date and the shop', () => {
  test.each(['24/12/2026', '24-12-26', '24.12.2026', '2026/12/24', '24/Dec/2026', '24th Dec 2026', 'Dec 24, 2026', 'Date:24/12/2026Time:19:42'])('%s', (d) => {
    expect(read(`#Shop\n${d}\nTotal | 500`).date).toBe('2026-12-24');
  });
  test('a till that prints the month first', () => {
    // 5 December, not a receipt of last May.
    expect(read(`#KFC\n12/05/2026 1:05 PM\nTotal | 500`)).toMatchObject({ date: '2026-12-05', time: [13, 5] });
    expect(read(`#Shop\n05/12/2026\nTotal | 500`).date).toBe('2026-12-05');
    expect(read(`#Shop\n10/11/2026\nTotal | 500`).date).toBe('2026-11-10');
  });
  test.each(['Hotel One', 'Broadway Pizza', 'Paramount Books', 'Centaurus Shopping Mall', 'Al Rehman Mobiles', 'Total Parco'])('%s is a name', (name) => {
    expect(read(`#${name.toUpperCase()}\nMain Boulevard Gulberg\nTel 042 35168888\nTotal | 500`).shop).toBe(name);
  });
});

describe('the category', () => {
  const b = freshBook();
  const cat = (text: string) => b.cats.find((c) => c.id === receiptCat(b, readReceipt(paper(text), NOW)))?.name;
  test('by the shop, else by most of the things', () => {
    expect(cat(STORE)).toBe('Groceries');
    expect(cat(KFC)).toBe('Food');
    expect(cat(PUMP)).toBe('Fuel');
    expect(cat(PHARMACY)).toBe('Health');
    expect(cat(CAFE)).toBe('Food');
    expect(cat(`#AL MADINA\nMilk | 220\nBread | 180\nEggs | 330\nTotal | 730`)).toBe('Groceries');
    expect(cat(`#XYZ\nTotal | 730`)).toBe('Other');
  });
  test('a word inside another word is not that word', () => {
    // "Coffee" has "fee" in it, "Vegetables" has "table", "Hotel" has "tel".
    expect(cat(`#XYZ\nCoffee Latte | 650\nCoffee Mocha | 720\nTotal | 1,370`)).toBe('Food');
    expect(cat(`#XYZ\nVegetables | 650\nTotal | 650`)).toBe('Groceries');
    expect(read(`#Shop\nHotel Bill | 5,000`).amount).toBe(5000);
  });
  test('by your past with that shop', () => {
    const mine = freshBook();
    mine.txns = [1, 2].map((i) => ({ id: `t${i}`, kind: 'expense' as const, amount: 100, date: '2026-12-01', account: 'a', cat: 'e5', note: 'Al Madina', created: i }));
    const r = readReceipt(paper(`#AL MADINA\nMilk | 220\nTotal | 220`), NOW);
    expect(receiptCat(mine, r)).toBe('e5');
  });
});

test('rows are read from top to bottom and from left to right', () => {
  expect(toRows(paper(CAFE, { turn: 9 })).map((r) => r.text).slice(4, 8)).toEqual(['2 x Chicken Karahi  5,600', '4 x Roghni Naan  480', 'Mineral Water  240', 'Total  6,320']);
});
