// A typed sentence into an entry (src/book/say.ts). Today is Friday, 25 December 2026.
import { readSentence, sentenceReader } from '../src/book/say';
import { RULES } from '../src/book/say/way';
import { freshBook, type Book, type Kind, type Txn } from '../src/book/model';

const NOW = '2026-12-25';
let n = 0;
const past = (note: string, cat: string, kind: Kind = 'expense', times = 1): Txn[] =>
  Array.from({ length: times }, () => ({ id: `t${++n}`, kind, amount: 10000, date: '2026-12-01', account: 'a-cash', cat, note, created: n }));

function book(extra: Partial<Book> = {}): Book {
  const b = freshBook();
  return {
    ...b,
    accounts: [
      { id: 'a-cash', name: 'Cash', group: 'cash', start: 0 },
      { id: 'a-hbl', name: 'HBL', group: 'bank', start: 0 },
      { id: 'a-mez', name: 'Meezan Bank', group: 'bank', start: 0 },
      { id: 'a-naya', name: 'NayaPay', group: 'other', start: 0 },
      { id: 'a-easy', name: 'Easypaisa', group: 'other', start: 0 },
      { id: 'a-umrah', name: 'Umrah fund', group: 'savings', start: 0 },
    ],
    ...extra,
  };
}

/** What it read, in names, so a row of a table reads like the sentence. */
function read(text: string, b = book()) {
  const r = readSentence(text, b, NOW);
  const acc = (id?: string) => b.accounts.find((a) => a.id === id)?.name;
  return {
    kind: r.kind ?? 'expense',
    rs: r.amount === undefined ? undefined : r.amount / 100,
    expr: r.expr,
    cat: b.cats.find((c) => c.id === r.cat)?.name,
    acc: acc(r.account),
    to: acc(r.to),
    note: r.note,
    date: r.date,
    time: r.time?.join(':'),
  };
}
type Want = Partial<ReturnType<typeof read>>;

/** Each row: the sentence and what is read. What a row leaves out is not there; only the category and the sum are not checked then. */
const table = (rows: Array<[string, Want]>, b?: Book) =>
  test.each(rows)('%s', (text, want) => {
    const { cat, expr, ...got } = read(text, b);
    const all = { kind: 'expense', rs: undefined, acc: undefined, to: undefined, note: '', date: undefined, time: undefined, ...want };
    expect({ text, ...got, ...('cat' in want ? { cat } : {}), ...('expr' in want ? { expr } : {}) }).toEqual({ text, ...all });
  });

describe('spending', () => {
  table([
    ['450 biryani', { rs: 450, cat: 'Food', note: 'Biryani' }],
    ['biryani 450', { rs: 450, cat: 'Food', note: 'Biryani' }],
    ['paid 450 for biryani', { rs: 450, cat: 'Food', note: 'Biryani' }],
    ['spent 450 on biryani from nayapay', { rs: 450, cat: 'Food', acc: 'NayaPay', note: 'Biryani' }],
    ['to qasim 450 for shawarma', { rs: 450, cat: 'Food', note: 'Qasim for shawarma' }],
    ['I paid 1200 for petrol yesterday', { rs: 1200, cat: 'Fuel', note: 'Petrol', date: '2026-12-24' }],
    ['careem 350 cash', { rs: 350, cat: 'Transport', acc: 'Cash', note: 'Careem' }],
    ['paid cash 500 for tea', { rs: 500, cat: 'Food', acc: 'Cash', note: 'Tea' }],
    ['electricity bill 12,450 12 dec', { rs: 12450, cat: 'Bills', note: 'Electricity bill', date: '2026-12-12' }],
    ['dinner with friends 3200 at Kolachi', { rs: 3200, cat: 'Food', note: 'Dinner with friends at Kolachi' }],
    ['i bought biryani for 450 rupees from student biryani', { rs: 450, cat: 'Food', note: 'Biryani from student biryani' }],
    ['rent paid 35000 from meezan', { rs: 35000, cat: 'Rent', acc: 'Meezan Bank', note: '' }],
    ['got petrol 2000 pso', { rs: 2000, cat: 'Fuel', note: 'Petrol PSO' }],
    ['the bill was 1200', { rs: 1200, cat: 'Bills', note: '' }],
    ['careem to university 420 from easypaisa at 9:30am', { rs: 420, cat: 'Transport', acc: 'Easypaisa', note: 'Careem to university', time: '9:30' }],
    ['450 food', { rs: 450, cat: 'Food', note: '' }],
    ['hbl card fee 500', { rs: 500, acc: 'HBL', cat: 'Other', note: 'Card fee' }],
    ['200 for charity', { rs: 200, cat: 'Other', note: 'Charity' }],
  ]);
});

