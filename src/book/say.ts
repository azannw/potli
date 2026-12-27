// A typed sentence into an entry: "450 biryani from nayapay yesterday" is an expense
// of 450 from NayaPay, dated yesterday, in Food, with the note "Biryani".
//
// It works on the phone, with rules and your own book (your accounts, your categories,
// the notes you wrote before). So it answers on every letter, needs no internet, and
// never makes up a number: what the sentence does not say is left out, and the usual
// is taken for it (entry.ts).
//
// It reads English the way people in Pakistan type it: "petrol500 frm hbl", "2.5 lakh",
// "sabzi wala". The steps are in the folder say/: the words, with their spelling put right
// (spell.ts), the day and the time (when.ts), your accounts (where.ts), which way the
// money went (way.ts), the amount (amount.ts) and the category (cats.ts). What is left is
// the note.
import type { Book, CatKind, Kind } from './model';
import { ACRONYMS, cashAccount } from './capture';
import { type Around, findMoney, notForNote, readNumbers } from './say/amount';
import { categoryReader, sameName, thingsIn } from './say/cats';
import { type Word, wordReader } from './say/spell';
import { findDay, findPeriod, findTime, lineOf, type Span } from './say/when';
import { accountFinder, type Mention } from './say/where';
import { wayOf } from './say/way';
import { isFiller, isJoin } from './say/words';

export { categoryReader, kindOfThings } from './say/cats';

export interface Said {
  /** Which way the money went. Undefined when the sentence does not say. */
  kind?: Kind;
  /** The last word decides that, and it may still be being typed. */
  unsure?: true;
  /** Paisa. */
  amount?: number;
  /** The sum, when the amount is not a number of the sentence: "60+90" for "chai 60, samosa 90". */
  expr?: string;
  /** The account it left, or for income the one it came into. */
  account?: string;
  /** A transfer's other account. */
  to?: string;
  cat?: string;
  date?: string;
  /** Hour and minute, when a time is named. */
  time?: [number, number];
  /** The words that are left, for the note. */
  note: string;
  /** What was understood, in the order it was typed: the writing bar lights these up. */
  marks: Mark[];
}

/** A part of the text, at its own place in what was typed, and what it says. */
export interface Mark {
  at: number;
  end: number;
  /** `move`: a word that says the money did not go out, "received", "withdrew". `word`: kept for the note and the category. */
  what: 'amount' | 'date' | 'time' | 'account' | 'move' | 'word';
  /** The last word, not one Potli knows, and nothing after it: it may still be being typed. */
  open?: true;
}

