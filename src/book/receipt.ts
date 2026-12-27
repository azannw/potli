// The text of a photographed receipt into an entry: the total, the date and time, and
// the shop. The phone reads the letters (Receipts.kt, Google's text reader, which works
// on the phone itself); this file only finds what matters in them.
//
// The reader gives lines with their four corners. On a receipt a label and its price are
// usually two lines far apart ("TOTAL" on the left, "1,280.00" on the right), so the
// photo is first made straight and the lines beside each other are put in one row.
import { addDays, daysBetween } from './calc';
import { findWhen, guessCat, titleCase } from './capture';
import { categoryReader, kindOfThings } from './say';
import type { Book } from './model';

/** One line of text: what it says and its corners in pixels, from its top left, clockwise: x, y, x, y, x, y, x, y. */
export interface ReadLine {
  t: string;
  p: number[];
}

export interface Receipt {
  /** Paisa. */
  amount?: number;
  date?: string;
  time?: [number, number];
  shop?: string;
  /** The rows with a price above the total: what was bought. */
  things: string[];
}

// ---------------------------------------------------------------- rows

interface Cell {
  t: string;
  x: number;
  y: number;
  w: number;
  h: number;
  lean: number;
}
export interface Row {
  text: string;
  h: number;
}

const middle = (list: Array<[number, number]>): number => {
  const s = [...list].sort((a, b) => a[0] - b[0]);
  const half = s.reduce((t, [, w]) => t + w, 0) / 2;
  let sum = 0;
  for (const [v, w] of s) {
    sum += w;
    if (sum >= half) return v;
  }
  return 0;
};

/**
 * The page made flat. The top and the bottom of a page lean differently in a photo, and on paper that
 * curls the left and the right do too: "TOTAL" and its price are then not at one height. How far the
 * lines lean is taken as one slope over the whole page (across it, down it, and both), and each line is
 * moved to the height it has on flat paper.
 */
function straight(cells: Cell[]): Cell[] {
  const mid = cells.reduce((t, c) => t + c.x, 0) / cells.length;
  const top = Math.min(...cells.map((c) => c.y));
  const half = Math.max(1, ...cells.map((c) => Math.abs(c.x - mid)));
  const tall = Math.max(1, ...cells.map((c) => c.y - top));
  const all = cells.map((c) => {
    const x = (c.x - mid) / half;
    const y = ((c.y - top) / tall) * 2 - 1;
    return { c, x, y, at: [1, x, y, x * y], lean: Math.tan(c.lean) };
  });
  const long = all.filter(({ c }) => c.w > c.h * 1.5);
  const most = Math.max(1, ...long.map(({ c }) => c.w));
  const k = [0, 0, 0, 0];
  // Each part of the slope in turn, until they fit. A line that leans its own way (a stamp, a short word) counts less and less.
  for (let pass = 0; pass < 40; pass++) {
    const near = 0.03 + 0.3 * 0.8 ** pass;
    for (let i = 0; i < k.length; i++) {
      let up = 0;
      let down = 0.001;
      for (const { c, at, lean } of long) {
        const miss = lean - at.reduce((t, v, j) => t + v * k[j], 0);
        const w = (c.w / most) ** 2 / (1 + (miss / near) ** 2);
        up += w * at[i] * (miss + at[i] * k[i]);
        down += w * at[i] * at[i];
      }
      k[i] = up / down;
    }
  }
  return all.map(({ c, x, y }) => ({ ...c, y: c.y - half * ((k[0] + k[2] * y) * x + ((k[1] + k[3] * y) * x * x) / 2) }));
}

