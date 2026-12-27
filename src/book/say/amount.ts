// The numbers of a typed sentence into one amount (say.ts): which number is the money, and what
// to add or take off. "gave 1000 got 360 back" is 640, "3 kg at 620 per kg" is 1,860 and
// "dinner 4800 split in 4, paid my share" is 1,200.
//
// It never guesses between two answers: no amount is better than a wrong one.
import type { Kind } from '../model';
import { evalExpr, MAX_TOTAL, toKeys } from '../keypad';
import { isUnit, type Word } from './spell';
import { lookUp, singulars, sorts as says, things } from './words';
import { isMonth, lineOf, type Span } from './when';

/** What a number is: the money, how many, the price of one, a percent, or none of these (a year, a room, a phone number). `unclear`: "1 500" is 1,500, or one for 500. */
export type NumberSort = 'price' | 'count' | 'rate' | 'percent' | 'none' | 'unclear';

/** What is known about the words around the numbers. */
export interface Around {
  words: Word[];
  /** Taken already: a date, a time, an account. */
  used: (i: number) => boolean;
  /** Says something: not "the", not "paid". */
  content: (i: number) => boolean;
  /** Something that is bought, and Potli knows it. */
  thing: (i: number) => boolean;
  /** The account that is named there. */
  account: (i: number) => string | undefined;
  year: number;
}

export interface Money {
  /** Paisa. */
  paisa: number;
  /** The sum, when it is not one of the numbers as it was typed: "1000-360". */
  expr?: string;
  /** The words that make the amount. */
  taken: number[];
  /** Words that only say how it was made up: "discount", "split in 4". The note does without them. */
  spare: number[];
  /** Of several things with a price each, the words of the dearest. */
  top?: Span;
}

// ---------------------------------------------------------------- what each number is

const MEASURES = /^(?:kgs?|kilos?|kilograms?|g|gms?|grams?|lit(?:re|er)s?|ltrs?|lit|l|ml|mg|mcg|kms?|kilometers?|gb|tb|mb|[mkg]bps|inch(?:es)?|mah|watts?|w|v|volts?|amps?|tons?|cc|mm|cm|hp|gsm|sq|seaters?|feet|ft|foot|met(?:er|re)s?|marla|kanal|yards?|gaz|days?|hours?|hrs?|min(?:ute)?s?|weeks?|months?|years?|yrs?|people|persons?|pages?|units?|dozens?|tola|maund|miles?)$/;
/** Of a price for each, the note does without these: "5 kg sugar at 150 per kg" is sugar. */
const WEIGHTS = /^(?:kgs?|kilos?|kilograms?|g|gms?|grams?|lit(?:re|er)s?|ltrs?|lit|l|ml|dozens?|people|persons?|hours?|hrs?|days?|nights?|weeks?|months?|units?)$/;
/** The number after these is a name, up to so much: "flat 302", "table 4", "class 5", "iphone 15". */
const NAMED: Record<string, number> = {
  room: 999, flat: 999, house: 999, apartment: 999, apt: 999, plot: 999, street: 99, gali: 99, lane: 99, block: 99, sector: 99, phase: 20, floor: 50, gate: 50, table: 30, seat: 60, platform: 20, route: 99, ward: 99,
  shop: 99, size: 60, class: 12, grade: 12, semester: 12, chapter: 40, part: 12, season: 30, episode: 99, version: 30, series: 30, batch: 40, age: 99, level: 20, iphone: 20, galaxy: 30, windows: 12, office: 99, lab: 20,
  week: 52, day: 31, lecture: 50, section: 20, unit: 99, year: 6, number: 1e9, no: 1e9, num: 1e9, id: 1e9, ref: 1e9, pin: 1e9, code: 1e9, roll: 1e6, slip: 1e9, receipt: 1e9, tracking: 1e9, consumer: 1e9, token: 999,
};
const SLIP = /^(?:order|invoice|receipt|token|slip|meter|consumer|tracking|parcel|booking|bill|account|cheque|challan)$/;
/** "split in 4", "shared between 3", "split 3 ways". */
const SPLIT = /(?<![^ ])(?:split|splitted|splited|divided?|shared?|distributed)(?: (?!\d)[^ ]+){0,3}? (?:(in|into|between|among|amongst|by|with) (\d+)|(\d+) (?:ways?|parts?))(?![^ ])/;

const isPerson = (w: string) => /^[PE]/.test(lookUp(says(), [w], 0)?.value ?? '');
const isPlural = (w = '') => /s$/.test(w) && singulars(w).some((x) => x !== w && things().has(x));

