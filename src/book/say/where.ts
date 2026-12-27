// Your accounts in a typed sentence (say.ts): "from hbl", "in my meezan account", "by card", "cash".
import type { Account, Book } from '../model';
import { cashAccount, resolveAccount, SOURCES } from '../capture';
import type { Word } from './spell';
import { list, lookUp, sorts, things } from './words';
import type { Span } from './when';

export interface Mention extends Span {
  account: Account;
  /** What the word before it says: "from hbl", "to cash", "in nayapay". */
  dir: 'from' | 'to' | 'in' | '';
  /** The first word of its name. */
  lit: number;
}

const DIR: Record<string, Mention['dir']> = {
  from: 'from', via: 'from', using: 'from', with: 'from', by: 'from', through: 'from', on: 'from', to: 'to', into: 'to', towards: 'to', in: 'in', inside: 'in',
};
/** Names that are also plain words. Alone, they are the account only at the end or before a number: "personal 500". */
const PLAIN = new Set(list('bank, card, wallet, savings, saving, other, home, office, personal, business, salary, main, fund'));
/** Said after a name, and a part of it: "hbl account", "nayapay card"; "umrah savings" too. */
const TAIL = /^(?:account|acc|ac|card|wallet|bank|app)$/;

interface Name {
  /** Undefined: a bank Potli knows, but no account of yours. It is a plain word, and "jazz cash" is not your Cash. */
  account?: Account;
  plain: boolean;
}

const one = (words: Array<{ w: string }>) => words.map((x) => x.w).join('');

/** What your accounts are called: by their own names, by their bank's or wallet's, and by one telling word. */
function namesOf(book: Book, read: (text: string) => Word[]): Map<string, Name> {
  const live = book.accounts.filter((a) => !a.hidden);
  const byId = (id?: string) => live.find((a) => a.id === id);
  const cats = new Set(book.cats.map((c) => c.name.toLowerCase()));
  const names = new Map<string, Name>();
  const add = (name: string, account: Account | undefined, plain = false) => {
    if (name && !names.has(name)) names.set(name, { account, plain });
  };
  for (const a of live) {
    const words = read(a.name);
    const alone = words.length === 1 && a.group !== 'cash' && (sorts().has(words[0].w) || things().has(words[0].w));
    add(one(words), a, PLAIN.has(a.name.toLowerCase()) || cats.has(a.name.toLowerCase()) || alone);
  }
  for (const s of SOURCES) for (const w of [...s.words, s.name.toLowerCase()]) add(w.replace(/ /g, ''), byId(resolveAccount(book, { source: s.id })));
  const cash = byId(cashAccount(book));
  for (const w of ['cash', 'cashondelivery', 'cod']) add(w, cash);
  // "by card", "from the bank": when you have exactly one.
  for (const [group, words] of [['card', 'card, debitcard, creditcard'], ['bank', 'bank'], ['savings', 'savings, saving']] as const) {
    const only = live.filter((a) => a.group === group);
    if (only.length === 1) list(words).forEach((w) => add(w, only[0], true));
  }
  // "umrah" for "Umrah fund", when no other account has the word.
  const having = new Map<string, Account[]>();
  for (const a of live) for (const { w } of read(a.name)) if (w.length > 3 && !PLAIN.has(w)) having.set(w, [...(having.get(w) ?? []), a]);
  for (const [w, all] of having) if (all.length === 1) add(w, all[0], true);
  return names;
}

export interface Found {
  mentions: Mention[];
  /** "by card", when no account says which. */
  dropped: Span[];
}

