import { describe, expect, it } from 'vitest';
import {
  createVaultKeyMaterial,
  decryptVaultBytes,
  decryptVaultEnvelope,
  encryptVaultBytes,
  encryptVaultWithKey,
  inspectVaultHeader,
  isEncryptedVault,
  VaultFormatError,
  VaultPasswordError,
  VAULT_MAGIC,
} from '../vaultCrypto';

const ITERATIONS = 1_000; // sufficientemente veloce per i test, stessa struttura di produzione

describe('busta cifrata del caveau (ADR-043/047)', () => {
  it('cifra e decifra byte arbitrari con roundtrip esatto', async () => {
    const plain = new TextEncoder().encode('SQLite format 3\u0000contenuto segreto');
    const encrypted = await encryptVaultBytes(plain, 'password-segreta', { iterations: ITERATIONS });

    expect(new TextDecoder().decode(encrypted.slice(0, 4))).toBe(VAULT_MAGIC);
    expect(isEncryptedVault(encrypted)).toBe(true);
    expect(inspectVaultHeader(encrypted)).toMatchObject({
      v: 1,
      alg: 'AES-256-GCM',
      kdf: 'PBKDF2-SHA256',
      iterations: ITERATIONS,
    });

    const decrypted = await decryptVaultBytes(encrypted, 'password-segreta');
    expect(Array.from(decrypted)).toEqual(Array.from(plain));
  });

  it('non scambia un database SQLite in chiaro per una busta cifrata', () => {
    const sqlite = new TextEncoder().encode('SQLite format 3\u0000');
    expect(isEncryptedVault(sqlite)).toBe(false);
    expect(inspectVaultHeader(sqlite)).toBeNull();
    expect(isEncryptedVault(new Uint8Array(0))).toBe(false);
    expect(isEncryptedVault(new TextEncoder().encode('SWV'))).toBe(false);
  });

  it('rifiuta una password errata con VaultPasswordError', async () => {
    const encrypted = await encryptVaultBytes(new Uint8Array([1, 2, 3]), 'giusta', {
      iterations: ITERATIONS,
    });
    await expect(decryptVaultEnvelope(encrypted, 'sbagliata')).rejects.toBeInstanceOf(VaultPasswordError);
  });

  it('rileva manomissioni al ciphertext grazie ad AES-GCM', async () => {
    const encrypted = await encryptVaultBytes(new Uint8Array([4, 5, 6, 7, 8]), 'pw', {
      iterations: ITERATIONS,
    });
    const tampered = new Uint8Array(encrypted);
    tampered[tampered.length - 1] ^= 0xff;
    await expect(decryptVaultBytes(tampered, 'pw')).rejects.toBeInstanceOf(VaultPasswordError);
  });

  it('rileva header manomesso (AAD) e formati troncati', async () => {
    const plain = new TextEncoder().encode('dati');
    const material = await createVaultKeyMaterial('pw', ITERATIONS);
    const encrypted = await encryptVaultWithKey(plain, material);

    // Versione header non supportata -> VaultFormatError.
    const badVersion = new Uint8Array(encrypted);
    const versionIdx = new TextDecoder().decode(badVersion).indexOf('"v":1');
    expect(versionIdx).toBeGreaterThan(0);
    badVersion[versionIdx + 4] = '2'.charCodeAt(0);
    await expect(decryptVaultBytes(badVersion, 'pw')).rejects.toBeInstanceOf(VaultFormatError);

    // IV manomesso ma sintatticamente valido -> fallisce l'autenticazione GCM (AAD/header).
    const tamperedIv = new Uint8Array(encrypted);
    const ivIdx = new TextDecoder().decode(tamperedIv).indexOf('"iv":"');
    expect(ivIdx).toBeGreaterThan(0);
    const ivCharIdx = ivIdx + 6;
    tamperedIv[ivCharIdx] = tamperedIv[ivCharIdx] === 65 ? 66 : 65; // 'A' <-> 'B'
    await expect(decryptVaultBytes(tamperedIv, 'pw')).rejects.toBeInstanceOf(VaultPasswordError);

    await expect(decryptVaultBytes(encrypted.slice(0, 6), 'pw')).rejects.toBeInstanceOf(VaultFormatError);
    await expect(decryptVaultBytes(new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), 'pw')).rejects.toBeInstanceOf(
      VaultFormatError
    );
  });

  it('ogni salvataggio usa un IV nuovo e produce ciphertext diverso', async () => {
    const plain = new TextEncoder().encode('stesso contenuto');
    const material = await createVaultKeyMaterial('pw', ITERATIONS);
    const a = await encryptVaultWithKey(plain, material);
    const b = await encryptVaultWithKey(plain, material);

    expect(a).not.toEqual(b);
    expect(inspectVaultHeader(a)?.salt).toBe(inspectVaultHeader(b)?.salt);
    expect(inspectVaultHeader(a)?.iv).not.toBe(inspectVaultHeader(b)?.iv);
    expect(Array.from(await decryptVaultBytes(a, 'pw'))).toEqual(Array.from(plain));
    expect(Array.from(await decryptVaultBytes(b, 'pw'))).toEqual(Array.from(plain));
  });
});
