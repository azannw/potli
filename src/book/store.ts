// The book lives in one JSON file in the app's private storage (book.json),
// written through the native module: temp file, flush, rename. Nothing here
// goes to Firebase. Every change updates the screens, the file and the
// quick-add notification.
import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import {
  ACCOUNT_GROUPS,
  freshBook,
  newId,
  type Account,
  type Book,
  type Place,
  type Category,
  type Draft,
  type Repeat,
  type Saved,
  type Settings,
  type Txn,
} from './model';
import { daysIn, dueRepeats, today } from './calc';
import { applyCaptures, cleanLearned, cleanSeen, learnFrom, parseQueue, type CaptureDraft, type Seen } from './capture';
import { importMm, type MmData } from './mm';
import type { ReadLine } from './receipt';

export interface NativeApi {
  load(name: string): Promise<string | null>;
  save(name: string, text: string): Promise<boolean>;
  saveAs(fileName: string, mime: string, text: string): Promise<boolean>;
  saveZipAs(fileName: string, mime: string, files: Record<string, string>): Promise<boolean>;
  /** Restore's one picker: a Money Manager backup read as JSON (kind 'mm', src/book/mm.ts), any other file as text. Null when none was picked. Rejects "not-mm". */
  openBackup(): Promise<{ kind: 'mm' | 'text'; text: string } | null>;
  sync(info: Record<string, unknown>): void;
  notificationsAllowed(): Promise<boolean>;
  openNotificationSettings(): void;
  setPrivate(on: boolean): void;
  canLock(): Promise<boolean>;
  unlock(title: string): Promise<boolean>;
  /** Bank and wallet notifications the phone queued, one JSON object per line. */
  takeCaptures?(): Promise<string | null>;
  /** Removes those ids from the queue once they are in the book. */
  dropCaptures?(ids: string[]): void;
  /** Notification access is on for Potli. */
  captureAccess?(): Promise<boolean>;
  openCaptureAccess?(): void;
  openAppInfo?(): void;
  /** Where the phone is now (with a name when found), or null. */
  placeNow?(): Promise<Place | null>;
  placeName?(lat: number, lng: number): Promise<string | null>;
  locationAccess?(): Promise<'none' | 'foreground' | 'always'>;
  /** PC Manager: turns it on, or answers with the session already on (rejects with code "wifi" off Wi-Fi). */
  pcStart?(): Promise<PcState>;
  pcStop?(): void;
  pcStatus?(): Promise<PcState>;
  pcReply?(id: number, status: number, body: string): void;
  /** A light tick under the finger, like the keyboard's. */
  tick?(): void;
  textSize?(): Promise<number>;
  /** A photo from the camera or the gallery, saved small in the app's storage: its path, or null. */
  pickPhoto?(from: 'camera' | 'gallery'): Promise<string | null>;
  deletePhoto?(path: string): void;
  /** The same for a receipt that is read next: where its photo is now, or null when none was picked. */
  pickReceipt?(from: 'camera' | 'gallery'): Promise<string | null>;
  /** Reads the letters on that photo (src/book/receipt.ts) and saves it like the others. */
  readReceipt?(photo: string): Promise<{ path: string; lines: ReadLine[] }>;
  /** The app's version name and build number. */
  version?: string;
  build?: number;
  /** The version this phone ran before, only on the first start after an update. */
  updatedFrom?: string;
  /** A newer Potli on GitHub ({version, url}), or null. `now` asks GitHub even if it did a moment ago. */
  updateCheck?(now: boolean): Promise<{ version: string; url: string } | null>;
  updateDismiss?(version: string): void;
  /** The server's "updates" push: show the notice for this tag now. */
  updateAnnounce?(tag: string): Promise<void>;
  /** Android's clock picker: {hour, minute}, or null when closed. */
  pickTime?(hour: number, minute: number): Promise<{ hour: number; minute: number } | null>;
  setTextSize?(scale: number): void;
}

