import { useEffect, useState } from 'react';
import { DeviceEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';
import { getMessaging, getToken, onMessage, onTokenRefresh, subscribeToTopic } from '@react-native-firebase/messaging';
import { getAuth, getIdToken, onAuthStateChanged, signInAnonymously } from '@react-native-firebase/auth';
import {
  getFirestore,
  doc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  getDoc,
  getDocs,
  getDocsFromCache,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
  deleteField,
} from '@react-native-firebase/firestore';
import type { Entry, ExpenseEntry, Member, PaymentEntry } from './money';
import { REMIND_URL } from './config';

// ---------------------------------------------------------------------------
// Firestore layout
//   groups/{code}            name, currency, createdAt, createdBy, members{id:{name,uid?,order}}, memberUids[]
//   groups/{code}/entries/*  expenses and payments (see money.ts)
// The group's id IS its invite code. The rules let anyone signed in read a group
// whose code they know, and join it by claiming one member.
// Writes are not awaited where the UI can move on: offline, Firestore keeps them
// on the phone and the promise only settles once the server has them.
// ---------------------------------------------------------------------------

const db = () => getFirestore();

export interface Group {
  id: string;
  name: string;
  currency: string;
  members: Member[];
  memberUids: string[];
}

// Everything read from the server is checked before the app uses it, so one bad
// record (from an old version, or a modified app) can never crash a screen.
const MEMBER_ID = /^m\d{1,3}$/;
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

function toGroup(id: string, data: any): Group {
  const raw = data?.members && typeof data.members === 'object' ? data.members : {};
  const members: Member[] = Object.entries(raw)
    .filter(([mid, m]) => MEMBER_ID.test(mid) && !!m && typeof m === 'object')
    .map(([mid, m]: [string, any]) => ({
      id: mid,
      name: text(m.name, 24) || 'Someone',
      uid: typeof m.uid === 'string' ? m.uid : undefined,
      order: isInt(m.order) ? m.order : 999,
    }))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const memberUids = Array.isArray(data?.memberUids) ? data.memberUids.filter((u: unknown) => typeof u === 'string') : [];
  return { id, name: text(data?.name, 40) || 'Group', currency: 'PKR', members, memberUids };
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PAISA = 100_000_000_000;

function cleanMap(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  Object.entries(v as Record<string, unknown>).forEach(([k, n]) => {
    if (MEMBER_ID.test(k) && isInt(n) && n >= 0 && n < MAX_PAISA) out[k] = n;
  });
  return out;
}

/** null when the record is not a usable expense or payment; it is then left out. */
function toEntry(id: string, d: any): Entry | null {
  if (!d || !isInt(d.amount) || d.amount <= 0 || d.amount >= MAX_PAISA) return null;
  const date = typeof d.date === 'string' && ISO_DAY.test(d.date) ? d.date : null;
  if (!date) return null;
  const createdAt = d.createdAt?.toMillis ? d.createdAt.toMillis() : Date.now();
  const note = typeof d.note === 'string' && d.note.trim() ? d.note.slice(0, 200) : undefined;
  if (d.type === 'payment') {
    if (typeof d.from !== 'string' || typeof d.to !== 'string' || d.from === d.to) return null;
    return { id, type: 'payment', amount: d.amount, from: d.from, to: d.to, note, date, createdAt };
  }
  if (d.type !== 'expense' || typeof d.paidBy !== 'string') return null;
  const owed = cleanMap(d.owed);
  // Older entries could be split by percent or shares. What each person owes was
  // stored either way, so they open as typed amounts and keep their numbers.
  const equal = (d.mode ?? 'equal') === 'equal';
  return {
    id,
    type: 'expense',
    title: text(d.title, 60) || 'Expense',
    amount: d.amount,
    paidBy: d.paidBy,
    mode: equal ? 'equal' : 'exact',
    values: equal ? {} : owed,
    owed,
    note,
    date,
    createdAt,
  };
}

// ---- auth ----

export function useUid(): { uid: string | null; error: string | null } {
  const [uid, setUid] = useState<string | null>(getAuth().currentUser?.uid ?? null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;
    // Offline on the very first start: keep trying quietly. Your own money works meanwhile.
    const attempt = () =>
      signInAnonymously(getAuth()).catch(() => {
        setError('Groups need the internet the first time. Your own accounts work offline.');
        retry = setTimeout(attempt, 8000);
      });
    const stop = onAuthStateChanged(getAuth(), (user) => {
      if (user) {
        setUid(user.uid);
        setError(null);
      } else {
        attempt();
      }
    });
    return () => {
      stop();
      if (retry) clearTimeout(retry);
    };
  }, []);
  return { uid, error };
}

export const currentUid = () => getAuth().currentUser?.uid ?? '';

/** The signed-in id, waiting up to `ms` for sign-in to come back after a cold start ('' if it does not). */
function uidSoon(ms: number): Promise<string> {
  return new Promise((resolve) => {
    let done = false;
    let stop: (() => void) | undefined;
    const finish = (uid: string) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      stop?.();
      resolve(uid);
    };
    const timer = setTimeout(() => finish(currentUid()), ms);
    stop = onAuthStateChanged(getAuth(), (user) => {
      if (user) finish(user.uid);
    });
    // It can answer before it has handed back its stop function.
    if (done) stop();
  });
}