describe('categories', () => {
  table([
    ['grocery from imtiaz 8500', { rs: 8500, cat: 'Groceries', note: 'Grocery from imtiaz' }],
    ['sabzi wala 350', { rs: 350, cat: 'Groceries', note: 'Sabzi wala' }],
    ['eggs 1 dozen 360', { rs: 360, cat: 'Groceries', note: 'Eggs 1 dozen' }],
    ['birthday cake 2500', { rs: 2500, cat: 'Food', note: 'Birthday cake' }],
    ['mess bill 9500', { rs: 9500, cat: 'Food', note: 'Mess bill' }],
    ['total bill 3450 at kfc', { rs: 3450, cat: 'Food', note: 'Bill at KFC' }],
    ['traffic challan 2000', { rs: 2000, cat: 'Transport', note: 'Traffic challan' }],
    ['school van 3000', { rs: 3000, cat: 'Transport', note: 'School van' }],
    ['hotel in murree 12000', { rs: 12000, cat: 'Travel', note: 'Hotel in murree' }],
    ['sui gas 2500', { rs: 2500, cat: 'Bills', note: 'Sui gas' }],
    ['netflix 450', { rs: 450, cat: 'Bills', note: 'Netflix' }],
    ['jazz load 200', { rs: 200, cat: 'Mobile', note: 'Jazz load' }],
    ['hostel fee 15000', { rs: 15000, cat: 'Rent', note: 'Hostel fee' }],
    ['mobile cover 350 daraz', { rs: 350, cat: 'Shopping', note: 'Mobile cover daraz' }],
    ['abbu shoes 3500', { rs: 3500, cat: 'Shopping', note: 'Abbu shoes' }],
    ['went to dentist, fee 2500', { rs: 2500, cat: 'Health', note: 'Dentist, fee' }],
    ['doctor fees 2000', { rs: 2000, cat: 'Health', note: 'Doctor fees' }],
    ['medicine for ammi 1200', { rs: 1200, cat: 'Health', note: 'Medicine for ammi' }],
    ['class 9 books 2500', { rs: 2500, cat: 'Education', note: 'Class 9 books' }],
    ['a4 paper 500', { rs: 500, cat: 'Education', note: 'A4 paper' }],
    ['gift for ali 2000', { rs: 2000, cat: 'Gifts', note: 'Gift for ali' }],
    ['gift from daraz 2000', { rs: 2000, cat: 'Gifts', note: 'Gift from daraz' }],
    ['kids pocket money 1000', { rs: 1000, cat: 'Family', note: 'Kids pocket money' }],
    ['haircut 500', { rs: 500, cat: 'Other', note: 'Haircut' }],
    ['paid the electrician 1500', { rs: 1500, cat: 'Other', note: 'Electrician' }],
  ]);
});

describe('how an amount is written', () => {
  table([
    ['lunch 1.5k', { rs: 1500, note: 'Lunch' }],
    ['2 k petrol', { rs: 2000, note: 'Petrol' }],
    ['Rs. 1,250.50 groceries', { rs: 1250.5, cat: 'Groceries' }],
    ['Rs. 450/- lunch', { rs: 450, note: 'Lunch' }],
    ['1250/- shoes', { rs: 1250, note: 'Shoes' }],
    ['PKR 12500 laptop bag', { rs: 12500, note: 'Laptop bag' }],
    ['\u20a8450 lunch', { rs: 450, note: 'Lunch' }],
    ['450rs biryani', { rs: 450, note: 'Biryani' }],
    ['rs450 biryani', { rs: 450, note: 'Biryani' }],
    ['lunch450', { rs: 450, note: 'Lunch' }],
    ['biryani-450', { rs: 450, note: 'Biryani' }],
    ['biryani: 450.', { rs: 450, note: 'Biryani' }],
    ['lunch (450)', { rs: 450, note: 'Lunch' }],
    ['lunch = 450', { rs: 450, note: 'Lunch' }],
    ['lunch almost 450 rupees', { rs: 450, note: 'Lunch' }],
    ['2 lakh for car repair', { rs: 200000, note: 'Car repair' }],
    ['2.5 lac laptop', { rs: 250000, note: 'Laptop' }],
    ['1 lakh 20 thousand laptop', { rs: 120000, note: 'Laptop' }],
    ['Rs 1,20,000 laptop', { rs: 120000, note: 'Laptop' }],
    ['plot 2.5 crore', { rs: 25000000, note: 'Plot' }],
    ['half million for car', { rs: 500000, note: 'Car' }],
    ['five hundred for haircut', { rs: 500, note: 'Haircut' }],
    ['two thousand five hundred groceries', { rs: 2500, cat: 'Groceries' }],
    ['shoes fifteen hundred', { rs: 1500, note: 'Shoes' }],
    ['four fifty biryani', { rs: 450, note: 'Biryani' }],
  ]);
});

