// A typed sentence as words, each with its place in the text. Spelling is put right on the way:
// "petrol500 frm hbl yestarday" is petrol, 500, from, hbl, yesterday. Numbers become numbers,
// in digits or in words: "2.5 lakh", "five hundred", "1 lakh 20 thousand".
//
// What was typed is never changed: the note keeps your own spelling, only the rules in say.ts
// read the corrected words.
import { evalExpr } from '../keypad';
import { SOURCES } from '../capture';
import { earned, HEADS, isFiller, isJoin, list, lookUp, OFTEN_WRONG, REAL_WORDS, singulars, sorts, SPELLED, things } from './words';

export interface Word {
  /** Its place in what was typed. */
  at: number;
  end: number;
  /** As the rules read it: small letters, spelling put right, a number in plain digits. */
  w: string;
  /** A comma, a stop or a new line stands before it. */
  cut?: boolean;
  /** Nothing stands between it and the word before it: "ali" and "'s". */
  tight?: boolean;
  n?: Num;
  /** "24/12", "5-12-2026": day, month, year. */
  day?: [number, number, number?];
  /** "9:30 pm": hour, minute, and am or pm if it says so. */
  clock?: [number, number, string?];
  /** A code or a place: "ps5", "g-11/3". It is never put right. */
  code?: boolean;
}

export interface Num {
  value: number;
  /** "rs", "/-". */
  rs?: boolean;
  /** 1000 for "5k". */
  scale?: number;
  comma?: boolean;
  /** Written in letters and small: "one", "two". It counts things. */
  small?: boolean;
  /** A number that is no money: "#5", a phone number, "$15", "200-300", "20%", 1/2. */
  no?: 'ref' | 'phone' | 'foreign' | 'range' | 'percent' | 'part';
  /** The sum it was typed as: "100+250". */
  sum?: string;
  /** "5m": a million, or five metres when another number is the price. */
  metres?: boolean;
}

// ---------------------------------------------------------------- the text into pieces

const UNITS = `kg, kilo, kilogram, g, gm, gram, litre, liter, ltr, lit, l, ml, pc, pcs, piece, packet, pack, pkt, dozen, day, hour, hr, min, minute, week, month, year, yr, km, kilometer, gb, tb, mb, inch, people,
  person, guest, cup, plate, ticket, box, bottle, page, unit, mah, watt, w, v, volt, amp, ton, feet, ft, foot, meter, metre, marla, kanal, yard, gaz, time, item, set, pair, can, carton, bag, bori, sack, tola, maund,
  man, head, night, trip, ride, round, copy, share, mile, yds, sheet, slice, bunch, strip, tab, roll, jar, tin, bar, seat, room, member, friend, kid, child, class, lecture, session, visit, game, match, wala, star`;
/** "2 kg", "3 people", "per month": what is counted. */
export const isUnit = (() => {
  let set: Set<string> | undefined;
  return (w = '') => singulars(w).some((x) => (set ??= new Set(list(UNITS))).has(x));
})();

const SCALE: Record<string, number> = { k: 1000, thousand: 1000, hundred: 100, lakh: 100000, lack: 100000, crore: 10000000, million: 1000000, m: 1000000 };
const NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const FOREIGN = /^(?:[$£€]|usd|dollars?|gbp|eur|euros?|pounds?|aed|dirhams?|dirams?|sar|riyals?|riyal|cad|aud|yen|usdt)$/;
/** Words the rules look for that are in no list of words.ts. */
const OTHERS = `march, june, july, jan, feb, mar, apr, may, jun, jul, aug, sep, sept, oct, nov, dec, sun, mon, tue, wed, thu, thur, thurs, fri, sat, night, noon, last, next, ago, day, week, month, each, split,
  divided, between, among, half, card, wallet, extra, voucher, including, instead, original, note, less, minus, equally, percent, pct, usd, sar, aed, off, no, number, id, ref, cod, delivery`;