/** PC Manager as the phone sees it. `off` says why it last turned itself off. */
export interface PcState {
  on: boolean;
  ip?: string;
  port?: number;
  code?: string;
  /** The browser signed in now, as "Chrome on Windows". */
  client?: string;
  off?: 'idle' | 'wifi' | 'codes' | 'closed';
}

export const Native: NativeApi | undefined = NativeModules.Hisaab;

const FILE = 'book.json';

let book: Book = freshBook();
let ready = false;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const getBook = () => book;
export const isReady = () => ready;

/** The whole book; screens derive what they need with useMemo. */
/**
 * A made-up book that parts of the app draw from instead of yours: the pictures in
 * the walkthrough and How to use are the real rows and keys, filled from it.
 */
export const DemoBook = createContext<Book | null>(null);

export function useBook(): Book {
  const demo = useContext(DemoBook);
  const real = useSyncExternalStore(subscribe, getBook);
  return demo ?? real;
}

/**
 * One part of the book. The component re-renders only when that part changes,
 * not on every save: list rows use it so a new entry does not redraw every row.
 * `pick` must return a stored value (a field, an array from the book), never a new object.
 */
export function useBookValue<T>(pick: (b: Book) => T): T {
  const demo = useContext(DemoBook);
  const real = useSyncExternalStore(subscribe, () => pick(book));
  return demo ? pick(demo) : real;
}

export function useReady(): boolean {
  return useSyncExternalStore(subscribe, isReady);
}

// ---------------------------------------------------------------- reading a file safely

/** Largest amount the app stores: Rs 999,999,999.99. */
export const MAX_PAISA = 99_999_999_999;

/** A real calendar date, YYYY-MM-DD, years 1900-2999. */
export function isDate(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const y = +s.slice(0, 4);
  const m = +s.slice(5, 7);
  const d = +s.slice(8, 10);
  return y >= 1900 && y <= 2999 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m);
}
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= MAX_PAISA;
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 64;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/**
 * Undo for "Show my part in Activity", tried on one phone on 2026-12-04 and taken back:
 * a bank alert it had marked Paid back, or joined to a group expense, is the plain
 * entry it was again. Its group parts had no account, so cleanTxn drops them.
 */
function undoGroupParts(t: any, otherCat: string | undefined): any {
  if (!t || typeof t !== 'object') return t;
  let out = t;
  if (out.pay?.auto === true) {
    out = { ...out, pay: undefined, adjust: undefined };
    if (typeof out.note === 'string' && /paid back/i.test(out.note)) out.note = '';
    if (out.kind === 'expense' && !out.cat && otherCat) out.cat = otherCat;
  }
  if (out.split?.auto === true) out = { ...out, split: undefined };
  return out;
}

function cleanTxn(t: any, accounts: Set<string>): Txn | null {
  if (!t || typeof t !== 'object') return null;
  if (!['expense', 'income', 'transfer'].includes(t.kind)) return null;
  if (!isAmount(t.amount) || !isDate(t.date)) return null;
  if (typeof t.account !== 'string' || !accounts.has(t.account)) return null;
  if (t.kind === 'transfer' && (typeof t.to !== 'string' || !accounts.has(t.to) || t.to === t.account)) return null;
  const out: Txn = {
    id: isId(t.id) ? t.id : newId(),
    kind: t.kind,
    amount: t.amount,
    date: t.date,
    account: t.account,
    note: str(t.note, 200),
    created: typeof t.created === 'number' ? t.created : 0,
  };
  const desc = str(t.desc, 2000).trim();
  if (desc) out.desc = desc;
  // Only a photo Potli saved itself: a file in its own photos folder.
  if (typeof t.photo === 'string' && /^\/[\w./-]+\/photos\/p\d+\.jpg$/.test(t.photo)) out.photo = t.photo;
  if (t.kind === 'transfer') out.to = t.to;
  else if (isId(t.cat)) out.cat = t.cat;
  if (t.adjust === true) out.adjust = true;
  if (t.kind === 'expense' && t.savings === true && t.adjust !== true) out.savings = true;
  if (isId(t.repeat)) out.repeat = t.repeat;
  if (isId(t.auto)) out.auto = t.auto;
  if (out.auto && t.fresh === true) out.fresh = true;
  const place = cleanPlace(t.place);
  if (place) out.place = place;
  const s = t.split;
  if (t.kind === 'expense' && s && typeof s.gid === 'string' && typeof s.eid === 'string' && Number.isSafeInteger(s.share) && s.share >= 0 && s.share <= t.amount) {
    out.split = { gid: s.gid, eid: s.eid, group: str(s.group, 40), share: s.share };
  }
  const py = t.pay;
  if (py && isId(py.gid) && isId(py.eid)) out.pay = { gid: py.gid, eid: py.eid, group: str(py.group, 40) };
  return out;
}