// ---- codes ----

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I, O, 0, 1: they get misread

// Provided at startup by react-native-get-random-values (see index.js).
declare const crypto: { getRandomValues<T extends ArrayBufferView>(array: T): T };

const CODE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{9}$/;

/** A random 9-character code from the phone's secure random source (not Math.random). */
export function newCode(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  // 32 letters, so the low 5 bits of each byte pick one with no bias.
  return Array.from(bytes, (b) => ALPHABET[b & 31]).join('');
}

export const isCode = (code: string) => CODE.test(code);

/** "k7q2mx9pd" or "K7Q-2MX-9PD" -> "K7Q2MX9PD" */
export const cleanCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const prettyCode = (code: string) => code.replace(/(.{3})(?=.)/g, '$1-');

// ---- groups ----

export function useGroups(uid: string | null): { groups: Group[]; loading: boolean } {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db(), 'groups'), where('memberUids', 'array-contains', uid));
    return onSnapshot(
      q,
      (snap) => {
        setGroups(snap.docs.map((d) => toGroup(d.id, d.data())).sort((a, b) => a.name.localeCompare(b.name)));
        setLoading(false);
      },
      () => setLoading(false),
    );
  }, [uid]);
  return { groups, loading };
}

/**
 * The groups you are in, for a one-off decision outside a screen. The phone's own
 * copy answers at once; the server is asked only when that copy is empty.
 */
export async function myGroups(): Promise<Array<{ id: string; name: string }>> {
  // Just after a cold start, sign-in is still coming back: give it a moment.
  const uid = currentUid() || (await uidSoon(3000));
  if (!uid) return [];
  const q = query(collection(db(), 'groups'), where('memberUids', 'array-contains', uid));
  const pick = (snap: { docs: Array<{ id: string; data: () => any }> }) =>
    snap.docs.map((d) => ({ id: d.id, name: typeof d.data()?.name === 'string' ? d.data().name : '' }));
  try {
    const cached = await getDocsFromCache(q);
    if (!cached.empty) return pick(cached);
  } catch {
    // nothing on the phone yet
  }
  try {
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000));
    return pick(await Promise.race([getDocs(q), timeout]));
  } catch {
    return [];
  }
}

export function useGroup(gid: string): Group | null {
  const [group, setGroup] = useState<Group | null>(null);
  useEffect(() => {
    return onSnapshot(
      doc(db(), 'groups', gid),
      (snap) => {
        if (snap.exists()) setGroup(toGroup(snap.id, snap.data()));
      },
      () => {}, // no access (not a member, or offline before the first sync): stays empty
    );
  }, [gid]);
  return group;
}

export function createGroup(name: string, myName: string, others: string[]): string {
  const code = newCode();
  const uid = currentUid();
  const members: Record<string, { name: string; uid?: string; order: number }> = {
    m0: { name: myName.trim(), uid, order: 0 },
  };
  others
    .map((n) => n.trim())
    .filter(Boolean)
    .forEach((n, i) => (members[`m${i + 1}`] = { name: n, order: i + 1 }));
  setDoc(doc(db(), 'groups', code), {
    name: name.trim(),
    currency: 'PKR',
    createdAt: serverTimestamp(),
    createdBy: uid,
    members,
    memberUids: [uid],
  }).catch(() => {});
  return code;
}