function sortNumbers({ words, used, content, thing, year }: Around): NumberSort[] {
  const free = (i: number) => {
    const n = words[i]?.n;
    return !!n && !n.no && !n.small && n.value > 0 && !used(i);
  };
  const others = (i: number) => words.some((_, j) => j !== i && free(j));
  const parts = lineOf(words).find(SPLIT);
  const split = parts && parts.to - 1 - +!!parts.m[3];
  /** Beside a price that is much larger: "for 5 4500", "7200 for 6". */
  const beside = (i: number, j: number) => free(j) && (words[j].n?.value ?? 0) >= (words[i].n?.value ?? 0) * 10;
  /** "1 500" with nothing before it that is counted: 1,500? "samosa 5 100" is five of them. */
  const pair = (i: number) => {
    const [a, b] = [words[i]?.n, words[i + 1]?.n];
    if (!a || !b || !free(i) || !free(i + 1) || words[i + 1].cut || a.rs || a.scale || a.comma || b.rs || b.scale || b.comma || a.value > 999 || b.value < 100 || b.value > 999 || !Number.isInteger(a.value + b.value)) return false;
    return (a.value === 1 || !(i > 0 && content(i - 1))) && words[i - 1]?.w !== 'for' && !MEASURES.test(words[i + 2]?.w ?? '') && !/^(?:each|per|off|discount|less|tip|delivery)$/.test(words[i + 2]?.w ?? '');
  };

  const first = words.map((w, i): NumberSort => {
    const n = w.n;
    if (!n) return 'none';
    if (n.no === 'percent') return 'percent';
    if (n.no === 'part') return 'count';
    if (n.no || used(i) || n.value <= 0) return 'none';
    if (pair(i) || pair(i - 1)) return 'unclear';
    // Not over a comma. "bill no. 4523" has no comma, only a stop.
    const before = w.cut && !/^(?:no|num)$/.test(words[i - 1]?.w ?? '') ? undefined : words[i - 1];
    // Not a word of the date: "450 day before yesterday" is no 450 days.
    const after = words[i + 1]?.cut || used(i + 1) ? undefined : words[i + 1];
    const sure = n.rs || (n.scale && !n.metres);
    if (n.metres && others(i)) return 'count';
    if (i === split || (n.small && !n.rs)) return 'count';
    if (/^(?:each|per|apiece|ea)$/.test(after?.w ?? '') || (after?.w === 'a' && isUnit(words[i + 2]?.w)) || (after?.w === 'for' && /^(?:each|one)$/.test(words[i + 2]?.w ?? ''))) return 'rate';
    if ((before?.w === 'each' && !words[i - 2]?.n) || (words[i - 2]?.w === 'per' && isUnit(before?.w) && !words[i - 3]?.n) || before?.w === 'rate') return 'rate';
    if (sure || n.comma) return 'price';
    if (before?.w === 'x') return 'count';
    if (isMonth(before?.w) ? Math.abs(n.value - year) <= 1 : isMonth(after?.w) && n.value <= 31) return 'none';
    // "roti 10 rs 250" is ten of them, "fee 2026 1500" is for that year.
    if (before && Number.isInteger(n.value) && ((n.value <= 24 && content(i - 1) && beside(i, i + 1) && !words[i + 1].cut) || (Math.abs(n.value - year) <= 1 && free(i + 1) && !words[i + 1].cut))) return n.value <= 24 ? 'count' : 'none';
    // How many ate: "lunch for 5 4500", "dinner 7200 for 6".
    if (before?.w === 'for' && n.value <= 60 && Number.isInteger(n.value) && (n.value > 12 ? beside(i, i + 1) || beside(i, i - 2) : words.some((_, j) => beside(i, j)))) return 'count';
    if (before && !w.cut && others(i) && (n.value <= (NAMED[before.w] ?? 0) || (SLIP.test(before.w) && n.value > 9999 && n.value % 100 !== 0))) return 'none';
    if (/^(?:no|number|id|ref)$/.test(before?.w ?? '')) return 'none';
    if (after && MEASURES.test(after.w)) return 'count';
    if (after && isUnit(after.w) && n.value <= (/s$/.test(after.w) ? 300 : 60) && Number.isInteger(n.value)) return 'count';
    // "chai 60 samosas 90": the 60 is what the chai cost, no 60 samosas.
    if (n.value >= 20 && thing(i - 1) && words.some((x, j) => j > i && free(j) && (x.n?.value ?? 0) < n.value * 100)) return 'price';
    // "2 shirts", "15 cover": a small number right before a word counts something. "paid 20 parking" does not.
    if (after && content(i + 1) && n.value <= (isPlural(after.w) ? 60 : 20) && (others(i) || isPlural(after.w) || !/^(?:paid|gave|spent|cost|for|of)$/.test(before?.w ?? ''))) return 'count';
    return 'price';
  });
  // "30 litre @ 230", "5 kg at 150": the price of one, when it is known how many. "petrol 1000 @ 268" too.
  return first.map((sort, i) => {
    // "notebooks 5 60 each"
    if (sort === 'price' && first[i + 1] === 'rate' && !words[i + 1].cut && Number.isInteger(words[i].n?.value) && (words[i].n?.value ?? 0) <= 100 && !words[i].n?.rs) return 'count';
    if (sort !== 'price' || !words[i - 1]) return sort;
    const counted = first.some((x, j) => x === 'count' && j < i && MEASURES.test(words[j + 1]?.w ?? ''));
    if (words[i - 1].w === '@' && first.some((x, j) => j !== i && (x === 'price' || x === 'count'))) return 'rate';
    return words[i - 1].w === 'at' && counted && !first.some((x, j) => j !== i && x === 'price') ? 'rate' : sort;
  });
}