/** An entry typed somewhere else (PC Manager), checked like a saved one; null if it is not a valid entry. */
export function validTxn(raw: unknown): Txn | null {
  if (!raw || typeof raw !== 'object') return null;
  return cleanTxn({ ...raw, id: (raw as { id?: unknown }).id ?? 'new', created: (raw as { created?: unknown }).created ?? 0 }, new Set(book.accounts.map((a) => a.id)));
}

/** A saved place, or undefined if it is not one. */
export function cleanPlace(p: any): Place | undefined {
  if (!p || typeof p !== 'object') return undefined;
  const { lat, lng } = p;
  if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  const out: Place = { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  if (typeof p.name === 'string' && p.name.trim()) out.name = p.name.trim().slice(0, 80);
  return out;
}

function cleanDraft(d: any, accounts: Set<string>): Draft | null {
  const t = cleanTxn({ ...d, date: '2000-01-01', id: 'x' }, accounts);
  if (!t) return null;
  return { kind: t.kind, amount: t.amount, account: t.account, to: t.to, cat: t.cat, note: t.note };
}

/** Accepts a saved book (or a backup) and returns a valid one, or null if it is not a Potli book. */
export function cleanBook(raw: any): Book | null {
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.accounts) || !Array.isArray(raw.txns)) return null;
  const base = freshBook();
  const groups = new Set(ACCOUNT_GROUPS.map((g) => g.key));
  const seen = new Set<string>();
  const firstOf = (key: string) => (seen.has(key) ? false : (seen.add(key), true));
  const accounts: Account[] = arr(raw.accounts)
    .filter((a) => a && isId(a.id) && typeof a.name === 'string' && firstOf(`a:${a.id}`))
    .map((a) => ({
      id: a.id,
      name: str(a.name, 30) || 'Account',
      group: groups.has(a.group) ? a.group : 'other',
      start: Number.isSafeInteger(a.start) ? a.start : 0,
      ...(a.hidden === true ? { hidden: true } : {}),
      ...(Number.isInteger(a.due) && a.due >= 1 && a.due <= 31 ? { due: a.due } : {}),
    }));
  const ids = new Set(accounts.map((a) => a.id));
  const cats: Category[] = arr(raw.cats)
    .filter((c) => c && isId(c.id) && typeof c.name === 'string' && (c.kind === 'expense' || c.kind === 'income') && firstOf(`c:${c.id}`))
    .map((c) => ({ id: c.id, name: str(c.name, 24) || 'Other', kind: c.kind, ...(c.hidden === true ? { hidden: true } : {}) }));
  // Two entries with one id would delete or edit together: the second gets a new id.
  const txnIds = new Set<string>();
  const otherCat = cats.find((c) => c.kind === 'expense' && c.name.toLowerCase() === 'other')?.id;
  const txns = arr(raw.txns)
    .map((t) => cleanTxn(undoGroupParts(t, otherCat), ids))
    .filter((t): t is Txn => t !== null)
    .map((t) => {
      const out = txnIds.has(t.id) ? { ...t, id: newId() } : t;
      txnIds.add(out.id);
      return out;
    });
  const repeats: Repeat[] = arr(raw.repeats)
    .map((r) => {
      const t = cleanDraft(r?.t, ids);
      if (!t || !isId(r.id) || !isDate(r.anchor) || !['day', 'week', 'month', 'year'].includes(r.every) || !firstOf(`r:${r.id}`)) return null;
      return { id: r.id, every: r.every, anchor: r.anchor, done: Number.isInteger(r.done) && r.done > 0 ? r.done : 1, t };
    })
    .filter((r): r is Repeat => r !== null);
  const saved: Saved[] = arr(raw.saved)
    .map((s) => {
      const t = cleanDraft(s?.t, ids);
      return t && isId(s.id) && firstOf(`s:${s.id}`) ? { id: s.id, t } : null;
    })
    .filter((s): s is Saved => s !== null);
  const budgetCats: Record<string, number> = {};
  const rawBudget = raw.budget && typeof raw.budget === 'object' ? raw.budget : {};
  const rawCats = rawBudget.cats && typeof rawBudget.cats === 'object' ? rawBudget.cats : {};
  for (const [k, v] of Object.entries(rawCats)) if (isId(k) && isAmount(v)) budgetCats[k] = v;
  const rs = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const settings: Settings = {
    ...base.settings,
    monthStart: Number.isInteger(rs.monthStart) && rs.monthStart >= 1 && rs.monthStart <= 28 ? rs.monthStart : 1,
    quickAdd: typeof rs.quickAdd === 'boolean' ? rs.quickAdd : true,
    lock: rs.lock === true,
    hide: rs.hide === true,
    reminder: rs.reminder === true,
    remindAt:
      Array.isArray(rs.remindAt) &&
      Number.isInteger(rs.remindAt[0]) &&
      Number.isInteger(rs.remindAt[1]) &&
      rs.remindAt[0] >= 0 &&
      rs.remindAt[0] < 24 &&
      rs.remindAt[1] >= 0 &&
      rs.remindAt[1] < 60
        ? [rs.remindAt[0], rs.remindAt[1]]
        : base.settings.remindAt,
    last: rs.last && typeof rs.last === 'object' ? rs.last : {},
    ...(rs.askedNotify === true ? { askedNotify: true } : {}),
    ...(rs.carry === true ? { carry: true } : {}),
    ...(isId(rs.lastGroup) ? { lastGroup: rs.lastGroup } : {}),
    ...(rs.groupsList === true ? { groupsList: true } : {}),
    ...(rs.capture === true ? { capture: true } : {}),
    ...(rs.captureManual === true ? { captureManual: true } : {}),
    ...(rs.atmToCash === true ? { atmToCash: true } : {}),
    ...(rs.place === true ? { place: true } : {}),
    ...(rs.guided === true ? { guided: true } : {}),
    ...(typeof rs.newsSeen === 'string' && /^\d+\.\d+\.\d+$/.test(rs.newsSeen) ? { newsSeen: rs.newsSeen } : {}),
  };
  const captureAccounts = cleanLearned(rs.captureAccounts, 64);
  if (captureAccounts) settings.captureAccounts = captureAccounts;
  const merchantCats = cleanLearned(rs.merchantCats, 60);
  if (merchantCats) settings.merchantCats = merchantCats;
  const selfNames = cleanLearned(rs.selfNames, 60);
  if (selfNames) settings.selfNames = selfNames;
  const smsSenders = cleanLearned(rs.smsSenders, 40);
  if (smsSenders) settings.smsSenders = smsSenders;
  const captures = cleanSeen(raw.captures);
  return {
    v: 1,
    accounts: accounts.length ? accounts : base.accounts,
    cats: cats.length ? cats : base.cats,
    txns,
    budget: { ...(isAmount(rawBudget.total) ? { total: rawBudget.total } : {}), cats: budgetCats },
    repeats,
    saved,
    settings,
    ...(captures.length ? { captures } : {}),
  };
}

