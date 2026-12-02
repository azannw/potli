// Service account access token, Firestore REST and FCM HTTP v1. fetch + WebCrypto only.

import { UpstreamError, b64urlEncode, b64urlJson, utf8 } from './util.ts';

export interface Env {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_CLIENT_EMAIL: string;
  FIREBASE_PRIVATE_KEY: string;
}

export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const SCOPES = 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging';
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const;
const REFRESH_EARLY_MS = 60_000;

/**
 * PKCS8 PEM -> signing key. Accepts the `private_key` value exactly as it sits in the
 * downloaded JSON: escaped `\n` sequences, real newlines, or wrapped in quotes.
 */
export async function importServiceKey(pem: string): Promise<CryptoKey> {
  const b64 = pem
    .replace(/\\r/g, '')
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '')
    .replace(/[^A-Za-z0-9+/=]/g, '');
  const bin = atob(b64);
  const der = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
  return crypto.subtle.importKey('pkcs8', der, RS256, false, ['sign']);
}

// Module scope caches, per isolate. Keyed by the secrets so a rotated key is picked up.
let signer: { pem: string; key: Promise<CryptoKey> } | null = null;
let cached: { email: string; token: string; expiresAt: number } | null = null;
let pending: Promise<string> | null = null;

function signingKey(pem: string): Promise<CryptoKey> {
  if (!signer || signer.pem !== pem) {
    const key = importServiceKey(pem);
    key.catch(() => {
      if (signer?.key === key) signer = null; // do not keep a failed import around
    });
    signer = { pem, key };
  }
  return signer.key;
}

async function fetchAccessToken(env: Env): Promise<string> {
  const email = env.FIREBASE_CLIENT_EMAIL;
  const key = await signingKey(env.FIREBASE_PRIVATE_KEY);
  const iat = Math.floor(Date.now() / 1000);
  const unsigned = `${b64urlJson({ alg: 'RS256', typ: 'JWT' })}.${b64urlJson({
    iss: email,
    scope: SCOPES,
    aud: TOKEN_URL,
    iat,
    exp: iat + 3600,
  })}`;
  const signature = new Uint8Array(await crypto.subtle.sign(RS256, key, utf8(unsigned)));
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${b64urlEncode(signature)}`,
    }).toString(),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: unknown; expires_in?: unknown; error?: unknown };
  if (!res.ok || typeof body.access_token !== 'string') {
    // `error` is a short code like "invalid_grant"; never the key or the assertion.
    throw new UpstreamError(`token exchange answered ${res.status} ${typeof body.error === 'string' ? body.error : ''}`.trim());
  }
  const ttlMs = (typeof body.expires_in === 'number' ? body.expires_in : 3600) * 1000;
  cached = { email, token: body.access_token, expiresAt: Date.now() + ttlMs - REFRESH_EARLY_MS };
  return body.access_token;
}

export async function accessToken(env: Env): Promise<string> {
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    throw new Error('FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY secrets are not set');
  }
  if (cached && cached.email === env.FIREBASE_CLIENT_EMAIL && Date.now() < cached.expiresAt) return cached.token;
  pending ??= fetchAccessToken(env).finally(() => {
    pending = null;
  });
  return pending;
}

/** fetch with the service account token; on a 401 drops the cached token and retries once. */
async function googleFetch(env: Env, url: string, init: RequestInit = {}): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const token = await accessToken(env);
    const res = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), authorization: `Bearer ${token}` } });
    if (res.status !== 401 || attempt > 0) return res;
    if (cached?.token === token) cached = null;
  }
}

// ---------- Firestore REST ----------

export interface Value {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
  mapValue?: { fields?: Fields };
  arrayValue?: { values?: Value[] };
}
export type Fields = Record<string, Value>;

const docsBase = (env: Env) =>
  `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/databases/(default)/documents`;

const docPath = (segments: string[]) => segments.map(encodeURIComponent).join('/');

/** Reads only `mask` fields of a document. null when the document does not exist. */
export async function getDoc(env: Env, segments: string[], mask: string[]): Promise<Fields | null> {
  const qs = mask.map((f) => `mask.fieldPaths=${encodeURIComponent(f)}`).join('&');
  const res = await googleFetch(env, `${docsBase(env)}/${docPath(segments)}?${qs}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new UpstreamError(`firestore read ${segments[0]} answered ${res.status}`);
  const doc = (await res.json()) as { fields?: Fields };
  return doc.fields ?? {};
}

/** Creates or updates only the given fields of a document. */
export async function patchDoc(env: Env, segments: string[], fields: Fields): Promise<void> {
  const qs = Object.keys(fields)
    .map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`)
    .join('&');
  const res = await googleFetch(env, `${docsBase(env)}/${docPath(segments)}?${qs}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) throw new UpstreamError(`firestore write ${segments[0]} answered ${res.status}`);
}

export const str = (v: Value | undefined): string | undefined =>
  typeof v?.stringValue === 'string' ? v.stringValue : undefined;

// ---------- FCM HTTP v1 ----------

/** To one phone (token) or to every phone on a topic. Without `notification` it is data only. */
export interface FcmMessage {
  token?: string;
  topic?: string;
  notification?: { title: string; body: string };
  data: Record<string, string>;
  android: { priority: 'HIGH' | 'NORMAL'; ttl?: string; notification?: { channel_id: string; tag: string } };
}

/** 'sent', or 'gone' when FCM says the registration token is dead (UNREGISTERED / NOT_FOUND). */
export async function sendPush(env: Env, message: FcmMessage): Promise<'sent' | 'gone'> {
  const res = await googleFetch(env, `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(env.FIREBASE_PROJECT_ID)}/messages:send`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  if (res.ok) return 'sent';
  const body = (await res.json().catch(() => ({}))) as {
    error?: { status?: unknown; details?: { errorCode?: unknown }[] };
  };
  const status = body.error?.status;
  const codes = (Array.isArray(body.error?.details) ? body.error.details : []).map((d) => d?.errorCode);
  if (status === 'NOT_FOUND' || codes.includes('UNREGISTERED') || codes.includes('NOT_FOUND')) return 'gone';
  throw new UpstreamError(`fcm answered ${res.status} ${typeof status === 'string' ? status : ''}`.trim());
}
