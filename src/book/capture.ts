// Bank and wallet notifications into entries. Runs on the phone only: the
// notification text never leaves it. The native side (MoneyListener.kt) keeps
// a notification only if it shows an amount, and queues it; this file decides
// what it is.
//
// Three outcomes for each one:
//   recorded - a known bank or wallet, a clear direction, an amount in rupees:
//              the entry is added with a dot until you open it.
//   check    - money, but something is unsure (who sent it, which account, an
//              entry you may have added yourself): it waits in a short list.
//   ignored  - an OTP, an offer, a failed payment, a balance, a bill reminder.
import type { Book, Place, Settings, Txn } from './model';

export interface Capture {
  /** Same notification, same id: the phone hashes the app, its time and the text. */
  id: string;
  /** The app that posted it: a bank app, or the SMS app for a text message. */
  pkg: string;
  /** For a text message, the sender (HBL, 8287, a phone number). */
  title: string;
  text: string;
  /** ms. The notification's own time, which stays the same when it is posted again. */
  at: number;
  /** Where the phone was when it arrived (Save where I spend). */
  lat?: number;
  lng?: number;
}

export type Why = 'account' | 'unsure' | 'source' | 'maybeAdded' | 'currency' | 'reversal' | 'transfer';

export const WHY_LABEL: Record<Why, string> = {
  account: 'Pick the account',
  unsure: 'Money in or out?',
  source: 'Unknown sender',
  maybeAdded: 'Maybe added already',
  currency: 'Not in rupees',
  reversal: 'Reversal',
  transfer: 'Between your accounts?',
};

/** What a notification says. */
export interface Read {
  kind?: 'expense' | 'income';
  /** paisa */
  amount?: number;
  currency?: string;
  /** A bank or wallet from SOURCES. */
  source?: string;
  /** The sender is that bank for sure (its app or its SMS sender), not just named in the text. */
  sure?: boolean;
  merchant?: string;
  last4?: string;
  ref?: string;
  /** YYYY-MM-DD */
  date?: string;
  /** HH:MM, when the text has a time. */
  time?: string;
  reversal?: boolean;
  /** Mentions an offer or a prize as well: a person looks at it first. */
  soft?: boolean;
  /** Set when it is not money moving: why. */
  ignore?: string;
  /** Another bank or wallet of yours on the other side ("to your NayaPay wallet"): a transfer, not spending or income. */
  other?: string;
  /**
   * A bank or wallet only hinted at on the other side (its IBAN, its name somewhere in
   * the text). Not enough alone, since a friend can pay from NayaPay too, but it ties
   * two alerts of the same move together ([findOtherHalf]).
   */
  via?: string;
  /** Cash from a machine: a transfer to your Cash, with what is over the notes as the bank's fee. */
  atm?: boolean;
}

export type SeenState = 'recorded' | 'check' | 'added' | 'dismissed' | 'duplicate' | 'ignored';

/** One notification already handled. Kept 60 days so the same one is never read twice. */
export interface Seen extends Read {
  id: string;
  at: number;
  pkg: string;
  /** Kept for recorded and check only, so you can see the original. */
  text?: string;
  hash?: string;
  state: SeenState;
  why?: Why;
  /** The entry made from it. */
  txn?: string;
  /** Where the phone was when it arrived. */
  place?: Place;
  /** A move between your accounts: the other bank's alert for the same money. */
  pair?: string;
  /** A text message's sender, so a bank's new short code can be learned from it. */
  from?: string;
  /** To check only: what was typed for it and left with Back, kept for when it is opened again. */
  draft?: CaptureDraft;
}

/** What the Add screen had for an alert in To check when it was left without saving. */
export interface CaptureDraft {
  kind?: 'expense' | 'income' | 'transfer';
  /** The amount as typed, a sum included ("850+120"). */
  expr?: string;
  note?: string;
  desc?: string;
  cat?: string;
  account?: string;
  to?: string;
  date?: string;
}

export const KEEP_DAYS = 60;
export const KEEP_MAX = 400;

// ---------------------------------------------------------------- sources

export interface Source {
  id: string;
  name: string;
  pkgs: string[];
  /** SMS sender ids. Numbers must match exactly: a short code is not a phone number ending in it. */
  senders: string[];
  /** Whole words that name it in a message or in an account name. */
  words: string[];
  /** The 4 letters for it in an IBAN (PK36 MEZN ...). */
  iban?: string;
}

export const SOURCES: Source[] = [
  { id: 'hbl', name: 'HBL', pkgs: ['com.hbl.android.hblmobilebanking'], senders: ['HBL', 'HBLE', '4250', '42501', '14250'], words: ['hbl', 'habib bank'], iban: 'HABB' },
  {
    id: 'alfalah',
    name: 'Bank Alfalah',
    pkgs: ['com.base.bankalfalah'],
    senders: ['8287', 'ALFB', 'ALF', 'ALFAHAB', 'ALFALAH', 'BANK ALFALAH', '021111225111'],
    words: ['alfalah', 'baf', 'bafl'], iban: 'ALFH',
  },
  { id: 'meezan', name: 'Meezan Bank', pkgs: ['invo8.meezan.mb'], senders: ['MEEZAN', 'MEEZANBANK', 'MEEZAN BANK', '8079'], words: ['meezan'], iban: 'MEZN' },
  { id: 'ubl', name: 'UBL', pkgs: ['app.com.brd'], senders: ['UBL'], words: ['ubl'], iban: 'UNIL' },
  { id: 'mcb', name: 'MCB', pkgs: ['com.mcb.mcblive'], senders: ['MCB', '6222'], words: ['mcb'], iban: 'MUCB' },
  {
    id: 'allied',
    name: 'Allied Bank',
    pkgs: ['com.ofss.digx.mobile.android.allied', 'com.finja.abl.wallet'],
    senders: ['ABL', 'ALLIED', 'ALLIED BANK', '9080'],
    words: ['allied', 'abl'], iban: 'ABPA',
  },
  { id: 'faysal', name: 'Faysal Bank', pkgs: ['com.avanza.ambitwizfbl'], senders: ['FAYSAL', 'FAYSAL BANK', 'FBL'], words: ['faysal'], iban: 'FAYS' },
  { id: 'bankislami', name: 'BankIslami', pkgs: ['com.wallet.bankislami'], senders: ['BANKISLAMI', 'BIPL'], words: ['bankislami', 'bank islami'], iban: 'BKIP' },
  { id: 'js', name: 'JS Bank', pkgs: ['com.JSBL.bank', 'com.wallet.zindigi'], senders: ['JSBL', 'JS BANK', 'JSBANK', '8583', 'ZINDIGI'], words: ['js bank', 'jsbl', 'zindigi'], iban: 'JSBL' },
  { id: 'easypaisa', name: 'Easypaisa', pkgs: ['pk.com.telenor.phoenix'], senders: ['EASYPAISA', 'EP', 'EPSA', '3737'], words: ['easypaisa', 'easy paisa'], iban: 'TMFB' },
  { id: 'jazzcash', name: 'JazzCash', pkgs: ['com.techlogix.mobilinkcustomer'], senders: ['JAZZCASH'], words: ['jazzcash', 'jazz cash'], iban: 'JCMA' },
  { id: 'sadapay', name: 'SadaPay', pkgs: ['com.sadapay.app'], senders: ['SADAPAY'], words: ['sadapay', 'sada pay'], iban: 'SADA' },
  { id: 'nayapay', name: 'NayaPay', pkgs: ['com.nayapay.app'], senders: ['NAYAPAY', 'NYP'], words: ['nayapay', 'naya pay'], iban: 'NAYA' },
];