// ---------------------------------------------------------------- saving

let dirty = false;
// The write running now, if any: a change made during it is written by the same loop.
let flushing: Promise<void> | null = null;
// Set when book.json exists but could not be read: nothing is written then, so
// the file on disk is never replaced by an empty book.
let loadFailed = false;
export const didLoadFail = () => loadFailed;

function flush(): Promise<void> {
  const native = Native;
  if (!native || loadFailed) return Promise.resolve();
  if (flushing) return flushing;
  flushing = (async () => {
    while (dirty) {
      dirty = false;
      try {
        await native.save(FILE, JSON.stringify(book));
      } catch {
        // Disk full or similar: try again with the next change.
      }
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Written a moment after the change, not inside the tap that made it, so turning
 * the whole book into JSON never delays the screen that opens next. Leaving the
 * app writes at once (see the AppState listener below).
 */
function persist() {
  dirty = true;
  if (saveTimer || flushing) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flush();
  }, 150);
}

/**
 * Writes now, without the moment's wait, and resolves once it is on disk. For
 * leaving the app, and for a change from the computer: with Potli in the
 * background Android holds the app's timers until it is opened again.
 */
export function saveNow(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  return dirty || flushing ? flush() : Promise.resolve();
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;

function commit(next: Book) {
  book = next;
  emit();
  persist();
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNotifications, 250);
}

async function readFile(): Promise<string | null> {
  if (!Native) return null;
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      return await Native.load(FILE);
    } catch (e) {
      last = e;
      await new Promise<void>((r) => setTimeout(() => r(), 300 * (i + 1)));
    }
  }
  throw last;
}

