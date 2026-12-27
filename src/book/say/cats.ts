// The category for a typed sentence (say.ts) or a shop's name (receipt.ts): your own filing first,
// then what the words usually are.
import { EXPENSE_CATS, INCOME_CATS, type Book, type CatKind, type Txn } from '../model';
import { guessCat } from '../capture';
import { EARNED, earned, HEADS, isParent, isRelative, lookUp, singulars, sorts, things } from './words';
import type { Span } from './when';

type Piece = { w: string; cut?: boolean };
type Free = (i: number) => boolean;

export const sameName = (a: string, b: string) => a.toLowerCase().replace(/s$/, '') === b.trim().toLowerCase().replace(/s$/, '');
const wordsOf = (s: string): Piece[] => (s.toLowerCase().match(/[a-z0-9']+/g) ?? []).map((w) => ({ w }));

// ---------------------------------------------------------------- things

export interface Thing extends Span {
  cats: string[];
  /** Decides on its own, not only a place or an occasion. */
  sure: boolean;
  /** 0: what was bought. 1: what it came with. 2: where. 3: a fee or a bill, and not of what. */
  rank: number;
}

const heads = new Map(Object.entries(HEADS));
/** How many words stand together from here, up to four. */
const room = (words: Piece[], i: number, free: Free) => {
  let n = 1;
  while (n < 4 && i + n < words.length && free(i + n) && !words[i + n].cut) n++;
  return n;
};

/** What was bought or paid for, in the order it was typed. Of names that stand together, "chicken burger", the last one says what it is. */
export function thingsIn(words: Piece[], free: Free = () => true): Thing[] {
  const w = words.map((x) => x.w);
  type Bit = Span & { cats: string[]; sure: boolean; head?: string };
  const bits: Bit[] = [];
  for (let i = 0; i < w.length; i++) {
    if (!free(i)) continue;
    const most = room(words, i, free);
    const head = lookUp(heads, w, i, most);
    const thing = lookUp(things(), w, i, most);
    const n = Math.max(head?.n ?? 0, thing?.n ?? 0);
    if (!n) continue;
    if (head && head.n === n) bits.push({ from: i, to: i + n, cats: head.value.cats, sure: true, head: w.slice(i, i + n).join(' ') });
    else if (thing) bits.push({ from: i, to: i + n, cats: thing.value.cats, sure: thing.value.sure });
    i += n - 1;
  }
  const out: Thing[] = [];
  bits.forEach((b, k) => {
    const next = bits[k + 1];
    const prev = bits[k - 1];
    const joined = (x?: Bit, y?: Bit) => !!x && !!y && x.to === y.from && !words[y.from].cut;
    // "milk pack", "wedding hall": the surer one. "Cup of tea": the tea.
    if (joined(b, next) && (next.sure || !b.sure)) return;
    if (next && !b.sure && !b.head && next.from === b.to + 1 && w[b.to] === 'of') return;
    let { cats, from } = b;
    // "went to the dentist, fee 2500": the dentist says more.
    let bare = /^(?:fee|charge|bill|due)s?$/.test(b.head ?? '');
    if (joined(prev, b)) from = prev.from;
    if (b.head) {
      // "karahi bill", "bill of the hospital", "bill 3450 at kfc", "rent car": a bill of what?
      const gap = next ? w.slice(b.to, next.from) : [];
      const linked = gap.some((x) => (next?.sure ? /^(?:of|for|at|from)$/ : /^(?:of|for)$/).test(x)) && gap.every((x) => /^(?:of|for|at|from|the|my|a|[\d.]+)$/.test(x));
      const of = joined(prev, b) ? prev : next && (!gap.length || linked) && !words[next.from].cut ? next : undefined;
      bare &&= !of;
      const takes = singulars(b.head).map((x) => HEADS[x]).find(Boolean)?.takes;
      if (of && !of.head) cats = !takes || takes.includes(of.cats[0]) ? [...of.cats, ...cats] : [...cats, ...of.cats];
    }
    let p = from - 1;
    while (p >= 0 && (/^(?:the|a|an|my|some|new|old|our|his|her)$/.test(w[p]) || /^[\d.]+$/.test(w[p]))) p--;
    const rank = bare ? 3 : /^(?:from|at|in|to|near|inside|into|till|until)$/.test(w[p] ?? '') ? 2 : /^(?:with|by)$/.test(w[p] ?? '') ? 1 : 0;
    out.push({ from, to: b.to, cats, sure: b.sure, rank });
  });
  return out;
}

/** What the things on a receipt mostly are, as a category's names, best first. */
export function kindOfThings(rows: string[]): string[] | undefined {
  const votes = new Map<string[], number>();
  for (const row of rows) for (const cats of new Set(thingsIn(wordsOf(row)).map((t) => t.cats))) votes.set(cats, (votes.get(cats) ?? 0) + 1);
  return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
}

// ---------------------------------------------------------------- your own book

/** Potli's own categories. A category you made yourself is a clearer sign than these. */
const OWN_NAMES = new Set([...EXPENSE_CATS, ...INCOME_CATS].map((n) => n.toLowerCase()));

export type Past = Map<string, { cat?: string; note: string }>;

/** Your notes: what each was filed under most, and how it was written last. */
function pastNotes(txns: Txn[], kind: CatKind): Past {
  const seen = new Map<string, { note: string; at: number; cats: Map<string, number> }>();
  for (const t of txns) {
    if (t.kind !== kind || t.adjust) continue;
    const note = t.note.trim();
    if (!note) continue;
    const key = note.toLowerCase();
    let e = seen.get(key);
    if (!e) seen.set(key, (e = { note, at: t.created, cats: new Map() }));
    if (t.created >= e.at) {
      e.at = t.created;
      e.note = note;
    }
    if (t.cat) e.cats.set(t.cat, (e.cats.get(t.cat) ?? 0) + 1);
  }
  const out: Past = new Map();
  for (const [key, e] of seen) out.set(key, { note: e.note, cat: [...e.cats].sort((a, b) => b[1] - a[1])[0]?.[0] });
  return out;
}

/** Finds your category for some words. Make it once per book: it looks through the past notes only when first needed. */
export function categoryReader(book: Book) {
  const live = (kind: CatKind) => book.cats.filter((c) => c.kind === kind && !c.hidden);
  const past = new Map<CatKind, Past>();
  const pastOf = (kind: CatKind) => {
    let m = past.get(kind);
    if (!m) past.set(kind, (m = pastNotes(book.txns, kind)));
    return m;
  };

  /**
   * `words`: the sentence as it is read, when it is more than the note. `free`: not the amount or
   * an account. `top`: of several things, the dearest.
   */
  const find = (kind: CatKind, note: string, words: Piece[] = wordsOf(note), free: Free = () => true, top?: Span): string | undefined => {
    const cats = live(kind);
    const other = cats.find((c) => c.name.toLowerCase() === 'other')?.id;
    const byName = (names: string[]) => names.map((n) => cats.find((c) => c.name.toLowerCase() === n.toLowerCase())?.id).find(Boolean);
    const known = pastOf(kind);
    const filed = (key: string) => {
      const id = known.get(key)?.cat;
      return id && id !== other && cats.some((c) => c.id === id) ? id : undefined;
    };
    const w = words.map((x) => x.w);

    const exact = filed(note.toLowerCase());
    if (exact) return exact;
    const mine = called(cats.filter((c) => !OWN_NAMES.has(c.name.toLowerCase())), w, free);
    if (mine) return mine;

    // A note you wrote before, inside this one: "chai" in "chai with ahmed". A person's comes after the things.
    const parts = [...wordsOf(note).map((x) => x.w)];
    const before = (people: boolean) => {
      for (const from of [parts, w.filter((_, i) => free(i))]) {
        for (let n = Math.min(3, from.length); n > 0; n--) {
          for (let i = 0; i + n <= from.length; i++) {
            const key = from.slice(i, i + n);
            const id = key.join(' ').length > 2 ? filed(key.join(' ')) : undefined;
            if (id && key.every((x) => /[PEWBOC]/.test(sorts().get(x) ?? '')) === people) return id;
          }
        }
      }
      return undefined;
    };
    return (
      before(false) ??
      (kind === 'expense' ? byThing(thingsIn(words, free), w, byName, top) : byEarning(words, free, byName)) ??
      before(true) ??
      (kind === 'expense' && w.some((x, i) => free(i) && singulars(x).some((y) => isRelative().has(y))) ? byName(['Family', 'Home']) : undefined) ??
      called(cats.filter((c) => c.id !== other), w, free) ??
      (note ? guessCat(book, { kind, merchant: note }) : undefined)
    );
  };

  return { find, pastOf, live };
}

/** A category called by its name: "pet food" with a category Pet food. The longest name first. */
function called(cats: Array<{ id: string; name: string }>, w: string[], free: Free): string | undefined {
  let best: { id: string; n: number; at: number } | undefined;
  for (const c of cats) {
    const name = wordsOf(c.name).map((x) => x.w);
    if (c.name.length < 3 || !name.length) continue;
    const at = w.findIndex((_, i) => name.every((x, k) => free(i + k) && w[i + k] !== undefined && sameName(x, w[i + k])));
    if (at >= 0 && (!best || name.length > best.n || (name.length === best.n && at < best.at))) best = { id: c.id, n: name.length, at };
  }
  return best?.id;
}

/** Eaten with something: "chicken and naan" is a meal. */
const WITH_A_MEAL = /^(?:roti|naan|nan|kulcha|chapati|paratha|raita|salad|lunch|dinner|breakfast|plate)s?$/;

function byThing(all: Thing[], w: string[], byName: (names: string[]) => string | undefined, top?: Span): string | undefined {
  const order = (list: Thing[]) => [...list].sort((a, b) => +b.sure - +a.sure || a.rank - b.rank || a.from - b.from);
  const dearest = top ? all.filter((t) => t.from >= top.from && t.to <= top.to) : [];
  let known = false;
  for (const t of [...order(dearest), ...order(all)]) {
    // "barber shop": it is known what that is, and you have no category for it. No shopping, then.
    if (known && !t.sure) break;
    known ||= t.sure;
    // "chicken from kfc", "chicken and naan": a meal, no groceries.
    const meal = t.cats[0] === 'Groceries' && all.find((x) => x !== t && ((x.rank === 2 && x.cats[0] === 'Food') || (WITH_A_MEAL.test(w[x.to - 1]) && w[x.from - 1] !== 'for')));
    const id = (meal && byName(['Food', 'Eating out', 'Meals'])) || byName(t.cats);
    if (id) return id;
  }
  return known ? byName(['Other']) : undefined;
}

function byEarning(words: Piece[], free: Free, byName: (names: string[]) => string | undefined): string | undefined {
  const w = words.map((x) => x.w);
  const hits: string[][] = [];
  for (let i = 0; i < w.length; i++) {
    const hit = free(i) ? lookUp(earned(), w, i, room(words, i, free)) : undefined;
    if (hit) hits.push(hit.value);
  }
  for (const { cats } of EARNED) {
    const id = hits.includes(cats) ? byName(cats) : undefined;
    if (id) return id;
  }
  const sort = (x: string) => sorts().get(x) ?? '';
  // Something you gave back to the shop.
  if (w.some((x) => sort(x) === 'R') && !w.some((x) => /[PEW]/.test(sort(x)))) return byName(['Refund', 'Refunds']);
  return w.some((x, i) => free(i) && isParent().has(x)) ? byName(['Allowance', 'Pocket money']) : undefined;
}