/**
 * Text messages: "sms" when read from the SMS itself (SmsReceiver.kt), or the SMS
 * app's notification. Either way the title is the sender.
 */
/** Tap-to-pay wallets: the title is the shop, the text the amount and the card ("PKR 1,399 with Meezan Bank"). */
const TAP_PAY = ['com.google.android.apps.walletnfcrel'];

export const SMS_APPS = [
  'sms',
  'com.samsung.android.messaging',
  'com.google.android.apps.messaging',
  'com.android.mms',
  'com.android.messaging',
];

export const sourceName = (id?: string) => SOURCES.find((s) => s.id === id)?.name;

function senderSource(title: string): Source | undefined {
  const t = title.trim().toUpperCase();
  if (!t) return undefined;
  return SOURCES.find((s) =>
    s.senders.some((x) => {
      if (/^\d+$/.test(x)) return t === x;
      // Operators sometimes prefix the id: "AD-HBL", "BANK:HBL".
      return t === x || new RegExp(`[-:_ .]${escape(x)}$`).test(t);
    }),
  );
}

/** A personal phone number, not a bank's short code: money "received" from one is a common scam. */
const isPhone = (title: string) => /^\+?\d{10,13}$/.test(title.replace(/[\s-]/g, ''));

// ---------------------------------------------------------------- text helpers

/** Every match of a global regex, without String.matchAll. */
function all(re: RegExp, text: string): RegExpExecArray[] {
  const out: RegExpExecArray[] = [];
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push(m);
    if (m[0] === '') re.lastIndex++;
  }
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

const wordCache = new Map<string, RegExp>();
/** Whole words only: "abl" is not in "available", "win" is not in "Darwin". */
function wordRe(phrase: string): RegExp {
  let re = wordCache.get(phrase);
  if (!re) {
    re = new RegExp(`(?<![a-z0-9])${escape(phrase)}(?![a-z0-9])`, 'g');
    wordCache.set(phrase, re);
  }
  re.lastIndex = 0;
  return re;
}

export const hasWord = (lower: string, phrase: string) => wordRe(phrase).test(lower);

const clean = (s: string) => s.replace(/ /g, ' ').replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim();

/** A short stable hash of the text, for "the same message twice". */
export function textHash(text: string): string {
  const s = clean(text).toLowerCase();
  let h1 = 0x811c9dc5;
  let h2 = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = (Math.imul(h2, 31) + c) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
}

// ---------------------------------------------------------------- what is not money

// Never money moving, whatever else the text says.
const IGNORE = [
  'otp',
  'one time password',
  'one-time password',
  'verification code',
  'kyc',
  'login',
  'logged in',
  'new device',
  'statement',
  'balance enquiry',
  'balance inquiry',
  'cheque book',
  'due date',
  'is due',
  'amount due',
  'min pmt',
  'minimum payment',
  'outstanding',
  'credit limit',
  'survey',
  'birthday',
  'pre-approved',
  'limit upgraded',
];

// Offers and prizes. Real alerts sometimes end with "see our offers", so these
// only throw a message away when it says nothing clear about a payment.
const SOFT = [
  'offer',
  'offers',
  'discount',
  'promo',
  'voucher',
  'reward points',
  'lucky draw',
  'congratulations',
  'win',
  'won',
  'prize',
  'loan',
  'apply now',
  'click here',
  'limited time',
  't&c',
  'terms and conditions',
  'unsub',
  'promo code',
  'hurry',
];

// A payment that did not happen.
const FAILED = ['failed', 'declined', 'unsuccessful', 'could not be', "couldn't be", 'insufficient', 'rejected', 'not processed'];

const MARKETING = [/\d+\s*%\s*(?:cash\s*back|off|discount)/, /\b(?:up\s*to|upto)\s+(?:rs\.?|pkr)\s*[\d,]+/];
const REQUEST = [
  /\b(?:challan|psid)\b.{0,100}\b(?:generated|created|issued)\b/,
  // "Ali requested Rs 500 from you": asked for, not paid. ("Ali paid your request" is money in.)
  /\brequested\b.{0,40}\bfrom you\b/,
  /\bsent you a (?:money |payment )?request\b/,
];

// ---------------------------------------------------------------- amount

const CUR = '(pkr|rs\\.?|rupees?|usd|us\\$|\\$|aed|sar|gbp|£|eur|€|₨)';
const NUM = '([0-9][0-9,]*(?:\\.[0-9]{1,2})?)(?![0-9]|\\.[0-9])';
const AMT_BEFORE = new RegExp(`(?<![a-z])${CUR}\\s*${NUM}`, 'gi');
const AMT_AFTER = new RegExp(`(?<![0-9.,])${NUM}\\s*(pkr|rs\\.?|rupees?|usd)(?![a-z])`, 'gi');
/** A figure that is a balance, a limit or a fee, not what moved. */
const LABEL = /(?:bal(?:ance)?|limit|charges?|fees?|tax)\s*(?:is|was|of)?\s*[:\-]?\s*$/;

function currencyOf(token: string): string {
  const t = token.toLowerCase().replace(/\.$/, '');
  if (t === 'pkr' || t === 'rs' || t.startsWith('rupee') || t === '₨') return 'PKR';
  if (t === 'usd' || t === '$' || t === 'us$') return 'USD';
  if (t === '£' || t === 'gbp') return 'GBP';
  if (t === '€' || t === 'eur') return 'EUR';
  return t.toUpperCase();
}

/** The first figure with a currency that is not a balance, limit or fee. Bare numbers are never money. */
export function findAmount(text: string): { amount: number; currency: string; at: number } | null {
  const lower = text.toLowerCase();
  const hits: Array<{ at: number; num: string; cur: string }> = [];
  for (const m of all(AMT_BEFORE, text)) hits.push({ at: m.index ?? 0, num: m[2], cur: m[1] });
  for (const m of all(AMT_AFTER, text)) hits.push({ at: m.index ?? 0, num: m[1], cur: m[2] });
  hits.sort((a, b) => a.at - b.at);
  for (const h of hits) {
    if (LABEL.test(lower.slice(Math.max(0, h.at - 30), h.at))) continue;
    const n = Number(h.num.replace(/,/g, ''));
    if (!Number.isFinite(n) || n <= 0 || n >= 1e10) continue;
    return { amount: Math.round(n * 100), currency: currencyOf(h.cur), at: h.at };
  }
  return null;
}

// ---------------------------------------------------------------- direction