// ---------------------------------------------------------------- what each price is for

const SMALL = '(?: (?:of|was|were|is|for|the|a|an|about|only|just|me|us|him|her|to|in|got|gave|given|paid|amount|by))*';
const before = (body: string) => new RegExp(`(?<![^ ])(?:${body})${SMALL}$`);
const after = (body: string) => new RegExp(`^(?:${body})(?![^ ])`);

const SHARE = [new RegExp('(?<![^ ])(?:my|our)(?: own)? (?:share|part|half|portion|contribution)(?: (?!of$)[a-z\']+){0,4}$'), after('(?:was |is |as )?(?:my|our)(?: own)? (?:share|part|half|portion|contribution)')];
const ONLY = /(?<![^ ])(?:only (?:i )?paid|paid only|just paid|paid just)$/;
const TOTAL = [new RegExp('(?<![^ ])(?:total|totally|altogether|overall|=|sum)(?: (?:bill|amount|cost|price|expense|payment|fee|was|is|of|paid|spent|came|became|comes|to|for|i|we))*$'), after('(?:is |was )?(?:the |in |as )?(?:total|altogether|overall|all together|in all|for all|for everything|for both)')];
const CHANGE = [before('change|got back|gave (?:me )?back|given back|sent (?:me )?back|received back|took back|returned?|refunded'), after('back|change|returned?')];
const DISCOUNT = [before('discount|discounted|less|minus|off|voucher|concession|coupon|cut|deducted?'), after('off|discount|discounted|less|voucher|concession|rebate|coupon|cut|deducted?')];
const PERCENT_OFF = /(?<![^ ])(?:off|discount|discounted|less|concession)(?![^ ])/;
const FINAL = /(?<![^ ])after (?:the |a )?(?:[^ ]+ )?(?:discount|off|less|concession)(?![^ ])/;
const EXTRA = [before('tip|tipped|delivery|delivery charges?|delivery fee|service charges?|tax|gst|extra|packing|shipping|plus'), after('(?:as |for )?(?:a |the )?(?:tip|delivery|service charges?|tax|gst|extra|shipping|packing)')];
const INSIDE = /(?<![^ ])(?:including|incl|inclusive|included)(?: [^ ]+){0,3}$/;
const LEFT = [before('remaining|left|pending|due|balance|outstanding|rest|owes?|still'), after('(?:is |are |still )?(?:remaining|left|pending|due|outstanding|later|to go|to be paid|remains?|still)')];
const PAID_REST = /(?<![^ ])(?:paid|gave|sent|cleared|given)(?: (?:the|my|his|her))* (?:remaining|pending|due|dues|rest|balance|outstanding)(?: [a-z]+){0,2}$/;
const WHOLE = /(?<![^ ])#(?: (?:only|cash|advance|paid|out))* (?:of(?: (?:the|my|a|total|his|her|that|full|whole|their|our|amount))*|from(?: (?:the|my|that|total|his|her|their))+)$/;
const HALF_OF = /(?<![^ ])half of(?: (?:the|my|a|total|bill|amount))*$/;
const OLD = /(?<![^ ])(?:was|were|instead of|originally|original|actual|actually|reduced from|down from|market price|worth)(?: (?:price|for|of|around|about|was))*$/;
/** "4800 were 8000": nothing but this between the two. */
const OLDER = new RegExp(`^${OLD.source}`);
const NOTE = after('notes?');
/** A part that is paid now: "total 50000 advance 5000", "fee 45000 first installment 15000". */
const ADVANCE = [before('advance(?: payment)?|token(?: money)?|down payment|(?:first|second|third|last|\\d+th) installment|(?<=# )installment'), after('(?:as |in |for )?(?:an )?advance')];
const PAID = /(?<![^ ])(?:paid|pay|gave|given|sent|deposited|transferred|submitted|got|bought|spent|now|cost|sale price|final price)(?: (?:it|them|him|her|only|just|cash|back|in|for|the|at|i))*$/;
/** "bill was 3450 gave 5000" */
const BILL_WAS = /(?<![^ ])(?:bill|price|cost|costs|costed|was|were|is)(?: (?:was|were|is|of|for|only|just|rs))*$/;
const HANDED = /(?<![^ ])(?:gave|given|give|handed)(?: (?:him|her|them|the|a|cash|over))*$/;
/** "dinner 6000 friends paid 4500", "paid 6000 ali gave me 1500": a part of it came from somebody else. */
const THEIRS = /([^ ]+) (?:paid(?: (?:me|us|only|back))*|(?:gave|sent|returned)(?: back)? (?:me|us|back)(?: back)?)$/;
const INCOME = /(?<![^ ])(?:gave me|sent me|paid me|got|received|salary|earned|sold|sale|sales|borrowed)(?![^ ])/;
/** "rent 30000 20000 paid" */
const PAID_NEAR = [PAID, after('paid(?! #)')];
const HALVES = /(?<![^ ])(?:half half|fifty fifty|half and half|equally with|went dutch|(?:split|splitted|shared)(?: (?:it|the|bill|this|#|rs|dinner|lunch|cost))* with (?!\d))/;
/** After the price: "camera 50000 half paid". */
const HALF_PAID = /(?<![^ ])(?:paid (?:only )?half|half (?:is )?paid)(?![^ ])/;
/** "i paid only my share", "my part". */
const MINE = /(?<![^ ])(?:my|our|mine)(?: own)? (?:share|part|half|portion|contribution)(?![^ ])|(?<![^ ])(?:paid only|only paid)(?![^ ])/;
/** Said of the price after it. The words of a price stand before it, then. */
const LEADS = /^(?:paid|pay|gave|give|given|sent|spent|bought|got|received|took|sold|total|now)$/;
/** Said of a number: it was handed over, it is the price. */
const LIKELY = /(?<![^ ])(?:for|of|cost|costs|costed|was|is|=|paid|spent|got|received|sent|gave|moved|transferred|withdrew|deposited|salary|worth|total)$/;

export type Role = '' | 'share' | 'total' | 'change' | 'discount' | 'extra' | 'inside' | 'left' | 'whole' | 'old' | 'note' | 'advance' | 'paid';

/** Every number of a sentence, and what it is there for. */
export interface Numbers {
  sorts: NumberSort[];
  /** Of the prices, by their place. */
  roles: Map<number, Role>;
  /** The words before a price, without the one that is said of the price before. */
  front: (i: number) => string;
}

/** Words that say what a number is for, with little ones between them. The note does without them. */
const SAYS_ROLE = /^(?:my|remaining|left|pending|due|balance|outstanding|rest|later|instead|original|originally|actual|actually|reduced|including|incl|inclusive|included|total|note|notes|owed|owes|change|back|discount|discounted|off|less|minus|voucher|extra|plus|tip|tipped|delivery|charges?|fee|tax|gst|packing|shipping|each|per)$/;
const LITTLE = /^(?:the|a|an|of|in|is|was|for|and|with|as|at|he|she|they|@)$/;
/** "total bill 5500" */
const TOTAL_OF = /^(?:bill|amount|cost|price|expense|payment)$/;

/** One number of the sum, in rupees, and how it is written in it. */
interface Part {
  i: number;
  v: number;
  sum: string;
  /** The other words it took: how many, "each". */
  with: number[];
}

const toPaisa = (rupees: number): number | undefined => {
  const v = Math.round(rupees * 100);
  return v > 0 && v <= MAX_TOTAL ? v : undefined;
};
const keys = (rupees: number) => toKeys(Math.round(rupees * 100));

const places = (sorts: NumberSort[], sort: NumberSort) => sorts.flatMap((s, i) => (s === sort ? [i] : []));
const lineWith = (words: Word[], sorts: NumberSort[]) => lineOf(words, (w, i) => (sorts[i] === 'price' ? '#' : sorts[i] === 'percent' ? '%' : sorts[i] === 'count' ? 'q' : w.w));

export function readNumbers(a: Around): Numbers {
  const sorts = sortNumbers(a);
  const { words } = a;
  const prices = places(sorts, 'price');
  const line = lineWith(words, sorts);
  const value = (i: number) => words[i].n?.value ?? 0;
  const roles = new Map<number, Role>();
  const bigger = (i: number) => prices.some((j) => j !== i && value(j) > value(i));
  const notMost = (i: number) => prices.some((j) => j !== i && value(j) >= value(i));

  // A word between two prices is said of one of them. In "lunch 1800 tip 200" every price comes
  // after its words, so the tip is the 200. "200 tip 1800 lunch" starts with a price: there the tip
  // is the one before.
  const led = new Map<number, boolean>();
  const start = (k: number) => {
    const p = prices[k - 1];
    return p === undefined ? 0 : led.get(p) || words[p + 1].cut ? p + 1 : p + 2;
  };
  prices.forEach((i, k) => led.set(i, words.some((w, j) => j >= start(k) && j < i && (a.content(j) || LEADS.test(w.w)))));
  const front = (i: number) => {
    const k = prices.indexOf(i);
    return start(k) <= prices[k - 1] + 1 || !k ? line.before(i) : line.between(start(k), i);
  };
  /** `can`: which prices it can be said of. No tip is larger than the bill. */
  const hit = ([near, far]: RegExp[], i: number, can: (i: number) => boolean) => {
    if (!can(i)) return false;
    const k = prices.indexOf(i);
    const [p, q] = [prices[k - 1], prices[k + 1]];
    const follows = (j: number) => !words[j + 1]?.cut && !!far?.test(line.after(j));
    if (near.test(line.before(i)) && !(p !== undefined && !led.get(p) && can(p) && follows(p))) return true;
    return follows(i) && !(q !== undefined && led.get(i) && can(q) && near.test(line.before(q)));
  };
  /** A part of the price before it, paid by somebody else. It is taken off like change that came back. */
  const theirs = (p: number | undefined, i: number) => {
    const who = p !== undefined && value(p) > value(i) && !INCOME.test(line.before(p)) ? THEIRS.exec(line.between(p + 1, i))?.[1] : undefined;
    return !!who && isPerson(who);
  };
  for (const [k, i] of prices.entries()) {
    const prev: number | undefined = prices[k - 1];
    const [all, b] = [line.before(i), front(i)];
    // "shoes were 6000 got them for 4500", but not "fee was 2500 and medicine 1850".
    const next = prices[k + 1];
    const later = next !== undefined && value(next) < value(i) && !words.some((w, j) => j > i && j < next && a.content(j) && !SAYS_ROLE.test(w.w));
    const role: Role =
      prices.length < 2 ? ''
      : WHOLE.test(all) ? 'whole'
      : hit(SHARE, i, notMost) || ONLY.test(b) ? 'share'
      : hit(CHANGE, i, bigger) || theirs(prev, i) ? 'change'
      : hit(DISCOUNT, i, bigger) && !FINAL.test(all) ? 'discount'
      : INSIDE.test(all) ? 'inside'
      : hit(TOTAL, i, (j) => !bigger(j)) ? 'total'
      : PAID_REST.test(b) ? 'paid'
      : hit(LEFT, i, () => true) ? 'left'
      : hit(ADVANCE, i, bigger) ? 'advance'
      : NOTE.test(line.after(i)) ? 'note'
      : hit(EXTRA, i, notMost) ? 'extra'
      : (later && OLD.test(all)) || (prev !== undefined && value(prev) < value(i) && OLDER.test(line.between(prev + 1, i))) ? 'old'
      : PAID.test(b) || (bigger(i) && hit(PAID_NEAR, i, bigger)) ? 'paid'
      : '';
    roles.set(i, role);
  }
  // "ali owed 5000 returned 3000": nothing was handed over that this is the change of.
  const given = prices.some((i) => /^(?:|paid|note|total)$/.test(roles.get(i) ?? '') && !bigger(i));
  if (!given) for (const [i, role] of roles) if (role === 'change') roles.set(i, 'paid');
  return { sorts, roles, front };
}

export function findMoney(a: Around, { sorts, roles, front }: Numbers, kind: Kind): Money | undefined {
  if (sorts.includes('unclear')) return undefined;
  const { words, year } = a;
  const prices = places(sorts, 'price');
  const line = lineWith(words, sorts);
  const value = (i: number) => words[i].n?.value ?? 0;
  const spare: number[] = [];
  /** Words the note does without, when they stand where the sum was made. */
  const drop = (re: RegExp) => line.all(new RegExp(re.source, 'g')).forEach(({ from, to }) => {
    for (let i = from; i < to; i++) if (!words[i].n) spare.push(i);
  });
  /** "tip", "of the total bill": the words around a number that say what it is for. */
  const strip = (i: number) => {
    const says = (j: number) => SAYS_ROLE.test(words[j].w) || (words[j].w === 'service' && /^charges?$/.test(words[j + 1]?.w ?? '')) || (roles.get(i) === 'total' && TOTAL_OF.test(words[j].w));
    for (const step of [-1, 1]) {
      let list: number[] = [];
      for (let j = i + step; words[j] && !words[j].n && !words[Math.max(j, j - step)].cut && (says(j) || LITTLE.test(words[j].w)); j += step) {
        list.push(j);
        if (says(j)) spare.push(...list.splice(0));
      }
    }
  };
  const part = (i: number): Part => ({ i, v: value(i), sum: words[i].n?.sum ?? keys(value(i)), with: [] });
  const done = (parts: Part[], v: number, sum?: string, top?: Span): Money | undefined => {
    const paisa = toPaisa(v);
    if (!paisa) return undefined;
    const expr = [sum ?? (parts.length === 1 ? parts[0].sum : '')].find((s) => /[+\-*/]/.test(s));
    const taken = parts.flatMap((p) => [p.i, ...p.with]);
    // The other numbers are not for the note either: "of 3500", "remaining 15000", "@ 268".
    for (const i of [...prices, ...places(sorts, 'rate')]) {
      if (!taken.includes(i)) spare.push(i);
      const role = roles.get(i);
      if (role !== '' && role !== 'paid' && !(role === 'advance' && taken.includes(i))) strip(i);
    }
    return { paisa, ...(expr && evalExpr(expr) === paisa ? { expr } : {}), taken, spare, ...(top ? { top } : {}) };
  };
  drop(FINAL);

  // ---- the price of one, and how many
  const counts = places(sorts, 'count').filter((i) => value(i) > 0);
  const rates = places(sorts, 'rate').map((i): Part => {
    const p = part(i);
    for (let j = i + 1; j < words.length && /^(?:each|per|apiece|ea|a)$/.test(words[j].w); j++) {
      p.with.push(j);
      if (words[j].w !== 'each' && isUnit(words[j + 1]?.w)) p.with.push(j + 1);
    }
    if (words[i - 1]?.w === '@' || words[i - 1]?.w === 'each') p.with.push(i - 1);
    if (words[i - 2]?.w === 'per' && !words[i - 3]?.n) p.with.push(i - 1, i - 2);
    // How many: said before it, up to the price before; else after it.
    const last = Math.max(-1, ...[...prices, ...places(sorts, 'rate')].filter((j) => j < i));
    const many = counts.filter((j) => j < i && j > last).pop() ?? counts.find((j) => j > i);
    if (many === undefined) return p;
    if (WEIGHTS.test(words[many + 1]?.w ?? '') && !words[many + 1].cut) spare.push(many + 1);
    return { ...p, v: p.v * value(many), sum: `${keys(value(many))}*${p.sum}`, with: [...p.with, many] };
  });

  if (!prices.length) {
    if (!rates.length) return undefined;
    return done(rates, rates.reduce((t, r) => t + r.v, 0), rates.map((r) => r.sum).join('+'));
  }

  const having = (...r: Role[]) => prices.filter((i) => r.includes(roles.get(i) ?? ''));
  for (const i of having('note')) spare.push(i + 1);

  const share = having('share')[0];
  if (share !== undefined) {
    drop(MINE);
    return done([part(share)], value(share));
  }
  // "1750 of 3500": the first is what was paid.
  const whole = having('whole')[0];
  if (whole !== undefined) {
    const paid = prices.filter((i) => i < whole).pop();
    if (paid !== undefined) return done([part(paid)], value(paid));
  }
  const advance = having('advance')[0];
  if (advance !== undefined) return done([part(advance)], value(advance));

  // ---- what it cost before anything was added or taken off
  const plain = having('', 'paid', 'total');
  const score = (i: number) => {
    const n = words[i].n;
    // "fee 2026 1500": a bare year is the price only when there is no other.
    const base = n?.rs ? 100 : n?.scale ? 40 : n?.comma ? 10 : Math.abs(value(i) - year) <= 1 ? -30 : 0;
    return base + (LIKELY.test(front(i)) || roles.get(i) === 'paid' ? 20 : 0) + (/^(?:for|out of)(?![^ ])/.test(line.after(i)) ? 25 : 0);
  };
  let best = [...(plain.length ? plain : prices)].sort((i, j) => score(j) - score(i) || value(j) - value(i) || i - j)[0];
  // "gave 5000 bill was 3450": the bill, not the notes that were handed over.
  const bill = plain.find((i) => i !== best && value(i) < value(best) && BILL_WAS.test(front(i)));
  if (bill !== undefined && plain.length === 2 && HANDED.test(front(best))) best = bill;
  if (kind === 'transfer') return done([part(best)], value(best));

  const total = having('total')[0];
  const several = plain.length + rates.length > 1 ? itemsOf(a, [...plain.filter((i) => i !== total).map(part), ...rates].sort((x, y) => x.i - y.i)) : undefined;
  let parts: Part[];
  let v: number;
  let sum: string | undefined;
  let top: Span | undefined;
  if (total !== undefined) {
    // "total 20000 paid 5000": a part of it, unless the others are what makes the total.
    const paid = having('paid').filter((i) => value(i) < value(total)).pop();
    const made = several && Math.abs(several.v - value(total)) < 1;
    parts = [part(paid !== undefined && !made ? paid : total)];
    v = parts[0].v;
    top = made ? several?.top : undefined;
  } else if (several) ({ parts, v, sum, top } = several);
  else {
    // "lunch 1200 paid 1000 cash 200 easypaisa": the others are how it was paid.
    const all = plain.reduce((t, i) => t + value(i), 0);
    parts = [part(plain.find((i) => plain.length > 2 && Math.abs(all - 2 * value(i)) < 1) ?? best)];
    v = parts[0].v;
  }

  // ---- what came back, what was taken off, what was added
  const back = having('change');
  if (back.length) {
    const gave = [...plain, ...having('note')].sort((i, j) => value(j) - value(i))[0];
    const change = back.reduce((t, i) => t + value(i), 0);
    if (gave === undefined || value(gave) <= change) return undefined;
    drop(/(?<![^ ])(?:change|returned?|back|me back)(?![^ ])/);
    return done([part(gave), ...back.map(part)], value(gave) - change, [gave, ...back].map((i) => keys(value(i))).join('-'), top);
  }
  const whether = sum ?? parts[0].sum;
  const wrap = (s: string) => (/[+-]/.test(s) ? keys(v) : s);
  const off = having('discount');
  const percent = places(sorts, 'percent').filter((i) => PERCENT_OFF.test(`${line.before(i).split(' ').slice(-2).join(' ')} ${line.after(i).split(' ').slice(0, 2).join(' ')}`));
  if (off.length || percent.length) {
    // The price after it is said too: "500 off, paid 2000", "2500 after discount 2000".
    const full = Math.max(...plain.map(value), v);
    const less = off.length ? full - off.reduce((t, i) => t + value(i), 0) : full * (1 - (value(percent[0]) || 0) / 100);
    const said = having('paid').find((i) => i > (off[0] ?? percent[0])) ?? plain.find((i) => Math.abs(value(i) - less) <= Math.max(1, full / 100) && value(i) < full);
    drop(/(?<![^ ])(?:discounts?|discounted|off|less|minus|voucher|concession|coupon|cut|deducted?)(?![^ ])/);
    spare.push(...percent);
    if (FINAL.test(line.s) || said !== undefined) {
      const end = said ?? [...plain].sort((i, j) => value(i) - value(j))[0] ?? best;
      return done([part(end)], value(end));
    }
    if (less <= 0) return undefined;
    parts = [...parts, ...off.map(part), ...(off.length ? [] : percent.slice(0, 1).map((i) => ({ ...part(i), sum: '' })))];
    sum = off.length ? [whether, ...off.map((i) => keys(value(i)))].join('-') : `${wrap(whether)}*${keys(1 - value(percent[0]) / 100)}`;
    v = off.length ? v - off.reduce((t, i) => t + value(i), 0) : less;
  }
  const extra = kind === 'expense' ? having('extra') : [];
  if (extra.length && total === undefined) {
    parts = [...parts, ...extra.map(part)];
    v += extra.reduce((t, i) => t + value(i), 0);
    sum = [sum ?? parts[0].sum, ...extra.map((i) => keys(value(i)))].join('+');
  }

  // ---- shared with others
  const paidAll = PAID.test(front(best)) && !MINE.test(line.s);
  const cut = lineOf(words).find(SPLIT);
  /** "split with hamza and ali": two others. */
  const others = () => {
    let found = 0;
    for (let j = words.findIndex((w) => w.w === 'with') + 1; j > 0 && words[j] && (words[j].w === 'and' || isPerson(words[j].w)); j++) found += +(words[j].w !== 'and');
    return Math.max(found, 1);
  };
  const halfOf = HALF_OF.test(line.before(best)) || HALF_PAID.test(line.after(best));
  const people = cut ? +(cut.m[2] ?? cut.m[3]) + (cut.m[1] === 'with' ? 1 : 0) : HALVES.test(line.s) ? 1 + others() : halfOf ? 2 : 1;
  if (people > 1 && people < 100 && (!paidAll || halfOf)) {
    if (cut) {
      for (let i = cut.from; i < cut.to + +isUnit(words[cut.to]?.w); i++) spare.push(i);
      parts.push({ i: cut.to - 1 - +!!cut.m[3], v: people, sum: '', with: [] });
    }
    drop(/(?<![^ ])(?:half half|half and half|half|split|splitted|shared|equally|we)(?![^ ])/);
    drop(MINE);
    return done(parts, v / people, `${wrap(sum ?? parts[0].sum)}/${people}`, top);
  }
  if (MINE.test(line.s)) drop(MINE);
  return done(parts, v, sum, top);
}

/**
 * Numbers that are not for the note, each with the word that leads to it: a phone number, "bill no
 * 4523". And what was typed as an amount but is none, when the sentence has no other: "200-300", "$15".
 */
export function notForNote({ words, used }: Around, sorts: NumberSort[], hasMoney: boolean): number[] {
  return words.flatMap(({ n }, i) => {
    if (!n || used(i)) return [];
    let from = i;
    while (/^(?:no|number|num|id|ref|code)$/.test(words[from - 1]?.w ?? '')) from--;
    const paper = SLIP.test(words[from - 1]?.w ?? '') && sorts[i] === 'none' && (!n.no || n.no === 'ref');
    if (paper && !/^(?:invoice|meter|parcel|booking|bill|account|cheque|challan)$/.test(words[from - 1].w)) from--;
    const lone = !hasMoney && (n.no === 'range' || n.no === 'foreign' || sorts[i] === 'unclear');
    return n.no === 'phone' || paper || lone || (!n.no && n.value === 0) ? Array.from({ length: i + 1 - from }, (_, k) => from + k) : [];
  });
}

/**
 * Things with a price each: "chai 60, samosa 90" is 150. Each price needs its own words, before
 * every one or after every one. Between commas and "and" any word will do; without them
 * ("doodh 220 anday 340") only things that are known, so "iphone 15 cover 900" stays 900.
 */
function itemsOf(a: Around, parts: Part[]): { parts: Part[]; v: number; sum: string; top: Span } | undefined {
  const { words, content, thing, used, account } = a;
  const ends = parts.map((p) => ({ from: Math.min(p.i, ...p.with), to: Math.max(p.i, ...p.with) + 1 }));
  /** A comma or an "and" between this price and the one before it. */
  const apart = parts.map((p, k) => {
    if (!k) return true;
    for (let i = ends[k - 1].to; i <= p.i; i++) if (words[i].cut || words[i].w === 'and') return true;
    return false;
  });
  const all = apart.every(Boolean);
  const ok = (from: number, to: number, k: number) => {
    const free = apart[k] && (apart[k + 1] ?? true);
    if (parts[k].v < (all ? 5 : 20)) return false;
    for (let i = from; i < to; i++) if (!used(i) && (free ? content(i) && !words[i].n : thing(i))) return true;
    return false;
  };
  const spans = (first: boolean): Span[] =>
    parts.map((_, k) => (first ? { from: k ? ends[k - 1].to : 0, to: parts[k].i } : { from: ends[k].from, to: ends[k + 1]?.from ?? words.length }));
  for (const list of [spans(true), spans(false)]) {
    // "1000 cash 200 easypaisa": one price, each part from its own account.
    const from = list.map((s) => words.map((_, i) => (i >= s.from && i < s.to ? account(i) : undefined)).find(Boolean));
    const ways = parts.length > 1 && from.every(Boolean) && new Set(from).size === from.length;
    if (!ways && !list.every((s, k) => ok(s.from, s.to, k))) continue;
    const dearest = parts.map((p, k) => ({ v: p.v, k })).sort((x, y) => y.v - x.v)[0].k;
    return { parts, v: parts.reduce((t, p) => t + p.v, 0), sum: parts.map((p) => p.sum).join('+'), top: list[dearest] };
  }
  return undefined;
}
