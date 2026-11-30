// Firebase Auth ID token verification (RS256 against Google's securetoken keys).
// Same checks as the Admin SDK's verifyIdToken, minus the revocation lookup.

import { UpstreamError, b64urlDecode, b64urlParseObject, utf8 } from './util.ts';

export const SECURETOKEN_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const IAT_SKEW_SEC = 5 * 60;
const MAX_TOKEN_LENGTH = 8192;
const DEFAULT_KEYS_TTL_SEC = 300; // only used if Google ever omits max-age
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' } as const;

interface KeySet {
  keys: Map<string, CryptoKey>;
  expiresAt: number; // ms epoch
}

// Module scope: lives as long as the isolate does, shared by every request it serves.
let keySet: KeySet | null = null;
let loading: Promise<KeySet> | null = null;

async function loadKeys(): Promise<KeySet> {
  const res = await fetch(SECURETOKEN_JWKS_URL);
  if (!res.ok) throw new UpstreamError(`securetoken keys answered ${res.status}`);
  const body = (await res.json()) as { keys?: unknown };
  const keys = new Map<string, CryptoKey>();
  for (const k of Array.isArray(body.keys) ? (body.keys as Record<string, unknown>[]) : []) {
    if (k?.kty !== 'RSA' || typeof k.kid !== 'string' || typeof k.n !== 'string' || typeof k.e !== 'string') continue;
    const jwk = { kty: 'RSA', n: k.n, e: k.e, alg: 'RS256', ext: true };
    keys.set(k.kid, await crypto.subtle.importKey('jwk', jwk, RS256, false, ['verify']));
  }
  if (keys.size === 0) throw new UpstreamError('securetoken keys response had no RSA keys');
  const maxAge = /(?:^|[,\s])max-age=(\d+)/i.exec(res.headers.get('cache-control') ?? '');
  const ttlSec = maxAge ? Number(maxAge[1]) : DEFAULT_KEYS_TTL_SEC;
  return { keys, expiresAt: Date.now() + ttlSec * 1000 };
}

async function googleKey(kid: string): Promise<CryptoKey | null> {
  if (!keySet || Date.now() >= keySet.expiresAt) {
    // One fetch per isolate at a time, however many requests arrive together.
    loading ??= loadKeys().finally(() => {
      loading = null;
    });
    keySet = await loading;
  }
  return keySet.keys.get(kid) ?? null;
}

/**
 * Returns the token's uid (`sub`) when it is a valid, unexpired Firebase ID token
 * for `projectId`, otherwise null. Throws UpstreamError only when Google's key
 * endpoint cannot be reached, which is not the caller's fault.
 */
export async function verifyIdToken(token: string, projectId: string): Promise<string | null> {
  if (!token || token.length > MAX_TOKEN_LENGTH) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts as [string, string, string];

  const header = b64urlParseObject(h);
  const claims = b64urlParseObject(p);
  if (!header || !claims) return null;
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return null;

  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== projectId) return null;
  if (claims.iss !== `https://securetoken.google.com/${projectId}`) return null;
  if (typeof claims.exp !== 'number' || !(claims.exp > now)) return null;
  if (typeof claims.iat !== 'number' || !(claims.iat <= now + IAT_SKEW_SEC)) return null;
  if (typeof claims.sub !== 'string' || claims.sub.length === 0 || claims.sub.length > 128) return null;

  const signature = b64urlDecode(s);
  if (!signature || signature.length === 0) return null;
  const key = await googleKey(header.kid);
  if (!key) return null;
  const valid = await crypto.subtle.verify(RS256, key, signature, utf8(`${h}.${p}`));
  return valid ? claims.sub : null;
}