describe('the amount among other numbers', () => {
  table([
    // How many, how much of it.
    ['bought 2 shirts for 3500', { rs: 3500, note: '2 shirts' }],
    ['450 for 2 burgers', { rs: 450, note: '2 burgers' }],
    ['one burger 450', { rs: 450, note: 'One burger' }],
    ['1 kg chicken 650', { rs: 650, note: '1 kg chicken' }],
    ['petrol 2000 5 litre', { rs: 2000, note: 'Petrol 5 litre' }],
    ['1/2 plate biryani 250', { rs: 250, note: '1/2 plate biryani' }],
    ['roti 10 rs 250', { rs: 250, note: 'Roti 10' }],
    ['500 rs 2 burgers', { rs: 500, note: '2 burgers' }],
    ['100 pages print 50', { rs: 50, note: '100 pages print' }],
    ['3 months gym fee 12000', { rs: 12000, note: '3 months gym fee' }],
    ['100 mbps internet 3500', { rs: 3500, note: '100 mbps internet' }],
    ['5m cable 500', { rs: 500, note: '5m cable' }],
    // How many people.
    ['lunch for 5 people 4500', { rs: 4500, note: 'Lunch for 5 people' }],
    ['lunch for 5 4500', { rs: 4500, note: 'Lunch for 5' }],
    ['dinner for 6 7200', { rs: 7200, note: 'Dinner for 6' }],
    ['4 persons lunch 3800', { rs: 3800, note: '4 persons lunch' }],
    // A name, a year, a phone number, the number of a bill.
    ['iphone 15 cover 900', { rs: 900, note: 'Iphone 15 cover' }],
    ['7up 120', { rs: 120, note: '7up' }],
    ['room 101 rent 9000', { rs: 9000, note: 'Room 101 rent' }],
    ['semester 5 fee 95000', { rs: 95000, note: 'Semester 5 fee' }],
    ['bus no 12 to saddar 60', { rs: 60, note: 'Bus no 12 to saddar' }],
    ['fee 2026 1500', { rs: 1500, note: 'Fee 2026' }],
    ['petrol 2026', { rs: 2026, note: 'Petrol' }],
    ['petrol 12 dec 2026', { note: 'Petrol', date: '2026-12-12' }],
    ['12 dec 2000 lunch', { rs: 2000, note: 'Lunch', date: '2026-12-12' }],
    ['power bank 10000 mah 3500', { rs: 3500, note: 'Power bank 10000 mah' }],
    ['0300 1234567 load 100', { rs: 100, note: 'Load' }],
    ['load 100 on 03001234567', { rs: 100, note: 'Load' }],
    ['sent 2000 to ali 03451234567 from easypaisa', { rs: 2000, acc: 'Easypaisa', note: 'Ali' }],
    ['bill no 45821 2500', { rs: 2500, cat: 'Bills' }],
    ['bill no. 45821 rs 2500', { rs: 2500, cat: 'Bills' }],
    ['order no 88213 shoes 4200', { rs: 4200, note: 'Shoes' }],
    // No amount is better than a wrong one.
    ['2 shirts', { note: '2 shirts' }],
    ['2 kg sugar', { note: '2 kg sugar' }],
    ['call 03001234567', { note: 'Call' }],
    ['lunch 1 500', { note: 'Lunch' }],
    ['lunch 200-300', { note: 'Lunch' }],
    ['netflix $15', { note: 'Netflix' }],
    ['0 biryani', { note: 'Biryani' }],
    ['biryani', { note: 'Biryani' }],
    ['', {}],
  ]);
});

describe('sums', () => {
  table([
    // Things with a price each.
    ['chai 60, samosa 90', { rs: 150, expr: '60+90', cat: 'Food', note: 'Chai, samosa' }],
    ['chai 60 samosa 90', { rs: 150, expr: '60+90', cat: 'Food', note: 'Chai samosa' }],
    ['chai 60 rs samosa 90 rs', { rs: 150, expr: '60+90', note: 'Chai samosa' }],
    ['chai 60/samosa 90', { rs: 150, expr: '60+90', note: 'Chai, samosa' }],
    ['petrol 2000,chai 60', { rs: 2060, expr: '2000+60', cat: 'Fuel', note: 'Petrol, chai' }],
    ['petrol 1000 and lunch 500', { rs: 1500, expr: '1000+500', cat: 'Fuel', note: 'Petrol and lunch' }],
    ['milk 220 bread 150 eggs 360', { rs: 730, expr: '220+150+360', cat: 'Groceries', note: 'Milk bread eggs' }],
    ['6 naan 180 2 karahi 3200', { rs: 3380, expr: '180+3200', note: '6 naan 2 karahi' }],
    ['1 burger 550 1 shake 350', { rs: 900, note: '1 burger 1 shake' }],
    // So many, and the price of one.
    ['3 shirts 1500 each', { rs: 4500, expr: '3*1500', note: 'Shirts' }],
    ['2 burgers for 450 each', { rs: 900, note: 'Burgers' }],
    ['500 each for 4 people', { rs: 2000, expr: '4*500' }],
    ['5 kg sugar at 150 per kg', { rs: 750, note: 'Sugar' }],
    ['milk 220 per litre 2 litre', { rs: 440, note: 'Milk' }],
    ['12 eggs @ 30', { rs: 360, note: 'Eggs' }],
    ['petrol 1000 @ 268.50', { rs: 1000, note: 'Petrol' }],
    ['2 chai 60 each, 3 samosa 30 each', { rs: 210, expr: '2*60+3*30', note: 'Chai samosa' }],
    // Typed as a sum.
    ['100+250 groceries', { rs: 350, expr: '100+250', cat: 'Groceries' }],
    ['3x150 samosa', { rs: 450, expr: '3*150', note: 'Samosa' }],
    ['dinner 6000/4', { rs: 1500, expr: '6000/4', note: 'Dinner' }],
    ['1000-360 milk', { rs: 640, expr: '1000-360', note: 'Milk' }],
  ]);
});