export async function loadBook(): Promise<void> {
  // The book in memory is newer than the file: never load twice.
  if (ready) return;
  try {
    const text = await readFile();
    if (text) {
      let parsed: Book | null = null;
      try {
        parsed = cleanBook(JSON.parse(text));
      } catch {
        parsed = null;
      }
      if (parsed) {
        book = parsed;
      } else {
        // Unreadable file: keep a copy instead of writing over it, then start fresh.
        await Native?.save(`book-unreadable-${Date.now()}.json`, text).catch(() => {});
        book = freshBook();
        persist();
      }
    } else {
      book = freshBook();
      persist();
    }
  } catch {
    loadFailed = true;
    book = freshBook();
  }
  ready = true;
  catchUp();
  emit();
  syncNotifications();
}

/** Repeating entries that came due while the app was closed. Run at start and on return. */
export function catchUp() {
  const { txns, repeats } = dueRepeats(book.repeats, today(), (r, date, i) => ({
    ...r.t,
    id: newId(),
    date,
    created: Date.now() + i,
    repeat: r.id,
  }));
  if (txns.length) commit({ ...book, txns: [...book.txns, ...txns], repeats });
}

// ---------------------------------------------------------------- notifications

export function syncNotifications() {
  if (!Native || !ready) return;
  const s = book.settings;
  let lastCreated = 0;
  for (const t of book.txns) if (t.created > lastCreated && !t.repeat) lastCreated = t.created;
  Native.setPrivate?.(s.lock);
  // The quick-add notification is icons only: no amount ever goes to the shade.
  Native.sync({
    capture: !!s.capture,
    place: !!s.place,
    quickAdd: s.quickAdd,
    lastLogged: lastCreated ? today(new Date(lastCreated)) : null,
    reminder: s.reminder,
    hour: s.remindAt[0],
    minute: s.remindAt[1],
  });
}

// ---------------------------------------------------------------- entries

/** `created` is the entry's time: now, unless a time was picked for it. */
export function addTxn(t: Omit<Txn, 'id' | 'created'> & { id?: string; created?: number }): Txn {
  const full: Txn = { ...t, id: t.id ?? newId(), created: t.created ?? Date.now() };
  const last = { ...book.settings.last };
  if (full.kind === 'transfer') last.transfer = { account: full.account, to: full.to };
  else if (!full.adjust) last[full.kind] = { account: full.account, cat: full.cat };
  commit({ ...book, txns: [...book.txns, full], settings: { ...book.settings, last } });
  return full;
}

