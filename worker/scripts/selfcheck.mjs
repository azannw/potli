// Offline self-check: no network, no Cloudflare account, no real keys.
// Every Google endpoint is a fake served by a stubbed global fetch, and the RSA keys
// are generated here. Needs Node 22.18+ (runs the .ts sources via type stripping).
//
//   node scripts/selfcheck.mjs

import assert from 'node:assert/strict';
import { clipName, formatAmount, b64urlEncode, b64urlJson, b64urlDecode } from '../src/util.ts';
import { verifyIdToken, SECURETOKEN_JWKS_URL } from '../src/idtoken.ts';
import { importServiceKey, TOKEN_URL, SCOPES } from '../src/google.ts';
import worker from '../src/index.ts';

const PID = 'demo-project';
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
const enc = new TextEncoder();

const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push([true, name]);
  } catch (e) {
    results.push([false, name, e]);
  }
}

const genKey = () =>
  crypto.subtle.generateKey({ ...RS256, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);

// ---------- keys ----------
const google = await genKey(); // stands in for Google's securetoken signing key
const other = await genKey(); // an attacker's key
const sa = await genKey(); // the service account key
const googleJwk = { ...(await crypto.subtle.exportKey('jwk', google.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };

const pkcs8 = Buffer.from(await crypto.subtle.exportKey('pkcs8', sa.privateKey)).toString('base64');
const pemLines = `-----BEGIN PRIVATE KEY-----\n${pkcs8.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
// Exactly how it looks when copied out of the service account JSON: literal backslash-n.
const pemEscaped = pemLines.replace(/\n/g, '\\n');

const now = () => Math.floor(Date.now() / 1000);

async function signJwt(header, claims, key) {
  const unsigned = `${b64urlJson(header)}.${b64urlJson(claims)}`;
  const sig = new Uint8Array(await crypto.subtle.sign(RS256, key, enc.encode(unsigned)));
  return `${unsigned}.${b64urlEncode(sig)}`;
}

function idToken(uid, over = {}, { key = google.privateKey, kid = 'k1', alg = 'RS256' } = {}) {
  const t = now();
  const claims = {
    iss: `https://securetoken.google.com/${PID}`,
    aud: PID,
    sub: uid,
    user_id: uid,
    iat: t - 10,
    exp: t + 3600,
    auth_time: t - 10,
    firebase: { sign_in_provider: 'anonymous', identities: {} },
    ...over,
  };
  return signJwt({ alg, kid, typ: 'JWT' }, claims, key);
}

// ---------- fake Google ----------
const FS = `https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)/documents/`;
const FCM = `https://fcm.googleapis.com/v1/projects/${PID}/messages:send`;
const ACCESS = 'ya29.fake-access-token';
const counts = { jwks: 0, token: 0, fcm: 0, fsGet: 0, fsPatch: 0 };
const docs = new Map();
const pushes = [];

function toValue(v) {
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'number') return { integerValue: String(v) };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: v.length ? { values: v.map(toValue) } : {} };
  const fields = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)]));
  return { mapValue: Object.keys(fields).length ? { fields } : {} };
}
const putDoc = (path, obj) => docs.set(path, { name: FS + path, fields: toValue(obj).mapValue.fields ?? {} });