describe('what each price is for', () => {
  table([
    // A tip and a delivery fee are paid too.
    ['lunch 1800 tip 200', { rs: 2000, expr: '1800+200', note: 'Lunch' }],
    ['pizza 1500 delivery 100', { rs: 1600, note: 'Pizza' }],
    ['pizza 1500 plus 100 delivery', { rs: 1600, note: 'Pizza' }],
    ['burger 650 fries 250 delivery 100', { rs: 1000, note: 'Burger fries' }],
    ['lunch 950 including 50 tip', { rs: 950, note: 'Lunch' }],
    ['shoes 4500 free delivery', { rs: 4500, note: 'Shoes free delivery' }],
    // My share, and shared with others.
    ['dinner 3000 my share 1000', { rs: 1000, note: 'Dinner' }],
    ['my share of dinner 1500', { rs: 1500, note: 'Dinner' }],
    ['dinner 4800 split in 4', { rs: 1200, expr: '4800/4', note: 'Dinner' }],
    ['bill was 4200 split 3 ways', { rs: 1400, cat: 'Bills' }],
    ['pizza 3000 split with 2 friends', { rs: 1000, note: 'Pizza' }],
    ['split the 4800 bill with hamza and ali', { rs: 1600, cat: 'Bills', note: 'Bill with hamza and ali' }],
    ['dinner 6000 friends paid 4500', { rs: 1500, note: 'Dinner friends' }],
    // A part now, the rest later.
    ['sofa 5000 paid 2000 remaining 3000', { rs: 2000, note: 'Sofa' }],
    ['paid 2000 of 5000 for sofa', { rs: 2000, note: 'Sofa' }],
    ['advance 5000 for wedding hall total 50000', { rs: 5000, note: 'Advance for wedding hall' }],
    ['fee 45000 first installment 15000', { rs: 15000, note: 'Fee first installment' }],
    // What came back, what was taken off.
    ['gave 5000 got 1200 back for grocery', { rs: 3800, expr: '5000-1200', note: 'Grocery' }],
    ['paid 1000 got 200 back', { rs: 800 }],
    ['gave 5000 bill was 3450', { rs: 3450, cat: 'Bills' }],
    ['shirt 2500 discount 500', { rs: 2000, note: 'Shirt' }],
    ['pizza 1800 - 300 discount', { rs: 1500, note: 'Pizza' }],
    ['shoes 5000 with 20% off', { rs: 4000, note: 'Shoes' }],
    ['shoes 4000 after 20% discount', { rs: 4000, note: 'Shoes' }],
    ['shoes 4000 after discount', { rs: 4000, note: 'Shoes' }],
    ['got 500 off on shoes paid 4500', { rs: 4500, note: 'Shoes' }],
    ['shoes were 6000 got them for 4500', { rs: 4500, note: 'Shoes' }],
    ['shoes 4800 were 8000', { rs: 4800, note: 'Shoes' }],
    // A total, and one price paid in two ways.
    ['milk 220 bread 150 eggs 360 total 730', { rs: 730, note: 'Milk bread eggs' }],
    ['shirt 2000 jeans 3500 total bill 5500', { rs: 5500, note: 'Shirt jeans' }],
    ['lunch 1200 paid 1000 cash 200 easypaisa', { rs: 1200, acc: 'Cash', note: 'Lunch' }],
    ['paid 500 cash and 700 from nayapay for petrol', { rs: 1200, acc: 'NayaPay', note: 'Petrol' }],
    ['dinner 4000 half cash half card', { rs: 4000, acc: 'Cash', note: 'Dinner' }],
  ]);
});

describe('days', () => {
  table([
    ['450 biryani today', { rs: 450, note: 'Biryani', date: '2026-12-25' }],
    ['yesterday lunch 450', { rs: 450, note: 'Lunch', date: '2026-12-24' }],
    ['450 biryani last night', { rs: 450, note: 'Biryani', date: '2026-12-24' }],
    ['yesterday at night careem 600', { rs: 600, note: 'Careem', date: '2026-12-24' }],
    ['lunch 450 day before yesterday', { rs: 450, note: 'Lunch', date: '2026-12-23' }],
    ['taxi 300 3 days ago', { rs: 300, note: 'Taxi', date: '2026-12-22' }],
    ['taxi 300 monday', { rs: 300, note: 'Taxi', date: '2026-12-21' }],
    ['lunch 1.5k on friday', { rs: 1500, note: 'Lunch', date: '2026-12-25' }],
    ['taxi 300 last friday', { rs: 300, note: 'Taxi', date: '2026-12-18' }],
    ['taxi 300 on 24/12', { rs: 300, note: 'Taxi', date: '2026-12-24' }],
    ['taxi 300 24/12/2026', { rs: 300, note: 'Taxi', date: '2026-12-24' }],
    ['taxi 300 dec 20th', { rs: 300, note: 'Taxi', date: '2026-12-20' }],
    ['taxi 300 on the 5th', { rs: 300, note: 'Taxi', date: '2026-12-05' }],
    ['taxi 300 on the 28th', { rs: 300, note: 'Taxi', date: '2026-11-28' }],
    // Without a year it is the last one that was, unless the words say that it comes.
    ['lunch 450 28 dec', { rs: 450, note: 'Lunch', date: '2025-12-28' }],
    ['fee 20 jan 5000', { rs: 5000, note: 'Fee', date: '2026-01-20' }],
    ['hotel booking 28 dec 15000', { rs: 15000, note: 'Hotel booking', date: '2026-12-28' }],
    ['electricity bill 14500 last date 28 dec', { rs: 14500, note: 'Electricity bill', date: '2026-12-28' }],
    ['ticket for 5 jan 4500', { rs: 4500, note: 'Ticket for 5 jan' }],
    // No day at all.
    ['31 nov 500 lunch', { rs: 500, note: '31 nov lunch' }],
    ['24/7 mart 500', { rs: 500, note: '24/7 mart' }],
    ['sunday bazaar 1500', { rs: 1500, note: 'Sunday bazaar' }],
    ['black friday 5000 shoes', { rs: 5000, note: 'Black friday shoes' }],
  ]);
});