/** Editing or opening an entry the phone recorded means you have seen it. */
function withoutFresh(t: Txn): Txn {
  const out = { ...t };
  delete out.fresh;
  return out;
}

export function updateTxn(t: Txn) {
  // An entry made from a notification teaches its bank's account and the shop's category.
  const seen = t.auto ? book.captures?.find((s) => s.id === t.auto) : undefined;
  const next = withoutFresh(t);
  commit({
    ...book,
    txns: book.txns.map((x) => (x.id === t.id ? next : x)),
    settings: seen ? learnFrom(book.settings, seen, next) : book.settings,
  });
}

const setCapture = (captures: Seen[] | undefined, id: string | undefined, patch: Partial<Seen>) =>
  id && captures ? captures.map((s) => (s.id === id ? { ...s, ...patch } : s)) : captures;

export function deleteTxn(id: string): Txn | null {
  const t = book.txns.find((x) => x.id === id) ?? null;
  if (t?.photo) Native?.deletePhoto?.(t.photo);
  // Its notification stays known (so its twin is not added again), as one you turned down.
  if (t) commit({ ...book, txns: book.txns.filter((x) => x.id !== id), captures: setCapture(book.captures, t.auto, { state: 'dismissed' }) });
  return t;
}

/** Puts back a deleted entry (Undo). */
export function restoreTxn(t: Txn) {
  if (book.txns.some((x) => x.id === t.id)) return;
  commit({ ...book, txns: [...book.txns, t], captures: setCapture(book.captures, t.auto, { state: t.auto ? 'recorded' : undefined }) });
}

/** You opened an entry the phone recorded: its dot goes. */
export function markOpened(id: string) {
  const t = book.txns.find((x) => x.id === id);
  if (!t?.fresh) return;
  const rest = withoutFresh(t);
  commit({ ...book, txns: book.txns.map((x) => (x.id === id ? rest : x)) });
}

// ---------------------------------------------------------------- notifications into entries

let ingesting = false;
// A notification that came in while the queue was being read: read again after.
let again = false;

/** Reads what the phone queued from bank and wallet notifications. Returns how many entries were recorded. */
export async function ingestCaptures(): Promise<number> {
  if (!Native?.takeCaptures || !ready || loadFailed || !book.settings.capture) return 0;
  if (ingesting) {
    again = true;
    return 0;
  }
  ingesting = true;
  try {
    const list = parseQueue(await Native.takeCaptures());
    if (!list.length) return 0;
    const { book: next, recorded } = applyCaptures(book, list, Date.now(), newId);
    if (next !== book) commit(next);
    Native.dropCaptures?.(list.map((c) => c.id));
    fillPlaceNames();
    return recorded;
  } catch {
    return 0;
  } finally {
    ingesting = false;
    if (again) {
      again = false;
      setTimeout(() => ingestCaptures(), 50);
    }
  }
}

// ---------------------------------------------------------------- places

let naming = false;

/**
 * Bank alerts save the spot first; the name is looked up here, a few at a time,
 * whenever the phone can (it needs the internet). Entries that never get a name
 * still show their spot on the map.
 */
export async function fillPlaceNames(): Promise<void> {
  if (!Native?.placeName || !ready || naming) return;
  const todo = book.txns.filter((t) => t.place && !t.place.name).slice(-8);
  if (!todo.length) return;
  naming = true;
  try {
    const names = new Map<string, string>();
    for (const t of todo) {
      const name = await Native.placeName(t.place!.lat, t.place!.lng).catch(() => null);
      if (name) names.set(t.id, name.slice(0, 80));
    }
    if (names.size) {
      commit({
        ...book,
        txns: book.txns.map((t) => (names.has(t.id) && t.place ? { ...t, place: { ...t.place, name: names.get(t.id) } } : t)),
      });
    }
  } finally {
    naming = false;
  }
}

