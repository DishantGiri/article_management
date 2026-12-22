"use client";

/**
 * Browser-only End-to-End Encryption utilities built strictly on native Web Crypto API.
 * - Device identity keys: ECDH P-256 stored in IndexedDB (never sent to server; only public JWK is uploaded).
 * - Room / Conversation keys: AES-GCM 256-bit keys wrapped per recipient device via ECDH-derived KEK.
 * - Message bodies, edits, captions, article references & media bytes are encrypted client-side before upload.
 */

import type { DecryptedMessagePayload } from "./types";

const DB_NAME = "article_mgmt_chat_crypto_v1";
const DB_VERSION = 1;
const STORE_DEVICES = "devices";
const STORE_ROOM_KEYS = "room_keys";

function bufToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function openCryptoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DEVICES)) {
        db.createObjectStore(STORE_DEVICES, { keyPath: "userId" });
      }
      if (!db.objectStoreNames.contains(STORE_ROOM_KEYS)) {
        db.createObjectStore(STORE_ROOM_KEYS, { keyPath: "cacheKey" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGet<T>(storeName: string, key: string): Promise<T | undefined> {
  return openCryptoDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => reject(req.error);
      })
  );
}

function idbPut<T>(storeName: string, value: T): Promise<void> {
  return openCryptoDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        const req = store.put(value);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      })
  );
}

function idbClearAll(): Promise<void> {
  return openCryptoDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction([STORE_DEVICES, STORE_ROOM_KEYS], "readwrite");
        tx.objectStore(STORE_DEVICES).clear();
        tx.objectStore(STORE_ROOM_KEYS).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      })
  );
}

export interface StoredDeviceRecord {
  userId: string;
  deviceId: string | null;
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  createdAt: string;
}

export async function getOrCreateLocalDeviceKeys(userId: string): Promise<StoredDeviceRecord> {
  const existing = await idbGet<StoredDeviceRecord>(STORE_DEVICES, userId);
  if (existing?.publicKeyJwk && existing?.privateKeyJwk) {
    return existing;
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey"]
  );
  const publicKeyJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey("jwk", keyPair.privateKey);

  const record: StoredDeviceRecord = {
    userId,
    deviceId: null,
    publicKeyJwk,
    privateKeyJwk,
    createdAt: new Date().toISOString(),
  };
  await idbPut(STORE_DEVICES, record);
  return record;
}

export async function saveRegisteredDeviceId(userId: string, deviceId: string): Promise<void> {
  const existing = await idbGet<StoredDeviceRecord>(STORE_DEVICES, userId);
  if (!existing) return;
  await idbPut(STORE_DEVICES, { ...existing, deviceId });
}

export async function clearChatCryptoStore(): Promise<void> {
  try {
    await idbClearAll();
  } catch {
    // Ignore storage cleanup errors
  }
}

export async function generateRoomKeyBase64(): Promise<string> {
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
  const raw = await crypto.subtle.exportKey("raw", key);
  return bufToBase64(raw);
}

async function importRoomKey(rawBase64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    base64ToBytes(rawBase64),
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function cacheRoomKey(
  conversationId: string,
  keyVersion: number,
  rawBase64: string
): Promise<void> {
  await idbPut(STORE_ROOM_KEYS, {
    cacheKey: `${conversationId}:v${keyVersion}`,
    conversationId,
    keyVersion,
    rawBase64,
  });
}

export async function getCachedRoomKey(
  conversationId: string,
  keyVersion: number
): Promise<string | null> {
  const hit = await idbGet<{ rawBase64: string }>(
    STORE_ROOM_KEYS,
    `${conversationId}:v${keyVersion}`
  );
  return hit?.rawBase64 || null;
}

async function deriveKek(privateJwk: JsonWebKey, peerPublicJwk: JsonWebKey): Promise<CryptoKey> {
  const privKey = await crypto.subtle.importKey(
    "jwk",
    privateJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveKey"]
  );
  const pubKey = await crypto.subtle.importKey(
    "jwk",
    peerPublicJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  return crypto.subtle.deriveKey(
    { name: "ECDH", public: pubKey },
    privKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function wrapRoomKeyForDevice(
  rawRoomKeyBase64: string,
  recipientPublicKeyJwkJson: string
): Promise<{ wrappedKey: string; wrapIv: string; senderPubJwk: string }> {
  const ephemeral = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveKey"]
  );
  const ephPubJwk = await crypto.subtle.exportKey("jwk", ephemeral.publicKey);
  const ephPrivJwk = await crypto.subtle.exportKey("jwk", ephemeral.privateKey);

  const recipientPub = JSON.parse(recipientPublicKeyJwkJson) as JsonWebKey;
  const kek = await deriveKek(ephPrivJwk, recipientPub);

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plainBytes = base64ToBytes(rawRoomKeyBase64);
  const wrapped = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, kek, plainBytes);

  return {
    wrappedKey: bufToBase64(wrapped),
    wrapIv: bufToBase64(iv),
    senderPubJwk: JSON.stringify(ephPubJwk),
  };
}

export async function unwrapRoomKeyForLocalDevice(
  userId: string,
  envelope: { wrappedKey: string; wrapIv: string; senderPubJwk: string }
): Promise<string> {
  const local = await getOrCreateLocalDeviceKeys(userId);
  const senderPub = JSON.parse(envelope.senderPubJwk) as JsonWebKey;
  const kek = await deriveKek(local.privateKeyJwk, senderPub);

  const iv = base64ToBytes(envelope.wrapIv);
  const wrappedBytes = base64ToBytes(envelope.wrappedKey);
  const unwrapped = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, kek, wrappedBytes);
  return bufToBase64(unwrapped);
}

export async function encryptMessagePayload(
  rawRoomKeyBase64: string,
  payload: DecryptedMessagePayload
): Promise<{ ciphertext: string; iv: string }> {
  const key = await importRoomKey(rawRoomKeyBase64);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
  return {
    ciphertext: bufToBase64(ct),
    iv: bufToBase64(iv),
  };
}

export async function decryptMessagePayload(
  rawRoomKeyBase64: string,
  ciphertext: string,
  iv: string
): Promise<DecryptedMessagePayload> {
  const key = await importRoomKey(rawRoomKeyBase64);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(iv) },
    key,
    base64ToBytes(ciphertext)
  );
  const text = new TextDecoder().decode(plain);
  return JSON.parse(text) as DecryptedMessagePayload;
}