describe('times', () => {
  table([
    ['dinner 2000 at 9pm', { rs: 2000, note: 'Dinner', time: '21:0' }],
    ['petrol 2000 at 14:45', { rs: 2000, note: 'Petrol', time: '14:45' }],
    ['chai 60 01:30', { rs: 60, note: 'Chai', time: '1:30' }],
    ['careem 350 at 8 in the morning', { rs: 350, note: 'Careem', time: '8:0' }],
    // No am or pm.
    ['lunch 500 at 1:30', { rs: 500, note: 'Lunch', time: '13:30' }],
    ['dinner 2000 at 8:30', { rs: 2000, note: 'Dinner', time: '20:30' }],
    ['office lunch 500 at 1:30', { rs: 500, note: 'Office lunch', time: '13:30' }],
    ['breakfast 300 at 8:30', { rs: 300, note: 'Breakfast', time: '8:30' }],
    ['this morning at 5:30 petrol 500', { rs: 500, note: 'Petrol', date: '2026-12-25', time: '5:30' }],
    // A small number is a time when another one is the price.
    ['lunch at 2 450', { rs: 450, note: 'Lunch', time: '14:0' }],
    ['dinner 2500 at 9 yesterday', { rs: 2500, note: 'Dinner', date: '2026-12-24', time: '21:0' }],
    ['dinner 6000 divided by 4', { rs: 1500, note: 'Dinner' }],
  ]);
});

describe('to people', () => {
  table([
    ['gave ali 500', { rs: 500, cat: 'Other', note: 'Ali' }],
    ['gave 500 to driver', { rs: 500, note: 'Driver' }],
    ['paid 500 to ali for lunch', { rs: 500, cat: 'Food', note: 'Ali for lunch' }],
    ['sent ammi 10k via easypaisa', { rs: 10000, cat: 'Family', acc: 'Easypaisa', note: 'Ammi' }],
    ['transferred 5000 to ali from meezan', { rs: 5000, acc: 'Meezan Bank', note: 'Ali' }],
    ['lent 3000 to hamza', { rs: 3000, note: 'Lent to hamza' }],
    ['returned 2000 to usman', { rs: 2000, note: 'Returned to usman' }],
    ['paid back ali 500', { rs: 500, note: 'Ali' }],
    ['maid salary 8000', { rs: 8000, note: 'Maid salary' }],
    ['maid 7000 salary cash', { rs: 7000, acc: 'Cash', note: 'Maid salary' }],
    ['gave salary to maid 8000', { rs: 8000, note: 'Salary to maid' }],
    ['kids eidi 3000', { rs: 3000, cat: 'Gifts', note: 'Kids eidi' }],
  ]);
});

describe('money in', () => {
  table([
    ['got 50k salary in HBL', { kind: 'income', rs: 50000, cat: 'Salary', acc: 'HBL' }],
    ['salary 120000', { kind: 'income', rs: 120000, cat: 'Salary' }],
    ['received salary 120,000 in meezan on 1 dec', { kind: 'income', rs: 120000, cat: 'Salary', acc: 'Meezan Bank', date: '2026-12-01' }],
    ['got paid 90k', { kind: 'income', rs: 90000 }],
    ['freelance 45000 meezan', { kind: 'income', rs: 45000, cat: 'Freelance', acc: 'Meezan Bank' }],
    ['payment 5000 from client', { kind: 'income', rs: 5000, cat: 'Freelance', note: 'Payment from client' }],
    ['received 2,000 from Ali', { kind: 'income', rs: 2000, cat: 'Other', note: 'Ali' }],
    ['5000 from abbu', { kind: 'income', rs: 5000, cat: 'Allowance', note: 'Abbu' }],
    ['3000 from the maid', { kind: 'income', rs: 3000, note: 'Maid' }],
    ['ali gave me 500', { kind: 'income', rs: 500, note: 'Ali' }],
    ['ali paid me 500 for lunch in nayapay', { kind: 'income', rs: 500, acc: 'NayaPay', note: 'Ali for lunch' }],
    ['hamza paid back 3000', { kind: 'income', rs: 3000, note: 'Hamza' }],
    ['collected 500 each from 5 friends', { kind: 'income', rs: 2500, expr: '5*500', note: 'Friends' }],
    ['got 1500 back from hamza', { kind: 'income', rs: 1500, note: 'Hamza' }],
    ['ali returned 500 from the 2000 he owed', { kind: 'income', rs: 500, note: 'Ali returned' }],
    ['borrowed 2000 from usman', { kind: 'income', rs: 2000, note: 'Borrowed from usman' }],
    ['loan from landlord 15000', { kind: 'income', rs: 15000, note: 'Loan from landlord' }],
    ['refund 700 from daraz', { kind: 'income', rs: 700, cat: 'Refund', note: 'Refund from daraz' }],
    ['gift from ali 2000', { kind: 'income', rs: 2000, cat: 'Gift', note: 'Gift from ali' }],
    ['sold old phone 15000 cash', { kind: 'income', rs: 15000, acc: 'Cash', note: 'Sold old phone' }],
    ['today sale 18500', { kind: 'income', rs: 18500, note: 'Sale', date: '2026-12-25' }],
  ]);
});

