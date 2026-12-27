// What a new entry starts with, and a sentence (say.ts) as an entry that is ready to save.
import { atTime, rankCats } from './calc';
import type { Book, Category, Kind, Txn } from './model';
import type { Said } from './say';

export const isAccount = (book: Book, id?: string): id is string => !!id && book.accounts.some((a) => a.id === id && !a.hidden);
export const isCat = (book: Book, id: string | undefined, kind: Kind): id is string => !!id && book.cats.some((c) => c.id === id && c.kind === kind && !c.hidden);

type Ranked = (kind: 'expense' | 'income') => Category[];

/** The accounts and the category of a new entry before anything is chosen: the ones used last. `account` comes before them. */
export function usualFor(book: Book, kind: Kind, ranked: Ranked, account?: string): { account: string; to?: string; cat?: string } {
  const seen = book.accounts.filter((a) => !a.hidden);
  const last = book.settings.last;
  const from = [account, last[kind]?.account].find((id) => isAccount(book, id)) ?? seen[0]?.id ?? book.accounts[0]?.id ?? '';
  if (kind === 'transfer') {
    const to = last.transfer?.to;
    return { account: from, to: isAccount(book, to) && to !== from ? to : seen.find((a) => a.id !== from)?.id };
  }
  const cat = last[kind]?.cat;
  return { account: from, cat: isCat(book, cat, kind) ? cat : ranked(kind)[0]?.id };
}

export type NewTxn = Omit<Txn, 'id' | 'created'> & { created?: number };

/** A sentence as an entry. What it does not say is the usual. A transfer has no `to` when there is only one account. */
export function entryFrom(book: Book, said: Said, now: string, day = now): NewTxn {
  const kind = said.kind ?? 'expense';
  const usual = usualFor(book, kind, (k) => rankCats(book.cats.filter((c) => c.kind === k && !c.hidden), book.txns, now));
  const date = said.date ?? day;
  const entry = {
    kind,
    amount: said.amount ?? 0,
    date,
    note: said.note,
    ...(said.time ? { created: atTime(date, said.time[0], said.time[1]) } : {}),
  };
  if (kind !== 'transfer') return { ...entry, account: said.account ?? usual.account, cat: isCat(book, said.cat, kind) ? said.cat : usual.cat };
  // Between two accounts: the one that was not said is the usual one, never the same one twice.
  const pick = (not: string | undefined, ...ids: Array<string | undefined>) => [...ids, ...book.accounts.map((a) => a.id)].find((id) => isAccount(book, id) && id !== not);
  const account = said.account ?? pick(said.to, usual.account, book.settings.last.expense?.account) ?? usual.account;
  return { ...entry, account, to: said.to ?? pick(account, usual.to) };
}
