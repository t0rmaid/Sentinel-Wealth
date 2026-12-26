/**
 * Lightweight IndexedDB wrapper to persist the binary SQLite `.vault` database
 * locally in the browser across reloads (100% offline, zero size limit of localStorage).
 *
 * ADR-047: riusa un'unica connessione IndexedDB (chiusa su `versionchange`) invece
 * di aprirne una nuova a ogni operazione; l'ordine delle scritture è garantito dalla
 * coda seriale in `database.ts`.
 */

const DB_NAME = 'sentinel_wealth_storage';
const STORE_NAME = 'files';
const KEY_MAIN = 'patrimonio_sqlite';

let dbPromise: Promise<IDBDatabase> | null = null;

function openStorage(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // Se un'altra scheda/contesto aggiorna lo schema, rilasciamo la connessione.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB bloccato da un altro contesto.'));
    };
  });
  return dbPromise;
}

/** Solo per test/diagnostica: chiude la connessione condivisa. */
export async function closeStorageConnection(): Promise<void> {
  const pending = dbPromise;
  dbPromise = null;
  if (!pending) return;
  try {
    const db = await pending;
    db.close();
  } catch {
    // ignore
  }
}

export async function loadVaultBytes(): Promise<Uint8Array | null> {
  const db = await openStorage();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(KEY_MAIN);
    req.onsuccess = () => {
      const val = req.result;
      if (val instanceof Uint8Array) resolve(val);
      else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
      else resolve(null);
    };
    req.onerror = () => reject(req.error);
    tx.onabort = () => reject(tx.error ?? new Error('Lettura IndexedDB annullata.'));
  });
}

export async function saveVaultBytes(bytes: Uint8Array): Promise<void> {
  const db = await openStorage();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(bytes, KEY_MAIN);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Scrittura IndexedDB fallita.'));
    tx.onabort = () => reject(tx.error ?? new Error('Scrittura IndexedDB annullata.'));
  });
}

export async function clearVaultBytes(): Promise<void> {
  const db = await openStorage();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(KEY_MAIN);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Cancellazione IndexedDB fallita.'));
    tx.onabort = () => reject(tx.error ?? new Error('Cancellazione IndexedDB annullata.'));
  });
}

/**
 * Download web di fallback. Copia esattamente la vista `Uint8Array` (rispettando
 * `byteOffset`/`byteLength`) e ritarda `revokeObjectURL` per non interrompere il
 * download su WebKit/Safari. Su nativo usare `saveVaultFile`.
 */
export function triggerFileDownload(bytes: Uint8Array, filename: string, mime = 'application/octet-stream'): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