/** A notification in the check list became an entry: remember its account and category for next time. */
export function resolveCapture(id: string, t: Txn) {
  const seen = book.captures?.find((s) => s.id === id);
  if (!seen) return;
  commit({
    ...book,
    captures: setCapture(book.captures, id, { state: 'added', txn: t.id, draft: undefined }),
    settings: learnFrom(book.settings, seen, t),
    txns: book.txns.map((x) => (x.id === t.id ? { ...x, auto: id } : x)),
  });
}

/** Adds a Money Manager backup's accounts, categories and entries, and saves at once. */
export async function importMoneyManager(data: MmData) {
  const out = importMm(book, data, Date.now());
  if (out.entries || out.accounts || out.cats) {
    commit(out.book);
    await saveNow();
  }
  return out;
}

/** Left with Back while in To check: what was typed stays with it (none: it is forgotten). */
export function keepCaptureDraft(id: string, draft: CaptureDraft | undefined) {
  commit({ ...book, captures: setCapture(book.captures, id, { draft }) });
}

/** Not money, or not yours: it leaves the check list (and still stops its twin). */
export function dismissCapture(id: string) {
  commit({ ...book, captures: setCapture(book.captures, id, { state: 'dismissed' }) });
}

// ---------------------------------------------------------------- accounts

export function saveAccount(a: Omit<Account, 'id'> & { id?: string }): Account {
  const full: Account = { ...a, id: a.id ?? `a-${newId()}` };
  const exists = book.accounts.some((x) => x.id === full.id);
  commit({ ...book, accounts: exists ? book.accounts.map((x) => (x.id === full.id ? full : x)) : [...book.accounts, full] });
  return full;
}

export const accountInUse = (id: string) =>
  book.txns.some((t) => t.account === id || t.to === id) ||
  book.repeats.some((r) => r.t.account === id || r.t.to === id) ||
  book.saved.some((s) => s.t.account === id || s.t.to === id);

/** Only an account with no entries can be deleted; others can be hidden. */
export function deleteAccount(id: string): boolean {
  const a = book.accounts.find((x) => x.id === id);
  if (!a || accountInUse(id)) return false;
  // Keep at least one account showing.
  if (!a.hidden && book.accounts.filter((x) => !x.hidden && x.id !== id).length === 0) return false;
  commit({ ...book, accounts: book.accounts.filter((a) => a.id !== id) });
  return true;
}