/** A reader for this book. Make it once: it is asked again on every letter. */
export function sentenceReader(book: Book, now: string): (text: string) => Said {
  const { find, pastOf } = categoryReader(book);
  const accounts = book.accounts.filter((a) => !a.hidden);
  const cash = accounts.find((a) => a.id === cashAccount(book));
  const wordsIn = (s: string) => s.toLowerCase().match(/[a-z]{2,}/g) ?? [];
  const names = accounts.flatMap((a) => wordsIn(a.name));
  const own = new Set([...names, ...book.cats.flatMap((c) => wordsIn(c.name))]);
  const past = new Set((['expense', 'income'] as const).flatMap((kind) => [...pastOf(kind).keys()].flatMap(wordsIn)));
  const { read, known } = wordReader({ own, past, names });
  const accountsIn = accountFinder(book, read);
  const year = +now.slice(0, 4);

  return (text) => {
    const words = read(text);
    const used = words.map(() => false);
    const take = (s?: Span) => {
      if (s) used.fill(true, s.from, s.to);
    };
    const isUsed = (i: number) => used[i];

    const when = findDay(words, now);
    take(when);
    take(findPeriod(words));
    const { mentions, dropped } = accountsIn(words, isUsed);
    [...mentions, ...dropped].forEach(take);
    const open = words.map((x, i): Word => (used[i] ? { at: x.at, end: x.end, w: '' } : x));
    const clock = findTime(open, (i) => open.some(({ n }, j) => j !== i && n && !n.no && (n.value > 12 || n.rs || n.scale)), lineOf(words).s);
    take(clock);

    const free = (i: number) => i >= 0 && i < words.length && !used[i] && !words[i].n && !words[i].day && !words[i].clock;
    const things = thingsIn(words, free).filter((t) => t.sure);
    const around: Around = {
      words,
      used: isUsed,
      content: (i) => free(i) && !isFiller().has(words[i].w) && !isJoin().has(words[i].w),
      thing: (i) => things.some((t) => i >= t.from && i < t.to),
      account: (i) => mentions.find((m) => i >= m.from && i < m.to)?.account.id,
      year,
    };
    const numbers = readNumbers(around);
    const way = wayOf(words, isUsed, numbers, mentions, { accounts, cash });
    const { kind } = way;
    const money = findMoney(around, numbers, kind ?? 'expense');
    const taken = new Set(money?.taken);
    const spare = new Set([...(money?.spare ?? []), ...way.spare, ...notForNote(around, numbers.sorts, !!money)]);

    const spot = (...dirs: Array<Mention['dir']>) => dirs.map((d) => mentions.find((m) => m.dir === d)).find(Boolean)?.account;
    // Paid from two: the entry has the one that paid more.
    const most = money?.top && mentions.find((m) => m.from >= (money.top?.from ?? 0) && m.to <= (money.top?.to ?? 0))?.account;
    const account = kind === 'transfer' ? way.account : most ? most : kind === 'income' ? spot('to', 'in', 'from', '') : spot('from', '', 'in', 'to');

    // ---- the note and the category
    const left = noteOf(text, words, (i) => used[i] || taken.has(i) || spare.has(i));
    let { note } = left;
    let cat: string | undefined;
    if (kind !== 'transfer') {
      const k: CatKind = kind ?? 'expense';
      cat = find(k, note, words, (i) => free(i) && !spare.has(i), money?.top);
      const name = book.cats.find((c) => c.id === cat)?.name;
      // "450 food": the category says it already, as if it was picked by hand.
      if (name && sameName(name, note)) note = '';
      note = pastOf(k).get(note.toLowerCase())?.note ?? note;
    }

    // ---- what lights up
    const last = words[words.length - 1];
    const typed = last ? text.slice(last.at, last.end).toLowerCase() : '';
    const typing = !!last && last.end === text.length && /^[^\d\W]/.test(typed) && !known(typed);
    const lit = new Array<{ what: Mark['what']; group: number } | undefined>(words.length).fill(undefined);
    let group = 0;
    const light = (what: Mark['what'], list: number[]) => {
      group++;
      for (const i of list) lit[i] ??= { what, group };
    };
    const span = (from: number, to: number) => Array.from({ length: to - from }, (_, k) => from + k);
    if (when) light('date', span(when.lit, when.to));
    if (clock) light('time', span(clock.lit, clock.to));
    for (const m of mentions) light('account', span(m.lit, m.to));
    light('amount', [...taken]);
    light('move', way.says);
    light('word', left.kept.filter(around.content));
    const marks: Mark[] = [];
    words.forEach((x, i) => {
      const l = lit[i];
      if (!l) return;
      const p = marks[marks.length - 1];
      const waits = typing && x === last;
      if (p && lit[i - 1]?.group === l.group && !x.cut && !(waits && l.what === 'word')) p.end = x.end;
      else marks.push({ at: x.at, end: x.end, what: l.what });
      if (waits) marks[marks.length - 1].open = true;
    });

    return {
      ...(kind ? { kind } : {}),
      ...(typing && way.by.includes(words.length - 1) ? { unsure: true as const } : {}),
      ...(money ? { amount: money.paisa } : {}),
      ...(money?.expr ? { expr: money.expr } : {}),
      ...(account ? { account: account.id } : {}),
      ...(way.to ? { to: way.to.id } : {}),
      ...(cat ? { cat } : {}),
      ...(when ? { date: when.date } : {}),
      ...(clock ? { time: clock.time } : {}),
      note,
      marks,
    };
  };
}

/** One sentence, read once. */
export const readSentence = (text: string, book: Book, now: string): Said => sentenceReader(book, now)(text);

/** The words that are left, without the small words around them: "paid _ for petrol _" gives "Petrol". `kept`: which words these are. */
function noteOf(text: string, words: Word[], gone: (i: number) => boolean): { note: string; kept: number[] } {
  const small = (i: number) => isFiller().has(words[i].w) || !/[a-z0-9\u00aa-\uffff]/.test(words[i].w);
  const joins = (i: number) => isJoin().has(words[i].w);
  let note = '';
  const kept: number[] = [];
  let and = false;
  for (let i = 0; i < words.length; i++) {
    if (gone(i)) continue;
    let from = i;
    while (i + 1 < words.length && !gone(i + 1)) i++;
    let to = i;
    const comma = !!words[from].cut;
    if (words[from].w === 'and') and = true;
    // "dinner _ at kolachi" keeps its "at"; "_ at kolachi" does not.
    while (from <= to && (small(from) || (joins(from) && (!note || words[from].w === 'and' || from === to || small(from + 1))))) from++;
    let ends = false;
    for (; to >= from && (small(to) || joins(to)); to--) ends ||= words[to].w === 'and';
    if (from > to) {
      and ||= ends;
      continue;
    }
    // "biryani and _ rickshaw", "chai _, samosa": what stood between two things stays there.
    note += `${!note ? '' : and ? ' and ' : comma ? ', ' : ' '}${text.slice(words[from].at, words[to].end)}`;
    for (let k = from; k <= to; k++) kept.push(k);
    and = ends;
  }
  note = note
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((x) => (x.length > 2 && ACRONYMS.has(x.toUpperCase()) ? x.toUpperCase() : x))
    .join(' ');
  return { note: note ? note[0].toUpperCase() + note.slice(1) : '', kept };
}
