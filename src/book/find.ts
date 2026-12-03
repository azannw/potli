// One search for the whole app: Activity's search and a group's payments.
//
// What is typed is read once into parts, and an entry is found when EVERY part
// matches it ("dinner 300" is a dinner of 300). Each part is one of:
//   a time    "2:03 pm", "2:03pm", "2.03 p.m.", "14:03", "2pm", "2 pm"
//   a date    "3 dec", "dec 3", "3rd december 2026", "3/12", "3-12-26", "2026-12-03", "dec", "december 2026"
//   a day     "thu", "thursday", "today", "yesterday"
//   an amount "36", "1,200", "55.5", "rs 55", "55rs", "pkr55"
//   a word    anything else, found inside the note, category, account, names, place
// A month, a day name or an amount also counts when it is simply in the words
// ("may" in "May rent", "36" in "Room 36"), so reading it as a date never hides a note.

/** What a search can see in one entry. */
export interface Findable {
  /** The words shown for it: note, category, account, names, place. */
  texts: string[];
  /** Every figure shown for it, in paisa: the amount, and your share or what you get back. */
  amounts: number[];
  /** YYYY-MM-DD */
  date: string;
  /** ms: its time, when it has one. */
  at?: number;
}

type Part =
  | { kind: 'word'; text: string }
  | { kind: 'amount'; whole: string; cents?: string; text: string }
  | { kind: 'date'; d?: number; m?: number; y?: number; text?: string }
  | { kind: 'weekday'; day: number; text: string }
  | { kind: 'day'; date: string; text: string }
  | { kind: 'time'; h: number; min?: number; half?: 'am' | 'pm' };

const MONTH = String.raw`(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)`;
const ORD = String.raw`(?:st|nd|rd|th)?`;
const WEEKDAYS: Array<[number, string[]]> = [
  [0, ['sun', 'sunday']],
  [1, ['mon', 'monday']],
  [2, ['tue', 'tues', 'tuesday']],
  [3, ['wed', 'weds', 'wednesday']],
  [4, ['thu', 'thur', 'thurs', 'thursday']],
  [5, ['fri', 'friday']],
  [6, ['sat', 'saturday']],
];

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthOf = (word: string) => MON.indexOf(word.slice(0, 3)) + 1;
const validDay = (d: number, m: number) => m >= 1 && m <= 12 && d >= 1 && d <= 31;
const fullYear = (y?: string) => (!y ? undefined : y.length === 2 ? 2000 + Number(y) : Number(y));

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Today in this phone's time zone, as YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** What was typed, read into parts. Empty when nothing was typed. */
export function readQuery(query: string, today = localToday()): Part[] {
  let s = ` ${query
    .toLowerCase()
    .replace(/\b([ap])\.\s?m\.?/g, '$1m')
    .replace(/\s+/g, ' ')
    // "3 600" is one figure, its thousands set apart by a space.
    .replace(/(?<![\d,.])\d{1,3}(?: \d{3})+(?![\d,.:])/g, (m) => m.replace(/ /g, ''))} `;
  const parts: Part[] = [];
  // Each match is taken out of the text, so its pieces are not read again as words.
  const take = (re: RegExp, make: (m: RegExpExecArray) => Part | null) => {
    s = s.replace(re, (...args) => {
      const m = args.slice(0, -2) as unknown as RegExpExecArray;
      const part = make(m);
      if (!part) return m[0];
      parts.push(part);
      return ' ';
    });
  };

  // Times first: "2:03 pm", "2.03pm", "14:03", "2 pm".
  take(/(?<![\d,.:])(\d{1,2})[:.](\d{2})\s?(am|pm)(?![a-z])/g, (m) => {
    const h = Number(m[1]);
    return h >= 1 && h <= 12 && Number(m[2]) < 60 ? { kind: 'time', h, min: Number(m[2]), half: m[3] as 'am' | 'pm' } : null;
  });
  take(/(?<![\d,.:])(\d{1,2}):(\d{2})(?![\d:])/g, (m) => {
    const h = Number(m[1]);
    return h <= 23 && Number(m[2]) < 60 ? { kind: 'time', h, min: Number(m[2]) } : null;
  });
  take(/(?<![\d,.:])(\d{1,2})\s?(am|pm)(?![a-z])/g, (m) => {
    const h = Number(m[1]);
    return h >= 1 && h <= 12 ? { kind: 'time', h, half: m[2] as 'am' | 'pm' } : null;
  });

  // Dates.
  take(/(?<![\d,.])(\d{4})-(\d{1,2})-(\d{1,2})(?![\d])/g, (m) =>
    validDay(+m[3], +m[2]) ? { kind: 'date', y: +m[1], m: +m[2], d: +m[3] } : null,
  );
  // Day first, as Pakistan writes it: "3/12", "03-12-2026", "3.12.26" (a dot only with a year: "3.12" is an amount).
  take(/(?<![\d,.])(\d{1,2})([/-])(\d{1,2})(?:\2(\d{4}|\d{2}))?(?![\d.,])/g, (m) =>
    validDay(+m[1], +m[3]) ? { kind: 'date', d: +m[1], m: +m[3], y: fullYear(m[4]) } : null,
  );
  take(/(?<![\d,.])(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?![\d.,])/g, (m) =>
    validDay(+m[1], +m[2]) ? { kind: 'date', d: +m[1], m: +m[2], y: fullYear(m[3]) } : null,
  );
  take(new RegExp(String.raw`(?<![\d,.])(\d{1,2})${ORD}\s?(?:of\s)?${MONTH}(?![a-z])(?:,?\s(\d{4}))?`, 'g'), (m) => {
    const mo = monthOf(m[2]);
    return validDay(+m[1], mo) ? { kind: 'date', d: +m[1], m: mo, y: fullYear(m[3]) } : null;
  });
  take(new RegExp(String.raw`(?<![a-z])${MONTH}\s?(\d{1,2})${ORD}(?![\d,.])(?:,?\s(\d{4}))?`, 'g'), (m) => {
    const mo = monthOf(m[1]);
    return validDay(+m[2], mo) ? { kind: 'date', d: +m[2], m: mo, y: fullYear(m[3]) } : null;
  });
  take(new RegExp(String.raw`(?<![a-z])${MONTH}(?![a-z])(?:,?\s(\d{4}))`, 'g'), (m) => ({ kind: 'date', m: monthOf(m[1]), y: +m[2] }));

  // What is left: one word at a time. "rs", "pkr" next to an amount only say it is money.
  for (const raw of s.trim().split(' ')) {
    // Punctuation around a word goes (any script: an Urdu note is searched as it is).
    const w = raw.replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
    if (!w || ['rs', 'pkr', 'rupees', 'rupee'].includes(w)) continue;
    const money = /^(?:rs\.?|pkr)?(\d[\d,]*)(?:\.(\d{0,2}))?(?:rs|pkr)?$/.exec(w);
    if (money) {
      parts.push({ kind: 'amount', whole: money[1].replace(/,/g, ''), cents: money[2] || undefined, text: w });
      continue;
    }
    const mo = new RegExp(`^${MONTH}$`).test(w) ? monthOf(w) : 0;
    if (mo) {
      parts.push({ kind: 'date', m: mo, text: w });
      continue;
    }
    const wd = WEEKDAYS.find(([, names]) => names.includes(w));
    if (wd) {
      parts.push({ kind: 'weekday', day: wd[0], text: w });
      continue;
    }
    if (w === 'today' || w === 'yesterday') {
      parts.push({ kind: 'day', date: w === 'today' ? today : addDays(today, -1), text: w });
      continue;
    }
    parts.push({ kind: 'word', text: w });
  }
  return parts;
}

const weekdayOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/** "36" is 36, 36.50, 360 or 3,600: what was typed so far is the start of the figure. */
function amountMatches(p: Extract<Part, { kind: 'amount' }>, paisa: number): boolean {
  const whole = String(Math.floor(paisa / 100));
  if (p.cents === undefined) return whole.startsWith(p.whole);
  if (whole !== p.whole) return false;
  return String(paisa % 100).padStart(2, '0').startsWith(p.cents);
}

function partMatches(p: Part, f: Findable, hay: string): boolean {
  switch (p.kind) {
    case 'word':
      return hay.includes(p.text);
    case 'amount':
      // A year on its own ("2026") also finds that year's entries.
      return f.amounts.some((a) => amountMatches(p, a)) || hay.includes(p.text) || (!p.cents && p.whole.length === 4 && f.date.startsWith(p.whole));
    case 'date': {
      const [y, m, d] = f.date.split('-').map(Number);
      const on = (p.d === undefined || p.d === d) && (p.m === undefined || p.m === m) && (p.y === undefined || p.y === y);
      return on || (!!p.text && hay.includes(p.text));
    }
    case 'weekday':
      return weekdayOf(f.date) === p.day || hay.includes(p.text);
    case 'day':
      return f.date === p.date || hay.includes(p.text);
    case 'time': {
      if (f.at === undefined) return false;
      const t = new Date(f.at);
      const h = t.getHours();
      const hours = p.half ? [p.half === 'am' ? p.h % 12 : (p.h % 12) + 12] : p.h <= 12 ? [p.h % 12, (p.h % 12) + 12] : [p.h];
      return hours.includes(h) && (p.min === undefined || p.min === t.getMinutes());
    }
  }
}

/** Every part of the search is in this entry. Nothing typed finds everything. */
export function finds(parts: Part[], f: Findable): boolean {
  if (!parts.length) return true;
  const hay = f.texts.join(' \n ').toLowerCase();
  return parts.every((p) => partMatches(p, f, hay));
}

export type Query = Part[];
