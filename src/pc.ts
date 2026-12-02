// PC Manager, the app's side. PcServer.kt passes each request from the
// computer here and waits for the answer, so every read and every change goes
// through the book on the phone: the phone stays the only copy of the money.
import { useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import type { Book, Txn } from './book/model';
import { addTxn, deleteTxn, getBook, isReady, Native, saveNow, updateTxn, validTxn, type PcState } from './book/store';

export type { PcState };

export interface PcRequest {
  rid: number;
  method: string;
  path: string;
  body?: string;
}

export type PcAction =
  | { type: 'add'; txn: Omit<Txn, 'id' | 'created'> }
  | { type: 'update'; txn: Txn }
  | { type: 'delete'; id: string };

export interface PcAnswer {
  status: number;
  body: unknown;
  action?: PcAction;
}

// What the computer may set on an entry. The rest (repeats, splits, places,
// bank alerts) is the phone's business.
const FIELDS = ['kind', 'amount', 'date', 'account', 'to', 'cat', 'note', 'savings'] as const;

function pick(raw: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of FIELDS) if (k in raw) out[k] = (raw as Record<string, unknown>)[k];
  return out;
}

/**
 * What one request means. Pure: it reads the book and says what to change;
 * the caller changes it. `check` turns raw fields into a valid entry, or null.
 */
export function answerPc(book: Book, req: PcRequest, check: (raw: unknown) => Txn | null): PcAnswer {
  if (req.method === 'GET' && req.path === '/api/book') {
    return {
      status: 200,
      body: {
        accounts: book.accounts,
        cats: book.cats,
        txns: book.txns,
        budget: book.budget,
        settings: { monthStart: book.settings.monthStart },
      },
    };
  }
  let raw: unknown = null;
  if (req.body) {
    try {
      raw = JSON.parse(req.body);
    } catch {
      return { status: 400, body: { error: 'The computer sent something unreadable' } };
    }
  }
  if (req.method === 'POST' && req.path === '/api/txn') {
    const t = check({ ...pick(raw), id: 'new', created: 0 });
    if (!t) return { status: 400, body: { error: 'Check the amount, the date and the account' } };
    const fresh: Omit<Txn, 'id' | 'created'> & { id?: string; created?: number } = { ...t };
    delete fresh.id;
    delete fresh.created;
    return { status: 200, body: { ok: true }, action: { type: 'add', txn: fresh } };
  }
  const m = /^\/api\/txn\/([^/]+)$/.exec(req.path);
  if (m) {
    const id = decodeURIComponent(m[1]);
    const cur = book.txns.find((t) => t.id === id);
    if (!cur) return { status: 404, body: { error: 'This entry is not on the phone any more' } };
    // A split or a group payment also lives in the group: change it on the phone, where both move together.
    if (cur.split || cur.pay) return { status: 409, body: { error: 'This entry is shared with a group. Change it on the phone.' } };
    if (req.method === 'DELETE') return { status: 200, body: { ok: true }, action: { type: 'delete', id } };
    if (req.method === 'PUT') {
      const next = check({ ...cur, ...pick(raw) });
      if (!next) return { status: 400, body: { error: 'Check the amount, the date and the account' } };
      return { status: 200, body: { ok: true }, action: { type: 'update', txn: { ...next, id: cur.id, created: cur.created } } };
    }
  }
  return { status: 404, body: { error: 'Not found' } };
}

let answering = false;

/**
 * Answers the computer for as long as the app runs, on screen or not. Called
 * once when the app starts and never tied to a screen, so leaving the PC
 * Manager screen, or Potli itself, does not stop it.
 */
export function answerComputer() {
  if (answering) return;
  answering = true;
  DeviceEventEmitter.addListener('pcRequest', (req: PcRequest) => {
    handle(req).catch(() => Native?.pcReply?.(req.rid, 500, JSON.stringify({ error: 'Something went wrong on the phone' })));
  });
}

async function handle(req: PcRequest) {
  if (!isReady()) {
    Native?.pcReply?.(req.rid, 503, JSON.stringify({ error: 'Potli is still opening your entries. Try again in a moment.' }));
    return;
  }
  let out: PcAnswer;
  try {
    out = answerPc(getBook(), req, validTxn);
    const a = out.action;
    if (a) {
      if (a.type === 'add') addTxn(a.txn);
      else if (a.type === 'update') updateTxn(a.txn);
      else deleteTxn(a.id);
      // On disk before the computer hears it worked.
      await saveNow();
    }
  } catch {
    out = { status: 500, body: { error: 'Something went wrong on the phone' } };
  }
  Native?.pcReply?.(req.rid, out.status, JSON.stringify(out.body));
}

/** PC Manager's state, kept current while the screen that asks is open. */
export function usePc(): PcState | null {
  const [state, setState] = useState<PcState | null>(null);
  useEffect(() => {
    let live = true;
    Native?.pcStatus?.()
      .then((s) => live && setState(s))
      .catch(() => {});
    const sub = DeviceEventEmitter.addListener('pcState', (s: PcState) => setState(s));
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return state;
}

/** "Chrome on Windows" from a browser's user agent. */
export function browserName(ua: string): string {
  const b = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'A browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'a Mac' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'an iPhone' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${b} on ${os}` : b;
}