/** The lines as rows from top to bottom, each read from left to right, also from a photo taken at an angle. */
export function toRows(lines: ReadLine[]): Row[] {
  const good = lines.filter((l) => l.t.trim() && l.p.length === 8 && l.p.every(Number.isFinite));
  if (!good.length) return [];
  const lean = (p: number[]) => Math.atan2(p[3] - p[1], p[2] - p[0]);
  const size = (p: number[]) => Math.hypot(p[2] - p[0], p[3] - p[1]);
  // The turn of the whole photo: what most of the text leans, long lines counting more.
  const turn = middle(good.map((l) => [lean(l.p), size(l.p)]));
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const cells: Cell[] = good.map((l) => {
    const cx = (l.p[0] + l.p[2] + l.p[4] + l.p[6]) / 4;
    const cy = (l.p[1] + l.p[3] + l.p[5] + l.p[7]) / 4;
    return {
      t: l.t.trim(),
      x: cx * cos + cy * sin,
      y: cy * cos - cx * sin,
      w: size(l.p),
      h: Math.hypot(l.p[6] - l.p[0], l.p[7] - l.p[1]) || 1,
      lean: lean(l.p) - turn,
    };
  });
  const rows: Cell[][] = [];
  for (const c of straight(cells).sort((a, b) => a.y - b.y)) {
    const row = rows[rows.length - 1];
    const next = row && [...row].sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0];
    const over = row?.some((o) => Math.min(o.x + o.w / 2, c.x + c.w / 2) - Math.max(o.x - o.w / 2, c.x - c.w / 2) > Math.min(o.w, c.w) * 0.4);
    if (next && !over && Math.abs(next.y - c.y) < Math.min(next.h, c.h) * 0.55) row.push(c);
    else rows.push([c]);
  }
  return rows.map((r) => ({
    text: tidyNumbers(
      r
        .sort((a, b) => a.x - b.x)
        .map((c) => c.t)
        .join('  '),
    ),
    h: Math.max(...r.map((c) => c.h)),
  }));
}

// ---------------------------------------------------------------- numbers and labels

// What a reader takes a digit for. Many tills print the zero with a slash: "5,000.00" comes back as "5,eeø.eø".
const LIKE = '[0-9OoøØQDeIl|iSsBZz]';
const toDigits = (w: string) =>
  w.replace(/[OoøØQDe]/g, '0').replace(/[Il|i]/g, '1').replace(/[Ss]/g, '5').replace(/B/g, '8').replace(/[Zz]/g, '2');
const EDGE = '(?![A-Za-z0-9ø])';
/** Three digits after a comma: with a real digit in them, or all of them zeros ("1. Oil" is not 1,011). */
const isGroup = (g: string) => /\d/.test(g) || /^[OoøØQDe]+$/.test(g);
const THOUSANDS = new RegExp(`(?<![A-Za-z0-9ø.,/:-])((?:Rs\\.?|PKR)?)(\\d${LIKE}{0,2}|[Il|])((?: ?[,.] ?${LIKE}{3})+)( ?\\. ?${LIKE}{2})?${EDGE}`, 'gi');
const DECIMALS = new RegExp(`(?<![A-Za-z0-9ø.,/:-])((?:Rs\\.?|PKR)?)(\\d${LIKE}*)( ?[.,] ?${LIKE}{2})${EDGE}`, 'gi');
/** The paisa, read as a piece of its own: "3,286  .50". */
const LOOSE = new RegExp(`(?<=\\d) +(?=\\.${LIKE}{2}${EDGE})`, 'g');
const WHOLE = new RegExp(`(?<![A-Za-z0-9ø.,/:-])(\\d${LIKE}+)(?=$|[ /])`, 'g');

/** The numbers of a row as they were printed: letters back to digits, and no gaps in them ("1, 28O.eo" is 1,280.00). */
function tidyNumbers(t: string): string {
  return t
    .replace(LOOSE, '')
    .replace(THOUSANDS, (all: string, rs: string, first: string, groups: string, cents = '') =>
      groups.split(/[,.]/).slice(1).every((g) => isGroup(g.trim())) ? rs + toDigits(first + groups.replace(/ /g, '')) + toDigits(cents.replace(/ /g, '')) : all,
    )
    .replace(DECIMALS, (_, rs: string, whole: string, cents: string) => rs + toDigits(whole + cents.replace(/ /g, '')))
    .replace(WHOLE, (w) => (w.replace(/\D/g, '').length * 2 >= w.length ? toDigits(w) : w));
}

