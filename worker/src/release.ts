// Tells every phone that a new Potli is out: one data push to the "updates" topic,
// once per version. The phone shows the notice itself (Updates.kt), so it never
// shows two for one version.

import { getDoc, patchDoc, sendPush, str, type Env } from './google.ts';

const LATEST = 'https://github.com/azannw/potli/releases/latest';
const TAG_RE = /\/releases\/tag\/(v?\d+(?:\.\d+){0,3})$/;
const STATE = ['announces', 'latest'];

/** The latest release's tag, from GitHub's redirect: not the API, so no API rate limit. */
async function latestTag(): Promise<string | null> {
  const res = await fetch(LATEST, { method: 'HEAD', redirect: 'manual', headers: { 'user-agent': 'potli-announce' } });
  const m = TAG_RE.exec(res.headers.get('location') ?? '');
  return m?.[1] ?? null;
}

/** 'sent' for a version not announced before; 'same' when it was; 'none' when GitHub had no answer. */
export async function announce(env: Env): Promise<'sent' | 'same' | 'none'> {
  const tag = await latestTag();
  if (!tag) return 'none';
  const last = await getDoc(env, STATE, ['tag']);
  if (str(last?.tag) === tag) return 'same';
  await sendPush(env, { topic: 'updates', data: { type: 'update', tag }, android: { priority: 'HIGH', ttl: '172800s' } });
  await patchDoc(env, STATE, { tag: { stringValue: tag }, at: { timestampValue: new Date().toISOString() } });
  return 'sent';
}