const reply = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  const method = init.method ?? 'GET';
  const auth = new Headers(init.headers).get('authorization');

  if (url === SECURETOKEN_JWKS_URL) {
    counts.jwks++;
    return reply(200, { keys: [googleJwk] }, { 'cache-control': 'public, max-age=3600, must-revalidate, no-transform' });
  }

  if (url === TOKEN_URL) {
    counts.token++;
    const form = new URLSearchParams(init.body);
    assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
    const [h, p, s] = form.get('assertion').split('.');
    const ok = await crypto.subtle.verify(RS256, sa.publicKey, b64urlDecode(s), enc.encode(`${h}.${p}`));
    if (!ok) return reply(400, { error: 'invalid_grant', error_description: 'Invalid JWT Signature.' });
    const header = JSON.parse(Buffer.from(h, 'base64url'));
    const claims = JSON.parse(Buffer.from(p, 'base64url'));
    assert.deepEqual(header, { alg: 'RS256', typ: 'JWT' });
    assert.equal(claims.iss, 'remind@demo-project.iam.gserviceaccount.com');
    assert.equal(claims.scope, SCOPES);
    assert.equal(claims.aud, 'https://oauth2.googleapis.com/token');
    assert.equal(claims.exp - claims.iat, 3600);
    return reply(200, { access_token: ACCESS, expires_in: 3599, token_type: 'Bearer' });
  }

  if (url.startsWith(FS)) {
    if (auth !== `Bearer ${ACCESS}`) return reply(401, { error: { code: 401, status: 'UNAUTHENTICATED' } });
    const [rawPath, qs] = url.slice(FS.length).split('?');
    const path = rawPath.split('/').map(decodeURIComponent).join('/');
    if (method === 'GET') {
      counts.fsGet++;
      assert.ok(qs?.includes('mask.fieldPaths='), 'reads use a field mask');
      const doc = docs.get(path);
      return doc ? reply(200, doc) : reply(404, { error: { code: 404, status: 'NOT_FOUND' } });
    }
    if (method === 'PATCH') {
      counts.fsPatch++;
      assert.equal(qs, 'updateMask.fieldPaths=at');
      const { fields } = JSON.parse(init.body);
      docs.set(path, { name: FS + path, fields: { ...(docs.get(path)?.fields ?? {}), ...fields } });
      return reply(200, docs.get(path));
    }
  }

  if (url === FCM && method === 'POST') {
    counts.fcm++;
    if (auth !== `Bearer ${ACCESS}`) return reply(401, { error: { code: 401, status: 'UNAUTHENTICATED' } });
    const { message } = JSON.parse(init.body);
    if (message.token === 'dead-token') {
      return reply(404, {
        error: {
          code: 404,
          message: 'Requested entity was not found.',
          status: 'NOT_FOUND',
          details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: 'UNREGISTERED' }],
        },
      });
    }
    pushes.push(message);
    return reply(200, { name: `projects/${PID}/messages/${pushes.length}` });
  }

  throw new Error(`unexpected fetch ${method} ${url}`);
};

// ---------- data ----------
const G = 'ABCDEFGH2';
putDoc(`groups/${G}`, {
  name: 'Flat 4',
  members: {
    m0: { name: 'Ali', uid: 'uidA', order: 0 },
    m1: { name: 'Imran', uid: 'uidB', order: 1 },
    m2: { name: 'Chand', order: 2 }, // not joined yet
    m3: { name: 'Dawood', uid: 'uidD', order: 3 }, // phone uninstalled the app
    m4: { name: 'Eman', uid: 'uidE', order: 4 }, // never registered a device
    m5: { name: 'Ghost', uid: 'uidX', order: 5 }, // uid not in memberUids
  },
  memberUids: ['uidA', 'uidB', 'uidD', 'uidE', 'uidY'], // uidY: in the array, no member slot
});
const LONG = 'L234567890'.repeat(6); // 60 chars
const G2 = 'ZZZZZZZZ9';
putDoc(`groups/${G2}`, {
  name: `  ${LONG}  `,
  members: { m0: { name: `${LONG}\n`, uid: 'uidA', order: 0 }, m1: { name: 'Imran', uid: 'uidB', order: 1 } },
  memberUids: ['uidA', 'uidB'],
});
putDoc('devices/uidA', { token: 'tok-A', updatedAt: new Date() });
putDoc('devices/uidB', { token: 'tok-B', updatedAt: new Date() });
putDoc('devices/uidD', { token: 'dead-token', updatedAt: new Date() });
putDoc(`reminders/${G}_m1_m0`, { at: new Date(Date.now() - 12 * 3600e3 - 5000) }); // just over 12 h ago

const env = { FIREBASE_PROJECT_ID: PID, FIREBASE_CLIENT_EMAIL: 'remind@demo-project.iam.gserviceaccount.com', FIREBASE_PRIVATE_KEY: pemEscaped };

