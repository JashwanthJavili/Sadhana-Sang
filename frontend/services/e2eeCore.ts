/**
 * Pure crypto for chat end-to-end encryption (no Firebase, no storage), so it
 * can be tested on its own. See e2ee.ts for key storage and publishing.
 *
 * A message is encrypted once with a random AES-256-GCM key. That key is then
 * wrapped for every recipient device with a fresh ephemeral ECDH (P-256) key.
 */

export const PREFIX = 'e2e2:';
export const UNREADABLE = '🔒 This message can’t be read on this device';
const CURVE = { name: 'ECDH', namedCurve: 'P-256' } as const;
const AES = { name: 'AES-GCM', length: 256 } as const;

/** Public key as stored in the database */
export interface PublicKeyData {
  x: string;
  y: string;
}

/** A device that should be able to read the message. `id` is `${uid}:${deviceId}`. */
export interface Recipient {
  id: string;
  pub: PublicKeyData;
}

interface Wrapped {
  epk: PublicKeyData;
  iv: string;
  wk: string;
}
interface Envelope {
  v: 2;
  iv: string;
  ct: string;
  keys: Record<string, Wrapped>;
}

export const b64 = (buf: ArrayBuffer | Uint8Array): string => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};
export const unb64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const importPublic = (p: PublicKeyData): Promise<CryptoKey> =>
  crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: p.x, y: p.y, ext: true }, CURVE, false, []);

const deriveWrapKey = (priv: CryptoKey, pub: CryptoKey) =>
  crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, priv, AES, false, ['encrypt', 'decrypt']);

async function wrapFor(msgKey: Uint8Array, recipient: Recipient): Promise<Wrapped> {
  const pub = await importPublic(recipient.pub);
  const eph = await crypto.subtle.generateKey(CURVE, true, ['deriveKey']);
  const kek = await deriveWrapKey(eph.privateKey, pub);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const wk = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, msgKey);
  const jwk = await crypto.subtle.exportKey('jwk', eph.publicKey);
  return { epk: { x: jwk.x!, y: jwk.y! }, iv: b64(iv), wk: b64(wk) };
}

/** Encrypt `text` so every device in `recipients` (and nobody else) can read it. */
export async function encryptEnvelope(text: string, recipients: Recipient[]): Promise<string> {
  if (!recipients.length) throw new Error('No recipients');
  const msgKey = crypto.getRandomValues(new Uint8Array(32));
  const aesKey = await crypto.subtle.importKey('raw', msgKey, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, new TextEncoder().encode(text));
  const keys: Record<string, Wrapped> = {};
  for (const r of recipients) keys[r.id] = await wrapFor(msgKey, r);
  const env: Envelope = { v: 2, iv: b64(iv), ct: b64(ct), keys };
  return PREFIX + btoa(JSON.stringify(env));
}

/** Decrypt with this device's private key. Returns null if it is not a recipient or anything fails. */
export async function decryptEnvelope(stored: string, myId: string, privateKey: CryptoKey): Promise<string | null> {
  try {
    if (!stored.startsWith(PREFIX)) return null;
    const env = JSON.parse(atob(stored.slice(PREFIX.length))) as Envelope;
    const w = env.keys?.[myId];
    if (!w) return null;
    const ephPub = await importPublic(w.epk);
    const kek = await deriveWrapKey(privateKey, ephPub);
    const msgKey = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, kek, unb64(w.wk));
    const aesKey = await crypto.subtle.importKey('raw', msgKey, 'AES-GCM', false, ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, aesKey, unb64(env.ct));
    return new TextDecoder().decode(pt);
  } catch {
    return null;
  }
}

/** Text from before encryption was introduced that looks like leftover ciphertext (long base64) */
export const looksLikeOldCiphertext = (t: string) => /^[A-Za-z0-9+/=]{60,}$/.test(t);

export const isChatCiphertext = (t: string) => t.startsWith(PREFIX) || looksLikeOldCiphertext(t);

export async function generateDeviceKeys(): Promise<{ privateKey: CryptoKey; pub: PublicKeyData }> {
  // extractable so the owner can save a passphrase-protected backup
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveKey']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { privateKey: pair.privateKey, pub: { x: jwk.x!, y: jwk.y! } };
}

/* ----------------------- safety code & key backup ------------------------ */

/** 30-digit code (6 groups of 5) both people can compare out loud. Order-independent. */
export async function safetyCodeFor(keys: { id: string; pub: PublicKeyData }[]): Promise<string> {
  const text = [...keys].sort((a, b) => a.id.localeCompare(b.id)).map((k) => `${k.id}|${k.pub.x}|${k.pub.y}`).join('\n');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const groups: string[] = [];
  for (let i = 0; i < 6; i++) {
    const n = ((hash[i * 4] << 24) | (hash[i * 4 + 1] << 16) | (hash[i * 4 + 2] << 8) | hash[i * 4 + 3]) >>> 0;
    groups.push(String(n % 100000).padStart(5, '0'));
  }
  return groups.join(' ');
}

const BACKUP_MAGIC = 'sadhana-key-v1:';
const KDF_ITERATIONS = 250000;

const passKey = async (pass: string, salt: Uint8Array) => {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: KDF_ITERATIONS, hash: 'SHA-256' }, base, AES, false, ['encrypt', 'decrypt']);
};

export interface DeviceBackupData {
  deviceId: string;
  pub: PublicKeyData;
  privateKey: CryptoKey;
}

export async function createBackup(d: DeviceBackupData, pass: string): Promise<string> {
  if (pass.length < 8) throw new Error('Use a passphrase of at least 8 characters.');
  const jwk = await crypto.subtle.exportKey('jwk', d.privateKey);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new TextEncoder().encode(JSON.stringify({ deviceId: d.deviceId, jwk }));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await passKey(pass, salt), body);
  return BACKUP_MAGIC + btoa(JSON.stringify({ s: b64(salt), iv: b64(iv), ct: b64(ct) }));
}

/** Returns null for a wrong passphrase or a damaged / foreign file. */
export async function restoreBackup(text: string, pass: string): Promise<DeviceBackupData | null> {
  try {
    const t = text.trim();
    if (!t.startsWith(BACKUP_MAGIC)) return null;
    const o = JSON.parse(atob(t.slice(BACKUP_MAGIC.length)));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, await passKey(pass, unb64(o.s)), unb64(o.ct));
    const { deviceId, jwk } = JSON.parse(new TextDecoder().decode(pt));
    const privateKey = await crypto.subtle.importKey('jwk', jwk, CURVE, true, ['deriveKey']);
    return { deviceId, privateKey, pub: { x: jwk.x, y: jwk.y } };
  } catch {
    return null;
  }
}
