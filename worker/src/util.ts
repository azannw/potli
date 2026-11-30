// Small helpers shared by the Worker modules. No runtime dependencies.

/** A failure the caller should see as `{ error: code }` with this HTTP status. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly headers: Record<string, string>;
  constructor(status: number, code: string, headers: Record<string, string> = {}) {
    super(code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.headers = headers;
  }
}

/** A Google endpoint failed or answered something unusable. Becomes 502 `upstream`. */
export class UpstreamError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UpstreamError';
  }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const utf8 = (s: string): Uint8Array => encoder.encode(s);

export function b64urlEncode(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/[=]+$/, '');
}

export const b64urlJson = (value: unknown): string => b64urlEncode(utf8(JSON.stringify(value)));

/** Strict base64url decode. Returns null on anything malformed. */
export function b64urlDecode(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4);
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** base64url JSON segment -> object, or null. */
export function b64urlParseObject(s: string): Record<string, unknown> | null {
  const bytes = b64urlDecode(s);
  if (!bytes) return null;
  try {
    const v: unknown = JSON.parse(decoder.decode(bytes));
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Paisa -> the app's money text: rupees with en-US thousands commas, and `.NN`
 * only when the paisa part is non-zero. 414125 -> "4,141.25", 800000 -> "8,000".
 * Same output as `plain()` in the app's src/money.ts, without depending on Intl.
 */
export function formatAmount(paisa: number): string {
  const abs = Math.abs(paisa);
  const rupees = Math.floor(abs / 100);
  const rest = abs % 100;
  const whole = String(rupees).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return rest === 0 ? whole : `${whole}.${String(rest).padStart(2, '0')}`;
}

export const NAME_MAX = 40;

/** Name for notification text: control chars and runs of whitespace become one space, trimmed, max 40 chars. */
export function clipName(s: string | undefined, fallback: string): string {
  const t = (s ?? '').replace(/[\p{Cc}\s]+/gu, ' ').trim();
  if (!t) return fallback;
  const chars = Array.from(t); // code points, so an emoji is never cut in half
  return chars.length > NAME_MAX ? chars.slice(0, NAME_MAX).join('').trimEnd() : t;
}
