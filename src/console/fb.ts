import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, initializeFirestore, limit, orderBy, query,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { firebaseConfig, OWNER_EMAIL } from '../lib/firebase-config';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
const db = initializeFirestore(app, { ignoreUndefinedProperties: true });

export { OWNER_EMAIL, onAuthStateChanged, type User };

export function signIn() {
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account', login_hint: OWNER_EMAIL });
  return signInWithPopup(auth, p);
}
export const logOut = () => signOut(auth);

export const isOwner = (u: User | null) =>
  !!u && u.email === OWNER_EMAIL && u.emailVerified && u.providerData.some((p) => p.providerId === 'google.com');

/* ---------- Site config ---------- */
export async function loadConfig(): Promise<{ data: string; updatedAt?: Date; by?: string } | null> {
  const s = await getDoc(doc(db, 'site', 'config'));
  if (!s.exists()) return null;
  const d = s.data();
  return { data: d.data, updatedAt: d.updatedAt?.toDate?.(), by: d.by };
}

const sha256 = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, '0')).join('');

/** Publish settings and icons together, and keep both as a version. All of it happens, or none of it. */
export async function publishAll(json: string, assetsJson: string, note: string) {
  const by = auth.currentUser?.email || '';
  const batch = writeBatch(db);
  let assetsRef = NO_ASSETS;
  if (assetsJson !== '{}') {
    // Named by content, so versions that share the same icons share one copy.
    assetsRef = await sha256(assetsJson);
    batch.set(doc(db, 'versionAssets', assetsRef), { data: assetsJson });
  }
  batch.set(doc(db, 'site', 'assets'), { data: assetsJson, updatedAt: serverTimestamp(), by });
  batch.set(doc(db, 'site', 'config'), { data: json, updatedAt: serverTimestamp(), by });
  batch.set(doc(collection(db, 'versions')), { data: json, assetsRef, at: serverTimestamp(), by, note: note.slice(0, 120) });
  await batch.commit();
}
const NO_ASSETS = 'none';

/** The icons of a version, or null for versions published before icons were kept. */
export async function loadVersionAssets(ref: string | undefined): Promise<string | null> {
  if (!ref) return null;
  if (ref === NO_ASSETS) return '{}';
  const s = await getDoc(doc(db, 'versionAssets', ref));
  return s.exists() ? (s.data().data as string) : null;
}

/** Uploaded icons: site/assets holds { data: JSON map of product id -> image data URL }. */
export async function loadAssets(): Promise<string> {
  const s = await getDoc(doc(db, 'site', 'assets'));
  return s.exists() ? (s.data().data as string) : '{}';
}
export async function listVersions() {
  const s = await getDocs(query(collection(db, 'versions'), orderBy('at', 'desc'), limit(30)));
  return s.docs.map((d) => ({ id: d.id, data: d.data().data as string, assetsRef: d.data().assetsRef as string | undefined, at: d.data().at?.toDate?.() as Date | undefined, note: d.data().note as string, by: d.data().by as string }));
}

/* ---------- Analytics ---------- */
export interface Ev {
  id: string; type: string; page: string; target: string; vid: string; ref: string; returning: boolean;
  device: string; os: string; browser: string; lang: string; tz: string; at: Date;
}
const EVENT_LIMIT = 8000;
/** The latest events in the range, and how many there are in all (reads are capped at EVENT_LIMIT). */
export interface EventPage { events: Ev[]; total: number }
const cache = new Map<number, EventPage & { at: number }>();

export async function loadEvents(days: number): Promise<EventPage> {
  const hit = cache.get(days);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit;
  const range = [where('at', '>=', Timestamp.fromMillis(Date.now() - days * 86400_000)), orderBy('at', 'desc')];
  const s = await getDocs(query(collection(db, 'events'), ...range, limit(EVENT_LIMIT)));
  const events = s.docs.map((d) => {
    const x = d.data();
    return { id: d.id, ...x, at: x.at?.toDate?.() ?? new Date() } as Ev;
  });
  const total = events.length < EVENT_LIMIT ? events.length : (await getCountFromServer(query(collection(db, 'events'), ...range))).data().count;
  const page = { events, total, at: Date.now() };
  cache.set(days, page);
  return page;
}

/** Delete what the privacy policy says is no longer kept: visit records after 13 months, messages after 24. */
export async function purgeExpired() {
  const before = (months: number) => { const d = new Date(); d.setMonth(d.getMonth() - months); return Timestamp.fromDate(d); };
  const jobs: [string, string, number][] = [['events', 'at', 13], ['rate', 'at', 13], ['msgrate', 'at', 13], ['messages', 'createdAt', 24]];
  await Promise.allSettled(jobs.map(async ([name, field, months]) => {
    for (let round = 0; round < 10; round++) {
      const old = await getDocs(query(collection(db, name), where(field, '<', before(months)), limit(400)));
      if (old.empty) return;
      const batch = writeBatch(db);
      old.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (old.size < 400) return;
    }
  }));
}

/* ---------- Inbox ---------- */
export interface Msg { id: string; kind: string; name: string; email: string; text: string; topic: string; page: string; read: boolean; createdAt?: Date }
export async function loadMessages(): Promise<Msg[]> {
  const s = await getDocs(query(collection(db, 'messages'), orderBy('createdAt', 'desc'), limit(300)));
  return s.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: d.data().createdAt?.toDate?.() }) as Msg);
}
export const markRead = (id: string, read: boolean) => updateDoc(doc(db, 'messages', id), { read });
export const deleteMessage = (id: string) => deleteDoc(doc(db, 'messages', id));

/* ---------- Security ---------- */
export const revokeAll = () => setDoc(doc(db, 'private', 'security'), { revokedBefore: serverTimestamp(), by: auth.currentUser?.email || '' });