interface Money {
  /** Paisa, or -1 when nobody can tell. */
  value: number;
  at: number;
  end: number;
  /** Written as money: with paisa, a comma or Rs. */
  sure: boolean;
}

/** More of the number follows, but not readable: "5, xe0". */
const HALF = new RegExp(`^(?: ?[,.] ?${LIKE}{2,3}${EDGE}|[,.][A-Za-zø])`);
/** The numbers of a row that can be money: not a percent, a count or a long reference. */
function moneyIn(t: string): Money[] {
  const out: Money[] = [];
  const re = /(?<![\d#/:-])(?<![\d][.,])((?:rs|pkr)\.?\s*)?(?<![A-Za-z](?<!rs|pkr))(\d{1,3}(?:[.,]\d{3})+|\d{1,2}(?:,\d{2})+,\d{3}|\d+)(?:[.,](\d{1,2}))?(?![\d]|[.,]\d)(\s*\/-|\s*\/=)?(?=\s*(?:pkr|rs)(?![a-z])|[^A-Za-z]|$)/gi;
  for (let m = re.exec(t); m; m = re.exec(t)) {
    const at = m.index;
    const end = at + m[0].length;
    if (/^\s*%/.test(t.slice(end)) || /^[:/-]\d/.test(t.slice(end)) || HALF.test(t.slice(end))) continue;
    // "12 500": twelve things for 500, or 12,500 cut in two. Nobody can tell.
    if (/^ \d{3}(?!\d)/.test(t.slice(end)) && m[2].length <= 3) {
      re.lastIndex = end + 4;
      out.push({ value: -1, at, end: end + 4, sure: true });
      continue;
    }
    const whole = m[2].replace(/[.,]/g, '');
    if (whole.length > 8 || (whole.length > 1 && whole[0] === '0')) continue;
    out.push({ value: +whole * 100 + +(m[3] ?? '').padEnd(2, '0'), at, end, sure: !!(m[1] || m[3] || m[4] || /[.,]/.test(m[2])) });
  }
  return out;
}

/** Lower case, and letters the reader took for digits put back: "T0TAL" is total. Spread letters too: "T O T A L". */
const label = (t: string) =>
  t
    .toLowerCase()
    .replace(/(?<![a-z\d])(?:[a-z] ){3,}[a-z](?![a-z\d])/g, (m) => m.replace(/ /g, ''))
    .replace(/(?<=[a-z])0|0(?=[a-z]{2})/g, 'o')
    .replace(/(?<=[a-z]{2})[1|]/g, 'l')
    .replace(/tota[i1!|]/g, 'total')
    .replace(/[^a-z0-9%&. ]+/g, ' ')
    .replace(/\s+/g, ' ');

// The surest first. "Sub total" and "Total items" are not what was paid.
const TOTALS: Array<[number, RegExp]> = [
  [5, /(?:grand|net|nett|final|bill|invoice|order) total|total (?:payable|due|bill|to pay|incl?\w*)|(?:net|nett|amount|balance|bill|total) (?:payable|due)|net (?:amount|bill|value|sales?)|^ ?nett?(?= ?(?:(?:rs|pkr)[. ]*)?(?:\d|$))|after disc\w*|payable(?: amount)?|to pay/g],
  [4, /total (?:amount|rs|pkr|sales?(?![a-z]| ?tax)|paid|value|price|cost)|amount paid|paid amount|(?<!sub ?)(?<!gross )total(?! ?(?:items?|qty|quantity|pcs|pieces|disc|tax|sales? ?tax|gst|sst|sav|points?|weight|before|articles?|no|per|usd))/g],
  [2, /amount|sale|purchase|gross total|sub ?total|paid/g],
];
const NOT_PAID = /disc|saving|saved|points|change|return|cash ?back|tax|gst|sst|service|charges?|(?<!cof)fee|delivery|items?|qty|quantity|vat|rounding|round off/;
/** The price without the tax, or when it is paid too late. */
const NOT_NOW = /excl|after (?:the )?due/;
const GIVEN = /cash(?!ier| ?back| memo)|tender|received|given|paid by customer/;
/** "Exchange within 7 days" is no change. */
const CHANGE = /^(?!.*(?:within|days?(?![a-z]))).*(?:(?<!ex)change|cash ?back|return(?:ed)?|balance(?! (?:due|payable)))/;
const LESS = /disc|sav(?:ed|ing)|voucher|promo/;
const MORE = /tax|gst|sst|pst|vat|service|charges?|(?<!cof)fee|delivery|tip(?![a-z])/;
const NO_MONEY = /ntn|strn|phone|(?<!ho)tel|mob|cell|uan|invoice (?:no|#)|order (?:no|#)|receipt (?:no|#)|bill (?:no|#)|token|(?<!vege)table|pos id|terminal|tid|mid|batch|auth|rrn|(?<!paki)stan(?!dard)|card no|date|time/;

const MAX = 1_000_000_000; // Rs 10,000,000

function findTotal(rows: Row[]): { amount: number; row: number } | undefined {
  const labels = rows.map((r) => label(r.text));
  const money = rows.map((r) => moneyIn(r.text));
  // The head of the table ("Item  Qty  Rate  Total") names columns, not a total.
  const isHead = (l: string) => (l.match(/(?<![a-z])(?:item|description|product|particulars|qty|quantity|rate|price|unit|disc|amt|amount|total|value|sr|no)(?![a-z])/g)?.length ?? 0) >= 3;
  const onlyNumber = (i: number) => !!money[i]?.length && !/[a-z]{3}/.test(labels[i].replace(/pkr|rs/g, ''));
  const found: Array<{ amount: number; row: number; rank: number }> = [];
  let blank = 0; // the surest word that has no readable number
  labels.forEach((l, i) => {
    if ((isHead(l) && !money[i].some((m) => m.sure)) || NOT_NOW.test(l)) return;
    for (const [rank, re] of TOTALS) {
      const hits = [...l.matchAll(re)];
      if (!hits.length) continue;
      if (rank < 4 && (NOT_PAID.test(l.replace(re, '')) || NO_MONEY.test(l))) continue;
      const last = hits[hits.length - 1];
      // What stands after the words, else the number right under them.
      const share = l.length ? (last.index ?? 0) / l.length : 0;
      const after = money[i].filter((m) => m.at / Math.max(1, rows[i].text.length) >= share - 0.05);
      const pick = after.filter((m) => m.sure).pop() ?? after.pop() ?? (onlyNumber(i + 1) ? money[i + 1].filter((m) => m.sure).pop() : undefined);
      if (pick && pick.value > 0 && pick.value <= MAX) {
        found.push({ amount: pick.value, row: i, rank });
        break;
      }
      // "Balance due 0.00": nothing is left to pay, but that is not what it cost.
      if (rank > 3 && pick?.value !== 0 && l.trim().length <= hits[0][0].length + 5) blank = Math.max(blank, rank);
    }
  });
  // Cash given less the change is what was paid: it settles a doubt.
  const isGiven = labels.map((l, i) => GIVEN.test(l) && !CHANGE.test(l) && money[i].length > 0);
  const change = labels.findIndex((l, i) => CHANGE.test(l) && money[i].length > 0 && isGiven.lastIndexOf(true, i) >= 0);
  const given = change > 0 ? isGiven.lastIndexOf(true, change) : -1;
  const [cash, back] = [given, change].map((i) => money[i]?.at(-1)?.value ?? -1);
  const paid = cash > 0 && back >= 0 ? cash - back : 0;
  const proven = paid > 0 ? found.find((f) => f.rank >= 2 && f.amount === paid) : undefined;
  if (proven) return proven;
  const best = [...found].sort((a, b) => b.rank - a.rank || b.row - a.row)[0];
  if (best && best.rank >= blank) {
    // A discount or a tax under the total, and then the sum itself: "Total 4,000, Disc 400, Cash 3,600" is 3,600.
    let sum = best.amount;
    let last = best;
    for (let i = best.row + 1; i < rows.length; i++) {
      const v = money[i].at(-1)?.value ?? 0;
      if (v <= 0 || NOT_NOW.test(labels[i])) continue;
      if (LESS.test(labels[i])) sum -= v;
      else if (MORE.test(labels[i])) sum += v;
      else if (v === sum && sum !== last.amount) last = { ...best, amount: sum, row: i };
    }
    if (paid === sum && sum !== last.amount) return { amount: paid, row: given };
    // A sub total with a discount or a tax under it, and no sum: that is not what was paid.
    if (best.rank > 2 || sum === last.amount || !/sub ?total|gross/.test(labels[best.row])) return last;
  }
  if (paid > 0 && paid <= MAX) return { amount: paid, row: given };
  // "Net amount" is there but its number is not readable: the gross amount is not it.
  if (blank || best) return undefined;
  // No such word at all (a payment's screenshot, a torn slip): the one number written as money, or the sum
  // of all above it. The dearest thing on a list is not the total.
  const rest = money.flatMap((list, i) => {
    const m = [NO_MONEY, CHANGE, GIVEN, NOT_PAID].some((re) => re.test(labels[i])) ? undefined : list.filter((x) => x.sure && x.value > 0 && x.value <= MAX).pop();
    return m ? [{ amount: m.value, row: i }] : [];
  });
  const most = [...rest].sort((a, b) => b.amount - a.amount || b.row - a.row)[0];
  const above = rest.filter((r) => r.row < most.row).reduce((t, r) => t + r.amount, 0);
  return most && (above === most.amount || rest.every((r) => r.amount === most.amount)) ? most : undefined;
}

// ---------------------------------------------------------------- the date

const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';

function findDate(rows: Row[], now: string): { date?: string; time?: [number, number] } {
  const ago = (d?: string) => (d ? daysBetween(d, now) : NaN);
  // Day first, as here; month first only when it cannot be read the other way (12/24/2026), or when that
  // makes a receipt of this month out of an old one: some tills print 5 December as 12/05/2026.
  const read = (t: string) => {
    const s = t
      .replace(new RegExp(`(?<![A-Za-z0-9ø])2${LIKE}{3}${EDGE}`, 'g'), (y) => (y.replace(/\D/g, '').length > 1 ? toDigits(y) : y))
      .replace(new RegExp(`(?<![A-Za-z0-9ø:])(${LIKE}{1,2}) ?: ?(${LIKE}{2})(?![A-Za-z0-9ø]*[b-df-hj-km-z])`, 'g'), (w) => toDigits(w.replace(/ /g, '')))
      .replace(/ +/g, ' ')
      .replace(/(\d) ?([./-]) ?(?=\d)/g, '$1$2')
      .replace(/(\d) ?[/-] ?(?=[a-z])/gi, '$1-')
      .replace(/([a-z]) ?[/-] ?(\d)/gi, '$1-$2')
      .replace(/(\d)(?:st|nd|rd|th)(?= [a-z]{3})/gi, '$1')
      .replace(/(\d)(?=time)/gi, '$1 ')
      .replace(/(?<!\d)(\d{1,2})\.(\d{1,2})\.(\d{2,4})(?!\d)/g, '$1/$2/$3')
      .replace(/(?<!\d)(20\d{2})[/.](\d{1,2})[/.](\d{1,2})(?!\d)/g, '$1-$2-$3')
      .replace(new RegExp(`(?<![a-z])(${MONTHS})[a-z]*[ .-]*(\\d{1,2})(?:st|nd|rd|th)?,? ?(20\\d{2})`, 'gi'), '$2-$1-$3');
    const w = findWhen(s);
    const us = findWhen(s.replace(/(?<!\d)(\d{1,2})([/-])(\d{1,2})\2(\d{2,4})(?!\d)/g, '$3$2$1$2$4'));
    return !w.date || (ago(us.date) >= 0 && ago(us.date) <= 31 && !(ago(w.date) >= -1 && ago(w.date) <= 60)) ? us : w;
  };
  const seen = rows.map((r, i) => ({ i, l: label(r.text), ...read(r.text) }));
  const ok = seen.filter((s) => {
    if (!s.date || /exp|valid|within|due|mfg|return|until/.test(s.l)) return false;
    // A receipt is from the last year, and not from the future.
    return s.date <= addDays(now, 1) && daysBetween(s.date, now) < 400;
  });
  const best = ok.find((s) => /date/.test(s.l)) ?? ok[0];
  if (!best) return {};
  const time = best.time ?? seen.find((s) => Math.abs(s.i - best.i) <= 2 && s.time)?.time;
  return { date: best.date, ...(time ? { time: time.split(':').map(Number) as [number, number] } : {}) };
}

// ---------------------------------------------------------------- the shop

// Whole words only: "Hotel One" is no telephone and "Broadway Pizza" no road.
const NOT_NAME =
  /(?<![a-z])(?:invoice|receipt|cash memo|bill(?![a-z])|welcome|thank|tel(?![a-z])|(?:tele)?phone|ph(?![a-z])|mob(?:ile)?(?= ?(?:no|\d|$))|cell(?![a-z])|uan|ntn|strn|gst|fbr|pra(?![a-z])|srb|pos(?![a-z])|address|road|street|block|phase|sector|plaza|floor|near|opp|shop (?:no|\d)|branch|date|time|order|table|token|counter|cashier|customer|copy|original|duplicate|dine|take ?away|delivery|qty|price|item|description|total(?! parco)|amount|successful|transaction|sent|received)|www|http|\.com|\.pk/;

function findShop(rows: Row[]): string | undefined {
  let best: { name: string; score: number } | undefined;
  rows.slice(0, 7).forEach((r, i) => {
    const l = label(r.text);
    const letters = r.text.replace(/[^A-Za-z]/g, '').length;
    if (letters < 3 || letters < r.text.replace(/\s/g, '').length * 0.6 || NOT_NAME.test(l) || moneyIn(r.text).some((m) => m.sure)) return;
    // The name is the largest print near the top.
    const score = r.h * (1 - i * 0.08);
    if (!best || score > best.score * 1.05) best = { name: r.text, score };
  });
  if (!best) return undefined;
  const name = best.name
    .replace(/\((?:pvt|private|smc)[^)]*\)|(?<![a-z])(?:pvt|private|smc|ltd|limited)(?![a-z])\.?/gi, '')
    .replace(/(?<![A-Za-z])(?:[A-Z] ){1,}[A-Z](?![A-Za-z])/g, (m) => m.replace(/ /g, ''))
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9)']+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // "AL-REHMAN" is Al-Rehman.
  return name.length >= 2 ? titleCase(name).replace(/(?<=[a-z]-)[a-z]/g, (c) => c.toUpperCase()).slice(0, 40) : undefined;
}

// ---------------------------------------------------------------- reading

export function readReceipt(lines: ReadLine[], now: string): Receipt {
  const rows = toRows(lines);
  const total = findTotal(rows);
  const shop = findShop(rows);
  const things = rows
    .slice(0, total ? total.row : rows.length)
    .filter((r) => moneyIn(r.text).length && /[A-Za-z]{3}/.test(r.text) && !NO_MONEY.test(label(r.text)) && !NOT_PAID.test(label(r.text)))
    .map((r) => r.text.replace(/[\d.,/-]+/g, ' ').replace(/\s+/g, ' ').trim());
  return { ...(total ? { amount: total.amount } : {}), ...findDate(rows, now), ...(shop ? { shop } : {}), things };
}

/** The category of a receipt: the shop's, from your past or by its name, else what most of the things are. */
export function receiptCat(book: Book, r: Receipt): string | undefined {
  const { find, live } = categoryReader(book);
  const cats = live('expense');
  const other = cats.find((c) => c.name.toLowerCase() === 'other')?.id;
  const shop = r.shop ?? '';
  const byShop = shop ? find('expense', shop) : undefined;
  if (byShop && byShop !== other) return byShop;
  for (const name of kindOfThings(r.things) ?? []) {
    const c = cats.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (c) return c.id;
  }
  return byShop ?? guessCat(book, { kind: 'expense', merchant: shop || undefined });
}
