// The made-up money the walkthrough and How to use show. Never anyone's real data:
// every name, amount and account here is invented for the pictures.
import type { Seen } from '../../book/capture';
import { freshBook, type Book, type Txn } from '../../book/model';

const base = freshBook();

const at = (date: string, h: number, m: number) => new Date(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`).getTime();

export const DEMO_TXNS: Record<string, Txn> = {
  chai: { id: 'd1', kind: 'expense', amount: 6000, date: '2026-12-04', account: 'cash', cat: 'food', note: 'Chai at the dhaba', created: at('2026-12-04', 17, 10) },
  careem: { id: 'd2', kind: 'expense', amount: 45000, date: '2026-12-04', account: 'nayapay', cat: 'transport', note: 'Careem to uni', created: at('2026-12-04', 8, 40) },
  foodpanda: { id: 'd3', kind: 'expense', amount: 128000, date: '2026-12-04', account: 'easypaisa', cat: 'food', note: 'Foodpanda', created: at('2026-12-04', 13, 5), fresh: true },
  salary: { id: 'd4', kind: 'income', amount: 2000000, date: '2026-12-01', account: 'meezan', cat: 'salary', note: 'December salary', created: at('2026-12-01', 10, 0) },
  load: { id: 'd5', kind: 'transfer', amount: 500000, date: '2026-12-03', account: 'meezan', to: 'nayapay', note: '', created: at('2026-12-03', 9, 30) },
  atm: { id: 'd6', kind: 'transfer', amount: 300000, date: '2026-12-03', account: 'meezan', to: 'cash', note: 'ATM cash', created: at('2026-12-03', 19, 0) },
  netflix: { id: 'd7', kind: 'expense', amount: 110000, date: '2026-12-03', account: 'meezan', cat: 'subs', note: 'Netflix', created: at('2026-12-03', 0, 5) },
  dinner: {
    id: 'd8',
    kind: 'expense',
    amount: 200000,
    date: '2026-12-02',
    account: 'nayapay',
    cat: 'food',
    note: 'Dinner',
    created: at('2026-12-02', 21, 15),
    split: { gid: 'g1', eid: 'e1', group: 'Flat Roommates', share: 100000 },
  },
  paidBack: {
    id: 'd9',
    kind: 'income',
    amount: 100000,
    date: '2026-12-03',
    account: 'nayapay',
    note: 'Ali paid back, Flat Roommates',
    created: at('2026-12-03', 11, 20),
    adjust: true,
    pay: { gid: 'g1', eid: 'e2', group: 'Flat Roommates' },
  },
};

/** An alert Potli was not sure about: it waits in the list as To check. */
export const DEMO_CHECK: Seen = {
  id: 'c1',
  at: at('2026-12-04', 15, 30),
  pkg: 'pk.com.telenor.phoenix',
  state: 'check',
  kind: 'expense',
  amount: 250000,
  source: 'easypaisa',
  merchant: 'Ali Raza',
  why: 'unsure',
  date: '2026-12-04',
};

export const DEMO_BOOK: Book = {
  ...base,
  accounts: [
    { id: 'cash', name: 'Cash', group: 'cash', start: 0 },
    { id: 'easypaisa', name: 'Easypaisa', group: 'cash', start: 0 },
    { id: 'nayapay', name: 'NayaPay', group: 'cash', start: 0 },
    { id: 'meezan', name: 'Meezan', group: 'bank', start: 0 },
  ],
  cats: [
    { id: 'food', name: 'Food', kind: 'expense' },
    { id: 'transport', name: 'Transport', kind: 'expense' },
    { id: 'subs', name: 'Subscriptions', kind: 'expense' },
    { id: 'shopping', name: 'Shopping', kind: 'expense' },
    { id: 'groceries', name: 'Groceries', kind: 'expense' },
    { id: 'other', name: 'Other', kind: 'expense' },
    { id: 'salary', name: 'Salary', kind: 'income' },
  ],
  txns: Object.values(DEMO_TXNS),
  captures: [DEMO_CHECK],
};

/** Stats for the month: spending by category, in paisa. */
export const DEMO_STATS = [
  { cat: 'food', amount: 340000 },
  { cat: 'transport', amount: 190000 },
  { cat: 'subs', amount: 110000 },
  { cat: 'shopping', amount: 105000 },
  { cat: 'groceries', amount: 60000 },
  { cat: 'other', amount: 40000 },
];