describe('it only looks like money in', () => {
  table([
    ['got a haircut for 500', { rs: 500, note: 'Haircut' }],
    ['got 2500 groceries', { rs: 2500, cat: 'Groceries' }],
    ['450 from imtiaz', { rs: 450, cat: 'Groceries', note: 'Imtiaz' }],
    ['cake from baba 1200', { rs: 1200, cat: 'Food', note: 'Cake from baba' }],
    ['received parcel 2500', { rs: 2500, note: 'Parcel' }],
    ['client lunch 2500', { rs: 2500, cat: 'Food', note: 'Client lunch' }],
    ['doctor gave me medicine 800', { rs: 800, cat: 'Health', note: 'Doctor gave me medicine' }],
    ['bill came 4500', { rs: 4500, cat: 'Bills' }],
    ['income tax 5000', { rs: 5000, note: 'Income tax' }],
    ['11.11 sale shoes 4500', { rs: 4500, cat: 'Shopping', note: '11.11 sale shoes' }],
    ['bank charges 500', { rs: 500, note: 'Bank charges' }],
    ['atm fee 35', { rs: 35, cat: 'Other', note: 'ATM fee' }],
  ]);
});

describe('between your accounts', () => {
  table([
    ['moved 5000 from HBL to cash', { kind: 'transfer', rs: 5000, acc: 'HBL', to: 'Cash' }],
    ['transfer 5000 hbl to nayapay', { kind: 'transfer', rs: 5000, acc: 'HBL', to: 'NayaPay' }],
    ['5000 to nayapay from hbl', { kind: 'transfer', rs: 5000, acc: 'HBL', to: 'NayaPay' }],
    ['received 5000 in nayapay from hbl', { kind: 'transfer', rs: 5000, acc: 'HBL', to: 'NayaPay' }],
    ['easypaisa to hbl 3000 yesterday', { kind: 'transfer', rs: 3000, acc: 'Easypaisa', to: 'HBL', date: '2026-12-24' }],
    ['withdrew 10000 from Meezan', { kind: 'transfer', rs: 10000, acc: 'Meezan Bank', to: 'Cash' }],
    ['atm 5000 hbl', { kind: 'transfer', rs: 5000, acc: 'HBL', to: 'Cash' }],
    ['atm slip 4521 withdrew 5000 hbl', { kind: 'transfer', rs: 5000, acc: 'HBL', to: 'Cash' }],
    ['10,000 cash from hbl', { kind: 'transfer', rs: 10000, acc: 'HBL', to: 'Cash' }],
    ['took out 5000 from atm for rent', { kind: 'transfer', rs: 5000, to: 'Cash', note: 'Rent' }],
    ['deposited 20000 in hbl', { kind: 'transfer', rs: 20000, acc: 'Cash', to: 'HBL' }],
    ['topped up easypaisa 1000 from hbl', { kind: 'transfer', rs: 1000, acc: 'HBL', to: 'Easypaisa' }],
    ['put 10k in umrah fund', { kind: 'transfer', rs: 10000, to: 'Umrah fund' }],
    ['umrah savings 20000 this month', { kind: 'transfer', rs: 20000, to: 'Umrah fund' }],
    // One of the two is not said.
    ['sent 5000 to hbl', { kind: 'transfer', rs: 5000, to: 'HBL' }],
    ['moved 5000 from hbl', { kind: 'transfer', rs: 5000, acc: 'HBL' }],
    ['cash withdrawal 5000', { kind: 'transfer', rs: 5000, to: 'Cash' }],
    // To a person it is spending, from the account it names.
    ['transferred 5000 to ali from hbl', { rs: 5000, acc: 'HBL', note: 'Ali' }],
  ]);
});