/** Needs the internet: the group lives on the server until this phone has joined it. */
export async function findGroup(code: string): Promise<Group | null> {
  if (!isCode(code)) return null;
  const snap = await getDoc(doc(db(), 'groups', code));
  return snap.exists() ? toGroup(snap.id, snap.data()) : null;
}

export async function claimMember(gid: string, memberId: string): Promise<void> {
  const uid = currentUid();
  await updateDoc(doc(db(), 'groups', gid), {
    [`members.${memberId}.uid`]: uid,
    memberUids: arrayUnion(uid),
    // Names the one person being taken; the security rules check nothing else changes.
    claim: memberId,
  });
}

export function addMember(group: Group, name: string): void {
  const next = group.members.reduce((n, m) => Math.max(n, Number(m.id.slice(1)) || 0), 0) + 1;
  updateDoc(doc(db(), 'groups', group.id), {
    [`members.m${next}`]: { name: name.trim(), order: next },
  }).catch(() => {});
}

/**
 * Leave a group. Your name stays in it, free for anyone to pick, with its
 * expenses; the group leaves your list. Join again with the code to pick a name.
 * Resolves 'later' when the server has not answered in 8 s (offline): the
 * change still goes when the phone is back online.
 */
export function leaveGroup(gid: string, memberId: string): Promise<'done' | 'later'> {
  const write = updateDoc(doc(db(), 'groups', gid), {
    [`members.${memberId}.uid`]: deleteField(),
    memberUids: arrayRemove(currentUid()),
    // Names the one person leaving; the security rules check nothing else changes.
    leave: memberId,
  });
  return Promise.race([write.then(() => 'done' as const), new Promise<'later'>((ok) => setTimeout(() => ok('later'), 8000))]);
}

// ---- entries ----

export function useEntries(gid: string): { entries: Entry[]; loading: boolean } {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | undefined;
    const q = query(collection(db(), 'groups', gid, 'entries'), orderBy('date', 'desc'));
    const stop = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => toEntry(d.id, d.data())).filter((e): e is Entry => e !== null);
        list.sort((a, b) => (a.date === b.date ? (b.createdAt ?? 0) - (a.createdAt ?? 0) : a.date < b.date ? 1 : -1));
        setEntries(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
        // Right after joining, the phone can know it is a member a moment before the
        // server does, and a refused listener stops for good. Try again a few times.
        if (attempt < 5) retry = setTimeout(() => setAttempt((a) => a + 1), 1500 * (attempt + 1));
      },
    );
    return () => {
      stop();
      if (retry) clearTimeout(retry);
    };
  }, [gid, attempt]);
  return { entries, loading };
}



export type NewEntry = Omit<ExpenseEntry, 'id' | 'createdAt'> | Omit<PaymentEntry, 'id' | 'createdAt'>;

/**
 * Everyone an entry concerns (a part of it, paid it, a payment to or from them)
 * gets a notification that it was added or changed, once the server has it. The
 * worker checks that you wrote it last; a deleted one tells no one.
 */
async function tellOthers(gid: string, eid: string, edit: boolean): Promise<void> {
  const user = getAuth().currentUser;
  if (!REMIND_URL || !user) return;
  try {
    const token = await getIdToken(user);
    await fetch(`${REMIND_URL}/entry`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ gid, eid, edit }),
    });
  } catch {
    // Offline or the worker is down: the entry is saved all the same.
  }
}

/** Saves an expense or payment and returns its id (known at once, even offline). */
export function saveEntry(gid: string, entry: NewEntry, id?: string): string {
  const { note, ...rest } = entry;
  const data: Record<string, unknown> = { ...rest, note: note?.trim() ?? '', updatedAt: serverTimestamp(), updatedBy: currentUid() };
  if (id) {
    updateDoc(doc(db(), 'groups', gid, 'entries', id), data)
      .then(() => tellOthers(gid, id, true))
      .catch(() => {});
    return id;
  }
  const ref = doc(collection(db(), 'groups', gid, 'entries'));
  setDoc(ref, { ...data, createdAt: serverTimestamp(), createdBy: currentUid() })
    .then(() => tellOthers(gid, ref.id, false))
    .catch(() => {});
  return ref.id;
}

