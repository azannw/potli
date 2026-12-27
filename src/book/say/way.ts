// Which way the money went (say.ts): out, in, or from one of your accounts to another.
//
// The sentence is written as a row of letters, one for each word that says something: "my
// brother sent 500 for petrol" is "PgNFT", a person, gives, an amount, for, a thing. The first
// rule that fits the row decides. Each rule has a sentence it is for, and the tests read them.
import type { Account } from '../model';
import type { Numbers, NumberSort, Role } from './amount';
import type { Word } from './spell';
import type { Span } from './when';
import type { Mention } from './where';
import { HEADS, isFiller, isJoin, lookUp, sorts, things } from './words';

/** A word or a phrase that says something. Its letter is one of SORTS in words.ts, or one of these. */
interface Term extends Span {
  /** T: a thing, M: maybe one, N: an amount, 1: change that came back, q: how many, u: a word Potli does not know. */
  sort: string;
}

const heads = new Map(Object.entries(HEADS));
const MONTH_OR_DAY = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun)(?:[a-z]*(?:uary|ch|il|e|y|ust|ber|day|s|r))?$/;
const SEASON = /^(?:eid|winter|summer|ramzan|ramadan|friday|season|clearance|year)$/;

/** "11.11", "12/12": a sale of the online shops. */
const sameTwice = (x?: Word) => !!x && (x.day ? x.day[0] === x.day[1] : [9.9, 10.1, 11.11, 12.12].includes(x.n?.value ?? 0));

function termsOf(words: Word[], used: (i: number) => boolean, roles: Map<number, Role>, numbers: NumberSort[]): Term[] {
  const w = words.map((x) => x.w);
  const out: Term[] = [];
  let cut = false;
  let later = false;
  for (let i = 0; i < words.length; i++) {
    cut ||= !!words[i].cut;
    // "lent hamza 7000, he will return in january": that has not happened yet.
    later = /^(?:will|shall|would|wont|gonna)$/.test(w[i]) || (later && !words[i].cut);
    if (used(i) || later) continue;
    const role = roles.get(i);
    let n = 1;
    let sort = '';
    if (role !== undefined) sort = role === 'change' ? '1' : /^(?:|paid|total|share|advance|note)$/.test(role) ? 'N' : '';
    else if (words[i].n) sort = numbers[i] === 'count' ? 'q' : numbers[i] === 'rate' && !roles.size ? 'N' : '';
    else {
      let most = 1;
      while (most < 4 && i + most < words.length && !used(i + most) && !words[i + most].cut) most++;
      const s = lookUp(sorts(), w, i, most);
      const t = lookUp(things(), w, i, most);
      const h = lookUp(heads, w, i, most);
      n = Math.max(s?.n ?? 1, t?.n ?? 1, h?.n ?? 1);
      const last = out[out.length - 1];
      if (s?.n === n) sort = s.value;
      else if (t?.n === n || h?.n === n) sort = h?.n === n || t?.value.sure ? 'T' : 'M';
      else if (words[i].code) sort = 'M';
      else if (!isFiller().has(w[i]) && !isJoin().has(w[i]) && !MONTH_OR_DAY.test(w[i]) && /[a-z\u00aa-\uffff]{2}/.test(w[i])) sort = 'u';
      // "khaadi sale", "eid sale": something was bought. "today sale", "milk sale": it is what a shop took in.
      // "11.11 sale", "sale price 4800" as well.
      if (sort === 'X' && (sameTwice(words[i - 1]) || /^(?:price|rate)$/.test(w[i + 1] ?? ''))) sort = '';
      if (sort === 'X' && last && last.to === i && !words[i].cut && (last.sort === 'u' || SEASON.test(w[i - 1]) || (last.sort === 'T' && things().get(w[i - 1])?.cats[0] === 'Shopping'))) sort = 'T';
    }
    if (sort) {
      if (cut && out.length) out.push({ from: i, to: i, sort: ',' });
      cut = false;
      out.push({ from: i, to: i + n, sort });
    }
    i += n - 1;
  }
  return out;
}

/** Parts that several rules share. */
const PARTS: Record<string, string> = {
  // Somebody does it: "ali sent", but not "with ali sent".
  who: '(?<=(?:^|[,N1qSULTMQlKX])[PEBOWuCah]*)',
  start: '(?<=(?:^|[,N])[PEWah]*)',
  // Not "gave me medicine". "Gave me lunch money" is fine.
  thing: '(?!K?q?[TMQ]+(?![TMQLSU]))',
};
const shape = (s: string) => new RegExp(s.replace(/<(\w+)>/g, (_, name: string) => PARTS[name]));

