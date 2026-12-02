// Money Manager's backup (.mmbak) into Potli: its accounts, categories and
// entries are ADDED to what Potli has. MmBackup.kt reads the file on the phone;
// this maps it, and stays pure for the tests.
//
// How Money Manager keeps things (checked on a real backup, 2026-12-02):
// - INOUTCOME holds every entry. DO_TYPE 0 is income, 1 is spending, and a
//   transfer is two rows sharing txUidTrans: 3 leaves assetUid for toAssetUid,
//   4 arrives. Only the 3 row is read, so a transfer comes in once.
// - ZMONEY is the amount as text ("1230.0"), WDATE the day (YYYY-MM-DD),
//   ZDATE the time it was made in ms, ZCONTENT the note, ZDATA the description.
// - There is no opening balance: a balance is the sum of the entries, so
//   accounts come in at zero and the entries rebuild them exactly.
import type { Account, AccountGroup, Book, Category, Txn } from './model';

type Row = Record<string, string | undefined>;

export interface MmData {
  groups?: Row[];
  accounts?: Row[];
  cats?: Row[];
  entries?: Row[];
  currencies?: Row[];
}

export interface MmImport {
  book: Book;
  accounts: number;
  cats: number;
  entries: number;
  /** Already in Potli from an earlier import of the same backup. */
  again: number;
  /** Not in rupees: Potli keeps rupees only. */
  foreign: number;
  /** Rows that could not be read (no amount, no account, a broken date). */
  skipped: number;
}

// Money Manager's account group types.
const GROUP_OF: Record<string, AccountGroup> = {
  '11': 'cash',
  '1': 'bank',
  '2': 'card',
  '3': 'bank',
  '4': 'savings',
  '6': 'cash',
  '8': 'savings',
};
// Wallets sit with cash in Potli ("Cash and wallets"), whatever group they had.
const WALLETS = /\b(?:easy\s*paisa|jazz\s*cash|naya\s*pay|sada\s*pay|zindigi|upaisa|wallet)\b/i;

const key = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "1230.5" -> 123050 paisa; null when it is not a positive amount. */
export function toPaisa(text: string | undefined): number | null {
  const m = /^\s*(\d+)(?:\.(\d*))?\s*$/.exec(text ?? '');
  if (!m) return null;
  const p = parseInt(m[1], 10) * 100 + parseInt(((m[2] ?? '') + '00').slice(0, 2), 10);
  return p > 0 && Number.isSafeInteger(p) ? p : null;
}

export function importMm(book: Book, data: MmData, now: number): MmImport {
  const out: MmImport = { book, accounts: 0, cats: 0, entries: 0, again: 0, foreign: 0, skipped: 0 };
  const groupType = new Map((data.groups ?? []).map((g) => [g.uid ?? '', g.TYPE ?? '']));
  const mainIso = (data.currencies ?? []).find((c) => c.IS_MAIN_CURRENCY === '1')?.ISO ?? 'PKR';
  const isoOf = new Map((data.currencies ?? []).map((c) => [c.uid ?? '', c.ISO ?? '']));

  // ---- accounts: one of the same name is the same account
  const accounts: Account[] = [...book.accounts];
  const byName = new Map(accounts.map((a) => [key(a.name), a.id]));
  const accountOf = new Map<string, string>();
  for (const a of data.accounts ?? []) {
    const name = (a.NIC_NAME ?? '').trim().slice(0, 40);
    if (!a.uid || !name) continue;
    let id = byName.get(key(name));
    if (!id) {
      id = `mm-a-${a.uid}`.slice(0, 64);
      const group = WALLETS.test(name) ? 'cash' : GROUP_OF[groupType.get(a.groupUid ?? '') ?? ''] ?? 'other';
      accounts.push({ id, name, group, start: 0 });
      byName.set(key(name), id);
      out.accounts++;
    }
    accountOf.set(a.uid, id);
  }

  // ---- categories: only the ones entries use; a subcategory's entries go to its parent
  const mmCat = new Map((data.cats ?? []).map((c) => [c.uid ?? '', c]));
  const cats: Category[] = [...book.cats];
  const catOf = new Map<string, string>();
  const findCat = (uid: string | undefined): string | undefined => {
    if (!uid) return undefined;
    if (catOf.has(uid)) return catOf.get(uid);
    let c = mmCat.get(uid);
    const parent = c?.pUid && c.pUid !== '0' ? mmCat.get(c.pUid) : undefined;
    if (parent) c = parent;
    const name = (c?.NAME ?? '').trim().slice(0, 30);
    const kind = c?.TYPE === '0' ? 'income' : c?.TYPE === '1' ? 'expense' : undefined;
    if (!c || !name || !kind) return undefined;
    let id = cats.find((x) => x.kind === kind && key(x.name) === key(name))?.id;
    if (!id) {
      id = `mm-c-${c.uid}`.slice(0, 64);
      cats.push({ id, name, kind });
      out.cats++;
    }
    catOf.set(uid, id);
    return id;
  };

  // ---- entries
  const have = new Set(book.txns.map((t) => t.id));
  const txns: Txn[] = [];
  for (const e of data.entries ?? []) {
    if (e.IS_DEL === '1') continue;
    const type = e.DO_TYPE;
    if (type === '4') continue; // a transfer's arriving half: read from its leaving half
    const kind = type === '0' ? 'income' : type === '1' ? 'expense' : type === '3' ? 'transfer' : undefined;
    if (!kind || !e.uid) {
      out.skipped++;
      continue;
    }
    const id = `mm-${e.uid}`.slice(0, 64);
    if (have.has(id)) {
      out.again++;
      continue;
    }
    const iso = isoOf.get(e.currencyUid ?? '');
    if (iso && iso !== mainIso && iso !== 'PKR') {
      out.foreign++;
      continue;
    }
    const amount = toPaisa(e.ZMONEY);
    const account = accountOf.get(e.assetUid ?? '');
    const made = Number(e.ZDATE);
    const date = e.WDATE && DAY.test(e.WDATE) ? e.WDATE : undefined;
    if (!amount || !account || !date) {
      out.skipped++;
      continue;
    }
    const note = (e.ZCONTENT ?? '').trim();
    const desc = (e.ZDATA ?? '').trim();
    const t: Txn = {
      id,
      kind,
      amount,
      date,
      account,
      note: (desc && desc !== note ? (note ? `${note} · ${desc}` : desc) : note).slice(0, 200),
      created: Number.isFinite(made) && made > 0 ? made : now,
    };
    if (kind === 'transfer') {
      const to = accountOf.get(e.toAssetUid ?? '');
      if (!to || to === account) {
        out.skipped++;
        continue;
      }
      t.to = to;
    } else {
      const cat = findCat(e.ctgUid);
      if (cat) t.cat = cat;
    }
    txns.push(t);
    have.add(id);
    out.entries++;
  }

  out.book = { ...book, accounts, cats, txns: txns.length ? [...book.txns, ...txns] : book.txns };
  return out;
}
