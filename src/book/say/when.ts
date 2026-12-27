// The day and the time a typed sentence names (say.ts): "yesterday", "on friday", "12 dec",
// "24/12", "two days ago", "9:30 pm".
import { addDays, daysIn, iso, parts, weekday } from '../calc';
import type { Word } from './spell';
import { isFiller, things } from './words';

/** Words of a sentence, from the first to the one after the last. */
export interface Span {
  from: number;
  to: number;
}
interface Named extends Span {
  /** The first word that says it, after "on the". */
  lit: number;
}

/** The words with one space between them, and which words a pattern covers. */
export function lineOf(words: Word[], say: (w: Word, i: number) => string = (w) => w.w) {
  const starts: number[] = [];
  let s = '';
  words.forEach((w, i) => {
    if (i) s += ' ';
    starts.push(s.length);
    s += say(w, i) || '.';
  });
  const wordAt = (at: number) => {
    let i = starts.length - 1;
    while (i > 0 && starts[i] > at) i--;
    return i;
  };
  const spanOf = (m: RegExpMatchArray): Span => ({ from: wordAt(m.index ?? 0), to: wordAt((m.index ?? 0) + Math.max(m[0].length - 1, 0)) + 1 });
  return {
    s,
    before: (i: number) => s.slice(0, Math.max(0, starts[i] - 1)),
    after: (i: number) => s.slice(starts[i + 1] ?? s.length),
    between: (from: number, to: number) => (from < to ? s.slice(starts[from], (starts[to] ?? s.length + 1) - 1) : ''),
    find: (re: RegExp) => {
      const m = re.exec(s);
      return m ? { ...spanOf(m), m } : undefined;
    },
    all: (re: RegExp) => [...s.matchAll(re)].map((m) => ({ ...spanOf(m), m })),
  };
}

/** A whole word or phrase of a line, never a part of a longer word. */
export const phrase = (body: string, flags = '') => new RegExp(`(?<![^ ])(?:${body})(?![^ ])`, flags);

const MON = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const MONTH_NO = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_FULL = 'sunday|monday|tuesday|wednesday|thursday|friday|saturday';
const DAY_ANY = `${DAY_FULL}|sun|mon|tues?|wed|thu(?:rs?)?|fri|sat`;
const DAY_NO = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const COUNT: Record<string, number> = { a: 1, 'a couple of': 2, 'couple of': 2 };
const PART_OF_DAY = '(?:(?: at| in)?(?: the)?(?: early| late)? (?:morning|afternoon|evening|night|noon))?';
/** "sunday bazaar", "friday prayer": the name of something, not its day. */
const NOT_A_DAY = '(?! (?:bazaa?r|market|sale|sales|prayers?|namaz|brunch|deal|offer|special|league|school|class|classes|church|magazine))';

const dateOf = (y: number, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m) ? iso(y, m, d) : undefined);

/** The day has not come yet: "fee due 5 jan", "booked a hotel 5 jan". */
const COMING = phrase('due|will|next|coming|upcoming|booking|booked|reservation|appointment|advance|flight|tickets?|last date|deadline');

/** A day and a month with no year: the latest one that was. `ahead`: or one that comes in less than two months. */
function nearest(m: number, d: number, now: string, ahead: boolean): string | undefined {
  const [y] = parts(now);
  const limit = ahead ? addDays(now, 60) : now;
  return [y + 1, y, y - 1].map((v) => dateOf(v, m, d)).find((x) => x && x <= limit);
}
const monthNo = (name: string) => MONTH_NO.indexOf(name.slice(0, 3)) + 1;
const MONTH = new RegExp(`^(?:${MON})$`);
export const isMonth = (w = '') => MONTH.test(w);

