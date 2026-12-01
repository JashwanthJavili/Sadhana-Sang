/**
 * End-to-end encryption for chats: key storage, publishing, safety codes, backup.
 *
 * - Every device (browser profile) has its own ECDH P-256 key pair, kept in
 *   IndexedDB. If the browser blocks storage (private mode) the key lives in
 *   memory for the session only.
 * - The public key is published at publicKeys/{uid}/{deviceId}.
 * - A message is wrapped for every device of both chat members (see e2eeCore).
 * - Keys of the other person are pinned on first sight. If a pinned key later
 *   changes, sending stops until the user reviews the safety code and accepts.
 *
 * A device can only read messages sent after it registered, unless the user
 * restores a key backup made on an earlier device.
 */
import { ref, get, set } from 'firebase/database';
import { database } from './firebase';
import {
  DeviceBackupData,
  PREFIX,
  PublicKeyData,
  Recipient,
  UNREADABLE,
  createBackup,
  decryptEnvelope,
  encryptEnvelope,
  generateDeviceKeys,
  isChatCiphertext,
  looksLikeOldCiphertext,
  restoreBackup,
  safetyCodeFor,
} from './e2eeCore';

export { isChatCiphertext, UNREADABLE };

const MAX_DEVICES = 10; // newest devices per person that get a copy of each message

export class RecipientKeyMissingError extends Error {
  constructor() {
    super('This devotee has not turned on secure messaging yet. Ask them to open the app once, then try again.');
    this.name = 'RecipientKeyMissingError';
  }
}

export class KeyChangedError extends Error {
  peerUid: string;
  constructor(peerUid: string) {
    super('This devotee’s security key has changed. Check the safety code with them, then accept the change to continue.');
    this.name = 'KeyChangedError';
    this.peerUid = peerUid;
  }
}

/* ------------------------------ key storage ------------------------------ */

interface DeviceKeys {
  deviceId: string;
  privateKey: CryptoKey;
  pub: PublicKeyData;
}

const memoryKeys = new Map<string, DeviceKeys>();
const pending = new Map<string, Promise<DeviceKeys>>();
let persistent = true;

/** False when this browser would not store the key (e.g. private mode): messages stay readable this session only. */
export const keysArePersistent = () => persistent;

const openDb = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open('sadhana-e2ee', 3);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (d.objectStoreNames.contains('keys')) d.deleteObjectStore('keys');
      d.createObjectStore('keys');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB blocked'));
  });

const idb = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const d = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(d.transaction('keys', mode).objectStore('keys'));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    d.close();
  }
};

const loadStored = async (uid: string): Promise<DeviceKeys | undefined> => {
  try {
    return (await idb<DeviceKeys | undefined>('readonly', (s) => s.get(uid))) || memoryKeys.get(uid);
  } catch {
    persistent = false;
    return memoryKeys.get(uid);
  }
};

const saveStored = async (uid: string, keys: DeviceKeys) => {
  memoryKeys.set(uid, keys);
  try {
    await idb('readwrite', (s) => s.put(keys, uid));
  } catch {
    persistent = false;
  }
};

const publish = async (uid: string, keys: DeviceKeys) => {
  const path = `publicKeys/${uid}/${keys.deviceId}`;
  const snap = await get(ref(database, path));
  let old: PublicKeyData | null = null;
  if (snap.exists()) {
    try {
      old = JSON.parse(String(snap.val()));
    } catch {
      old = null;
    }
  }
  if (!old || old.x !== keys.pub.x || old.y !== keys.pub.y) {
    await set(ref(database, path), JSON.stringify({ x: keys.pub.x, y: keys.pub.y, t: Date.now() }));
  }
};

/** This device's keys, created and published on first use. */
export function ensureKeys(uid: string): Promise<DeviceKeys> {
  let p = pending.get(uid);
  if (!p) {
    p = (async () => {
      let keys = await loadStored(uid);
      if (!keys) {
        const gen = await generateDeviceKeys();
        keys = { deviceId: crypto.randomUUID().replace(/-/g, '').slice(0, 20), ...gen };
        await saveStored(uid, keys);
      }
      await publish(uid, keys);
      return keys;
    })();
    p.catch(() => pending.delete(uid));
    pending.set(uid, p);
  }
  return p;
}

/** Forget cached keys on sign-out so the next account on this browser starts clean. */
export const clearKeyCache = () => {
  pending.clear();
  memoryKeys.clear();
};

/* --------------------------- other people's keys -------------------------- */

interface PeerDevice extends Recipient {
  t: number;
}