const OUT = [
  'debited',
  'has been charged',
  'charged for',
  // A card at a shop: "PKR 1,125.00 charged at KFC for card used, from A/C ...".
  'charged at',
  'charged to your',
  'charged from your',
  'charged on your',
  'used for',
  'paid to',
  'paid for',
  'payment of',
  'sent to',
  'you sent',
  'you have sent',
  'sent rs',
  'sent pkr',
  'transferred to',
  'funds transferred',
  'transfer to',
  'withdrawn',
  'withdrawal',
  'cash out',
  'cashout',
  'purchase',
  'pos',
  'spent',
  'you paid',
  "you've paid",
  "you've sent",
  'paid at',
  'payment at',
  'transferred from your',
  'bill paid',
  'bill payment',
  'deducted',
  'topped up',
  'mobile load',
  'bought',
];
const IN = [
  'credited',
  'received from',
  'you received',
  "you've received",
  'sent you',
  'paid you',
  'paid your request',
  'added to your',
  'loaded to your',
  'loaded into your',
  // A wallet loaded from your bank: "Rs. 30 loaded through Meezan-1234 linked account".
  'loaded through',
  'loaded from',
  'loaded via',
  'loaded using',
  // A wallet topped up is money into it ("topped up" alone is a mobile load, money out).
  'wallet topped up',
  'wallet has been topped up',
  'wallet is topped up',
  'you have received',
  'money received',
  'salary credited',
  'referral reward',
  'received rs',
  'received pkr',
  'deposited',
  'deposit of',
  'cash in',
  'cashin',
  'salary',
  'refund',
  'refunded',
  'cashback',
];
const NEGATED = /(?:not|never|n't|cannot|unable to|failed to)\s*(?:be\s*)?$/;

/** The direction phrase that comes first wins: "credited ... salary" is money in, "debited ... refund policy" out. */
function direction(lower: string): 'expense' | 'income' | undefined {
  let best: { at: number; kind: 'expense' | 'income' } | undefined;
  const scan = (list: string[], kind: 'expense' | 'income') => {
    for (const p of list) {
      const re = wordRe(p);
      for (const m of all(re, lower)) {
        const at = m.index ?? 0;
        if (NEGATED.test(lower.slice(Math.max(0, at - 20), at))) continue;
        if (!best || at < best.at) best = { at, kind };
        break;
      }
    }
  };
  scan(OUT, 'expense');
  scan(IN, 'income');
  return best?.kind;
}

// ---------------------------------------------------------------- who, which account, which time

// Where a name ends: a word that starts the next part of the message, a long
// number, punctuation (a dot only before a space: "DARAZ.PK" is one name), or the end.
const END = String.raw`(?=\s+(?:(?:raast|iban|consumer|from|in|on|via|ref|tx|trx|txn|tid|with|account|a\/c|at|using|card|ending|for|is|was|has|successful|successfully|avl|available)\b|ac(?=\s*#)|\d{5,})|\s*[,;:!(]|\.(?:\s|$)|\s*$)`;
const NAME = String.raw`(?!(?:your|you|the|our|any)\b)([A-Za-z][A-Za-z0-9 &/.'*-]{1,40}?)`;
const AMT = String.raw`(?:(?:rs\.?|pkr)\s*[\d,]+(?:\.\d{1,2})?)`;

const MERCHANT: RegExp[] = [
  // Card alert: "... on 04/10/2025 at 19:00 at SHOP NAME TOWN PK. Avl Limit ..."
  /\bat\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s+at\s+(.{2,60}?)(?=\.\s|\.?$|\s+(?:avl|available|bal)\b)/i,
  /\bspent\s+.{1,30}?\s+at\s+(.{2,60}?)(?=\s*\(\d{4,}\)|\s+with\b|\s+on\b|\.\s|\.?$)/i,
  // "sent to ALI KHAN", "received from SARA", "transfer to ALI KHAN on 02-DEC-26"
  new RegExp(String.raw`\b(?:sent to|paid to|transferred to|transfer to|payment to|received from|towards)\s+${NAME}${END}`, 'i'),
  // "... to 03211234567 (ALI KHAN) ..."
  /\d{7,}\s*\(\s*([A-Za-z][A-Za-z .'-]{1,40}?)\s*\)/,
  // "Ali Khan sent you Rs 800", "Ali Khan paid your request of Rs 500"
  /(?:^|[.!]\s+)([A-Za-z][A-Za-z '&-]{1,40}?)\s+(?:has\s+)?(?:sent you|paid you|paid your request)\b/i,
  // "You sent Rs. 1,500 to Ali Khan", "payment of PKR 2,000 to SARA KHAN", "IBFT to ALI KHAN"
  new RegExp(String.raw`\b(?:sent|paid|transferred|transfer|payment|ibft)\b.{0,40}?\bto\s+${NAME}${END}`, 'i'),
  // "You received Rs. 2,000 from Sara", "credited ... via IBFT from MUHAMMAD AHMED"
  new RegExp(String.raw`\b(?:received|credited|deposited|added)\b.{0,60}?\bfrom\s+${NAME}${END}`, 'i'),
  // "bill payment of Rs. 3,200 for K-Electric"
  new RegExp(String.raw`\bpayment\s+of\s+${AMT}\s+for\s+${NAME}${END}`, 'i'),
  // "paid at FOODPANDA via card", "Purchase of PKR 2,345 at IMTIAZ SUPER MARKET from Debit Card"
  new RegExp(String.raw`\bat\s+${NAME}${END}`, 'i'),
];
const NOT_A_NAME = /^(?:your|you|the|our|any|account|a\/c|card|bank|wallet|rs|pkr)\b/i;

// Short names that stay in capitals when a shop's name is tidied.
export const ACRONYMS = new Set([
  'KFC', 'PSO', 'HBL', 'UBL', 'MCB', 'ABL', 'ATM', 'POS', 'PTCL', 'DHA', 'PK', 'PIA', 'LHR', 'KHI', 'ISB', 'USA', 'UK', 'BAF', 'TMB', 'IBFT', 'CA', 'SG', 'US',
  'IESCO', 'LESCO', 'PESCO', 'FESCO', 'MEPCO', 'GEPCO', 'HESCO', 'QESCO', 'SEPCO', 'TESCO', 'SNGPL', 'SSGC', 'KE', 'WAPDA', 'NADRA', 'FBR', 'PTA', 'NUST', 'LUMS',
]);

/** "IMTIAZ SUPER MARKET" -> "Imtiaz Super Market"; KFC stays KFC. Mixed case is left as it is. */
export function titleCase(s: string): string {
  if (/[a-z]/.test(s)) return s;
  return s
    .split(' ')
    .map((w) => (ACRONYMS.has(w) || /\d/.test(w) || w.length < 2 ? w : w[0] + w.slice(1).toLowerCase()))
    .join(' ');
}

function findMerchant(text: string): string | undefined {
  for (const re of MERCHANT) {
    const m = re.exec(text);
    if (!m) continue;
    const name = m[1].replace(/[\s.,;:-]+$/, '').trim();
    if (name.length < 2 || /^[\d\s*x-]+$/i.test(name) || NOT_A_NAME.test(name)) continue;
    return titleCase(name).slice(0, 40);
  }
  return undefined;
}

const OWN_ACCOUNT: RegExp[] = [
  /\byour\b(?:\s+[a-z]+){0,3}?\s+(?:a\/?c|acct|account|card|wallet)\b\.?\s*(?:no\.?|number|ending(?:\s+in)?)?\s*[:#-]?\s*\(?\s*([0-9*x•.-]*[0-9]{4})(?![0-9])/i,
  /\bcard\s*\(\s*([0-9]{4})\s*\)/i,
  /\b(?:ending|ends)\s+(?:in\s+|with\s+)?([0-9]{4})\b/i,
];
// "A/C: 0000-1***1111" or "account XX4567", unless it is the other person's ("to account ...").
const ANY_ACCOUNT = /\b(?:a\/c|acct|account)\s*(?:no\.?|#|:)?\s*([0-9*x•-]{0,20}[0-9]{4})(?![0-9])/gi;

function findLast4(text: string): string | undefined {
  for (const re of OWN_ACCOUNT) {
    const m = re.exec(text);
    if (m) return m[1].replace(/\D/g, '').slice(-4);
  }
  for (const m of all(ANY_ACCOUNT, text)) {
    const before = text.slice(Math.max(0, (m.index ?? 0) - 16), m.index).toLowerCase();
    if (/\b(?:to|beneficiary|raast|iban)\b/.test(before)) continue;
    return m[1].replace(/\D/g, '').slice(-4);
  }
  return undefined;
}

const REF = /\b(?:tx(?:n)?\s*id|trx\s*id|transaction\s*id|tid|ref(?:erence)?(?:\s*(?:no|id))?)\b\s*[:#.]?\s*([a-z0-9-]{4,})/gi;

function findRef(text: string): string | undefined {
  let last: string | undefined;
  for (const m of all(REF, text)) last = m[1].toUpperCase();
  return last;
}

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = (n: number) => String(n).padStart(2, '0');

function validDate(y: number, m: number, d: number): string | undefined {
  if (y < 100) y += 2000;
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1) return undefined;
  if (d > new Date(y, m, 0).getDate()) return undefined; // no 31 April
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** The date and time written in the message (bank time), day first as Pakistani banks write it. */
export function findWhen(text: string): { date?: string; time?: string } {
  const found: Array<{ at: number; end: number; date: string }> = [];
  for (const m of all(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g, text)) {
    const d = validDate(+m[1], +m[2], +m[3]);
    if (d) found.push({ at: m.index ?? 0, end: (m.index ?? 0) + m[0].length, date: d });
  }
  for (const m of all(/\b(\d{1,2})[-\s]([A-Za-z]{3,9})[-\s,]+(\d{2,4})\b/g, text)) {
    const mon = MONTHS[m[2].slice(0, 3).toLowerCase()];
    const d = mon ? validDate(+m[3], mon, +m[1]) : undefined;
    if (d) found.push({ at: m.index ?? 0, end: (m.index ?? 0) + m[0].length, date: d });
  }
  for (const m of all(/\b(\d{1,2})([/-])(\d{1,2})\2(\d{2,4})\b/g, text)) {
    const d = validDate(+m[4], +m[3], +m[1]);
    if (d) found.push({ at: m.index ?? 0, end: (m.index ?? 0) + m[0].length, date: d });
  }
  found.sort((a, b) => a.at - b.at);
  const first = found[0];
  const rest = first ? text.slice(first.end) : text;
  const t = /\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\s*([ap])?\.?m?\b/i.exec(rest);
  let time: string | undefined;
  if (t) {
    let h = +t[1];
    const ap = t[3]?.toLowerCase();
    if (ap === 'p' && h < 12) h += 12;
    if (ap === 'a' && h === 12) h = 0;
    time = `${pad(h)}:${t[2]}`;
  }
  return { date: first?.date, time };
}

export const localDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const dayNo = (iso: string) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);

// ---------------------------------------------------------------- reading one notification

export function readCapture(c: Capture, senders?: Record<string, string>): Read {
  const sms = SMS_APPS.includes(c.pkg);
  const body = clean(c.text);
  const title = clean(c.title);
  // Bank apps often put the bank or "Money received" in the title and the amount in the text.
  const text = !title || body.toLowerCase().includes(title.toLowerCase()) ? body : `${title}. ${body}`;
  const lower = text.toLowerCase();

  let src = SOURCES.find((s) => s.pkgs.includes(c.pkg));
  let sure = !!src;
  if (!src && sms) {
    // A sender learned from the bank's own app alert counts as the bank, unless the
    // text names another bank: then it is not that bank's alert.
    const learned = SOURCES.find((s) => s.id === senders?.[title.trim().toUpperCase()]);
    const namesOther = !!learned && SOURCES.some((s) => s.id !== learned.id && s.words.some((w) => hasWord(lower, w)));
    src = senderSource(title) ?? (namesOther ? undefined : learned);
    sure = !!src;
  }
  // Named in the text, from a short code or a name (never from a personal number).
  if (!src && !(sms && isPhone(title))) src = SOURCES.find((s) => s.words.some((w) => hasWord(lower, w)));

  const out: Read = { source: src?.id, sure };
  // A text from a person's number ("I sent you Rs 500") is a chat, or a scam.
  if (sms && isPhone(title)) return { ...out, ignore: 'personal number' };
  const found = findAmount(text);
  if (!found) return { ...out, ignore: 'no amount' };
  out.amount = found.amount;
  out.currency = found.currency;

  const ignored = IGNORE.find((w) => hasWord(lower, w));
  if (ignored) return { ...out, ignore: ignored };
  if (MARKETING.some((re) => re.test(lower))) return { ...out, ignore: 'offer' };
  if (REQUEST.some((re) => re.test(lower))) return { ...out, ignore: 'payment request' };
  const failed = FAILED.find((w) => hasWord(lower, w));
  if (failed) return { ...out, ignore: failed };

  out.reversal = hasWord(lower, 'reversed') || hasWord(lower, 'reversal') || undefined;
  out.kind = direction(lower);
  const soft = SOFT.find((w) => hasWord(lower, w));
  if (soft && (!out.kind || !src)) return { ...out, ignore: soft };
  if (soft) out.soft = true;
  out.merchant = findMerchant(text);
  // A tap with the phone is a purchase (a refund says so), at the shop in the title,
  // on a card that names its bank.
  if (TAP_PAY.includes(c.pkg)) {
    if (!out.kind) out.kind = 'expense';
    if (title) out.merchant = title;
    if (src) out.sure = true;
  }
  if (out.kind === 'expense' && hasWord(lower, 'atm') && /\bwithdr|\bcash\s*(?:out|w\/?d)\b|\bcwd\b/.test(lower)) out.atm = true;
  // Money between your own accounts: "to your NayaPay wallet", "from your HBL account", a
  // wallet loaded "from Meezan Bank" or "through Meezan-1234 linked account", and the bank's
  // own side of it, "debited as NAYAPAY - Load Wallet". Only words that say the other side
  // is YOURS count. "Transferred to ALI KHAN Easypaisa" is money into Ali's wallet, spent:
  // naming a wallet is only a hint, and so is a wallet load to a phone number, which can be anyone's.
  const toNumber = /(?<!\d)(?:\+?92|0)3\d{2}[\s*x\d-]{6,}/i.test(text);
  const others = SOURCES.filter((s) => s.id !== src?.id);
  const other = others.find((s) =>
    s.words.some((w) => {
      const W = escape(w);
      return (
        new RegExp(`\\b(?:to|from|into)\\s+your\\s+(?:own\\s+)?${W}\\b`).test(lower) ||
        new RegExp(`\\b(?:loaded|added|topped up)\\s+(?:\\S+\\s+){0,4}?(?:through|from|via|using)\\s+(?:your\\s+)?${W}\\b`).test(lower) ||
        new RegExp(`\\b${W}[\\s*x\\d-]*\\blinked\\s+(?:a\\/?c|acc(?:oun)?t|bank)\\b`).test(lower) ||
        (!toNumber &&
          !hasWord(lower, 'mobile load') &&
          new RegExp(`\\b${W}\\s*[-:\\u2013]?\\s*(?:wallet\\s+)?(?:load|top[- ]?up)(?:\\s+wallet)?\\b`).test(lower))
      );
    }),
  );
  if (other && !out.atm) out.other = other.id;
  else if (!out.atm) {
    // Only a hint, for when the other bank's own alert comes too: the other side's IBAN,
    // the wallet the money went to, or another bank named anywhere.
    const iban = all(/\bPK\d{2}\s?([A-Z]{4})/gi, text)
      .map((m) => others.find((s) => s.iban === m[1].toUpperCase()))
      .find(Boolean);
    const via = iban ?? others.find((s) => s.words.some((w) => hasWord(lower, w)));
    if (via) out.via = via.id;
  }
  out.last4 = findLast4(text);
  out.ref = findRef(text);

  const when = findWhen(text);
  const arrived = localDate(c.at);
  // The message's own date, unless it is far from when it arrived (then it was misread).
  out.date = when.date && Math.abs(dayNo(when.date) - dayNo(arrived)) <= 3 ? when.date : arrived;
  if (when.time) out.time = when.time;
  return out;
}

// ---------------------------------------------------------------- the same payment twice

const MIN = 60_000;
const LIVE: SeenState[] = ['recorded', 'check', 'added', 'dismissed'];
const channel = (pkg: string) => (SMS_APPS.includes(pkg) ? 'sms' : pkg);
const minutes = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);

// Alerts come late: no signal, a slow SMS, a phone that was off. Up to this long
// apart, the same payment seen again is the same payment.
const LAG = 6 * 60 * MIN;

/**
 * Banks send one SMS per payment, and often an app notification for the same
 * one, sometimes hours late. The same text, the same shop with the same amount,
 * or the other channel with the same amount, within six hours, is one payment.
 * Only a time or a reference number printed in both texts tells two real
 * payments apart (two Rs 500 fills at 22:22 and 23:02).
 */
export function findTwin(seen: Seen[], c: Capture, r: Read, hash: string): Seen | undefined {
  const shop = merchantKey(r.merchant);
  // What both texts print about themselves decides, when they both print it.
  const told = (s: Seen): boolean | undefined => {
    if (s.ref && r.ref) return s.ref === r.ref;
    if (s.time && r.time) return s.date === r.date && Math.abs(minutes(s.time) - minutes(r.time)) <= 2;
    return undefined;
  };
  return seen.find((s) => {
    if (!LIVE.includes(s.state) || s.amount !== r.amount) return false;
    const gap = Math.abs(s.at - c.at);
    if (gap > LAG) return false;
    // One of the two could not tell money in from out (a card text worded in a way Potli
    // does not know): the same bank and amount minutes apart is still the one payment.
    if (s.kind !== r.kind) {
      if (s.kind && r.kind) return false;
      if (!s.source || s.source !== r.source || gap > PAIR_GAP) return false;
    }
    if (s.hash === hash) return true;
    if (s.source && r.source && s.source !== r.source) return false;
    if (s.last4 && r.last4 && s.last4 !== r.last4) return false;
    if (shop && merchantKey(s.merchant) === shop) return told(s) ?? true;
    if (channel(s.pkg) === channel(c.pkg)) return false;
    return told(s) ?? true;
  });
}

// ---------------------------------------------------------------- account and category

export function resolveAccount(book: Book, r: Read): string | undefined {
  const src = SOURCES.find((s) => s.id === r.source);
  if (!src) return undefined;
  const live = book.accounts.filter((a) => !a.hidden);
  if (r.last4) {
    const byDigits = live.filter((a) => a.name.includes(r.last4!));
    if (byDigits.length === 1) return byDigits[0].id;
  }
  const words = [...src.words, src.name.toLowerCase()];
  const byName = live.filter((a) => words.some((w) => hasWord(a.name.toLowerCase(), w)));
  if (byName.length === 1) return byName[0].id;
  const mapped = book.settings.captureAccounts?.[src.id];
  if (mapped && live.some((a) => a.id === mapped)) return mapped;
  return undefined;
}

const STOP = new Set(['pk', 'pak', 'pakistan', 'karachi', 'lahore', 'islamabad', 'rawalpindi', 'peshawar', 'branch', 'ltd', 'pvt', 'the', 'and', 'raast', 'tmb']);

/** "IMTIAZ SUPER MARKET DHA LHR" and "Imtiaz Super Market" both give "imtiaz super market". */
export function merchantKey(name?: string): string | undefined {
  if (!name) return undefined;
  const words = name
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(' ')
    .filter((w) => w.length > 2 && !STOP.has(w) && !/^\d+$/.test(w));
  return words.length ? words.slice(0, 3).join(' ') : undefined;
}

// Category by name, as Potli names them, from words in the shop's name.
const CAT_WORDS: Array<[string, string[]]> = [
  [
    'Food',
    [
      'foodpanda', 'kfc', 'mcdonald', 'mcdonalds', 'pizza', 'burger', 'cafe', 'restaurant', 'hardees', 'subway', 'dominos', 'cheezious',
      'bakery', 'chai', 'chaye', 'biryani', 'dhaba', 'tikka', 'karahi', 'nihari', 'haleem', 'paratha', 'shawarma', 'samosa', 'kitchen', 'grill',
    ],
  ],
  ['Groceries', ['imtiaz', 'carrefour', 'metro', 'fatah', 'naheed', 'chase', 'grocer', 'grocery', 'mart', 'store', 'pandamart']],
  ['Transport', ['careem', 'uber', 'indrive', 'bykea', 'yango', 'metro bus', 'parking', 'toll', 'mtag']],
  ['Fuel', ['pso', 'shell', 'attock', 'total', 'petrol', 'fuel', 'filling', 'byco', 'hascol']],
  ['Mobile', ['jazz', 'zong', 'telenor', 'ufone', 'onic', 'recharge', 'load']],
  [
    'Bills',
    ['electric', 'electricity', 'lesco', 'iesco', 'pesco', 'fesco', 'mepco', 'gepco', 'hesco', 'sngpl', 'ssgc', 'ptcl', 'nayatel', 'stormfiber', 'internet', 'inbill', 'netflix', 'spotify'],
  ],
  ['Shopping', ['daraz', 'khaadi', 'outfitters', 'sapphire', 'limelight', 'amazon', 'aliexpress', 'temu', 'mall']],
  ['Health', ['pharmacy', 'medical', 'hospital', 'clinic', 'dvago', 'medicine', 'lab']],
  ['Travel', ['pia', 'airblue', 'serene', 'airsial', 'daewoo', 'hotel', 'booking', 'airline']],
  ['Education', ['university', 'school', 'college', 'tuition', 'udemy', 'coursera', 'academy']],
];

/**
 * Your own past entries at the same place: the category they are in and the
 * note you gave them, the most used first. "KFC MALL ROAD LAHORE PK" finds the
 * entries you wrote as "Kfc" and filed under Food, so a new alert from there
 * comes in the same way. The first telling word of the shop's name must be in
 * the note ("kfc", "imtiaz", "cheezious"); a person's name works the same way.
 */
export function fromHistory(book: Pick<Book, 'txns' | 'cats'>, r: Pick<Read, 'merchant' | 'kind'>): { cat?: string; note?: string } | undefined {
  const key = merchantKey(r.merchant);
  if (!key || !r.kind) return undefined;
  const head = key.split(' ')[0];
  const live = new Set(book.cats.filter((c) => c.kind === r.kind && !c.hidden).map((c) => c.id));
  const cats = new Map<string, { n: number; last: number }>();
  const notes = new Map<string, { n: number; last: number }>();
  const vote = (m: Map<string, { n: number; last: number }>, k: string, at: number) => {
    const v = m.get(k);
    m.set(k, { n: (v?.n ?? 0) + 1, last: Math.max(v?.last ?? 0, at) });
  };
  for (const t of book.txns) {
    if (t.kind !== r.kind || !t.note) continue;
    const words = merchantKey(t.note)?.split(' ');
    if (!words?.includes(head)) continue;
    if (t.cat && live.has(t.cat)) vote(cats, t.cat, t.created);
    vote(notes, t.note.trim(), t.created);
  }
  const best = (m: Map<string, { n: number; last: number }>) =>
    [...m.entries()].sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last)[0]?.[0];
  const cat = best(cats);
  const note = best(notes);
  return cat || note ? { cat, note } : undefined;
}

export function guessCat(book: Book, r: Read): string | undefined {
  const kind = r.kind;
  if (!kind) return undefined;
  const cats = book.cats.filter((c) => c.kind === kind && !c.hidden);
  const byName = (name: string) => cats.find((c) => c.name.toLowerCase() === name.toLowerCase())?.id;
  const key = merchantKey(r.merchant);
  // What you set by hand for this shop first, then what you did there before, then its name.
  const learned = key ? book.settings.merchantCats?.[key] : undefined;
  if (learned && cats.some((c) => c.id === learned)) return learned;
  const past = fromHistory(book, r)?.cat;
  if (past) return past;
  const lower = (r.merchant ?? '').toLowerCase();
  if (kind === 'expense') {
    for (const [name, words] of CAT_WORDS) if (words.some((w) => hasWord(lower, w))) return byName(name) ?? byName('Other');
    return byName('Other');
  }
  return byName('Other');
}

// ---------------------------------------------------------------- deciding

export interface Outcome {
  seen: Seen;
  /** An entry to add (with its id already set: seen.txn). */
  txn?: Txn;
  /**
   * The other bank's alert for the same move came first: it learns its pair, and its
   * entry, if it went in as spending or income, becomes the transfer.
   */
  change?: { seen: { id: string; patch: Partial<Seen> }; txn?: Txn };
  /** Cash from a machine: the bank's fee, a second entry from the same alert. */
  fee?: Txn;
  /** A bank's SMS sender learned from its own app alert for the same payment. */
  learn?: { from: string; source: string };
}

const sameDayish = (a: string, b: string) => Math.abs(dayNo(a) - dayNo(b)) <= 1;

// Both banks post within seconds of a move between your accounts; minutes at most.
const PAIR_GAP = 15 * MIN;

// Names too common to say two alerts are about the same person.
const COMMON_NAMES = new Set([
  'muhammad', 'mohammad', 'muhammed', 'mohammed', 'syed', 'sayed', 'khan', 'ali', 'ahmad', 'ahmed', 'malik', 'sheikh', 'shaikh',
  'mian', 'raja', 'chaudhry', 'chaudhary', 'rana', 'butt', 'abdul', 'bibi', 'begum', 'hussain', 'husain', 'shah', 'mirza', 'qureshi',
  'awan', 'bhatti', 'mrs', 'miss',
]);
const nameWords = (n?: string) =>
  (n ?? '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length >= 3 && !COMMON_NAMES.has(w));

/** "Sara Iqbal Khan" and "S.IQBAL": the same person, you, on both sides. */
function sameName(a?: string, b?: string): boolean {
  const x = nameWords(a);
  return x.length > 0 && nameWords(b).some((w) => x.includes(w));
}

const isRefund = (text?: string) => /\brefund/i.test(text ?? '');

// Cash machines here give notes in 500s. What a withdrawal took over that, up to this
// much, is the bank's fee for using another bank's machine (about Rs 35).
const NOTES = 50_000;
const FEE_MAX = 20_000;

/** Rs 1,034.94 taken: Rs 1,000 in notes and Rs 34.94 fee. A fee alert on its own is all fee. */
export function atmSplit(amount: number): { cash: number; fee: number } {
  const cash = Math.floor(amount / NOTES) * NOTES;
  if (cash === 0) return { cash: 0, fee: amount };
  return amount - cash <= FEE_MAX ? { cash, fee: amount - cash } : { cash: amount, fee: 0 };
}

/** The account called Cash: where money from a cash machine goes. */
export function cashAccount(book: Pick<Book, 'accounts'>): string | undefined {
  const live = book.accounts.filter((a) => !a.hidden);
  return (live.find((a) => a.name.trim().toLowerCase() === 'cash') ?? live.find((a) => a.group === 'cash' && hasWord(a.name.toLowerCase(), 'cash')))?.id;
}

/** Where a bank's fee goes: a category for charges or fees if you have one, else Other. */
function chargesCat(book: Pick<Book, 'cats'>): string | undefined {
  const cats = book.cats.filter((c) => c.kind === 'expense' && !c.hidden);
  return (
    cats.find((c) => /charge|fee/i.test(c.name)) ??
    cats.find((c) => /\bbank\b/i.test(c.name)) ??
    cats.find((c) => c.name.toLowerCase() === 'other')
  )?.id;
}

/**
 * Money moved between two accounts of yours is posted twice: the bank it left and the
 * one it reached each send an alert. This finds the first one for the second: another
 * of your banks or wallets, the same amount the other way, minutes apart, and something
 * that ties them: one names the other's bank (or its IBAN), or both name the same
 * person, which is you. The nearest in time wins, and a transfer already made first.
 */
function findOtherHalf(book: Book, c: Capture, r: Read): { seen: Seen; txn?: Txn } | undefined {
  const refund = isRefund(c.text);
  const here = resolveAccount(book, r);
  const found = (book.captures ?? [])
    .filter((s) => {
      if (s.pair || s.atm || r.atm || s.amount !== r.amount || !s.kind || s.kind === r.kind) return false;
      if (!s.source || s.source === r.source || Math.abs(s.at - c.at) > PAIR_GAP) return false;
      return s.state === 'recorded' || (s.state === 'check' && s.why === 'transfer');
    })
    .map((s) => ({ seen: s, txn: s.state === 'recorded' && s.txn ? book.txns.find((t) => t.id === s.txn) : undefined }))
    .filter(({ seen: s, txn: t }) => {
      // An entry made from it: still as the phone made it (its dot not opened yet), or already the transfer.
      if (s.state !== 'check' && !(t && t.auto === s.id && (t.kind === 'transfer' || (!!t.fresh && t.kind === s.kind && t.amount === s.amount)))) {
        return false;
      }
      return (
        r.other === s.source ||
        s.other === r.source ||
        r.via === s.source ||
        s.via === r.source ||
        (!refund && !isRefund(s.text) && sameName(r.merchant, s.merchant)) ||
        // A transfer already made to (or from) the very account this alert is about.
        (!!here && t?.kind === 'transfer' && (r.kind === 'income' ? t.to : t.account) === here)
      );
    })
    .sort(
      (a, b) =>
        Number(b.txn?.kind === 'transfer') - Number(a.txn?.kind === 'transfer') ||
        Math.abs(a.seen.at - c.at) - Math.abs(b.seen.at - c.at),
    );
  return found[0];
}

/**
 * What to do with one notification, given everything already in the book.
 * `newTxnId` and `now` come from the caller so this stays pure for the tests.
 */
export function decide(book: Book, c: Capture, newTxnId: string, now: number): Outcome | null {
  const prior = book.captures ?? [];
  const base = { id: c.id, at: c.at, pkg: c.pkg };
  // Posted again (an update, a restart): already handled.
  if (prior.some((s) => s.id === c.id)) return null;

  const read = readCapture(c, book.settings.smsSenders);
  if (read.ignore || !read.amount) return { seen: { ...base, state: 'ignored' } };
  const r = { ...read, amount: read.amount };
  const hash = textHash(c.text);
  const twin = findTwin(prior, c, r, hash);
  if (!twin) return decideNew(book, c, r, hash, newTxnId, now);

  // The same payment again: the first one stands. A text from a sender Potli did not
  // know teaches it, so next time the text, often the first to come, is enough.
  const learn = senderToLearn(twin, c, r);
  const also = learn ? { learn } : {};
  // That first one is waiting in the list, a text from an unknown sender or one that did
  // not say in or out: this alert is sure, so it goes in instead and that one leaves.
  const unclear = twin.why === 'source' || (twin.why === 'unsure' && !twin.kind);
  if (twin.state === 'check' && unclear && r.sure && r.source && r.kind) {
    const out = decideNew(book, c, r, hash, newTxnId, now);
    if (out.seen.state === 'recorded' && out.txn && !out.change) {
      return { ...out, change: { seen: { id: twin.id, patch: { state: 'added', txn: out.txn.id } } }, ...also };
    }
  }
  return { seen: { ...base, ...r, hash, state: 'duplicate' }, ...also };
}

/**
 * One payment seen twice, a text and the bank's app: when the text came from a
 * sender Potli did not know but names the same bank, that sender is the bank.
 */
function senderToLearn(twin: Seen, c: Capture, r: Read): { from: string; source: string } | undefined {
  // Which of the two is the text from an unknown sender, and which the sure alert.
  let from: string | undefined;
  let named: string | undefined;
  let sure: Read;
  if (SMS_APPS.includes(c.pkg) && !r.sure) {
    from = clean(c.title);
    named = r.source;
    sure = twin;
  } else if (twin.from && !twin.sure) {
    from = twin.from;
    named = twin.source;
    sure = r;
  } else return undefined;
  // The text must be the bank's alert about YOUR account (its last digits), not a shop's
  // or a biller's receipt that happens to name the bank.
  const ownDigits = SMS_APPS.includes(c.pkg) && !r.sure ? r.last4 : twin.last4;
  if (!from || !named || !ownDigits || !sure.sure || sure.source !== named || isPhone(from)) return undefined;
  return { from: from.toUpperCase().slice(0, 40), source: named };
}

/** A notification that is not one already seen: what it is. */
function decideNew(book: Book, c: Capture, r: Read & { amount: number }, hash: string, newTxnId: string, now: number): Outcome {
  const base = { id: c.id, at: c.at, pkg: c.pkg };
  const place = capturePlace(c);
  const text = clean(c.title && !c.text.includes(c.title) ? `${c.title}: ${c.text}` : c.text).slice(0, 400);
  const from = SMS_APPS.includes(c.pkg) && c.title.trim() ? { from: clean(c.title).slice(0, 40) } : {};
  const keep: Seen = { ...base, ...r, text, hash, state: 'check', ...from, ...(place ? { place } : {}) };

  const check = (why: Why): Outcome => ({ seen: { ...keep, state: 'check', why } });
  // No direction: worth a look from a bank, noise from anyone else.
  if (!r.kind) return r.source ? check('unsure') : { seen: { ...base, state: 'ignored' } };
  if (r.currency !== 'PKR') return check('currency');
  if (r.reversal) return check('reversal');
  if (r.soft) return check('unsure');
  // A bank named only in the text, or no bank at all: could be a scam or a shop's receipt.
  if (!r.source || !r.sure) return check(r.other ? 'transfer' : 'source');

  // The other side of a move between your accounts that is already in: one entry, not two.
  const half = findOtherHalf(book, c, r);
  if (half) {
    const { seen: first, txn: made } = half;
    const pairUp = { id: first.id, patch: { pair: c.id } };
    // Still in the list: that one becomes the entry when you add it.
    if (!made) return { seen: { ...base, ...r, hash, state: 'duplicate' } };
    const here = resolveAccount(book, r);
    if (made.kind === 'transfer') {
      // This alert is from where the money really went (or came from): a guess, not yet opened, follows it.
      const side = r.kind === 'income' ? made.to : made.account;
      const fixed: Txn | undefined =
        here && made.fresh && side !== here && here !== (r.kind === 'income' ? made.account : made.to)
          ? { ...made, ...(r.kind === 'income' ? { to: here } : { account: here }) }
          : undefined;
      return { seen: { ...keep, state: 'recorded', txn: made.id, pair: first.id }, change: { seen: pairUp, ...(fixed ? { txn: fixed } : {}) } };
    }
    // It went in as spending or income: it becomes the transfer, from where the money left to where it arrived.
    if (here && here !== made.account) {
      const moved: Txn = {
        ...made,
        kind: 'transfer',
        account: r.kind === 'expense' ? here : made.account,
        to: r.kind === 'expense' ? made.account : here,
        note: '',
      };
      delete moved.cat;
      delete moved.savings;
      return { seen: { ...keep, state: 'recorded', txn: made.id, pair: first.id }, change: { seen: pairUp, txn: moved } };
    }
  }

  const account = resolveAccount(book, r);
  // Cash from a machine, when you turned that on: it moved to your Cash, and only the fee was spent.
  const cash = r.atm && account && book.settings.atmToCash ? cashAccount(book) : undefined;
  if (cash && account && cash !== account && !book.settings.captureManual) {
    const { cash: notes, fee } = atmSplit(r.amount);
    const handMoved = book.txns.find(
      (t) => !t.auto && t.amount === (notes || fee) && sameDayish(t.date, r.date!) && Math.abs(t.created - now) < 3 * 86400000,
    );
    if (handMoved) return check('maybeAdded');
    const common = { date: r.date!, account, created: now, auto: c.id, fresh: true as const, ...(place ? { place } : {}) };
    const charge: Txn | undefined = fee ? { ...common, id: notes ? `${newTxnId}f` : newTxnId, kind: 'expense', amount: fee, cat: chargesCat(book), note: 'Bank charges' } : undefined;
    if (charge && !charge.cat) delete charge.cat;
    if (!notes) return { seen: { ...keep, state: 'recorded', why: undefined, txn: charge!.id }, txn: charge };
    const move: Txn = { ...common, id: newTxnId, kind: 'transfer', amount: notes, to: cash, note: 'ATM' };
    return { seen: { ...keep, state: 'recorded', why: undefined, txn: move.id }, txn: move, ...(charge ? { fee: charge } : {}) };
  }
  // A name on the alert that you said is you, another account of yours ("sent to <your name>").
  const selfKey = !r.other && !r.atm ? merchantKey(r.merchant) : undefined;
  const self = selfKey ? book.settings.selfNames?.[selfKey] : undefined;
  const selfTo = self && book.accounts.some((a) => a.id === self && !a.hidden) ? self : undefined;
  // Between your accounts: a transfer by itself, once both accounts are known.
  if (r.other || selfTo) {
    const there = selfTo ?? resolveAccount(book, { source: r.other });
    if (!account || !there || there === account) return check('transfer');
    const handMoved = book.txns.find(
      (t) => !t.auto && t.kind === 'transfer' && t.amount === r.amount && sameDayish(t.date, r.date!) && Math.abs(t.created - now) < 3 * 86400000,
    );
    if (handMoved) return check('maybeAdded');
    if (book.settings.captureManual) return check('transfer');
    const move: Txn = {
      id: newTxnId,
      kind: 'transfer',
      amount: r.amount,
      date: r.date!,
      account: r.kind === 'expense' ? account : there,
      to: r.kind === 'expense' ? there : account,
      note: '',
      created: now,
      auto: c.id,
      fresh: true,
      ...(place ? { place } : {}),
    };
    return { seen: { ...keep, state: 'recorded', why: undefined, txn: move.id }, txn: move };
  }
  const handMade = book.txns.find(
    (t) => !t.auto && t.kind === r.kind && t.amount === r.amount && sameDayish(t.date, r.date!) && Math.abs(t.created - now) < 3 * 86400000,
  );
  if (handMade) return check('maybeAdded');
  if (!account) return check('account');
  // "Add them by themselves" is off: even a sure one waits in the list, ready to add with a tap.
  if (book.settings.captureManual) return { seen: { ...keep, state: 'check' } };

  const txn: Txn = {
    id: newTxnId,
    kind: r.kind,
    amount: r.amount,
    date: r.date!,
    account,
    cat: guessCat(book, r),
    // The note you used for this place before ("Kfc"), else the name in the alert.
    note: fromHistory(book, r)?.note ?? r.merchant ?? '',
    created: now,
    auto: c.id,
    fresh: true,
    ...(place ? { place } : {}),
  };
  if (!txn.cat) delete txn.cat;
  return { seen: { ...keep, state: 'recorded', why: undefined, txn: txn.id }, txn };
}

function capturePlace(c: Capture): Place | undefined {
  const { lat, lng } = c;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { lat, lng };
}

/** Old ones go: 60 days, at most 400, so the book stays small. Ignored ones keep no text at all. */
export function trimSeen(seen: Seen[], now: number): Seen[] {
  const cutoff = now - KEEP_DAYS * 86400000;
  const kept = seen.filter((s) => s.at >= cutoff || s.state === 'check');
  return kept.length > KEEP_MAX ? kept.slice(kept.length - KEEP_MAX) : kept;
}

// ---------------------------------------------------------------- saving and learning

const STATES: SeenState[] = ['recorded', 'check', 'added', 'dismissed', 'duplicate', 'ignored'];
const WHYS = Object.keys(WHY_LABEL) as Why[];
const okId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64;
const okAmount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const okDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const s = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);

/** Accepts the saved list (or a backup's) and keeps only well-formed rows. */
function cleanDraft(x: any): CaptureDraft | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const out: CaptureDraft = {};
  if (x.kind === 'expense' || x.kind === 'income' || x.kind === 'transfer') out.kind = x.kind;
  if (typeof x.expr === 'string' && /^[\d.+\-*/]{0,200}$/.test(x.expr)) out.expr = x.expr;
  if (typeof x.note === 'string') out.note = x.note.slice(0, 200);
  if (typeof x.desc === 'string') out.desc = x.desc.slice(0, 2000);
  if (okId(x.cat)) out.cat = x.cat;
  if (okId(x.account)) out.account = x.account;
  if (okId(x.to)) out.to = x.to;
  if (okDate(x.date)) out.date = x.date;
  return Object.keys(out).length ? out : undefined;
}

export function cleanSeen(raw: unknown): Seen[] {
  if (!Array.isArray(raw)) return [];
  const out: Seen[] = [];
  const ids = new Set<string>();
  for (const x of raw) {
    if (!x || typeof x !== 'object' || !okId(x.id) || ids.has(x.id) || typeof x.at !== 'number' || typeof x.pkg !== 'string') continue;
    if (!STATES.includes(x.state)) continue;
    ids.add(x.id);
    const row: Seen = { id: x.id, at: x.at, pkg: x.pkg.slice(0, 80), state: x.state };
    if (typeof x.text === 'string') row.text = x.text.slice(0, 400);
    if (typeof x.hash === 'string') row.hash = x.hash.slice(0, 24);
    if (x.kind === 'expense' || x.kind === 'income') row.kind = x.kind;
    if (okAmount(x.amount)) row.amount = x.amount;
    if (typeof x.currency === 'string') row.currency = x.currency.slice(0, 4);
    if (okId(x.source)) row.source = x.source;
    if (okId(x.other)) row.other = x.other;
    if (okId(x.via)) row.via = x.via;
    if (okId(x.pair)) row.pair = x.pair;
    if (x.atm === true) row.atm = true;
    if (typeof x.from === 'string' && x.from) row.from = x.from.slice(0, 40);
    if (x.sure === true) row.sure = true;
    if (typeof x.merchant === 'string') row.merchant = s(x.merchant, 40);
    if (typeof x.last4 === 'string' && /^\d{4}$/.test(x.last4)) row.last4 = x.last4;
    if (typeof x.ref === 'string') row.ref = s(x.ref, 40);
    if (okDate(x.date)) row.date = x.date;
    if (typeof x.time === 'string' && /^\d{2}:\d{2}$/.test(x.time)) row.time = x.time;
    if (x.reversal === true) row.reversal = true;
    if (x.soft === true) row.soft = true;
    if (WHYS.includes(x.why)) row.why = x.why;
    if (okId(x.txn)) row.txn = x.txn;
    const dr = cleanDraft(x.draft);
    if (dr) row.draft = dr;
    const p = x.place;
    if (p && typeof p.lat === 'number' && typeof p.lng === 'number' && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180) {
      row.place = { lat: p.lat, lng: p.lng, ...(typeof p.name === 'string' && p.name ? { name: p.name.slice(0, 80) } : {}) };
    }
    out.push(row);
  }
  return out;
}

export function cleanLearned(raw: unknown, keyMax: number): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  let n = 0;
  for (const [k, v] of Object.entries(raw)) {
    if (typeof k === 'string' && k.length > 0 && k.length <= keyMax && okId(v) && n++ < 500) out[k] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** The phone's queue: one JSON object per line. Anything malformed is skipped. */
export function parseQueue(raw: string | null | undefined): Capture[] {
  if (!raw) return [];
  const out: Capture[] = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      const c = JSON.parse(line);
      if (okId(c.id) && typeof c.pkg === 'string' && typeof c.text === 'string' && typeof c.at === 'number') {
        const cap: Capture = { id: c.id, pkg: c.pkg, title: typeof c.title === 'string' ? c.title : '', text: c.text.slice(0, 2000), at: c.at };
        if (typeof c.lat === 'number' && typeof c.lng === 'number') {
          cap.lat = c.lat;
          cap.lng = c.lng;
        }
        out.push(cap);
      }
    } catch {
      // a half-written line: the next read has it whole
    }
  }
  return out;
}

/** Adds what a batch of notifications decided to the book. Pure: returns the new book and how many were recorded. */
export function applyCaptures(book: Book, list: Capture[], now: number, newId: () => string): { book: Book; recorded: number } {
  let next = book;
  let recorded = 0;
  for (const c of [...list].sort((a, b) => a.at - b.at)) {
    const out = decide(next, c, newId(), now);
    if (out?.learn) {
      const { from, source } = out.learn;
      next = { ...next, settings: { ...next.settings, smsSenders: { ...next.settings.smsSenders, [from]: source } } };
    }
    // Only what you may look at again is kept: an ignored or doubled notification leaves nothing.
    if (!out || out.seen.state === 'ignored' || out.seen.state === 'duplicate') continue;
    let captures = [...(next.captures ?? []), out.seen];
    let txns = out.txn ? [...next.txns, out.txn, ...(out.fee ? [out.fee] : [])] : next.txns;
    if (out.change) {
      const { seen, txn } = out.change;
      captures = captures.map((x) => (x.id === seen.id ? { ...x, ...seen.patch } : x));
      if (txn) txns = txns.map((t) => (t.id === txn.id ? txn : t));
    }
    next = { ...next, captures, txns };
    if (out.txn) recorded++;
  }
  if (next !== book) next = { ...next, captures: trimSeen(next.captures ?? [], now) };
  return { book: next, recorded };
}

/** What an entry made from a notification teaches: its bank's account, and the shop's category. */
export function learnFrom(settings: Settings, seen: Seen, t: Txn): Settings {
  const out = { ...settings };
  // From a transfer, this alert's own side: the To account when the money came in.
  const mine = t.kind === 'transfer' && seen.kind === 'income' ? t.to : t.account;
  if (seen.source && mine) out.captureAccounts = { ...settings.captureAccounts, [seen.source]: mine };
  // And the other side's: the bank or wallet the money went to or came from.
  const theirs = t.kind === 'transfer' ? (seen.kind === 'income' ? t.account : t.to) : undefined;
  if (seen.other && theirs) out.captureAccounts = { ...out.captureAccounts, [seen.other]: theirs };
  // "Sent to <a name>" made a transfer by you: that name is you, at that account, from now on.
  const self = merchantKey(seen.merchant);
  if (theirs && self && !seen.other && !seen.atm) out.selfNames = { ...settings.selfNames, [self]: theirs };
  const key = merchantKey(seen.merchant);
  if (key && t.cat && t.kind !== 'transfer') out.merchantCats = { ...settings.merchantCats, [key]: t.cat };
  return out;
}