describe('typing mistakes', () => {
  table([
    ['petrol500 frm hbl', { rs: 500, cat: 'Fuel', acc: 'HBL', note: 'Petrol' }],
    ['payed 450 for a breakfst yestarday', { rs: 450, cat: 'Food', note: 'Breakfst', date: '2026-12-24' }],
    ['recieved 5000 frm ali', { kind: 'income', rs: 5000, note: 'Ali' }],
    ['electricty bil 12000 meezn', { rs: 12000, cat: 'Bills', acc: 'Meezan Bank', note: 'Electricty bil' }],
    ['withdrawed 5000 form hbl', { kind: 'transfer', rs: 5000, acc: 'HBL', to: 'Cash' }],
    ['LUNCH 500 CASH', { rs: 500, cat: 'Food', acc: 'Cash', note: 'LUNCH' }],
  ]);
});

// Which way the money went: every rule of way.ts has the sentence it was made for.
test.each(RULES.map((r) => [r.like, r.way === 'in' ? 'income' : 'expense']))('%s: %s', (like, kind) => {
  expect(read(like).kind).toBe(kind);
});

describe('your own book', () => {
  const mine = book({
    txns: [...past('Chai', 'e5', 'expense', 3), ...past('KFC', 'e0'), ...past('Committee', 'e13'), ...past('Lunch at office', 'e9')],
  });
  table(
    [
      ['120 chai', { rs: 120, cat: 'Shopping', note: 'Chai' }],
      ['120 chai with ahmed', { rs: 120, cat: 'Shopping', note: 'Chai with ahmed' }],
      ['kfc 900', { rs: 900, cat: 'Food', note: 'KFC' }],
      ['lunch at office 300', { rs: 300, cat: 'Family', note: 'Lunch at office' }],
    ],
    mine,
  );

  test('a category of your own is used by its name', () => {
    const b = book();
    b.cats.push({ id: 'x1', name: 'Zakat', kind: 'expense' }, { id: 'x2', name: 'Pets', kind: 'expense' });
    expect(read('zakat 5000', b)).toMatchObject({ cat: 'Zakat', note: '', rs: 5000 });
    expect(read('pet food 800', b)).toMatchObject({ cat: 'Pets', note: 'Pet food' });
  });

  test("another app's category names work too", () => {
    const b = book();
    b.cats = ['Food', 'Social Life', 'Transport', 'Household', 'Apparel', 'Beauty', 'Health', 'Education', 'Gift', 'Other'].map((name, i) => ({ id: `m${i}`, name, kind: 'expense' as const }));
    expect(read('haircut 500', b).cat).toBe('Beauty');
    expect(read('petrol 2000', b).cat).toBe('Transport');
    expect(read('shoes 4000', b).cat).toBe('Apparel');
    expect(read('milk 220', b).cat).toBe('Household');
  });

  test('a hidden account and a hidden category are never used', () => {
    const b = book();
    b.accounts = b.accounts.map((a) => (a.id === 'a-hbl' ? { ...a, hidden: true } : a));
    b.cats = b.cats.map((c) => (c.name === 'Food' ? { ...c, hidden: true } : c));
    const r = read('450 biryani from hbl', b);
    expect(r.acc).toBeUndefined();
    expect(r.cat).not.toBe('Food');
    expect(r.note).toBe('Biryani from HBL');
  });

  test('nothing in the book is changed, and one reader reads many sentences', () => {
    const b = book();
    const before = JSON.stringify(b);
    const say = sentenceReader(b, NOW);
    expect(say('450 biryani').amount).toBe(45000);
    expect(say('petrol 2000').amount).toBe(200000);
    expect(JSON.stringify(b)).toBe(before);
  });
});

// The words that light up in the writing bar: [ ] around each, ? after one that may still become another word.
describe('what was understood, at its place in the text', () => {
  const lit = (text: string, b = book()) => {
    let out = '';
    let at = 0;
    for (const m of readSentence(text, b, NOW).marks) {
      out += `${text.slice(at, m.at)}[${text.slice(m.at, m.end)}]${m.open ? '?' : ''}`;
      at = m.end;
    }
    return out + text.slice(at);
  };

  test.each([
    'to [qasim] [450] for [shawarma]',
    '[450] for [biryani] from [cash]',
    '  To   [Qasim]  [450]   for [shawarma]',
    '[received] [50000] [salary]',
    '[moved] [5000] from [hbl] to [cash]',
    '[chai] [60], [samosa] [90]',
    '[1200] [petrol] [yesterday] from [cash]',
    '[electricity bill] [12,450] [12 dec]',
    'spent [500]',
    '',
  ])('%s', (want) => {
    expect(lit(want.replace(/[[\]?]/g, ''))).toBe(want);
  });

  test('the last word waits, until it is known or another one follows', () => {
    expect(lit('to qa')).toBe('to [qa]?');
    expect(lit('to qa ')).toBe('to [qa] ');
    expect(lit('450 for shawar')).toBe('[450] for [shawar]?');
    expect(lit('450 for shawarma')).toBe('[450] for [shawarma]');
  });

  test('each has its own kind of mark, in order, and none lies over another', () => {
    const { marks } = readSentence('moved 5000 from hbl to cash yesterday at 9:30 pm for rent', book(), NOW);
    expect(marks.map((m) => m.what)).toEqual(['move', 'amount', 'account', 'account', 'date', 'time', 'word']);
    marks.forEach((m, i) => expect(m.at).toBeGreaterThanOrEqual(i ? marks[i - 1].end : 0));
  });

  test('letters of other languages and emoji keep their places', () => {
    expect(lit('\u0628\u0631\u06cc\u0627\u0646\u06cc 450')).toBe('[\u0628\u0631\u06cc\u0627\u0646\u06cc] [450]');
    expect(lit('\ud83c\udf55 450 from hbl')).toBe('[\ud83c\udf55] [450] from [hbl]');
  });
});