export function findDay(words: Word[], now: string): (Named & { date: string }) | undefined {
  const line = lineOf(words);
  const [year, month, day] = parts(now);
  const one = (body: string, find: (m: RegExpMatchArray, from: number) => string | undefined) => {
    for (const { from, to, m } of line.all(phrase(body, 'g'))) {
      // Not over a comma: "12, dec bill".
      if (words.slice(from + 1, to).some((w) => w.cut && !w.n)) continue;
      const date = find(m, from);
      let lit = from;
      while (lit < to - 1 && /^(?:on|the|of|at|since|by|this|dated?|due)$/.test(words[lit].w)) lit++;
      if (date) return { from, to, lit, date };
    }
    return undefined;
  };
  const coming = COMING.test(line.s);
  /** `at`: where it stands. "Ticket for 5 jan", "valid till 5 jan" is not the day it was paid: that stays in the note. */
  const without = (m: number, d: number, at: number) => {
    const next = nearest(m, d, now, true);
    if (next && next > now && /^(?:for|till|until|upto|before|by)$/.test(words[at - 1]?.w ?? '')) return undefined;
    return coming ? next : nearest(m, d, now, false);
  };
  // A year only when it is this one, the last or the next: "12 dec 2000 lunch" is Rs 2,000.
  const withYear = (y: string | number, m: number, d: number) => (Math.abs(+y - year) <= 1 ? dateOf(+y, m, d) : undefined);
  const back = (name: string) => (weekday(now) - DAY_NO.indexOf(name.slice(0, 3)) + 7) % 7;
  const typed = (): (Named & { date: string }) | undefined => {
    const i = words.findIndex((w) => w.day);
    const [d, m, y] = words[i]?.day ?? [0, 0];
    const date = i < 0 ? undefined : y ? withYear(y, m, d) : without(m, d, i);
    const from = /^(?:on|dated?|of)$/.test(words[i - 1]?.w ?? '') ? i - 1 : i;
    return date ? { from, to: i + 1, lit: i, date } : undefined;
  };
  const ORD = '(\\d{1,2})(?:th)?';

  return (
    one('(?:the )?day before yesterday', () => addDays(now, -2)) ??
    one(`yesterday${PART_OF_DAY}|last night|previous day`, () => addDays(now, -1)) ??
    one(`today${PART_OF_DAY}|tonight|just now|right now|this (?:morning|afternoon|evening)`, () => now) ??
    one('tomorrow', () => addDays(now, 1)) ??
    one(`(\\d{1,2}|${Object.keys(COUNT).join('|')}) (day|week)s? (?:ago|back|before|earlier)`, (m) => addDays(now, -(COUNT[m[1]] ?? +m[1]) * (m[2] === 'week' ? 7 : 1))) ??
    typed() ??
    one(`(?:on |dated? |(?:last|due) date )?(?:the )?${ORD}(?: of)? (${MON}) (20\\d\\d)`, (m) => withYear(m[3], monthNo(m[2]), +m[1])) ??
    one(`(?:on )?(${MON}) ${ORD} (20\\d\\d)`, (m) => withYear(m[3], monthNo(m[1]), +m[2])) ??
    one(`(?:on |dated? |(?:last|due) date )?(?:the )?${ORD}(?: of)? (${MON})`, (m, at) => without(monthNo(m[2]), +m[1], at)) ??
    one(`(?:on )?(${MON}) ${ORD}`, (m, at) => without(monthNo(m[1]), +m[2], at)) ??
    one('last (?:week|sunday week)', () => addDays(now, -7)) ??
    one(`(?:on )?(?:the )?last (?:week )?(${DAY_ANY})${PART_OF_DAY}`, (m) => addDays(now, -(back(m[1]) || 7))) ??
    one(`(?:on )?(?:next|coming) (${DAY_ANY})`, (m) => addDays(now, 7 - back(m[1]))) ??
    one(`(?:on|this|past|since) (${DAY_ANY})${PART_OF_DAY}${NOT_A_DAY}`, (m) => addDays(now, -back(m[1]))) ??
    one(`(?<!black |good )(${DAY_FULL})${PART_OF_DAY}${NOT_A_DAY}`, (m) => addDays(now, -back(m[1]))) ??
    // A short name only at an end or beside a number: "sat" and "sun" are words too.
    one(`(?<=^|\\d )(${DAY_ANY})(?=$| \\d)`, (m) => addDays(now, -back(m[1]))) ??
    // "on 5th", "5th" at an end; not "3rd semester".
    one('on (?:the )?(\\d{1,2})th|(?<=^|\\d )(\\d{1,2})th(?=$)', (m) => {
      const d = +(m[1] ?? m[2]);
      return d <= day ? dateOf(year, month, d) : dateOf(month === 1 ? year - 1 : year, month === 1 ? 12 : month - 1, d);
    })
  );
}

/** "this month", "this week": no day, and nothing for the note. */
export const findPeriod = (words: Word[]): Span | undefined => lineOf(words).find(phrase('this (?:week|month|year)'));

const MORNING = phrase('morning|breakfast|nashta|sehri|fajr');
const EVENING = phrase('dinner|iftari?|evening|night|tonight|supper');

/** "at 5:30 pm", "21:15". `more`: the sentence has another number that is the price, so "at 9" is a time. `all`: the whole sentence, "this morning" too. */
export function findTime(words: Word[], more: (i: number) => boolean, all: string): (Named & { time: [number, number] }) | undefined {
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const at = i > 0 && /^(?:at|@|around|about|by)$/.test(words[i - 1].w) && !/^(?:divided?|split|shared?)$/.test(words[i - 2]?.w ?? '');
    let h: number;
    let min = 0;
    let half: string | undefined;
    let to = i + 1;
    if (w.clock) [h, min, half] = w.clock;
    else if (w.n && !w.n.no && !w.n.rs && !w.n.scale && !w.n.comma && w.n.value >= 1 && w.n.value < 13) {
      h = Math.floor(w.n.value);
      min = Math.round((w.n.value - h) * 100);
      const clock = /^(?:oclock|clock)$/.test(words[to]?.w ?? '');
      const next = words[to];
      // "at 9", "at 9.30": the last word, or before a small one, the price or a thing. "at 9 each" is a price.
      const ends = !next || next.cut || next.n || !next.w || /^(?:from|with|in|for|on|by|and)$/.test(next.w) || things().get(next.w)?.sure || (isFiller().has(next.w) && !/^(?:each|per|rs|only|an?|total)$/.test(next.w));
      if (min > 59 || !(clock || (at && more(i) && ends))) continue;
      if (clock) to++;
    } else continue;
    if (h > 23) continue;
    // "9 at night", "8 in the morning"
    const part = /^ ?(?:(?:at|in) )?(?:the )?(morning|afternoon|evening|night)(?![^ ])/.exec(lineOf(words.slice(to)).s);
    if (part) {
      half = part[1] === 'morning' ? 'a' : h === 12 && part[1] === 'night' ? 'a' : 'p';
      to += part[0].trim().split(' ').length;
    }
    if (half === 'a' || half === 'p') h = (h % 12) + (half === 'p' ? 12 : 0);
    // No am or pm: "lunch at 1:30" and "dinner at 8:30" are after noon. "01:30" is a clock with 24 hours.
    else if (!half && h > 0 && h < 12 && !MORNING.test(all) && (h < 7 || EVENING.test(all))) h += 12;
    return { from: at ? i - 1 : i, to, lit: i, time: [h, min] };
  }
  return undefined;
}
