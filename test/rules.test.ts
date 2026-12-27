/* Runs against the Firestore emulator: npm run test:rules */
import { beforeAll, describe, expect, it } from 'vitest';

const PROJECT = 'demo-poelys';
const DB = `projects/${PROJECT}/databases/(default)/documents`;
const URL_ = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/${DB}`;
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);

/** The emulator accepts unsigned tokens. */
const token = (email: string, age = 0) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({
  sub: email, user_id: email, email, email_verified: true, auth_time: now - age, iat: now, exp: now + 3600,
  aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, firebase: { sign_in_provider: 'google.com', identities: {} },
})}.`;
const OWNER = token('poelysproducts@gmail.com');
const STALE = token('poelysproducts@gmail.com', 40 * 86400);
const OTHER = token('someone@gmail.com');

type W = [path: string, fields: Record<string, string | boolean>, stamp?: string];
async function commit(writes: W[], auth?: string) {
  const res = await fetch(`${URL_}:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: JSON.stringify({
      writes: writes.map(([path, fields, stamp]) => ({
        update: { name: `${DB}/${path}`, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : { stringValue: v }])) },
        ...(stamp ? { updateTransforms: [{ fieldPath: stamp, setToServerValue: 'REQUEST_TIME' }] } : {}),
      })),
    }),
  });
  return res.status;
}
const read = async (path: string, auth?: string) => (await fetch(`${URL_}/${path}`, { headers: auth ? { Authorization: `Bearer ${auth}` } : {} })).status;

const hash = 'a'.repeat(64);
const publish: W[] = [
  [`versionAssets/${hash}`, { data: '{"x":"y"}' }],
  ['site/assets', { data: '{"x":"y"}', by: 'o' }, 'updatedAt'],
  ['site/config', { data: '{}', by: 'o' }, 'updatedAt'],
  ['versions/v1', { data: '{}', assetsRef: hash, by: 'o', note: 'n' }, 'at'],
];
const vid = (c: string) => c.repeat(16);
const event = (v: string, extra = {}): W => ['events/' + v + Math.random().toString(36).slice(2), {
  type: 'view', page: '/', target: '', vid: v, ref: '', returning: false, device: 'desktop', os: 'macOS', browser: 'Safari', lang: 'en', tz: 'Asia/Kolkata', ...extra,
}, 'at'];
const message = (v: string, extra = {}): W => ['messages/' + v, { kind: 'contact', name: 'A', email: 'a@b.co', text: 'Hello', topic: '', page: '/', vid: v, read: false, ...extra }, 'createdAt'];

beforeAll(async () => { await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/${DB}`, { method: 'DELETE' }); });

describe('publishing', () => {
  it('is for the owner, recently signed in', async () => {
    expect(await commit(publish)).toBe(403);
    expect(await commit(publish, OTHER)).toBe(403);
    expect(await commit(publish, STALE)).toBe(403);
    expect(await commit(publish, OWNER)).toBe(200);
    expect(await commit([publish[0]], OWNER)).toBe(200); // the same icons again
  });
  it('shows visitors the site, not its history', async () => {
    expect(await read('site/config')).toBe(200);
    for (const p of ['versions/v1', `versionAssets/${hash}`]) {
      expect(await read(p)).toBe(403);
      expect(await read(p, OTHER)).toBe(403);
      expect(await read(p, OWNER)).toBe(200);
    }
  });
});

describe('visitors', () => {
  it('can record a visit, with the stamp, at most once a second', async () => {
    const v = vid('b');
    expect(await commit([event(v)])).toBe(403);
    expect(await commit([[`rate/${v}`, {}, 'at'], event(v)])).toBe(200);
    expect(await commit([[`rate/${v}`, {}, 'at'], event(v)])).toBe(403);
    expect(await commit([[`rate/${vid('c')}`, {}, 'at'], event(vid('c'), { ip: '1.2.3.4' })])).toBe(403);
  });
  it('can send a well-formed message and read none', async () => {
    const v = vid('d');
    expect(await commit([[`msgrate/${vid('e')}`, {}, 'at'], message(vid('e'), { email: 'nope' })])).toBe(403);
    expect(await commit([[`msgrate/${v}`, {}, 'at'], message(v)])).toBe(200);
    expect(await read(`messages/${v}`)).toBe(403);
    expect(await read(`messages/${v}`, OWNER)).toBe(200);
  });
});