/** Good for any text: the amount is nothing or whole paisa, the lights are in the text, one after the other. */
function fine(text: string, r: ReturnType<typeof readSentence>) {
  let end = 0;
  const marks = r.marks.every((m) => {
    const ok = m.at >= end && m.end > m.at && m.end <= text.length;
    end = m.end;
    return ok;
  });
  return marks && (r.amount === undefined || (Number.isInteger(r.amount) && r.amount > 0));
}

/** A book as people have it after some months: names of two and more words, in the categories, the accounts and the notes. */
function longNames(): Book {
  const b = book({ txns: [...past('Pizza with the boys', 'x2'), ...past('Uni', 'x9', 'expense', 2), ...past('Dentist fee', 'x3')] });
  const spend = ['Eating out', 'Pet food', 'Pizza and chai', 'Paid parking fee', 'Social Life', 'Dinner 2 friends', 'Car - petrol', 'Ammi ki dawai', '\ud83c\udf55 Night', 'Uni', 'Cash back card'];
  b.cats.push(...spend.map((name, i) => ({ id: `x${i}`, name, kind: 'expense' as const })), ...['Money back', 'Got from ali', 'Side work'].map((name, i) => ({ id: `y${i}`, name, kind: 'income' as const })));
  b.accounts.push({ id: 'a-long', name: 'Meezan Savings Plus Account', group: 'savings', start: 0 }, { id: 'a-sc', name: 'Standard Chartered', group: 'bank', start: 0 });
  return b;
}
const BOOKS: Array<[string, () => Book]> = [
  ['a new book', book],
  ['a book with long names', longNames],
];

test('a category of two words, when only its first word is typed so far', () => {
  for (const c of longNames().cats) {
    const say = sentenceReader(longNames(), NOW);
    for (const s of [`450 ${c.name}`, `paid 450 for ${c.name}`, `got 450 ${c.name}`, `${c.name} 450`]) {
      for (let i = 0; i <= s.length; i++) expect({ text: s.slice(0, i), fine: fine(s.slice(0, i), say(s.slice(0, i))) }).toEqual({ text: s.slice(0, i), fine: true });
    }
  }
  expect(read('450 eating', longNames())).toMatchObject({ rs: 450 });
  expect(read('450 eating out', longNames())).toMatchObject({ rs: 450, cat: 'Eating out', note: '' });
});

test.each(BOOKS)('every start of a sentence is read without a fault, as it is typed: %s', (_, b) => {
  const say = sentenceReader(b(), NOW);
  for (const s of [
    'paid 1,250.50 for 2 pizzas from NayaPay yesterday at 9:30 pm',
    'moved 1 lakh 20 thousand from HBL to Umrah fund on 12/12/2026',
    'dinner 6000 friends paid 4500 after 20% discount, split 3 ways',
    '(450) [biryani] * + ? $ ^ | \\',
    '\u20a8450 \u0686\u0627\u0626\u06d2 \u2615 \u0130stanbul',
  ]) {
    for (let i = 0; i <= s.length; i++) expect({ text: s.slice(0, i), fine: fine(s.slice(0, i), say(s.slice(0, i))) }).toEqual({ text: s.slice(0, i), fine: true });
  }
});

test.each(BOOKS)('words, numbers and signs in any order are read without a fault: %s', (_, b) => {
  const say = sentenceReader(b(), NOW);
  const some = 'eating,pet,pizza,dinner,social,uni,money,side,car,standard,meezan savings,paid,gave,got back,ali,ammi,the shop,chai,2 kg sugar,shoes,salary,sale,total,my share,split in,each,per kg,discount,tip,advance,remaining,of,for,from,to,at,hbl,cash,umrah fund,yesterday,12 dec,5,60,450,1 500,1,250,2.5k,rs,20%,3x150,200-300,0300 1234567,6000/4,-,/,(,and,.'.split(',');
  // The same "random" words on every run.
  let seed = 7;
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let k = 0; k < 600; k++) {
    const text = Array.from({ length: 1 + Math.floor(next() * 9) }, () => some[Math.floor(next() * some.length)]).join(next() < 0.9 ? ' ' : '');
    expect({ text, fine: fine(text, say(text)) }).toEqual({ text, fine: true });
  }
});

test('a letter takes no time, with years of entries', () => {
  const b = book({ txns: Array.from({ length: 6000 }, (_, i) => past(`Note ${i % 700}`, 'e0')[0]) });
  const say = sentenceReader(b, NOW);
  say('450 biryani from nayapay yesterday');
  const t = Date.now();
  for (let i = 0; i < 100; i++) say(`45${i} biryani from nayapay yesterday`);
  expect((Date.now() - t) / 100).toBeLessThan(5);
});