async function call(body, { token, method = 'POST', path = '/remind', rawBody } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const req = new Request(`https://split-remind.example.workers.dev${path}`, {
    method,
    headers,
    body: method === 'GET' ? undefined : (rawBody ?? JSON.stringify(body)),
  });
  // Work the worker leaves for after its answer (ctx.waitUntil) is finished before the checks look.
  const pending = [];
  const ctx = { waitUntil: (p) => pending.push(p), passThroughOnException() {} };
  const res = await worker.fetch(req, env, ctx);
  await Promise.all(pending);
  return { status: res.status, body: await res.json(), headers: res.headers };
}

// ---------- 1. amount formatter ----------
await test('formatAmount matches the app', () => {
  const cases = {
    414125: '4,141.25',
    800000: '8,000',
    1: '0.01',
    5: '0.05',
    99: '0.99',
    100: '1',
    101: '1.01',
    110: '1.10',
    33334: '333.34',
    5080000: '50,800',
    100000: '1,000',
    99999: '999.99',
    123456789: '1,234,567.89',
    99999999999: '999,999,999.99',
  };
  for (const [p, s] of Object.entries(cases)) assert.equal(formatAmount(Number(p)), s, `paisa ${p}`);
  // Same as the app's plain(), which uses toLocaleString('en-US').
  for (let i = 0; i < 2000; i++) {
    const p = Math.floor(Math.random() ** 3 * 1e11);
    const rupees = Math.floor(p / 100).toLocaleString('en-US');
    const want = p % 100 === 0 ? rupees : `${rupees}.${String(p % 100).padStart(2, '0')}`;
    assert.equal(formatAmount(p), want, `paisa ${p}`);
  }
});

await test('clipName trims to 40 chars and falls back', () => {
  assert.equal(clipName('  Ali  ', 'x'), 'Ali');
  assert.equal(clipName('a\n\tb', 'x'), 'a b');
  assert.equal(clipName('   ', 'Someone'), 'Someone');
  assert.equal(clipName(undefined, 'Group'), 'Group');
  assert.equal(clipName(LONG, 'x'), LONG.slice(0, 40));
  assert.equal(Array.from(clipName('😀'.repeat(50), 'x')).length, 40);
});

// ---------- 2. ID token verification ----------
await test('valid token -> uid', async () => {
  assert.equal(await verifyIdToken(await idToken('uidA'), PID), 'uidA');
});
await test('iat 4 min in the future is accepted (5 min skew)', async () => {
  assert.equal(await verifyIdToken(await idToken('uidA', { iat: now() + 240 }), PID), 'uidA');
});
const rejects = {
  'wrong aud': () => idToken('uidA', { aud: 'other-project' }),
  'wrong iss': () => idToken('uidA', { iss: 'https://securetoken.google.com/other-project' }),
  'iss for accounts.google.com': () => idToken('uidA', { iss: 'https://accounts.google.com' }),
  expired: () => idToken('uidA', { exp: now() - 1 }),
  'exp missing': () => idToken('uidA', { exp: undefined }),
  'iat 6 min in the future': () => idToken('uidA', { iat: now() + 360 }),
  'iat missing': () => idToken('uidA', { iat: undefined }),
  'empty sub': () => idToken(''),
  'sub not a string': () => idToken(123),
  'signed by another key': () => idToken('uidA', {}, { key: other.privateKey }),
  'unknown kid': () => idToken('uidA', {}, { kid: 'nope' }),
  'alg none': async () => `${b64urlJson({ alg: 'none', kid: 'k1' })}.${b64urlJson({ sub: 'uidA', aud: PID })}.`,
  'HS256 header': () => idToken('uidA', {}, { alg: 'HS256' }),
  'tampered payload': async () => {
    const [h, , s] = (await idToken('uidA')).split('.');
    const t = now();
    return `${h}.${b64urlJson({ iss: `https://securetoken.google.com/${PID}`, aud: PID, sub: 'uidB', iat: t, exp: t + 3600 })}.${s}`;
  },
  garbage: async () => 'not-a-jwt',
  'two parts': async () => 'a.b',
  'bad base64': async () => '###.$$$.%%%',
};
for (const [name, make] of Object.entries(rejects)) {
  await test(`rejects token: ${name}`, async () => assert.equal(await verifyIdToken(await make(), PID), null));
}