/** In this order. `like`: a sentence the rule is for. After a `;` stands an A when the money went to or into an account of yours. */
export const RULES: Array<{ way: 'in' | 'out'; row: RegExp; like: string }> = (
  [
    ['out', '1', 'gave 1000 to the shop got 360 back'],
    ['out', 'sm', 'he sold me a phone for 20000'],

    // ---- somebody gave it
    ['in', '[gpGR]K?t?m<thing>', 'ali gave me 500'],
    ['in', '^[,N]*tm', '5000 to me from ali'],
    ['in', '<who>[BO][gpRbd]', 'client paid 50000 for the laptop'],
    ['in', '<who>[PEu][gR]<thing>(?![^,;]*t[PEWhuB])', 'ali sent 5000'],
    ['in', '<who>W(?:R|g[NmhK]*K)', 'driver gave 500 back'],
    ['in', '<who>[PEBOWu]p[NLh]*K', 'zartasha paid back 500'],
    ['in', '^W[gG]N(?![TMQWPEl])', 'maid sent 500'],
    ['in', '<start>[PE]p<thing>', 'ali paid 500 for lunch'],
    ['in', '[gGR][KN]*x[PEBOWu]|pKN?x[PEBOWu]|px[BO]|^[,N]*px[PEu]', '5000 sent by ali'],
    ['in', '[gGR][KN]*f[PEBOu]', '5000 sent from abbu'],
    ['in', '<who>[PEBOu]d|d[^,;]*f[PEBOu]|S[^,;]*d|dN?S', 'client deposited 50000 in hbl'],
    ['in', 'j[PE]*l', 'got the rent 5000 from bilal'],

    // ---- refunds
    ['in', '[TMuCO][gpR][^,;]*U', 'daraz gave a refund of 500'],
    ['out', '[gp][^,;]*U|U[^,;]*t[PEBWh]|U[PEBWh]', 'refund of 500 to a customer'],
    ['in', 'U', 'shoes refund 2500'],

    // ---- salary and the like
    ['out', '(?<=^|,)(?:[PWh]j|Ej(?!S))', 'kids got eidi 3000'],
    ['out', 'S[TMl]+(?![TMLSU])', 'eidi shopping 20000'],
    ['in', '[kjc][^,;]*S|S[^,;]*[kjc]|Sg.*;A', 'received salary 50000'],
    ['out', '[pgGb][^,;]*S|S[^,;]*[pgGb]', 'paid salary 30000'],
    ['out', 'S[^,;]*[tF][PEBWh]|S[^,;]*tu|SrP|SrW|[WPh]N?S|S[WP]|SrL', 'driver salary 25000'],
    ['in', 'S', 'salary 50000'],

    // ---- sales
    ['out', '[rf]X', 'shoes on sale 5000'],
    ['in', '[Xs]', 'today sale 18500'],

    // ---- loans, payments and gifts, the way the sentence says
    ['out', 'JN?L|jN?LF[PEWhB]|RL', 'made payment 5000'],
    ['in', '[jkoez][NmqK]*L|L[^,;]*[kco]|L[^,;]*f[PEBOWuZ]|[BO]L|lN?f[PEB]', 'loan from ali 5000'],

    // ---- came in
    ['out', 'k(?:b|q?[TMQ]+(?![TMQLSU]))|[Qb]k|(?<=^|,)[PEWh]k|kx[PEWh]', 'received parcel 2500'],
    ['in', 'k', 'received 4500'],
    ['out', '[TMQWuCPEh]o', 'mechanic took 1500'],
    ['out', '(?<=^|,)[PEWh]e|e[^,;]*fm', 'ali borrowed 500 from me'],
    ['in', 'e', 'borrowed 3000 from usman'],
    ['in', 'j[KmLSU]*N<thing>|jN[LSU]', 'got 5000 for the logo'],
    ['in', 'JN(?![TMQL])', 'made 5000 today'],
    ['in', '[joO][KNm]*f[PEBOu]', 'took 500 from ali'],
    ['in', 'bf?B', 'order from customer 5000'],
    ['out', 'b', 'bought shoes from ali 5000'],
    ['in', '^[^TMQlWu;]*(?<![PEh])c(?![xTMQlW])[^TMQl;]*(?:;|$)|cN?f[PEBOu]+(?![PEBOuTMQC])|^[,N]*cfM$', '5000 came from dubai'],
    ['in', '^[^TMQlWgpb;]*f[PEBOua]+(?![PEBOuaTMQ])', '10000 from abbu for shoes'],
    ['in', '^[,N]*fW+(?:;|$)', '3000 from the maid'],
    ['in', '(?<![tFwrxfgpGkb][hPEBOa]*)B(?![TMQ])', 'client 5000'],
  ] as Array<['in' | 'out', string, string]>
).map(([way, row, like]) => ({ way, row: shape(row), like }));

export interface Way {
  kind?: 'expense' | 'income' | 'transfer';
  account?: Account;
  to?: Account;
  /** The words that say it did not go out, "received", "sent": they light up. */
  says: number[];
  /** Every word it was decided by. */
  by: number[];
  /** Words a transfer's note does without: "withdrew", "atm". */
  spare: number[];
}