/** Finds your accounts among the words. Make it once per book. */
export function accountFinder(book: Book, read: (text: string) => Word[]): (words: Word[], used: (i: number) => boolean) => Found {
  const names = namesOf(book, read);

  return (words, used) => {
    const w = words.map((x) => x.w);
    const together = (from: number, to: number) => {
      for (let i = from; i < to; i++) if (used(i) || (i > from && words[i].cut)) return false;
      return to <= words.length;
    };
    // "bank charges", "credit card bill" and "cash and carry" are no accounts. They end before `phraseEnd`.
    const phraseEnd = new Array<number>(words.length + 1).fill(0);
    const inPhrase = new Array<boolean>(words.length + 1).fill(false);
    for (let i = 0; i < words.length; i++) {
      const n = Math.max(lookUp(things(), w, i)?.n ?? 0, lookUp(sorts(), w, i)?.n ?? 0);
      if (n < 2 || !together(i, i + n)) continue;
      phraseEnd[i] = i + n;
      inPhrase.fill(true, i, i + n);
    }
    const mentions: Mention[] = [];
    const dropped: Span[] = [];
    const taken = (i: number) => mentions.some((m) => i >= m.from && i < m.to);
    let i = 0;
    while (i < words.length) {
      let n = Math.min(5, words.length - i);
      let name: Name | undefined;
      for (; n > 0; n--) {
        const inside = inPhrase.slice(i, i + n).includes(true) && !(phraseEnd[i] && phraseEnd[i] <= i + n);
        name = !inside && together(i, i + n) ? names.get(one(words.slice(i, i + n))) : undefined;
        if (name) break;
      }
      if (!name) {
        i++;
        continue;
      }
      let to = i + n;
      if ((TAIL.test(w[to] ?? '') || (name.account?.group === 'savings' && /^(?:savings?|fund)$/.test(w[to] ?? ''))) && together(i, to + 1) && !phraseEnd[to]) to++;
      else if (/^(?:debit|credit)$/.test(w[to] ?? '') && w[to + 1] === 'card' && together(i, to + 2) && !phraseEnd[to]) to += 2;
      let from = i;
      while (from > 0 && /^(?:my|the|our|same|own|hard|half)$/.test(w[from - 1]) && together(from - 1, to)) from--;
      const before = from > 0 && together(from - 1, to) ? w[from - 1] : '';
      const dir = DIR[before] ?? (before === 'for' && name.account?.group === 'savings' ? 'to' : '');
      const next = words[to];
      const alone = !next || next.cut || next.n || used(to) || /^(?:from|to|into)$/.test(next.w);
      const mine = !!name.account && !(name.plain && !dir && to === i + n && !alone) && !ofAnother(w, from);
      if (mine && name.account && !taken(from)) mentions.push({ account: name.account, dir, from: dir ? from - 1 : from, to, lit: i });
      i = to;
    }
    // Paid by card, "4800 card", and you have no card account or more than one.
    for (let k = 1; k < words.length; k++) {
      if (w[k] !== 'card' || used(k) || taken(k) || phraseEnd[k] || inPhrase[k]) continue;
      let from = k;
      while (from > 0 && /^(?:my|a|the|debit|credit)$/.test(w[from - 1])) from--;
      if (/^(?:by|with|via|on|using|through|half)$/.test(w[from - 1] ?? '') && together(from - 1, k + 1)) dropped.push({ from: from - 1, to: k + 1 });
      else if (words[from - 1]?.n && (!words[k + 1] || words[k + 1].cut)) dropped.push({ from, to: k + 1 });
    }
    return { mentions, dropped };
  };
}

/** "ali's hbl", "his meezan", "sent 5000 to ammi easypaisa": somebody else's. */
function ofAnother(w: string[], at: number): boolean {
  if (/^(?:'s|his|her|their)$/.test(w[at - 1] ?? '')) return true;
  // Cash is always yours.
  if (w[at] === 'cash') return false;
  let i = at - 1;
  const somebody = (x: string) => {
    const sort = sorts().get(x);
    return sort ? /[PEWBO]/.test(sort) : /^[a-z]{2,}$/.test(x) && !things().has(x);
  };
  while (i > 0 && somebody(w[i])) i--;
  return i < at - 1 && /^(?:to|into)$/.test(w[i]);
}
