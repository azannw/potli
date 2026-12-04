// hisaab-remind: POST /remind sends one member's phone a "you owe" push through FCM HTTP v1.
// POST /release, and a check every 2 minutes, tell every phone when a new Potli is out
// (release.ts). See README.md for the request/response contract.

import { verifyIdToken } from './idtoken.ts';
import { getDoc, patchDoc, sendPush, str, type Env, type Fields } from './google.ts';
import { ApiError, UpstreamError, clipName, formatAmount } from './util.ts';
import { announce } from './release.ts';
import { entryAdded } from './entry.ts';

const GID_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{9}$/;
// Member ids are "m0", "m1"... No "_" (it separates the parts of a reminder doc id) and no "/".
const MEMBER_ID_RE = /^[A-Za-z0-9-]{1,40}$/;
const MAX_AMOUNT = 1e11; // paisa, exclusive
const MAX_BODY_BYTES = 1024;
const REMIND_EVERY_MS = 12 * 60 * 60 * 1000;

const badRequest = () => new ApiError(400, 'bad-request');

function json(status: number, body: object, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}

/** Step 1: the caller's uid from `Authorization: Bearer <Firebase ID token>`. */
async function callerUid(request: Request, env: Env): Promise<string> {
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') ?? '');
  const uid = m?.[1] ? await verifyIdToken(m[1], env.FIREBASE_PROJECT_ID) : null;
  if (!uid) throw new ApiError(401, 'bad-token');
  return uid;
}

/** Step 2: `{ gid, to, amount }`, strictly. */
async function readBody(request: Request): Promise<{ gid: string; to: string; amount: number }> {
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
  const { gid, to, amount } = body as Record<string, unknown>;
  if (typeof gid !== 'string' || !GID_RE.test(gid)) throw badRequest();
  if (typeof to !== 'string' || !MEMBER_ID_RE.test(to)) throw badRequest();
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0 || amount >= MAX_AMOUNT) throw badRequest();
  return { gid, to, amount };
}

async function remind(request: Request, env: Env, ctx: ExecutionContext): Promise<void> {
  const uid = await callerUid(request, env);
  const { gid, to, amount } = await readBody(request);

  // Step 4: group, sender, target.
  const group = await getDoc(env, ['groups', gid], ['name', 'members', 'memberUids']);
  if (!group) throw new ApiError(404, 'no-group');
  const memberUids = (group.memberUids?.arrayValue?.values ?? []).map(str);
  const members: Fields = group.members?.mapValue?.fields ?? {};

  if (!memberUids.includes(uid)) throw new ApiError(403, 'not-member');
  const sender = Object.entries(members).find(([id, m]) => MEMBER_ID_RE.test(id) && str(m.mapValue?.fields?.uid) === uid);
  if (!sender) throw new ApiError(403, 'not-member');
  const [fromId, fromValue] = sender;

  // hasOwn: `to` comes from the caller, and "constructor" is a valid-looking id.
  const target = Object.hasOwn(members, to) ? members[to]?.mapValue?.fields : undefined;
  if (!target || to === fromId) throw new ApiError(400, 'no-target');
  const targetUid = str(target.uid);
  if (!targetUid) throw new ApiError(409, 'not-joined');
  if (targetUid === uid) throw new ApiError(400, 'no-target'); // same person in two slots
  if (!memberUids.includes(targetUid)) throw new ApiError(409, 'not-joined'); // slot points at a non-member

  // Steps 5 and 6 read at the same time: the last reminder and the target's phone.
  const reminderDoc = ['reminders', `${gid}_${fromId}_${to}`];
  const [last, device] = await Promise.all([getDoc(env, reminderDoc, ['at']), getDoc(env, ['devices', targetUid], ['token'])]);

  // Step 5: at most one reminder per sender -> target pair per group every 12 hours.
  const lastAt = Date.parse(last?.at?.timestampValue ?? '');
  if (Number.isFinite(lastAt)) {
    const waitMs = lastAt + REMIND_EVERY_MS - Date.now();
    if (waitMs > 0) throw new ApiError(429, 'too-soon', { 'retry-after': String(Math.ceil(waitMs / 1000)) });
  }

  // Step 6: the target's phone.
  const token = str(device?.token)?.trim();
  if (!token) throw new ApiError(409, 'no-device');

  // Step 7: push.
  const senderName = clipName(str(fromValue.mapValue?.fields?.name), 'Someone');
  const groupName = clipName(str(group.name), 'Group');
  const result = await sendPush(env, {
    token,
    notification: { title: `You owe ${senderName} Rs ${formatAmount(amount)}`, body: groupName },
    data: { gid, type: 'remind' },
    android: { priority: 'HIGH', notification: { channel_id: 'reminders', tag: `remind-${gid}` } },
  });
  if (result === 'gone') throw new ApiError(410, 'no-device');

  // Step 8: remember it, after answering. The push already went out, so a failed write is logged.
  ctx.waitUntil(
    patchDoc(env, reminderDoc, { at: { timestampValue: new Date().toISOString() } }).catch((e) =>
      console.error('reminder sent but rate-limit write failed:', e instanceof Error ? e.message : 'unknown'),
    ),
  );
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);
    // Announces the latest release, once. No caller can choose what it says: it comes from GitHub.
    if (request.method === 'POST' && pathname === '/release') {
      try {
        return json(200, { result: await announce(env) });
      } catch (e) {
        console.error('release announce failed:', e instanceof Error ? `${e.name}: ${e.message}` : 'unknown');
        return json(502, { error: 'upstream' });
      }
    }
    // An expense or payment was added or changed: tell everyone it concerns (entry.ts).
    if (request.method === 'POST' && pathname === '/entry') {
      try {
        const uid = await callerUid(request, env);
        return json(200, { sent: await entryAdded(request, env, uid) });
      } catch (e) {
        if (e instanceof ApiError) return json(e.status, { error: e.code }, e.headers);
        console.error('entry notice failed:', e instanceof Error ? `${e.name}: ${e.message}` : 'unknown');
        if (e instanceof UpstreamError) return json(502, { error: 'upstream' });
        return json(500, { error: 'internal' });
      }
    }
    if (request.method !== 'POST' || pathname !== '/remind') return json(404, { error: 'not-found' });
    try {
      await remind(request, env, ctx);
      return json(200, { ok: true });
    } catch (e) {
      if (e instanceof ApiError) return json(e.status, { error: e.code }, e.headers);
      // Messages here are our own or the runtime's; none carries a token or a key.
      console.error('remind failed:', e instanceof Error ? `${e.name}: ${e.message}` : 'unknown');
      if (e instanceof UpstreamError) return json(502, { error: 'upstream' });
      return json(500, { error: 'internal' });
    }
  },

  // Every 2 minutes: a release published on GitHub reaches the phones without anyone calling /release.
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      announce(env).then(
        () => undefined,
        (e) => console.error('scheduled announce failed:', e instanceof Error ? `${e.name}: ${e.message}` : 'unknown'),
      ),
    );
  },
} satisfies ExportedHandler<Env>;