/** The same text in small letters, with every letter at its own place. */
const lowerSame = (t: string) => {
  const l = t.toLowerCase();
  return (l.length === t.length ? l : [...t].map((c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join('')).replace(/[\u2018\u2019\u201b`\u00b4]/g, "'").replace(/[\u2013\u2014\u2212]/g, '-');
};

const okDay = (d: number, m: number) => d >= 1 && d <= 31 && m >= 1 && m <= 12;

/** What can start here, tried in this order. Each gives a word, or `undefined` when it is something else after all. */
const PIECES: Array<[RegExp, (m: RegExpExecArray, known: (w: string) => boolean) => Partial<Word> | undefined]> = [
  [/(20\d\d)-(\d{1,2})-(\d{1,2})(?!\d)/y, (m) => (okDay(+m[3], +m[2]) ? { day: [+m[3], +m[2], +m[1]] } : undefined)],
  [/(\d{1,2})([/.-])(\d{1,2})\2(20\d\d|\d\d)(?![\d/])/y, (m) => (okDay(+m[1], +m[3]) ? { day: [+m[1], +m[3], +m[4] < 100 ? 2000 + +m[4] : +m[4]] } : undefined)],
  [/24\/7(?!\d)/y, () => ({ code: true })],
  [/50 ?[/-] ?50(?!\d)/y, () => ({ w: 'half half' })],
  // Without a year, one side has two digits: "1/2 plate" is half a plate.
  [/(\d{1,2})\/(\d{1,2})(?![\d/%])/y, (m) => (m[0].length > 3 && okDay(+m[1], +m[2]) ? { day: [+m[1], +m[2]] } : m[0].length === 3 ? { n: { value: +m[1] / +m[2] || 0, no: 'part' } } : undefined)],
  [/(\d{1,2})(?:[:.]([0-5]\d))? ?([ap])\.? ?m(?![a-z])\.?/y, (m) => (+m[1] >= 1 && +m[1] <= 12 ? { clock: [+m[1], +(m[2] ?? 0), m[3]] } : undefined)],
  [/([01]?\d|2[0-3]):([0-5]\d)(?!\d)/y, (m) => ({ clock: [+m[1], +m[2], m[1][0] === '0' && m[1].length > 1 ? '24' : undefined] })],
  [/(\d{1,2})(?:st|nd|rd|th)(?![a-z])/y, (m) => ({ w: `${+m[1]}th` })],
  [/#\s?\d+/y, () => ({ n: { value: 0, no: 'ref' } })],
  // A phone number, "0300 1234567", "+92 300 1234567", "042 35761234"; a long reference.
  [/(?:(?:\+?92|0)[ -]?3\d\d[ -]?\d{3}[ -]?\d{4}|0\d{2,3}[ -]\d{6,8}|0\d{2,}[\d-]{4,}|\d{5}-\d{7}-\d|\+?\d{10,})(?!\d|[.,]\d)/y, () => ({ n: { value: 0, no: 'phone' } })],
  [/\d+,\d{1,2}k(?![a-z])/y, () => ({ code: true })],
  [/4k(?= ?(?:tv|led|display|monitor|screen|video|camera))/y, () => ({ code: true })],
  [/7 ?up(?![a-z])/y, () => ({ w: '7up' })],
  // "5oo" is 500.
  [/[1-9]\d*[o]{2,}(?![a-z0-9])/y, (m) => ({ n: { value: +m[0].replace(/o/g, '0') } })],
  // "3x150", "100 + 250".
  [/\d[\d,]*(?:\.\d{1,2})?(?: ?[+x\u00d7*] ?\d[\d,]*(?:\.\d{1,2})?)+(?![\w%])/y, (m) => {
    const sum = m[0].replace(/[ ,]/g, '').replace(/[x\u00d7]/g, '*');
    const v = evalExpr(sum);
    return v ? { n: { value: v / 100, sum } } : undefined;
  }],
  // "6000/4" is shared, "1000-360" is what was left. "1200/2 kg" is the price of two.
  [/(\d{3,}|\d{1,3}(?:,\d{2,3})*,\d{3}) ?\/ ?(\d{1,2})(?![\d/%.])/y, (m) => {
    const rest = /^ ?([a-z]*)/.exec(m.input.slice(m.index + m[0].length))?.[1] ?? '';
    const v = +m[2] > 1 && !isUnit(rest) && !/^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(rest) ? evalExpr(m[0].replace(/[ ,]/g, '')) : undefined;
    return v ? { n: { value: v / 100, sum: m[0].replace(/[ ,]/g, '') } } : undefined;
  }],
  [/(\d{3,})-(\d{2,})(?![\d-])/y, (m) => (+m[1] > +m[2] ? { n: { value: +m[1] - +m[2], sum: m[0] } } : undefined)],
  // "200-300" is no price; "10-12 people" is a count. "1800 - 300 discount" takes it off.
  [/(\d[\d,]*)k? ?- ?(\d[\d,]*)k?(?![\d-])(?! ?(?:rs )?(?:disc|discount|off|less|voucher|concession)(?![a-z]))/y, () => ({ n: { value: 0, no: 'range' } })],
  [/\d{1,3}(?: 000)+(?![\d])/y, (m) => ({ n: { value: +m[0].replace(/ /g, '') } })],
  [/(\d{1,3}(?:,\d{2,3})*,\d{3}|\d+)(\.\d+)?/y, (m) => {
    const whole = m[1].replace(/,/g, '');
    const comma = m[1].includes(',');
    // "0300", "007": not an amount, but "05" can be a day.
    if (whole.length > 1 && whole[0] === '0') return { w: `${+whole}`, n: { value: 0, no: 'ref' } };
    // "1.500" is 1,500 the way some write it. "1.500 kg" is a weight.
    const dots = m[2]?.length === 4 && whole.length < 4 && whole !== '0' && !isUnit(/^ ?([a-z]*)/.exec(m.input.slice(m.index + m[0].length))?.[1]);
    const value = dots ? +(whole + m[2].slice(1)) : +(whole + (m[2] ?? ''));
    return { w: `${value}`, n: { value, ...(comma || dots ? { comma: true } : {}) } };
  }],
  [/%/y, () => ({ w: '%' })],
  [/\/[-=]/y, () => ({ w: 'rs' })],
  [/(?:rs|pkr|re)(?![a-z])\.?|\u20a8\.?/y, () => ({ w: 'rs' })],
  [/[$\u00a3\u20ac]/y, () => ({})],
  [/w\/(?=[ a-z])/y, () => ({ w: 'with' })],
  [/a\/c(?![a-z])/y, () => ({ w: 'ac' })],
  [/&/y, () => ({ w: 'and' })],
  [/\+/y, () => ({ w: 'and' })],
  [/@/y, () => ({ w: '@' })],
  [/=/y, () => ({ w: '=' })],
  // "burger x3"
  [/x(?=\d)/y, () => ({})],
  // A part of a town, "g-11/3", "f10"; a model, "ps5", "fx991es". Not "gas500": gas is a word.
  [/[a-z]-?\d{1,3}(?:\/\d{1,2})?(?![\w])/y, () => ({ code: true })],
  [/([a-z]{2,3})-?(\d+)[a-z]{0,2}(?![a-z0-9])/y, (m, known) => (known(m[1]) || /^\d+[05]0$/.test(m[2]) ? undefined : { code: true })],
  [/'s(?![a-z])/y, () => ({ w: "'s" })],
  [/[a-z\u00aa-\u00d6\u00d8-\u1fff\u2190-\u2bff\u3000-\uffff]+(?:'(?!s(?![a-z]))[a-z]+)?/y, (m) => ({ w: m[0].replace(/'/g, '') })],
];
const CUT = /[,;.!?|()[\]{}\n]/;

function pieces(text: string, known: (w: string) => boolean): Word[] {
  const low = lowerSame(text);
  const out: Word[] = [];
  let i = 0;
  let cut = false;
  let end = -1;
  while (i < low.length) {
    const c = low[i];
    if (/\s/.test(c) || CUT.test(c)) {
      cut ||= CUT.test(c);
      i++;
      continue;
    }
    // "200/kg", "1500/month" is for each; "petrol/food" are two things.
    if (c === '/' && !/^\/[-=]/.test(low.slice(i, i + 2))) {
      const next = /^\/ ?([a-z]+)/.exec(low.slice(i))?.[1];
      if (next && isUnit(next) && out[out.length - 1]?.n) out.push({ at: i, end: i + 1, w: 'per', tight: true });
      else cut = true;
      i++;
      continue;
    }
    let hit: Word | undefined;
    for (const [re, make] of PIECES) {
      re.lastIndex = i;
      const m = re.exec(low);
      const w = m && make(m, known);
      if (m && w) {
        hit = { at: i, end: i + m[0].length, w: m[0], ...w };
        break;
      }
    }
    if (hit) {
      out.push({ ...hit, ...(cut && out.length ? { cut } : {}), ...(end === i && !cut ? { tight: true } : {}) });
      cut = false;
      i = end = hit.end;
    } else {
      // A dash inside a word: "t-shirt", "k-electric".
      if (c === '-' && end === i && /[a-z]/.test(low[i + 1] ?? '')) end = i + 1;
      i++;
    }
  }
  return out;
}

// ---------------------------------------------------------------- spelling

/** How far two words are apart: a letter more, less or another one is 1, two that changed places too. More than `most` is not counted out. */
function apart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2] + 1);
      row.push(v);
      best = Math.min(best, v);
    }
    if (best > most) return most + 1;
    before = last;
    last = row;
  }
  return last[b.length];
}

/** Without the vowels and the doubles: "brgr" and "burger" are both "brgr". */
const bones = (w: string) => w.replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiou]/g, '').replace(/(.)\1+/g, '$1');

interface Lists {
  known: Set<string>;
  /** Words a mistake is put right to, by their first letter: those often typed wrong, then every long one. */
  aims: Map<string, string[]>;
}
let lists: Lists | undefined;
/** Every single word of the vocabulary. */
function vocabulary(): Lists {
  if (lists) return lists;
  const known = new Set<string>();
  const aims = new Map<string, string[]>();
  const aim = (w: string) => aims.set(w[0], [...(aims.get(w[0]) ?? []), w]);
  list(OFTEN_WRONG).forEach((w) => {
    known.add(w);
    aim(w);
  });
  for (const names of [things().keys(), earned().keys(), sorts().keys(), Object.keys(HEADS), SOURCES.flatMap((s) => s.words), Object.keys(SCALE), Object.keys(NUMBERS), list(UNITS), isFiller(), isJoin(), list(OTHERS)]) {
    for (const w of [...names].flatMap((name) => name.split(' '))) {
      if (known.has(w) || !/^[a-z]/.test(w)) continue;
      known.add(w);
      if (w.length > 8) aim(w);
    }
  }
  return (lists = { known, aims });
}
const inVocabulary = (w: string) => singulars(w).some((x) => vocabulary().known.has(x));

/** Words of a book. */
export interface OwnWords {
  /** Of its accounts and categories: always right. */
  own: Set<string>;
  /** Of its notes. */
  past: Set<string>;
  /** Of its accounts: a mistake is put right to these too, "umra fund". */
  names: string[];
}

/** Puts single words right. */
function speller({ own, past, names }: OwnWords) {
  const fixed = new Map<string, string[]>();
  const known = (w: string) => own.has(w) || past.has(w) || inVocabulary(w);

  const near = (typed: string): string | undefined => {
    const aims = [...names.filter((n) => n[0] === typed[0]), ...(vocabulary().aims.get(typed[0]) ?? [])];
    const letters = (w: string) => [...w].sort().join('');
    let best: string | undefined;
    let cost = 9;
    for (const w of singulars(typed)) {
      const most = w.length > 8 ? 2 : 1;
      for (const aim of aims) {
        const swapped = letters(w) === letters(aim);
        // Short words are too close to each other: "mlik" is milk, but "mild" is not.
        if ((w.length < 5 || aim.length < 5) && !swapped) continue;
        const d = apart(w, aim, most);
        // A word of the same length is likelier a word of its own.
        const c = d + (aim.length === w.length && !swapped ? 0.1 : 0);
        if (d <= most && c < cost) {
          best = aim;
          cost = c;
        }
      }
    }
    if (best) return best;
    // "brkfst", "shwrma": the vowels are missing.
    const b = bones(typed);
    if (b.length < 4 || typed.replace(/[^aeiou]/g, '').length > 1) return undefined;
    return aims.filter((aim) => aim.length > typed.length && bones(aim) === b).sort((x, y) => x.length - y.length)[0];
  };

  /** "inhbl", "paidfor", "forlunch": two words with no space between them. */
  const cut = (w: string): string[] | undefined => {
    for (let i = w.length - 2; i > 1; i--) {
      const a = w.slice(0, i);
      const b = w.slice(i);
      const small = isJoin().has(a) || isJoin().has(b) || /^(?:paid|gave|got|sent|spent|bought|bill|cash|rs)$/.test(a) || /^(?:rs|bill|fee|fees|cash)$/.test(b);
      if ((a.length > 2 || b.length > 2) && small && !/^(?:or|as)$/.test(a) && b.length > 2 - +(b === 'rs') && known(a) && known(b)) return [a, b];
    }
    return undefined;
  };

  const fix = (w: string): string[] => {
    if (own.has(w)) return [w];
    const alias = SPELLED[w];
    if (alias) return [alias];
    if (inVocabulary(w) || w.length < 4 || singulars(w).some((x) => REAL_WORDS().has(x)) || !/^[a-z]+$/.test(w)) return [w];
    const right = cut(w) ?? [near(w) ?? w];
    // A word of your notes is right, unless it is a day or a small word typed wrong.
    return past.has(w) && !right.every((x) => isFiller().has(x) || isJoin().has(x) || /day$/.test(x)) ? [w] : right;
  };
  return {
    known,
    fix: (w: string) => {
      let f = fixed.get(w);
      if (!f) fixed.set(w, (f = fix(w)));
      return f;
    },
  };
}

// ---------------------------------------------------------------- numbers

/** "2.5 lakh", "rs 500", "five hundred", "1 lakh 20 thousand": each as one word with its value. */
function joinNumbers(words: Word[]): Word[] {
  const out: Word[] = [];
  const next = (i: number, w: string) => words[i]?.w === w && !words[i].cut;
  let i = 0;
  while (i < words.length) {
    const from = i;
    let rs = false;
    // "rs 500". In "roti 10 rs 250" and "bill no 4523 rs 900" it goes with the number after it, in "chai 60 rs samosa" with the one before.
    while (words[i]?.w === 'rs') {
      rs = true;
      i++;
    }
    const n = numberAt(words, i);
    if (!n) {
      // "rs" alone says nothing.
      if (rs) continue;
      out.push(words[i]);
      i++;
      continue;
    }
    i = n.next;
    const num = n.num;
    if (rs) num.rs = true;
    const after = words[i + 1]?.cut ? undefined : numberAt(words, i + 1);
    const paper = /^(?:no|number|num|id|ref|order|invoice|receipt|slip|meter|consumer)$/.test(out[out.length - 1]?.w ?? '');
    if (next(i, 'rs') && !(after && !num.scale && (paper || after.num.value > Math.max(20, num.value)))) {
      num.rs = true;
      while (next(i, 'rs')) i++;
    }
    if (next(i, '%') || next(i, 'percent') || next(i, 'pct')) {
      num.no = 'percent';
      i++;
    } else if (words[i] && !words[i].cut && FOREIGN.test(words[i].w) && !/^cake/.test(words[i + 1]?.w ?? '')) {
      num.no = 'foreign';
      i++;
    }
    let first = words[from];
    if (out.length && FOREIGN.test(out[out.length - 1].w) && !first.cut) {
      num.no = 'foreign';
      first = out.pop() ?? first;
    }
    out.push({ ...first, end: words[i - 1].end, w: `${num.value}`, n: num });
  }
  return out;
}

function numberAt(words: Word[], at: number): { num: Num; next: number } | undefined {
  const first = words[at];
  if (!first) return undefined;
  const scaleAt = (i: number) => {
    const x = words[i];
    if (!x || x.cut || x.n) return undefined;
    const s = SCALE[x.w];
    // "5 m" is metres, "k electric" a company, "lack" a word of its own.
    if (!s || (x.w === 'm' && !x.tight) || (x.w === 'k' && /^electric/.test(words[i + 1]?.w ?? ''))) return undefined;
    return s;
  };
  /** One number and its scales: "1 lakh 20 thousand", "two thousand five hundred". */
  let i = at;
  let total = 0;
  let part = 0;
  let scale: number | undefined;
  let any = false;
  let digits = false;
  let metres = false;
  let num: Num = { value: 0 };
  for (;;) {
    const x = words[i];
    if (!x || (x.cut && i > at)) break;
    if (x.n && !x.n.no && !x.n.small) {
      if (any) {
        // "2 thousand 500", "1 lakh 20 thousand": the smaller part belongs to the larger one, unless it counts something.
        const s = scaleAt(i + 1);
        const v = x.n.value;
        if (!scale || scale < 1000 || part || v * (s ?? 1) >= scale || x.n.comma || words[i - 1].w === 'k' || (!s && (v < 100 || isUnit(words[i + 1]?.w)))) break;
      }
      num = any ? num : { ...x.n };
      part = x.n.value;
      any = digits = true;
      i++;
      continue;
    }
    if (x.n) {
      if (any) break;
      return { num: { ...x.n }, next: i + 1 };
    }
    const v = NUMBERS[x.w];
    if (v !== undefined && !(digits && part)) {
      // "four fifty" is 450 and "twelve fifty" 1,250; "twenty five" is 25.
      if (part > 0 && part < 100 && v >= 10) part = part * 100 + v;
      else if (part > 0 && (part % 10 !== 0 || v >= 10)) break;
      else part += v;
      any = true;
      i++;
      continue;
    }
    // "a thousand", "half a lakh", "one and a half thousand", "1 and half lakh".
    const half = (j: number) => (words[j]?.w === 'half' ? j + 1 : words[j]?.w === 'a' && words[j + 1]?.w === 'half' ? j + 2 : 0);
    const h = x.w === 'half' ? i + 1 : any && x.w === 'and' ? half(i + 1) : 0;
    if (h) {
      const j = words[h]?.w === 'a' ? h + 1 : h;
      if (scaleAt(j)) {
        part += 0.5;
        any = true;
        i = j;
        continue;
      }
      break;
    }
    if (!any && x.w === 'a' && (scaleAt(i + 1) ?? 0) >= 100 && words[i + 1].w !== 'm') {
      part = 1;
      any = true;
      i++;
      continue;
    }
    const s = scaleAt(i);
    if (s && (any || (s >= 100 && x.w.length > 1 && (x.w === 'hundred' || x.w === 'thousand')))) {
      if (s === 100) part = (part || 1) * 100;
      else {
        if (!part && total) break;
        total += (part || 1) * s;
        part = 0;
      }
      scale = Math.max(scale ?? 0, s);
      metres = x.w === 'm';
      any = true;
      i++;
      continue;
    }
    // "two thousand and five hundred"
    if (x.w === 'and' && scale && scale >= 1000 && !part && (words[i + 1]?.n || NUMBERS[words[i + 1]?.w ?? ''] !== undefined) && scaleAt(i + 2)) {
      i++;
      continue;
    }
    break;
  }
  if (!any) return undefined;
  const value = Math.round((total + part) * 1000) / 1000;
  if (!digits) return { num: { value, ...(scale ? { scale } : {}), ...(!scale && value < 20 ? { small: true } : {}) }, next: i };
  return { num: { ...num, value, ...(scale ? { scale, sum: undefined } : {}), ...(metres ? { metres } : {}) }, next: i };
}

// ---------------------------------------------------------------- the reader

/** "x 3" and "500 into 3": times, when a number stands on both sides. */
const TIMES = /^(?:x|into|times)$/;

/** Reads a text into words. Make it once per book: it remembers every word it put right. */
export function wordReader(book: OwnWords): { read: (text: string) => Word[]; known: (w: string) => boolean } {
  const { fix, known } = speller(book);
  const isWord = (w: string) => known(w) || w in SPELLED;
  return {
    known,
    read: (text) => {
      const words: Word[] = [];
      for (const p of pieces(text, isWord)) {
        if (p.n || p.day || p.clock || p.code || !/^[a-z]/.test(p.w)) {
          words.push(p);
          continue;
        }
        const f = fix(p.w);
        if (f.length === 1) words.push({ ...p, w: f[0] });
        else words.push({ ...p, end: p.at + f[0].length, w: f[0] }, { at: p.at + f[0].length, end: p.end, w: f[1], tight: true });
      }
      // "500 form ali", "form hbl": from. An admission form stays one.
      words.forEach((x, i) => {
        if (x.w === 'form' && i + 1 < words.length && !words[i + 1].n && (i === 0 || words[i - 1].n || lookUp(sorts(), [words[i - 1].w], 0)) && !/^(?:fee|for|and)/.test(words[i + 1].w)) x.w = 'from';
      });
      const all = joinNumbers(words);
      for (let i = 1; i + 1 < all.length; i++) {
        const [a, x, b] = [all[i - 1], all[i], all[i + 1]];
        if (!TIMES.test(x.w) || !a.n || !b.n || a.n.no || b.n.no || (x.w === 'into' && all[i + 2] && !all[i + 2].cut)) continue;
        const sum = `${a.n.value}*${b.n.value}`;
        const v = evalExpr(sum);
        if (v) all.splice(i - 1, 3, { ...a, end: b.end, w: `${v / 100}`, n: { value: v / 100, sum } });
      }
      return all;
    },
  };
}
