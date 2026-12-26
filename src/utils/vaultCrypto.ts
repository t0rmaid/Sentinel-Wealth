/**
 * ADR-043 — Busta cifrata del caveau Sentinel Wealth.
 *
 * Formato binario `.vault`:
 *   [4 byte magic "SWV1"] [4 byte header length big-endian] [header JSON UTF-8] [ciphertext AES-256-GCM + tag]
 *
 * Header in chiaro (nessun dato sensibile, solo parametri KDF):
 *   { v: 1, alg: "AES-256-GCM", kdf: "PBKDF2-SHA256", iterations, salt (base64), iv (base64) }
 *
 * La chiave AES-256 viene derivata dalla password con PBKDF2-SHA256 e un salt casuale.
 * L'header JSON viene passato come AAD ad AES-GCM: qualsiasi modifica a header o ciphertext
 * fa fallire la decifratura. Ogni salvataggio usa un IV casuale nuovo con la stessa chiave.
 */

export const VAULT_MAGIC = 'SWV1';
const MAGIC_BYTES = [0x53, 0x57, 0x56, 0x31] as const;
export const VAULT_ENVELOPE_VERSION = 1;
export const DEFAULT_PBKDF2_ITERATIONS = 600_000;
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const GCM_TAG_LENGTH = 16;
const MIN_HEADER_BYTES = 8;
const MAX_ITERATIONS = 10_000_000;
const MIN_SALT_LENGTH = 8;
const ALLOWED_IV_LENGTH = 12;

export class VaultFormatError extends Error {
  constructor(message = 'Formato del caveau non riconosciuto.') {
    super(message);
    this.name = 'VaultFormatError';
  }
}

export class VaultPasswordError extends Error {
  constructor(message = 'Password non corretta.') {
    super(message);
    this.name = 'VaultPasswordError';
  }
}

export class VaultPasswordRequiredError extends Error {
  constructor(message = 'Il caveau è protetto da password.') {
    super(message);
    this.name = 'VaultPasswordRequiredError';
  }
}

export interface VaultEnvelopeHeader {
  v: 1;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
}

export interface VaultKeyMaterial {
  key: CryptoKey;
  salt: string;
  iterations: number;
}

interface ParsedVaultEnvelope {
  header: VaultEnvelopeHeader;
  headerBytes: Uint8Array;
  ciphertext: Uint8Array;
  ivBytes: Uint8Array;
}

function getWebCrypto(): Crypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle) {
    throw new Error('Web Crypto non disponibile in questo ambiente.');
  }
  return c;
}

function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(length));
  getWebCrypto().getRandomValues(out);
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> | null {
  try {
    const binary = atob(value);
    const out = new Uint8Array(new ArrayBuffer(binary.length));
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function toBufferSource(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  if (bytes.buffer instanceof ArrayBuffer) {
    if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
      return bytes as Uint8Array<ArrayBuffer>;
    }
    return bytes.slice() as Uint8Array<ArrayBuffer>;
  }
  return new Uint8Array(bytes) as Uint8Array<ArrayBuffer>;
}

function isValidIterations(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_ITERATIONS
  );
}

/** `true` se i byte iniziano con la magic della busta cifrata Sentinel (`SWV1`). */
export function isEncryptedVault(bytes: Uint8Array): boolean {
  if (!bytes || bytes.byteLength < MAGIC_BYTES.length) return false;
  for (let i = 0; i < MAGIC_BYTES.length; i++) {
    if (bytes[i] !== MAGIC_BYTES[i]) return false;
  }
  return true;
}

function parseVaultEnvelope(bytes: Uint8Array): ParsedVaultEnvelope {
  if (!isEncryptedVault(bytes)) {
    throw new VaultFormatError('Formato del caveau non riconosciuto.');
  }
  if (bytes.byteLength < MIN_HEADER_BYTES) {
    throw new VaultFormatError('Caveau cifrato incompleto.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLength = view.getUint32(4, false);
  if (headerLength <= 0 || MIN_HEADER_BYTES + headerLength > bytes.byteLength) {
    throw new VaultFormatError('Header del caveau non valido.');
  }
  const headerBytes = bytes.slice(MIN_HEADER_BYTES, MIN_HEADER_BYTES + headerLength);
  const ciphertext = bytes.slice(MIN_HEADER_BYTES + headerLength);
  if (ciphertext.byteLength < GCM_TAG_LENGTH) {
    throw new VaultFormatError('Payload cifrato incompleto.');
  }

  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(headerBytes));
  } catch {
    throw new VaultFormatError('Header del caveau non leggibile.');
  }
  if (!raw || typeof raw !== 'object') {
    throw new VaultFormatError('Header del caveau non valido.');
  }
  const obj = raw as Record<string, unknown>;
  if (
    obj.v !== VAULT_ENVELOPE_VERSION ||
    obj.alg !== 'AES-256-GCM' ||
    obj.kdf !== 'PBKDF2-SHA256' ||
    !isValidIterations(obj.iterations) ||
    typeof obj.salt !== 'string' ||
    typeof obj.iv !== 'string'
  ) {
    throw new VaultFormatError('Parametri di cifratura non supportati.');
  }
  const saltBytes = base64ToBytes(obj.salt);
  const ivBytes = base64ToBytes(obj.iv);
  if (
    !saltBytes ||
    saltBytes.byteLength < MIN_SALT_LENGTH ||
    !ivBytes ||
    ivBytes.byteLength !== ALLOWED_IV_LENGTH
  ) {
    throw new VaultFormatError('Parametri di cifratura non validi.');
  }

  return {
    header: {
      v: VAULT_ENVELOPE_VERSION,
      alg: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: obj.iterations,
      salt: obj.salt,
      iv: obj.iv,
    },
    headerBytes,
    ciphertext,
    ivBytes,
  };
}