export async function encryptBinaryBytes(
  rawRoomKeyBase64: string,
  bytes: ArrayBuffer | Uint8Array
): Promise<{ encrypted: Blob; iv: string }> {
  const key = await importRoomKey(rawRoomKeyBase64);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const input =
    bytes instanceof Uint8Array
      ? new Uint8Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
      : new Uint8Array(bytes);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, input);
  return {
    encrypted: new Blob([ct], { type: "application/octet-stream" }),
    iv: bufToBase64(iv),
  };
}

export async function decryptBinaryBytes(
  rawRoomKeyBase64: string,
  encrypted: ArrayBuffer,
  iv: string,
  mimeType: string
): Promise<Blob> {
  const key = await importRoomKey(rawRoomKeyBase64);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: base64ToBytes(iv) },
    key,
    new Uint8Array(encrypted)
  );
  return new Blob([plain], { type: mimeType });
}

// =========================================================================
// Multi-Device Encrypted Key Backup & Recovery (PBKDF2-SHA-256 + AES-GCM-256)
// Server strictly receives ciphertext, salt, IV, and iteration count.
// =========================================================================

export const BACKUP_KDF_ITERATIONS = 310_000;

export function generateRecoveryKeyString(): string {
  // 24 unambiguous alphanumeric chars grouped as XXXX-XXXX-XXXX-XXXX-XXXX-XXXX
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let raw = "";
  for (let i = 0; i < 24; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return raw.match(/.{1,4}/g)!.join("-");
}

function normalizePassphrase(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

async function deriveBackupKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(normalizePassphrase(passphrase)),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function exportAllCachedRoomKeys(): Promise<Record<string, string>> {
  return openCryptoDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const out: Record<string, string> = {};
        const tx = db.transaction(STORE_ROOM_KEYS, "readonly");
        const req = tx.objectStore(STORE_ROOM_KEYS).openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) {
            resolve(out);
            return;
          }
          const val = cursor.value as { cacheKey?: string; rawBase64?: string };
          if (val?.cacheKey && val?.rawBase64) {
            out[val.cacheKey] = val.rawBase64;
          }
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      })
  );
}

export async function importRoomKeysBulk(entries: Record<string, string>): Promise<number> {
  const pairs = Object.entries(entries).filter(
    ([k, v]) => k.includes(":v") && typeof v === "string" && v.length > 0
  );
  if (pairs.length === 0) return 0;
  return openCryptoDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_ROOM_KEYS, "readwrite");
        const store = tx.objectStore(STORE_ROOM_KEYS);
        for (const [cacheKey, rawBase64] of pairs) {
          const sepIdx = cacheKey.lastIndexOf(":v");
          const conversationId = cacheKey.slice(0, sepIdx);
          const keyVersion = Math.max(1, Number(cacheKey.slice(sepIdx + 2)) || 1);
          store.put({ cacheKey, conversationId, keyVersion, rawBase64 });
        }
        tx.oncomplete = () => resolve(pairs.length);
        tx.onerror = () => reject(tx.error);
      })
  );
}

export interface EncryptedKeyBackupPayload {
  salt: string;
  iv: string;
  ciphertext: string;
  iterations: number;
  keyCount: number;
}

export async function encryptKeyBackup(
  passphrase: string,
  roomKeys: Record<string, string>,
  iterations = BACKUP_KDF_ITERATIONS
): Promise<EncryptedKeyBackupPayload> {
  if (normalizePassphrase(passphrase).length < 8) {
    throw new Error("Recovery key must be at least 8 characters.");
  }
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const key = await deriveBackupKey(passphrase, salt, iterations);
  const body = JSON.stringify({ v: 1, roomKeys, exportedAt: new Date().toISOString() });
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(body)
  );
  return {
    salt: bufToBase64(salt),
    iv: bufToBase64(iv),
    ciphertext: bufToBase64(encrypted),
    iterations,
    keyCount: Object.keys(roomKeys).length,
  };
}

export async function decryptKeyBackup(
  passphrase: string,
  backup: { salt: string; iv: string; ciphertext: string; iterations: number }
): Promise<Record<string, string>> {
  const salt = base64ToBytes(backup.salt);
  const iv = base64ToBytes(backup.iv);
  const key = await deriveBackupKey(passphrase, salt, backup.iterations || BACKUP_KDF_ITERATIONS);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    base64ToBytes(backup.ciphertext)
  );
  const parsed = JSON.parse(new TextDecoder().decode(plain)) as { roomKeys?: Record<string, string> };
  if (!parsed || typeof parsed.roomKeys !== "object" || !parsed.roomKeys) {
    throw new Error("Invalid backup payload");
  }
  return parsed.roomKeys;
}