export function wayOf(words: Word[], used: (i: number) => boolean, { roles, sorts: numbers }: Numbers, spots: Mention[], book: { accounts: Account[]; cash?: Account }): Way {
  const terms = termsOf(words, used, roles, numbers);
  const row = terms.map((t) => t.sort).join('');
  const wordsWith = (letters: string, from = 0, to = terms.length) => terms.slice(from, to).flatMap((t) => (letters.includes(t.sort) ? range(t) : []));
  const between = betweenYours(row, words, spots, book);
  if (between) {
    const says = wordsWith('zdvgpjo');
    return { kind: 'transfer', ...between, says, by: says, spare: [...wordsWith('zdvgpjoKkZ'), ...words.flatMap((x, i) => (x.w === 'atm' ? [i] : []))] };
  }
  const into = spots.some((s) => s.dir === 'to' || s.dir === 'in');
  const line = `${row}${into ? ';A' : ''}`;
  for (const r of RULES) {
    const m = r.row.exec(line);
    if (!m) continue;
    if (r.way === 'out') return { kind: 'expense', says: [], by: [], spare: [] };
    const to = m.index + m[0].length;
    return { kind: 'income', says: wordsWith('gpGRkjJoecsSUXLdmK', m.index, to), by: terms.slice(m.index, to).flatMap(range), spare: [] };
  }
  return { ...(/[TMQWlgpGbRo]/.test(row) ? { kind: 'expense' as const } : {}), says: [], by: [], spare: [] };
}

const range = (t: Span) => Array.from({ length: t.to - t.from }, (_, k) => t.from + k);

/** From one of your accounts to another: "moved 5000 from hbl to cash", "withdrew 5000", "sent 5000 to my nayapay". */
function betweenYours(row: string, words: Word[], spots: Mention[], { accounts, cash }: { accounts: Account[]; cash?: Account }): { account?: Account; to?: Account } | undefined {
  const spot = (...dirs: Array<Mention['dir']>) => spots.find((s) => dirs.includes(s.dir))?.account;
  const [from, to] = [spot('from'), spot('to') ?? spot('in')];
  const all = [...new Set(spots.map((s) => s.account))];
  const not = (...x: Array<Account | undefined>) => all.find((a) => !x.includes(a));
  // What it was for does not matter here: "withdrew 5000 for rent".
  const what = row.replace(/F[^,]*/g, '');

  // ---- out of the bank, as cash
  if (row.includes('z')) {
    if (/[gpbTQlL]/.test(what) || (/S.*z/.test(row) && !from)) return undefined;
    const target = to && to !== cash ? to : cash;
    return { account: from && from !== target ? from : not(target, cash), to: target };
  }
  // ---- cash into the bank
  if (row.includes('d')) {
    if (/[TMQlLSUWPEBOh]/.test(what) || (/u/.test(what) && !to) || (/F/.test(row) && !all.length)) return undefined;
    const target = to && to !== cash ? to : not(from, cash);
    return { account: from ?? cash, to: target };
  }
  if (all.length > 1) {
    // "paid 1000 cash 200 easypaisa": one price, paid from both.
    if (!to && /N.*N/.test(row)) return undefined;
    if (from && to && from !== to && !/[PEBOWSUXs]/.test(row)) return { account: from, to };
    if (/[PEBOWSUXsTMQlLbkh]/.test(what)) return undefined;
    const target = to ?? (from ? not(from) : all[1]);
    return { account: from && from !== target ? from : not(target), to: target };
  }

  const card = accounts.filter((a) => a.group === 'card');
  // ---- the bill of your credit card
  if (card.length && /(?:^| )(?:credit )?card (?:bill|payment)(?: |$)/.test(words.map((x) => x.w).join(' '))) return { account: all.find((a) => !card.includes(a)), to: card.find((a) => all.includes(a)) ?? card[0] };

  const only = spots[0];
  const alone = !/[PEBOWSUXshTMQlLbuec]/.test(what);
  if (!only) return alone && /fZ/.test(row) && /[jo]/.test(row) ? { to: cash } : undefined;
  const a = only.account;
  // "put 5000 in umrah fund", "moved 5000 from hbl": the other side is the usual one.
  if (alone && row.includes('v')) return only.dir === 'from' ? { account: a } : { to: a };
  // "sent 5000 to my nayapay"
  if (alone && only.dir === 'to' && !/[kjo]/.test(what)) return { to: a };
  // "easypaisa to bank 5000": which bank it does not say.
  if (alone && /tZ/.test(row) && only.dir !== 'to') return { account: a };
  // "umrah fund 5000"
  if (alone && a.group === 'savings' && only.dir !== 'from' && !/[gpkjo]/.test(what)) return { to: a };
  // "got 5000 from hbl", and nothing else: as cash.
  if (alone && only.dir === 'from' && a !== cash && /^[,N]*[jo][,N]*$/.test(what)) return { account: a, to: cash };
  return undefined;
}