// ---------- 3. service account key ----------
await test('service account PEM with escaped \\n imports and signs', async () => {
  for (const pem of [pemEscaped, pemLines, `"${pemEscaped}"`, pemLines.replace(/\n/g, '\r\n')]) {
    const key = await importServiceKey(pem);
    const sig = await crypto.subtle.sign(RS256, key, enc.encode('x'));
    assert.ok(await crypto.subtle.verify(RS256, sa.publicKey, sig, enc.encode('x')));
  }
});

// ---------- 4. the endpoint, end to end against the fakes ----------
const tA = await idToken('uidA');
const tB = await idToken('uidB');

await test('A reminds B: 200, push payload, reminder written', async () => {
  const r = await call({ gid: G, to: 'm1', amount: 414125 }, { token: tA });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ok: true });
  assert.equal(pushes.length, 1);
  assert.deepEqual(pushes[0], {
    token: 'tok-B',
    notification: { title: 'You owe Ali Rs 4,141.25', body: 'Flat 4' },
    data: { gid: G, type: 'remind' },
    android: { priority: 'HIGH', notification: { channel_id: 'reminders', tag: `remind-${G}` } },
  });
  const at = Date.parse(docs.get(`reminders/${G}_m0_m1`).fields.at.timestampValue);
  assert.ok(Math.abs(Date.now() - at) < 5000);
});
await test('A reminds B again at once: 429 too-soon, no push', async () => {
  const r = await call({ gid: G, to: 'm1', amount: 414125 }, { token: tA });
  assert.equal(r.status, 429);
  assert.deepEqual(r.body, { error: 'too-soon' });
  assert.ok(Number(r.headers.get('retry-after')) > 12 * 3600 - 10);
  assert.equal(pushes.length, 1);
});
await test('B reminds A (last reminder just over 12 h ago): 200, "8,000"', async () => {
  const r = await call({ gid: G, to: 'm0', amount: 800000 }, { token: tB });
  assert.equal(r.status, 200);
  assert.equal(pushes.at(-1).notification.title, 'You owe Imran Rs 8,000');
  assert.equal(pushes.at(-1).token, 'tok-A');
});
await test('names in the notification are trimmed to 40 chars', async () => {
  const r = await call({ gid: G2, to: 'm1', amount: 1 }, { token: tA });
  assert.equal(r.status, 200);
  assert.equal(pushes.at(-1).notification.title, `You owe ${LONG.slice(0, 40)} Rs 0.01`);
  assert.equal(pushes.at(-1).notification.body, LONG.slice(0, 40));
  assert.equal(pushes.at(-1).android.notification.tag, `remind-${G2}`);
});

const expect = (label, body, opts, status, error) =>
  test(`${label}: ${status} ${error}`, async () => {
    const before = { fcm: counts.fcm, patch: counts.fsPatch };
    const r = await call(body, opts);
    assert.equal(r.status, status);
    assert.deepEqual(r.body, { error });
    if (status !== 410) assert.equal(counts.fcm, before.fcm, 'no push attempted');
    assert.equal(counts.fsPatch, before.patch, 'no reminder written');
  });

