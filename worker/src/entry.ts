// POST /entry: someone added or changed an expense or a payment in a group. Everyone
// it concerns, except the one who wrote it, gets a notification: a part of the
// expense, having paid it, or a payment to or from them. Deleting tells no one.
//
// The caller can only announce an entry they wrote last (`updatedBy`), so this
// cannot be used to send pushes about other people's entries.

import { getDoc, patchDoc, sendPush, str, type Env, type Fields, type Value } from './google.ts';
import { ApiError, clipName, formatAmount } from './util.ts';

const GID_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{9}$/;
const EID_RE = /^[A-Za-z0-9]{1,40}$/;
const MEMBER_ID_RE = /^m\d{1,3}$/;
const MAX_BODY_BYTES = 512;
// One entry, changed again and again: one notification a minute at most.
const SAME_ENTRY_MS = 60 * 1000;

const badRequest = () => new ApiError(400, 'bad-request');
const int = (v: Value | undefined): number => Number(v?.integerValue ?? v?.doubleValue ?? NaN);
const rs = (paisa: number) => `Rs ${formatAmount(paisa)}`;

async function readBody(request: Request): Promise<{ gid: string; eid: string; edit: boolean }> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) throw badRequest();
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw badRequest();
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw badRequest();
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw badRequest();
  const { gid, eid, edit } = body as Record<string, unknown>;
  if (typeof gid !== 'string' || !GID_RE.test(gid)) throw badRequest();
  if (typeof eid !== 'string' || !EID_RE.test(eid)) throw badRequest();
  if (edit !== undefined && typeof edit !== 'boolean') throw badRequest();
  return { gid, eid, edit: edit === true };
}

interface Note {
  to: string;
  title: string;
  body: string;
}

/** What each person it concerns is told. Pure, so it can be checked on its own. */
export function notesFor(
  entry: Fields,
  senderId: string,
  name: (mid: string) => string,
  groupName: string,
  edit: boolean,
): Note[] {
  const sender = name(senderId);
  const verb = edit ? 'changed' : 'added';
  const out: Note[] = [];
  if (str(entry.type) === 'expense') {
    const title = clipName(str(entry.title), 'an expense');
    const amount = int(entry.amount);
    const paidBy = str(entry.paidBy) ?? '';
    const owed: Fields = entry.owed?.mapValue?.fields ?? {};
    const people = new Set<string>([paidBy, ...Object.keys(owed).filter((m) => int(owed[m]) > 0)]);
    for (const mid of people) {
      if (!MEMBER_ID_RE.test(mid) || mid === senderId) continue;
      const part = int(owed[mid]) || 0;
      const bits: string[] = [];
      if (mid === paidBy) bits.push(`You paid ${rs(amount)}`);
      else bits.push(`${paidBy === senderId ? sender : name(paidBy)} paid ${rs(amount)}`);
      if (part > 0) bits.push(`your part ${rs(part)}`);
      out.push({ to: mid, title: `${sender} ${verb} ${title}`, body: `${bits.join(' · ')} · ${groupName}` });
    }
    return out;
  }
  if (str(entry.type) === 'payment') {
    const amount = int(entry.amount);
    const from = str(entry.from) ?? '';
    const to = str(entry.to) ?? '';
    const changed = edit ? 'Changed: ' : '';
    if (MEMBER_ID_RE.test(to) && to !== senderId) {
      const who = from === senderId ? sender : name(from);
      out.push({ to, title: `${changed}${who} paid you ${rs(amount)}`, body: from === senderId ? groupName : `Added by ${sender} · ${groupName}` });
    }
    if (MEMBER_ID_RE.test(from) && from !== senderId) {
      const whom = to === senderId ? sender : name(to);
      out.push({ to: from, title: `${changed}You paid ${whom} ${rs(amount)}`, body: `Added by ${sender} · ${groupName}` });
    }
  }
  return out;
}

export async function entryAdded(request: Request, env: Env, uid: string): Promise<number> {
  const { gid, eid, edit } = await readBody(request);

  const [group, entry] = await Promise.all([
    getDoc(env, ['groups', gid], ['name', 'members', 'memberUids']),
    getDoc(env, ['groups', gid, 'entries', eid], ['type', 'title', 'amount', 'paidBy', 'owed', 'from', 'to', 'updatedBy']),
  ]);
  if (!group) throw new ApiError(404, 'no-group');
  if (!entry) throw new ApiError(404, 'no-entry');
  const memberUids = (group.memberUids?.arrayValue?.values ?? []).map(str);
  const members: Fields = group.members?.mapValue?.fields ?? {};
  if (!memberUids.includes(uid)) throw new ApiError(403, 'not-member');
  // Only the one who wrote it last can tell the others about it.
  if (str(entry.updatedBy) !== uid) throw new ApiError(403, 'not-yours');
  const sender = Object.entries(members).find(([id, m]) => MEMBER_ID_RE.test(id) && str(m.mapValue?.fields?.uid) === uid);
  if (!sender) throw new ApiError(403, 'not-member');

  // The same entry a moment ago: once is enough.
  const seenDoc = ['notified', `${gid}_${eid}`];
  const seen = await getDoc(env, seenDoc, ['at']);
  const lastAt = Date.parse(seen?.at?.timestampValue ?? '');
  if (Number.isFinite(lastAt) && Date.now() - lastAt < SAME_ENTRY_MS) return 0;

  const memberName = (mid: string) =>
    clipName(Object.hasOwn(members, mid) ? str(members[mid]?.mapValue?.fields?.name) : undefined, 'Someone').split(/\s+/)[0] || 'Someone';
  const notes = notesFor(entry, sender[0], memberName, clipName(str(group.name), 'Group'), edit);

  let sent = 0;
  await Promise.all(
    notes.map(async (n) => {
      const targetUid = str(members[n.to]?.mapValue?.fields?.uid);
      if (!targetUid || targetUid === uid || !memberUids.includes(targetUid)) return;
      const device = await getDoc(env, ['devices', targetUid], ['token']);
      const token = str(device?.token)?.trim();
      if (!token) return;
      const r = await sendPush(env, {
        token,
        notification: { title: n.title, body: n.body },
        data: { gid, type: 'entry' },
        // One notice per entry: a change replaces the one about adding it.
        android: { priority: 'HIGH', notification: { channel_id: 'reminders', tag: `entry-${eid}` } },
      }).catch(() => 'gone' as const);
      if (r === 'sent') sent += 1;
    }),
  );
  await patchDoc(env, seenDoc, { at: { timestampValue: new Date().toISOString() } }).catch(() => {});
  return sent;
}