export function moveAccount(id: string, dir: -1 | 1) {
  const list = [...book.accounts];
  const i = list.findIndex((a) => a.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  commit({ ...book, accounts: list });
}

// ---------------------------------------------------------------- categories

export function saveCategory(c: Omit<Category, 'id'> & { id?: string }): Category {
  const full: Category = { ...c, id: c.id ?? `c-${newId()}` };
  const exists = book.cats.some((x) => x.id === full.id);
  if (exists) {
    commit({ ...book, cats: book.cats.map((x) => (x.id === full.id ? full : x)) });
    return full;
  }
  // A new category goes before "Other" of its kind, so Other stays last.
  const cats = [...book.cats];
  const other = cats.findIndex((x) => x.kind === full.kind && x.name.toLowerCase() === 'other');
  if (other >= 0) cats.splice(other, 0, full);
  else cats.push(full);
  commit({ ...book, cats });
  return full;
}

export const categoryInUse = (id: string) =>
  book.txns.some((t) => t.cat === id) || book.repeats.some((r) => r.t.cat === id) || book.saved.some((s) => s.t.cat === id);

export function deleteCategory(id: string): boolean {
  if (categoryInUse(id)) return false;
  const cats = { ...book.budget.cats };
  delete cats[id];
  commit({ ...book, cats: book.cats.filter((c) => c.id !== id), budget: { ...book.budget, cats } });
  return true;
}

export function moveCategory(id: string, dir: -1 | 1) {
  const c = book.cats.find((x) => x.id === id);
  if (!c) return;
  // Move within its own kind only.
  const same = book.cats.filter((x) => x.kind === c.kind);
  const i = same.findIndex((x) => x.id === id);
  const j = i + dir;
  if (j < 0 || j >= same.length) return;
  [same[i], same[j]] = [same[j], same[i]];
  const other = book.cats.filter((x) => x.kind !== c.kind);
  commit({ ...book, cats: c.kind === 'expense' ? [...same, ...other] : [...other, ...same] });
}

// ---------------------------------------------------------------- budget, repeats, saved, settings

export function setBudget(cat: string | 'total', amount: number | null) {
  if (cat === 'total') {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { total: _drop, ...rest } = book.budget;
    commit({ ...book, budget: amount ? { ...rest, total: amount } : rest });
    return;
  }
  const cats = { ...book.budget.cats };
  if (amount) cats[cat] = amount;
  else delete cats[cat];
  commit({ ...book, budget: { ...book.budget, cats } });
}

export function addRepeat(r: Omit<Repeat, 'id'>): Repeat {
  const full = { ...r, id: `r-${newId()}` };
  commit({ ...book, repeats: [...book.repeats, full] });
  return full;
}

export function stopRepeat(id: string) {
  commit({ ...book, repeats: book.repeats.filter((r) => r.id !== id) });
}

const sameDraft = (a: Draft, b: Draft) =>
  a.kind === b.kind && a.amount === b.amount && a.account === b.account && a.to === b.to && a.cat === b.cat && a.note === b.note;

/** Returns false when the same entry is already saved. */
export function addSaved(t: Draft): boolean {
  if (book.saved.some((s) => sameDraft(s.t, t))) return false;
  commit({ ...book, saved: [...book.saved, { id: `s-${newId()}`, t }] });
  return true;
}

export function deleteSaved(id: string) {
  commit({ ...book, saved: book.saved.filter((s) => s.id !== id) });
}

export function setSettings(patch: Partial<Settings>) {
  commit({ ...book, settings: { ...book.settings, ...patch } });
}

/** Kept so the notification's Groups icon can open this group again. */
export function rememberGroup(gid: string) {
  if (!ready || book.settings.lastGroup === gid) return;
  setSettings({ lastGroup: gid });
}

/** Replaces everything with a backup. The caller has already asked. */
export function replaceBook(next: Book) {
  // App lock depends on this phone's screen lock, and quick add on its notification
  // permission: keep this phone's choice for both.
  const { lock, quickAdd, capture } = book.settings;
  commit({ ...next, settings: { ...next.settings, lock, quickAdd, capture } });
  catchUp();
}

// ---------------------------------------------------------------- today

let todayNow = today();
const dayListeners = new Set<() => void>();
let dayTimer: ReturnType<typeof setTimeout> | null = null;

function checkDay() {
  const t = today();
  if (t !== todayNow) {
    todayNow = t;
    dayListeners.forEach((l) => l());
    catchUp();
    syncNotifications();
  }
  if (dayTimer) clearTimeout(dayTimer);
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
  dayTimer = setTimeout(checkDay, next.getTime() - now.getTime());
}

AppState.addEventListener('change', (s) => {
  if (s === 'active') checkDay();
  else saveNow();
});

/** Today's date. It moves on at midnight and when the app comes back, so a screen left open never shows yesterday. */
export function useToday(): string {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    dayListeners.add(l);
    if (!dayTimer) checkDay();
    return () => {
      dayListeners.delete(l);
    };
  }, []);
  return todayNow;
}

/**
 * Quick add is on for a new install, but Android 13+ shows nothing until the app
 * may post notifications. Ask once; if refused, show the switch as off.
 */
export async function askForQuickAddOnce() {
  if (!Native || !book.settings.quickAdd || book.settings.askedNotify) return;
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
  if (await Native.notificationsAllowed()) return;
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => null);
  const ok = r === PermissionsAndroid.RESULTS.GRANTED;
  setSettings({ askedNotify: true, ...(ok ? {} : { quickAdd: false }) });
}