/** Changes only the given fields of an entry, for example a payment's amount and date. */
export function patchEntry(gid: string, id: string, fields: Record<string, unknown>): void {
  updateDoc(doc(db(), 'groups', gid, 'entries', id), { ...fields, updatedAt: serverTimestamp(), updatedBy: currentUid() })
    .then(() => tellOthers(gid, id, true))
    .catch(() => {});
}

export function removeEntry(gid: string, id: string): void {
  deleteDoc(doc(db(), 'groups', gid, 'entries', id)).catch(() => {});
}

export type EntryState = { entry: Entry | null; state: 'loading' | 'found' | 'missing' };

/**
 * One entry, with whether it is still loading. "missing" also covers a refused
 * read (no longer in the group) and an offline phone without a cached copy.
 */
export function useEntryState(gid: string, id?: string): EntryState {
  const [st, setSt] = useState<EntryState>({ entry: null, state: id ? 'loading' : 'missing' });
  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(db(), 'groups', gid, 'entries', id),
      (snap) => {
        if (snap.exists()) setSt({ entry: toEntry(snap.id, snap.data()), state: 'found' });
        else setSt({ entry: null, state: 'missing' });
      },
      () => setSt({ entry: null, state: 'missing' }),
    );
  }, [gid, id]);
  return st;
}

export function useEntry(gid: string, id?: string): Entry | null {
  const [entry, setEntry] = useState<Entry | null>(null);
  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(db(), 'groups', gid, 'entries', id),
      (snap) => {
        if (snap.exists()) setEntry(toEntry(snap.id, snap.data()));
      },
      () => {},
    );
  }, [gid, id]);
  return entry;
}

// ---- new versions ----

/**
 * Every phone is on the "updates" topic: a new release reaches it at once as a data
 * push. Closed, index.js handles it; open, this does, and tells the banner.
 */
export function listenForUpdates(): () => void {
  const m = getMessaging();
  subscribeToTopic(m, 'updates').catch(() => {});
  return onMessage(m, async (msg) => {
    const tag = msg?.data?.type === 'update' ? msg.data.tag : undefined;
    if (typeof tag !== 'string') return;
    await NativeModules.Hisaab?.updateAnnounce?.(tag)?.catch?.(() => {});
    DeviceEventEmitter.emit('potliUpdate');
  });
}

// ---- reminders ----
// This phone's push token lives in devices/{uid}. Only the Worker reads it.

let registered = false;

/** Ask for notification permission once per app start and keep this phone's push token current. */
export async function registerDevice(): Promise<void> {
  const uid = currentUid();
  if (registered || !uid || !REMIND_URL) return;
  registered = true;
  try {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }
    const save = (token: string) =>
      setDoc(doc(db(), 'devices', uid), { token, updatedAt: serverTimestamp() }).catch(() => {});
    save(await getToken(getMessaging()));
    onTokenRefresh(getMessaging(), save);
  } catch {
    registered = false; // no Play services or offline: try again next time
  }
}

export type RemindResult = 'sent' | 'too-soon' | 'no-device' | 'not-joined' | 'off' | 'offline' | 'error';

/** Ask the Worker to notify member `to` that they owe this phone's member `amount` paisa. */
export async function sendReminder(gid: string, to: string, amount: number): Promise<RemindResult> {
  const user = getAuth().currentUser;
  if (!REMIND_URL || !user) return 'off';
  try {
    const token = await getIdToken(user);
    const res = await fetch(`${REMIND_URL}/remind`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ gid, to, amount }),
    });
    if (res.ok) return 'sent';
    const body: any = await res.json().catch(() => ({}));
    if (body?.error === 'too-soon') return 'too-soon';
    if (body?.error === 'no-device') return 'no-device';
    if (body?.error === 'not-joined') return 'not-joined';
    return 'error';
  } catch {
    return 'offline';
  }
}