/** Restituisce l'header (non sensibile) di una busta cifrata, oppure `null` se i byte non sono cifrati. */
export function inspectVaultHeader(bytes: Uint8Array): VaultEnvelopeHeader | null {
  if (!isEncryptedVault(bytes)) return null;
  return parseVaultEnvelope(bytes).header;
}

export async function deriveVaultKey(
  password: string,
  saltBase64: string,
  iterations: number
): Promise<CryptoKey> {
  if (!isValidIterations(iterations)) {
    throw new VaultFormatError('Numero di iterazioni non valido.');
  }
  const salt = base64ToBytes(saltBase64);
  if (!salt) throw new VaultFormatError('Salt non valido.');
  const subtle = getWebCrypto().subtle;
  const passwordKey = await subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toBufferSource(salt),
      iterations,
      hash: 'SHA-256',
    },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/** Genera un nuovo salt e deriva la chiave AES-256 dalla password (PBKDF2-SHA256). */
export async function createVaultKeyMaterial(
  password: string,
  iterations: number = DEFAULT_PBKDF2_ITERATIONS
): Promise<VaultKeyMaterial> {
  if (!isValidIterations(iterations)) {
    throw new Error('Numero di iterazioni non valido.');
  }
  const saltBytes = randomBytes(SALT_LENGTH);
  const salt = bytesToBase64(saltBytes);
  const key = await deriveVaultKey(password, salt, iterations);
  return { key, salt, iterations };
}

/** Cifra il database SQLite con la chiave già derivata e un IV casuale nuovo. */
export async function encryptVaultWithKey(
  plaintext: Uint8Array,
  material: VaultKeyMaterial
): Promise<Uint8Array> {
  if (!isValidIterations(material.iterations)) {
    throw new Error('Numero di iterazioni non valido.');
  }
  const iv = randomBytes(IV_LENGTH);
  const header: VaultEnvelopeHeader = {
    v: VAULT_ENVELOPE_VERSION,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: material.iterations,
    salt: material.salt,
    iv: bytesToBase64(iv),
  };
  const headerBytes = new TextEncoder().encode(JSON.stringify(header));
  const subtle = getWebCrypto().subtle;
  const ciphertext = new Uint8Array(
    await subtle.encrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: headerBytes,
        tagLength: GCM_TAG_LENGTH * 8,
      },
      material.key,
      toBufferSource(plaintext)
    )
  );

  const out = new Uint8Array(MIN_HEADER_BYTES + headerBytes.byteLength + ciphertext.byteLength);
  out.set(MAGIC_BYTES, 0);
  new DataView(out.buffer, out.byteOffset, out.byteLength).setUint32(4, headerBytes.byteLength, false);
  out.set(headerBytes, MIN_HEADER_BYTES);
  out.set(ciphertext, MIN_HEADER_BYTES + headerBytes.byteLength);
  return out;
}

/**
 * Decifra una busta cifrata e restituisce il database SQLite in chiaro + il materiale
 * della chiave (da tenere solo in memoria per la sessione, mai su disco).
 */
export async function decryptVaultEnvelope(
  bytes: Uint8Array,
  password: string
): Promise<{ plain: Uint8Array; material: VaultKeyMaterial }> {
  const parsed = parseVaultEnvelope(bytes);
  const key = await deriveVaultKey(password, parsed.header.salt, parsed.header.iterations);
  const subtle = getWebCrypto().subtle;
  let plainBuffer: ArrayBuffer;
  try {
    plainBuffer = await subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toBufferSource(parsed.ivBytes),
        additionalData: toBufferSource(parsed.headerBytes),
        tagLength: GCM_TAG_LENGTH * 8,
      },
      key,
      toBufferSource(parsed.ciphertext)
    );
  } catch {
    throw new VaultPasswordError('Password non corretta.');
  }
  return {
    plain: new Uint8Array(plainBuffer),
    material: {
      key,
      salt: parsed.header.salt,
      iterations: parsed.header.iterations,
    },
  };
}

export async function decryptVaultBytes(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const { plain } = await decryptVaultEnvelope(bytes, password);
  return plain;
}

/** Cifra in un colpo solo con nuova chiave derivata dalla password (per test e utility). */
export async function encryptVaultBytes(
  plaintext: Uint8Array,
  password: string,
  options?: { iterations?: number }
): Promise<Uint8Array> {
  const material = await createVaultKeyMaterial(
    password,
    options?.iterations ?? DEFAULT_PBKDF2_ITERATIONS
  );
  return encryptVaultWithKey(plaintext, material);
}
