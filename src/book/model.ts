// Your own money: accounts, categories and entries. Kept on the phone only
// (src/book/store.ts), never in Firebase. Amounts are integer paisa.
import type { Seen } from './capture';

export type Kind = 'expense' | 'income' | 'transfer';
export type CatKind = 'expense' | 'income';
export type AccountGroup = 'cash' | 'bank' | 'card' | 'savings' | 'other';

export const ACCOUNT_GROUPS: Array<{ key: AccountGroup; name: string }> = [
  { key: 'cash', name: 'Cash and wallets' },
  { key: 'bank', name: 'Bank' },
  { key: 'card', name: 'Cards' },
  { key: 'savings', name: 'Savings' },
  { key: 'other', name: 'Other' },
];

export interface Account {
  id: string;
  name: string;
  group: AccountGroup;
  /** Balance when the account was added. Entries move it from there. */
  start: number;
  hidden?: boolean;
  /** Cards: day of the month the bill is due. */
  due?: number;
}

export interface Category {
  id: string;
  name: string;
  kind: CatKind;
  hidden?: boolean;
}

/** Where an entry happened: the phone's location then, and a short name for it. */
export interface Place {
  lat: number;
  lng: number;
  /** "Main Market, Lahore". Missing until the phone has looked it up. */
  name?: string;
}

/** An expense you paid and split with a group: the account pays `amount`, your spending is `share`. */
export interface SplitLink {
  gid: string;
  eid: string;
  group: string;
  share: number;
}

export interface Txn {
  id: string;
  kind: Kind;
  /** Always > 0. For a split, the whole bill. */
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  /** From-account for expense and transfer, to-account for income. */
  account: string;
  /** Transfer only: the receiving account. */
  to?: string;
  cat?: string;
  /** The one line that shows in the lists. */
  note: string;
  /** Longer words about it, shown only when the entry is opened. */
  desc?: string;
  /** A photo (a receipt): its file in the app's own storage. */
  photo?: string;
  /** ms, for the order within a day. */
  created: number;
  split?: SplitLink;
  /** Recorded from a group payment (Pay screen): that payment. */
  pay?: { gid: string; eid: string; group: string };
  /** Made by a repeating rule. */
  repeat?: string;
  /** "Adjust balance": moves the account, not counted as spending or income. */
  adjust?: boolean;
  /**
   * Expense only: paid with money kept from earlier months. It is still spending,
   * but it does not pull this month's net or budget below zero.
   */
  savings?: boolean;
  /** Recorded from a bank or wallet notification: that notification (Seen id). */
  auto?: string;
  /** Recorded from a notification and not opened yet: shows a dot. */
  fresh?: boolean;
  /** Where it was spent or received (Save where I spend). */
  place?: Place;
}

/** What an entry needs, without date and id: used by repeating and saved entries. */
export interface Draft {
  kind: Kind;
  amount: number;
  account: string;
  to?: string;
  cat?: string;
  note: string;
}

export type Every = 'day' | 'week' | 'month' | 'year';
export const EVERY: Array<{ key: Every; name: string }> = [
  { key: 'day', name: 'Every day' },
  { key: 'week', name: 'Every week' },
  { key: 'month', name: 'Every month' },
  { key: 'year', name: 'Every year' },
];

export interface Repeat {
  id: string;
  every: Every;
  /** Date of the first entry; later dates count from it, so the 31st stays the month's end. */
  anchor: string;
  /** Entries made so far, including the first. */
  done: number;
  t: Draft;
}

export interface Saved {
  id: string;
  t: Draft;
}

export interface Settings {
  /** 1-28: the day your month starts, for salary on the 25th and so on. */
  monthStart: number;
  quickAdd: boolean;
  lock: boolean;
  hide: boolean;
  reminder: boolean;
  remindAt: [number, number];
  /** Asked for the notification permission once (Android 13+). */
  askedNotify?: boolean;
  /** Each month starts with what was left at the end of the month before. */
  carry?: boolean;
  /** The group opened last, so the notification's Groups icon can go straight back to it. */
  lastGroup?: string;
  /** The notification's Groups icon opens the list of groups instead of a group. */
  groupsList?: boolean;
  /** Record entries from bank and wallet notifications. */
  capture?: boolean;
  /** Recorded alerts wait in the list for a tap instead of being added by themselves. */
  captureManual?: boolean;
  /** Cash from an ATM is a transfer to Cash, and another bank's fee is bank charges. Off: it is spending. */
  atmToCash?: boolean;
  /** Save where I spend: the phone's location goes with each new entry. */
  place?: boolean;
  /** Learned: which account a bank's or wallet's notifications go to (source id -> account id). */
  captureAccounts?: Record<string, string>;
  /** Learned: the category you gave a shop (merchant key -> category id). */
  merchantCats?: Record<string, string>;
  /**
   * Learned: a name on alerts that is you ("sent to <your name>" from one wallet to
   * another of yours) and the account of yours it reaches (merchant key -> account id).
   * Kept on the phone with the rest of the book, so an update keeps it.
   */
  selfNames?: Record<string, string>;
  /**
   * Learned: a bank's SMS sender Potli did not know (a short code such as 1234),
   * from the bank's own app alert for the same payment (sender -> source id).
   */
  smsSenders?: Record<string, string>;
  /** The first-run walkthrough was seen (or skipped). */
  guided?: boolean;
  /** The version whose What's new was last shown. */
  newsSeen?: string;
  /** Last used, so the next entry starts there. */
  last: {
    expense?: { account: string; cat?: string };
    income?: { account: string; cat?: string };
    transfer?: { account: string; to?: string };
  };
}

export interface Budget {
  /** Whole month, optional. */
  total?: number;
  cats: Record<string, number>;
}

export interface Book {
  v: 1;
  accounts: Account[];
  cats: Category[];
  txns: Txn[];
  budget: Budget;
  repeats: Repeat[];
  saved: Saved[];
  settings: Settings;
  /** Bank and wallet notifications already read (src/book/capture.ts). */
  captures?: Seen[];
}

export const EXPENSE_CATS = [
  'Food',
  'Groceries',
  'Transport',
  'Bills',
  'Rent',
  'Shopping',
  'Health',
  'Mobile',
  'Education',
  'Family',
  'Gifts',
  'Fuel',
  'Travel',
  'Other',
];
export const INCOME_CATS = ['Salary', 'Freelance', 'Allowance', 'Gift', 'Refund', 'Other'];

export function freshBook(): Book {
  return {
    v: 1,
    accounts: [
      { id: 'a-cash', name: 'Cash', group: 'cash', start: 0 },
      { id: 'a-bank', name: 'Bank', group: 'bank', start: 0 },
    ],
    cats: [
      ...EXPENSE_CATS.map((name, i) => ({ id: `e${i}`, name, kind: 'expense' as const })),
      ...INCOME_CATS.map((name, i) => ({ id: `i${i}`, name, kind: 'income' as const })),
    ],
    txns: [],
    budget: { cats: {} },
    repeats: [],
    saved: [],
    settings: {
      monthStart: 1,
      quickAdd: true,
      lock: false,
      hide: false,
      reminder: false,
      remindAt: [21, 30],
      last: {},
    },
  };
}

declare const crypto: { getRandomValues<T extends ArrayBufferView>(a: T): T };

/** 12 random base-36 characters. */
export function newId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let out = '';
  for (const b of bytes) out += (b % 36).toString(36);
  return out;
}