async function devicesOf(uid: string): Promise<PeerDevice[]> {
  const snap = await get(ref(database, `publicKeys/${uid}`));
  if (!snap.exists()) return [];
  const list: PeerDevice[] = [];
  for (const [deviceId, raw] of Object.entries(snap.val() as Record<string, unknown>)) {
    try {
      const o = JSON.parse(String(raw));
      if (typeof o.x === 'string' && typeof o.y === 'string') {
        list.push({ id: `${uid}:${deviceId}`, pub: { x: o.x, y: o.y }, t: Number(o.t) || 0 });
      }
    } catch {
      /* ignore malformed entry */
    }
  }
  return list.sort((a, b) => b.t - a.t).slice(0, MAX_DEVICES);
}

const pinKey = (me: string, peer: string) => `e2eePins:${me}:${peer}`;
const readPins = (me: string, peer: string): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(pinKey(me, peer)) || '{}');
  } catch {
    return {};
  }
};
const writePins = (me: string, peer: string, pins: Record<string, string>) => {
  try {
    localStorage.setItem(pinKey(me, peer), JSON.stringify(pins));
  } catch {
    /* storage blocked: pinning is skipped, encryption still works */
  }
};
const pinValue = (d: Recipient) => `${d.pub.x}.${d.pub.y}`;

/** Pin new devices; return true if a pinned device now has a different key. */
const checkPins = (me: string, peer: string, devices: Recipient[]): boolean => {
  const pins = readPins(me, peer);
  let changed = false;
  for (const d of devices) {
    if (!pins[d.id]) pins[d.id] = pinValue(d);
    else if (pins[d.id] !== pinValue(d)) changed = true;
  }
  if (!changed) writePins(me, peer, pins);
  return changed;
};

/** The user reviewed the safety code and accepts the other person's current keys. */
export async function acceptPeerKeys(me: string, peer: string): Promise<void> {
  const devices = await devicesOf(peer);
  const pins: Record<string, string> = {};
  devices.forEach((d) => (pins[d.id] = pinValue(d)));
  writePins(me, peer, pins);
}

/** Code both people can compare (in person or by call) to be sure nobody swapped a key. */
export async function getSafetyCode(me: string, peer: string): Promise<{ code: string; keyChanged: boolean } | null> {
  await ensureKeys(me);
  const [mine, theirs] = await Promise.all([devicesOf(me), devicesOf(peer)]);
  if (!theirs.length) return null;
  const code = await safetyCodeFor([...mine, ...theirs]);
  const pins = readPins(me, peer);
  const keyChanged = theirs.some((d) => pins[d.id] && pins[d.id] !== pinValue(d));
  return { code, keyChanged };
}

/* ------------------------------- public API ------------------------------ */

/** Encrypt text so only the devices of `myUid` and `peerUid` can read it. */
export async function encryptForChat(text: string, myUid: string, peerUid: string): Promise<string> {
  const me = await ensureKeys(myUid);
  const [mine, theirs] = await Promise.all([devicesOf(myUid), devicesOf(peerUid)]);
  if (!theirs.length) throw new RecipientKeyMissingError();
  if (checkPins(myUid, peerUid, theirs)) throw new KeyChangedError(peerUid);
  const myId = `${myUid}:${me.deviceId}`;
  // always include this device, even if the newest-10 cut or a read delay left it out
  const own: Recipient[] = mine.some((d) => d.id === myId) ? mine : [...mine, { id: myId, pub: me.pub }];
  return encryptEnvelope(text, [...own, ...theirs]);
}

/** Read a stored message on this device. */
export async function readChatMessage(text: string, myUid: string): Promise<string> {
  if (!text.startsWith(PREFIX)) return looksLikeOldCiphertext(text) ? UNREADABLE : text;
  try {
    const me = await ensureKeys(myUid);
    return (await decryptEnvelope(text, `${myUid}:${me.deviceId}`, me.privateKey)) ?? UNREADABLE;
  } catch {
    return UNREADABLE;
  }
}

/* --------------------------------- backup -------------------------------- */

/** Passphrase-protected text the user saves; restoring it on a new device recovers this device's key. */
export async function exportKeyBackup(uid: string, passphrase: string): Promise<string> {
  const k = await ensureKeys(uid);
  const data: DeviceBackupData = { deviceId: k.deviceId, pub: k.pub, privateKey: k.privateKey };
  return createBackup(data, passphrase);
}

/** Returns false for a wrong passphrase or an invalid file. */
export async function importKeyBackup(uid: string, fileText: string, passphrase: string): Promise<boolean> {
  const data = await restoreBackup(fileText, passphrase);
  if (!data) return false;
  const keys: DeviceKeys = { deviceId: data.deviceId, privateKey: data.privateKey, pub: data.pub };
  await saveStored(uid, keys);
  pending.delete(uid);
  pending.set(uid, Promise.resolve(keys));
  await publish(uid, keys);
  return true;
}