await expect('member not joined', { gid: G, to: 'm2', amount: 100 }, { token: tA }, 409, 'not-joined');
await expect('member uid not in memberUids', { gid: G, to: 'm5', amount: 100 }, { token: tA }, 409, 'not-joined');
await expect('unknown member', { gid: G, to: 'm9', amount: 100 }, { token: tA }, 400, 'no-target');
await expect('member "constructor"', { gid: G, to: 'constructor', amount: 100 }, { token: tA }, 400, 'no-target');
await expect('reminding yourself', { gid: G, to: 'm0', amount: 100 }, { token: tA }, 400, 'no-target');
await expect('target has no device', { gid: G, to: 'm4', amount: 100 }, { token: tA }, 409, 'no-device');
await expect('FCM says UNREGISTERED', { gid: G, to: 'm3', amount: 100 }, { token: tA }, 410, 'no-device');
await expect('group missing', { gid: 'QQQQQQQQQ', to: 'm1', amount: 100 }, { token: tA }, 404, 'no-group');
await expect('caller not in group', { gid: G, to: 'm1', amount: 100 }, { token: await idToken('uidZ') }, 403, 'not-member');
await expect('caller in memberUids but owns no member', { gid: G, to: 'm1', amount: 100 }, { token: await idToken('uidY') }, 403, 'not-member');

await expect('no Authorization header', { gid: G, to: 'm1', amount: 100 }, {}, 401, 'bad-token');
await expect('garbage token', { gid: G, to: 'm1', amount: 100 }, { token: 'abc' }, 401, 'bad-token');
await expect('expired token', { gid: G, to: 'm1', amount: 100 }, { token: await idToken('uidA', { exp: now() - 5 }) }, 401, 'bad-token');
await expect('token for another project', { gid: G, to: 'm1', amount: 100 }, { token: await idToken('uidA', { aud: 'x' }) }, 401, 'bad-token');
await expect('bad token AND bad body -> token first', { gid: 'nope' }, { token: 'abc' }, 401, 'bad-token');

const badBodies = {
  'amount 0': { gid: G, to: 'm1', amount: 0 },
  'amount negative': { gid: G, to: 'm1', amount: -5 },
  'amount fractional': { gid: G, to: 'm1', amount: 1.5 },
  'amount 10^11': { gid: G, to: 'm1', amount: 1e11 },
  'amount as string': { gid: G, to: 'm1', amount: '100' },
  'amount missing': { gid: G, to: 'm1' },
  'gid lowercase': { gid: G.toLowerCase(), to: 'm1', amount: 100 },
  'gid with O': { gid: 'ABCDEFGHO', to: 'm1', amount: 100 },
  'gid 8 chars': { gid: 'ABCDEFGH', to: 'm1', amount: 100 },
  'to with slash': { gid: G, to: 'm1/x', amount: 100 },
  'to with underscore': { gid: G, to: 'm_1', amount: 100 },
  'to empty': { gid: G, to: '', amount: 100 },
  'to number': { gid: G, to: 1, amount: 100 },
};
for (const [label, body] of Object.entries(badBodies)) await expect(label, body, { token: tA }, 400, 'bad-request');
await expect('invalid JSON', null, { token: tA, rawBody: '{gid:' }, 400, 'bad-request');
await expect('JSON array', null, { token: tA, rawBody: '[]' }, 400, 'bad-request');
await expect('oversized body', null, { token: tA, rawBody: JSON.stringify({ gid: G, to: 'm1', amount: 1, pad: 'x'.repeat(2000) }) }, 400, 'bad-request');

await expect('GET /remind', null, { token: tA, method: 'GET' }, 404, 'not-found');
await expect('POST /other', { gid: G, to: 'm1', amount: 100 }, { token: tA, path: '/other' }, 404, 'not-found');

await test('Google keys and access token fetched once and reused', () => {
  assert.equal(counts.jwks, 1, 'securetoken keys fetches');
  assert.equal(counts.token, 1, 'oauth token exchanges');
});

await test('securetoken keys refetched after max-age', async () => {
  const realNow = Date.now;
  Date.now = () => realNow() + 3601 * 1000;
  try {
    assert.equal(await verifyIdToken(await idToken('uidA'), PID), 'uidA');
    assert.equal(counts.jwks, 2);
  } finally {
    Date.now = realNow;
  }
});

// ---------- report ----------
let failed = 0;
for (const [ok, name, err] of results) {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      ${err?.message ?? err}`}`);
}
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
