import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type {
  Account,
  AssetValuation,
  Broker,
  Category,
  DateFormatId,
  DebtCredit,
  HomeSectionId,
  InvestmentAsset,
  PaletteId,
  Payee,
  PeriodGrouping,
  RecurringRule,
  ThemeMode,
  Transaction,
  TrashEntry,
} from '../types';
import { loadVaultBytes, saveVaultBytes } from './storage';
import { legacyFrequencyFromSchedule, normalizeRecurringRule } from '../utils/recurring';
import {
  DEFAULT_PBKDF2_ITERATIONS,
  VaultFormatError,
  VaultPasswordError,
  VaultPasswordRequiredError,
  createVaultKeyMaterial,
  decryptVaultEnvelope,
  encryptVaultWithKey,
  isEncryptedVault,
  type VaultKeyMaterial,
} from '../utils/vaultCrypto';

export { VaultFormatError, VaultPasswordError, VaultPasswordRequiredError };

/** ADR-047: il caveau locale esiste ma non è leggibile/decodificabile. Non va mai sovrascritto in automatico. */
export class VaultCorruptError extends Error {
  constructor(message = 'Il caveau locale è danneggiato o illeggibile.') {
    super(message);
    this.name = 'VaultCorruptError';
  }
}

let sqlPromise: Promise<SqlJsStatic> | null = null;
let dbInstance: Database | null = null;
/**
 * ADR-043: chiave derivata tenuta SOLO in memoria dopo l'attivazione o lo sblocco.
 * Se `null` il caveau è in chiaro. Non contiene mai la password.
 */
let vaultKeyMaterial: VaultKeyMaterial | null = null;

export function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: () => '/sql-wasm.wasm',
    });
  }
  return sqlPromise;
}

export interface PersistedState {
  accounts: Account[];
  categories: Category[];
  payees: Payee[];
  transactions: Transaction[];
  debtsCredits: DebtCredit[];
  recurringRules: RecurringRule[];
  brokers: Broker[];
  assets: InvestmentAsset[];
  /** ADR-038: snapshot storici dei valori degli strumenti (carry-forward nel grafico). */
  valuations?: AssetValuation[];
  /** ADR-033: Cestino (soft-delete con ripristino, scadenza 30 giorni). */
  trash?: TrashEntry[];
  prefs: {
    theme: ThemeMode;
    /** ADR-068: palette colore (viaggia col backup). */
    palette?: PaletteId;
    recentTxLimit: number;
    homeSections: { id: HomeSectionId; label: string; enabled: boolean }[];
    budgetSortDesc: boolean;
    showTransfersInRecent: boolean;
    defaultExpenseAccountId?: string;
    defaultIncomeAccountId?: string;
    periodGrouping: PeriodGrouping;
    /** ADR-032: suggerimenti + auto-preselezione categoria dal beneficiario. */
    payeeCategorySuggestionsEnabled?: boolean;
    /** ADR-032: formato date testuali (campi data, scadenze, dettagli). */
    dateFormat?: DateFormatId;
    /** ADR-032: mostra i loghi istituto accanto ai nomi dei conti. */
    showBankLogos?: boolean;
    /** ADR-040: modulo Investimenti attivo (default ON; OFF nasconde tutto ma preserva i dati). */
    investmentsEnabled?: boolean;
    /** ADR-039: chiave API Eulerpool salvata solo in locale nel vault. */
    eulerpoolApiKey?: string;
    /** ADR-039: metadati ultimo tentativo/sync prezzi ETF. */
    lastPriceAttemptAt?: string;
    lastPriceSyncAt?: string;
    lastPriceSyncError?: string;
    /** ADR-043: minuti di inattività prima del blocco automatico del caveau (0 = mai). */
    autoLockMinutes?: number;
    /** ADR-065: anteprime multitasking Android (default false = FLAG_SECURE attivo). */
    allowTaskSwitcherPreviews?: boolean;
    /** Personalizzazione profilo locale (sidebar e Impostazioni). */
    profileName?: string;
    profileAvatarDataUrl?: string;
    isDemoMode: boolean;
  };
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  initial_balance_cents INTEGER NOT NULL DEFAULT 0,
  initial_balance_date TEXT NOT NULL,
  institution TEXT,
  notes TEXT,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  is_default INTEGER NOT NULL DEFAULT 0,
  is_hidden_from_totals INTEGER NOT NULL DEFAULT 0,
  is_broker INTEGER NOT NULL DEFAULT 0,
  is_archived INTEGER NOT NULL DEFAULT 0,
  credit_limit_cents INTEGER,
  statement_close_day INTEGER,
  debit_day INTEGER,
  linked_checking_account_id TEXT,
  parent_account_id TEXT,
  show_bank_logo INTEGER NOT NULL DEFAULT 1,
  icon TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  parent_id TEXT,
  icon TEXT NOT NULL DEFAULT 'tag',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payees (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  default_category_id TEXT,
  usage_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  kind TEXT NOT NULL,
  account_id TEXT NOT NULL,
  to_account_id TEXT,
  category_id TEXT,
  category TEXT NOT NULL,
  payee TEXT,
  is_reimbursement INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  recurring_rule_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_tx_account ON transactions(account_id);

CREATE TABLE IF NOT EXISTS debts_credits (
  id TEXT PRIMARY KEY,
  person_name TEXT NOT NULL,
  direction TEXT NOT NULL,
  principal_cents INTEGER NOT NULL,
  settled_cents INTEGER NOT NULL DEFAULT 0,
  date TEXT NOT NULL,
  due_date TEXT,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS recurring_rules (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  account_id TEXT NOT NULL,
  to_account_id TEXT,
  category_id TEXT,
  category TEXT NOT NULL,
  payee TEXT,
  frequency TEXT NOT NULL,
  day_of_month INTEGER NOT NULL,
  next_run_date TEXT NOT NULL,
  last_generated_date TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  repeat_interval INTEGER NOT NULL DEFAULT 1,
  period TEXT NOT NULL DEFAULT 'month',
  total_occurrences INTEGER NOT NULL DEFAULT 0,
  occurrences_done INTEGER NOT NULL DEFAULT 0,
  auto_confirm INTEGER NOT NULL DEFAULT 1,
  is_subscription INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS brokers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  note TEXT
);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  broker_id TEXT NOT NULL,
  asset_class TEXT NOT NULL,
  ticker TEXT NOT NULL,
  name TEXT NOT NULL,
  isin TEXT,
  quantity REAL,
  avg_unit_price_cents INTEGER,
  lots_json TEXT,
  nominal_value_cents INTEGER,
  purchase_cost_cents INTEGER,
  maturity_date TEXT,
  current_value_cents INTEGER NOT NULL,
  last_valued_at TEXT NOT NULL,
  price_source TEXT,
  last_price_sync_at TEXT,
  last_price_error TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS asset_valuations (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL,
  valued_at TEXT NOT NULL,
  value_cents INTEGER NOT NULL,
  source TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_asset_val_asset ON asset_valuations(asset_id, valued_at);

CREATE TABLE IF NOT EXISTS trash_entries (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

function isDuplicateColumnError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /duplicate column name/i.test(msg);
}

function addColumnIfMissing(db: Database, sql: string): void {
  try {
    db.run(sql);
  } catch (err) {
    if (!isDuplicateColumnError(err)) throw err;
  }
}

function ensureMigrations(db: Database): void {
  addColumnIfMissing(db, 'ALTER TABLE accounts ADD COLUMN is_broker INTEGER NOT NULL DEFAULT 0;');
  // ADR-034: conto genitore per i Pocket Revolut.
  addColumnIfMissing(db, 'ALTER TABLE accounts ADD COLUMN parent_account_id TEXT;');
  // ADR-068: logo banca per-conto (default 1 sugli account esistenti per preservare l'aspetto) e icona personalizzata.
  addColumnIfMissing(db, 'ALTER TABLE accounts ADD COLUMN show_bank_logo INTEGER NOT NULL DEFAULT 1;');
  addColumnIfMissing(db, 'ALTER TABLE accounts ADD COLUMN icon TEXT;');

  // ADR-035: Pianificate alla Fast Budget + Abbonamenti.
  let periodAdded = false;
  try {
    db.run('ALTER TABLE recurring_rules ADD COLUMN period TEXT;');
    periodAdded = true;
  } catch (err) {
    if (!isDuplicateColumnError(err)) throw err;
  }
  addColumnIfMissing(db, 'ALTER TABLE recurring_rules ADD COLUMN repeat_interval INTEGER NOT NULL DEFAULT 1;');
  addColumnIfMissing(db, 'ALTER TABLE recurring_rules ADD COLUMN total_occurrences INTEGER NOT NULL DEFAULT 0;');
  addColumnIfMissing(db, 'ALTER TABLE recurring_rules ADD COLUMN occurrences_done INTEGER NOT NULL DEFAULT 0;');
  addColumnIfMissing(db, 'ALTER TABLE recurring_rules ADD COLUMN auto_confirm INTEGER NOT NULL DEFAULT 1;');
  addColumnIfMissing(db, 'ALTER TABLE recurring_rules ADD COLUMN is_subscription INTEGER NOT NULL DEFAULT 0;');

  if (periodAdded) {
    db.run(`UPDATE recurring_rules SET
      repeat_interval = CASE frequency WHEN 'bimonthly' THEN 2 WHEN 'quarterly' THEN 3 ELSE 1 END,
      period = CASE frequency WHEN 'weekly' THEN 'week' WHEN 'yearly' THEN 'year' ELSE 'month' END
      WHERE period IS NULL OR period = '';`);
  }
  // ADR-036: "Rettifica saldo" non usa più l'icona sparkles (dei suggerimenti) ma "scale".
  db.run(
    "UPDATE categories SET icon = 'scale' WHERE kind = 'expense' AND icon = 'sparkles' AND (id = 'cat-reconcile' OR lower(name) = 'rettifica saldo');"
  );
  // ADR-039: metadati provenienza/freschezza prezzo per gli strumenti esistenti.
  addColumnIfMissing(db, 'ALTER TABLE assets ADD COLUMN price_source TEXT;');
  addColumnIfMissing(db, 'ALTER TABLE assets ADD COLUMN last_price_sync_at TEXT;');
  addColumnIfMissing(db, 'ALTER TABLE assets ADD COLUMN last_price_error TEXT;');
  // ADR-070: timestamp di creazione movimento (ordine intragiornaliero) e valuta quotazione API ETF.
  addColumnIfMissing(db, 'ALTER TABLE transactions ADD COLUMN created_at INTEGER;');
  addColumnIfMissing(db, 'ALTER TABLE assets ADD COLUMN quote_currency TEXT;');
  // ADR-072: toggle visibilità per broker e campi BOT/Obbligazioni.
  addColumnIfMissing(db, 'ALTER TABLE brokers ADD COLUMN show_broker_logo INTEGER;');
  addColumnIfMissing(db, 'ALTER TABLE brokers ADD COLUMN show_asset_logos INTEGER;');
  addColumnIfMissing(db, 'ALTER TABLE brokers ADD COLUMN show_asset_names INTEGER;');
  addColumnIfMissing(db, 'ALTER TABLE assets ADD COLUMN purchase_price_pct REAL;');
  addColumnIfMissing(db, 'ALTER TABLE assets ADD COLUMN bond_fees_cents INTEGER;');
  addColumnIfMissing(db, 'ALTER TABLE assets ADD COLUMN bond_taxes_cents INTEGER;');
  // ADR-073: collegamento broker <-> conto liquidità e data acquisto BOT.
  addColumnIfMissing(db, 'ALTER TABLE brokers ADD COLUMN linked_account_id TEXT;');
  addColumnIfMissing(db, 'ALTER TABLE assets ADD COLUMN purchase_date TEXT;');
  addColumnIfMissing(db, 'ALTER TABLE transactions ADD COLUMN is_investment_move INTEGER;');
  addColumnIfMissing(db, 'ALTER TABLE transactions ADD COLUMN investment_ref_id TEXT;');
  addColumnIfMissing(db, 'ALTER TABLE transactions ADD COLUMN is_debt_credit_move INTEGER;');
  addColumnIfMissing(db, 'ALTER TABLE transactions ADD COLUMN debt_credit_ref_id TEXT;');
  // Crediti/Debiti collegati ai conti con storico rimborsi JSON.
  addColumnIfMissing(db, 'ALTER TABLE debts_credits ADD COLUMN account_id TEXT;');
  addColumnIfMissing(db, 'ALTER TABLE debts_credits ADD COLUMN initial_tx_id TEXT;');
  addColumnIfMissing(db, 'ALTER TABLE debts_credits ADD COLUMN repayments_json TEXT;');
  // Riordino manuale strumenti dentro il broker.
  addColumnIfMissing(db, 'ALTER TABLE assets ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;');
}

interface PersistedSnapshot {
  accounts: Account[];
  categories: Category[];
  payees: Payee[];
  transactions: Transaction[];
  debtsCredits: DebtCredit[];
  recurringRules: RecurringRule[];
  brokers: Broker[];
  assets: InvestmentAsset[];
  valuations: AssetValuation[] | undefined;
  trash: TrashEntry[] | undefined;
  prefsJson: string;
}

interface ChangedTables {
  accounts: boolean;
  categories: boolean;
  payees: boolean;
  transactions: boolean;
  debtsCredits: boolean;
  recurringRules: boolean;
  brokers: boolean;
  assets: boolean;
  valuations: boolean;
  trash: boolean;
  prefs: boolean;
}

let storageQueue: Promise<unknown> = Promise.resolve();
let persistedSnapshot: PersistedSnapshot | null = null;

/**
 * ADR-047: serializza tutte le operazioni su IndexedDB/caveau in un'unica coda FIFO.
 * Evita che salvataggi debounced e operazioni su password/import si sovrascrivano a vicenda.
 */
function runStorageExclusive<T>(task: () => Promise<T>): Promise<T> {
  const result = storageQueue.then(task, task);
  storageQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

function snapshotOf(state: PersistedState): PersistedSnapshot {
  return {
    accounts: state.accounts,
    categories: state.categories,
    payees: state.payees,
    transactions: state.transactions,
    debtsCredits: state.debtsCredits,
    recurringRules: state.recurringRules,
    brokers: state.brokers,
    assets: state.assets,
    valuations: state.valuations,
    trash: state.trash,
    prefsJson: JSON.stringify(state.prefs),
  };
}

function rememberSnapshot(state: PersistedState): void {
  persistedSnapshot = snapshotOf(state);
}

function diffTables(state: PersistedState, snap: PersistedSnapshot | null): ChangedTables {
  if (!snap) {
    return {
      accounts: true,
      categories: true,
      payees: true,
      transactions: true,
      debtsCredits: true,
      recurringRules: true,
      brokers: true,
      assets: true,
      valuations: true,
      trash: true,
      prefs: true,
    };
  }
  return {
    // Gli array di stato sono immutabili: confronto per riferimento, O(1).
    accounts: state.accounts !== snap.accounts,
    categories: state.categories !== snap.categories,
    payees: state.payees !== snap.payees,
    transactions: state.transactions !== snap.transactions,
    debtsCredits: state.debtsCredits !== snap.debtsCredits,
    recurringRules: state.recurringRules !== snap.recurringRules,
    brokers: state.brokers !== snap.brokers,
    assets: state.assets !== snap.assets,
    valuations: state.valuations !== snap.valuations,
    trash: state.trash !== snap.trash,
    prefs: JSON.stringify(state.prefs) !== snap.prefsJson,
  };
}

async function saveBytesProtected(bytes: Uint8Array): Promise<void> {
  if (vaultKeyMaterial) {
    const envelope = await encryptVaultWithKey(bytes, vaultKeyMaterial);
    await saveVaultBytes(envelope);
  } else {
    await saveVaultBytes(bytes);
  }
}

export function initDatabase(fallbackSeed: PersistedState): Promise<PersistedState> {
  return runStorageExclusive(async () => {
    const SQL = await getSqlJs();
    vaultKeyMaterial = null;
    persistedSnapshot = null;

    // Se IndexedDB non è leggibile l'errore risale: NON dobbiamo mai ricreare/azzerare il caveau.
    const existingBytes = await loadVaultBytes();

    if (existingBytes && existingBytes.byteLength > 0) {
      // ADR-043: caveau cifrato → l'app deve passare dalla schermata di sblocco.
      if (isEncryptedVault(existingBytes)) {
        throw new VaultPasswordRequiredError('Il caveau è protetto da password.');
      }
      let nextDb: Database | null = null;
      try {
        nextDb = new SQL.Database(existingBytes);
        nextDb.run(SCHEMA_SQL);
        ensureMigrations(nextDb);
        const parsed = readAllFromDb(nextDb, fallbackSeed);
        dbInstance?.close();
        dbInstance = nextDb;
        rememberSnapshot(parsed);
        return parsed;
      } catch (err) {
        try {
          nextDb?.close();
        } catch {
          // ignore
        }
        console.error('Vault locale illeggibile:', err);
        throw new VaultCorruptError();
      }
    }

    // Primo avvio (nessun caveau salvato): crea il seed demo e lo salva.
    const freshDb = new SQL.Database();
    freshDb.run(SCHEMA_SQL);
    ensureMigrations(freshDb);
    writeAllToDb(freshDb, fallbackSeed, null);
    await saveVaultBytes(freshDb.export());
    dbInstance?.close();
    dbInstance = freshDb;
    rememberSnapshot(fallbackSeed);
    return fallbackSeed;
  });
}

/** ADR-043: `true` quando la sessione corrente sta cifrando il caveau con una password. */
export function isVaultEncryptionActive(): boolean {
  return vaultKeyMaterial !== null;
}

/** ADR-043: sblocca il caveau cifrato, deriva la chiave e la tiene solo in memoria. */
export function unlockVault(
  password: string,
  fallbackSeed: PersistedState
): Promise<PersistedState> {
  return runStorageExclusive(async () => {
    const existingBytes = await loadVaultBytes();
    if (!existingBytes || existingBytes.byteLength === 0 || !isEncryptedVault(existingBytes)) {
      throw new VaultFormatError('Nessun caveau cifrato da sbloccare.');
    }
    const { plain, material } = await decryptVaultEnvelope(existingBytes, password);
    let nextDb: Database | null = null;
    let parsed: PersistedState;
    try {
      const SQL = await getSqlJs();
      nextDb = new SQL.Database(plain);
      nextDb.run(SCHEMA_SQL);
      ensureMigrations(nextDb);
      parsed = readAllFromDb(nextDb, fallbackSeed);
    } catch (err) {
      try {
        nextDb?.close();
      } catch {
        // ignore
      }
      console.error('Caveau cifrato non valido:', err);
      throw new VaultFormatError('Caveau cifrato non valido.');
    }
    dbInstance?.close();
    dbInstance = nextDb;
    vaultKeyMaterial = material;
    rememberSnapshot(parsed);
    return parsed;
  });
}

export function persistState(state: PersistedState): Promise<void> {
  return runStorageExclusive(async () => {
    // ADR-047: non ricreare mai un DB vuoto implicitamente. Se il database non è
    // inizializzato/sbloccato, il salvataggio deve fallire senza toccare il caveau.
    if (!dbInstance) throw new Error('Database non inizializzato.');
    const changes = diffTables(state, persistedSnapshot);
    const hasChanges = Object.values(changes).some(Boolean);
    if (!hasChanges) return;
    // ADR-047: riscrive solo le tabelle realmente modificate (importante con ~13k movimenti).
    writeAllToDb(dbInstance, state, changes);
    const bytes = dbInstance.export();
    await saveBytesProtected(bytes);
    rememberSnapshot(state);
  });
}

/**
 * ADR-043: byte pronti per l'esportazione. Con password attiva viene prodotta
 * una busta cifrata nuova (IV fresco), mai il SQLite in chiaro.
 */
export function exportDatabaseBytes(): Promise<Uint8Array> {
  return runStorageExclusive(async () => {
    if (!dbInstance) throw new Error('Database non inizializzato.');
    const bytes = dbInstance.export();
    if (vaultKeyMaterial) return encryptVaultWithKey(bytes, vaultKeyMaterial);
    return bytes;
  });
}

export function importSentinelBackupBytes(
  bytes: Uint8Array,
  fallbackSeed: PersistedState,
  backupPassword?: string
): Promise<PersistedState> {
  return runStorageExclusive(async () => {
    let sqliteBytes = bytes;
    let backupMaterial: VaultKeyMaterial | null = null;

    if (isEncryptedVault(bytes)) {
      if (!backupPassword) {
        throw new VaultPasswordRequiredError('Backup protetto da password.');
      }
      const decrypted = await decryptVaultEnvelope(bytes, backupPassword);
      sqliteBytes = decrypted.plain;
      backupMaterial = decrypted.material;
    }

    let nextDb: Database | null = null;
    let parsed: PersistedState;
    try {
      const SQL = await getSqlJs();
      nextDb = new SQL.Database(sqliteBytes);
      nextDb.run(SCHEMA_SQL);
      ensureMigrations(nextDb);
      parsed = readAllFromDb(nextDb, fallbackSeed);
    } catch (err) {
      try {
        nextDb?.close();
      } catch {
        // ignore
      }
      console.error('Backup non valido:', err);
      throw new VaultFormatError('File di backup non valido.');
    }

    const previousDb = dbInstance;
    const previousMaterial = vaultKeyMaterial;
    // Se il caveau corrente è cifrato manteniamo la password corrente;
    // se era in chiaro e il backup era cifrato, il caveau adotta la password del backup.
    const nextMaterial = previousMaterial ?? backupMaterial;
    try {
      dbInstance = nextDb;
      vaultKeyMaterial = nextMaterial;
      await saveBytesProtected(nextDb.export());
    } catch (err) {
      dbInstance = previousDb;
      vaultKeyMaterial = previousMaterial;
      try {
        nextDb.close();
      } catch {
        // ignore
      }
      throw err;
    }
    previousDb?.close();
    rememberSnapshot(parsed);
    return parsed;
  });
}

/** ADR-043: attiva la password cifrando subito il caveau su IndexedDB. */
export function enableVaultEncryption(password: string): Promise<void> {
  return runStorageExclusive(async () => {
    if (!dbInstance) throw new Error('Database non inizializzato.');
    if (!password) throw new Error('Password vuota.');
    const material = await createVaultKeyMaterial(password, DEFAULT_PBKDF2_ITERATIONS);
    const envelope = await encryptVaultWithKey(dbInstance.export(), material);
    await saveVaultBytes(envelope);
    vaultKeyMaterial = material;
  });
}

/** ADR-043: verifica la password attuale, deriva una nuova chiave e ricifra il caveau. */
export function changeVaultPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  return runStorageExclusive(async () => {
    if (!dbInstance) throw new Error('Database non inizializzato.');
    if (!newPassword) throw new Error('Password vuota.');
    const stored = await loadVaultBytes();
    if (!stored || !isEncryptedVault(stored)) {
      throw new VaultFormatError('Il caveau non è protetto da password.');
    }
    try {
      await decryptVaultEnvelope(stored, currentPassword);
    } catch (err) {
      if (err instanceof VaultPasswordError) {
        throw new VaultPasswordError('Password attuale non corretta.');
      }
      throw err;
    }
    const material = await createVaultKeyMaterial(newPassword, DEFAULT_PBKDF2_ITERATIONS);
    const envelope = await encryptVaultWithKey(dbInstance.export(), material);
    await saveVaultBytes(envelope);
    vaultKeyMaterial = material;
  });
}

/** ADR-043: verifica la password attuale e risalva il caveau in chiaro su IndexedDB. */
export function disableVaultEncryption(currentPassword: string): Promise<void> {
  return runStorageExclusive(async () => {
    if (!dbInstance) throw new Error('Database non inizializzato.');
    const stored = await loadVaultBytes();
    if (!stored || !isEncryptedVault(stored)) {
      throw new VaultFormatError('Il caveau non è protetto da password.');
    }
    try {
      await decryptVaultEnvelope(stored, currentPassword);
    } catch (err) {
      if (err instanceof VaultPasswordError) {
        throw new VaultPasswordError('Password attuale non corretta.');
      }
      throw err;
    }
    const plain = dbInstance.export();
    await saveVaultBytes(plain);
    vaultKeyMaterial = null;
  });
}

/**
 * ADR-047: azzera il caveau locale (usato da recovery caveau corrotto / password dimenticata)
 * e lo sostituisce con il seed indicato, salvato in chiaro. Non tocca backup esterni.
 */
export function resetLocalVault(seed: PersistedState): Promise<PersistedState> {
  return runStorageExclusive(async () => {
    const SQL = await getSqlJs();
    const freshDb = new SQL.Database();
    freshDb.run(SCHEMA_SQL);
    ensureMigrations(freshDb);
    writeAllToDb(freshDb, seed, null);
    // saveVaultBytes sovrascrive atomicamente il record IndexedDB: nessun passo intermedio vuoto.
    await saveVaultBytes(freshDb.export());
    dbInstance?.close();
    dbInstance = freshDb;
    vaultKeyMaterial = null;
    rememberSnapshot(seed);
    return seed;
  });
}

/**
 * ADR-047: restituisce i byte grezzi del caveau locale (utile per salvare una copia
 * diagnostica prima di un reset esplicito quando il caveau è corrotto).
 */
export function exportRawVaultBytes(): Promise<Uint8Array | null> {
  return runStorageExclusive(() => loadVaultBytes());
}

/** ADR-043: dimentica la chiave di sessione e chiude il database in memoria. */
export function lockVault(): Promise<void> {
  // Serializzato con la coda di storage: nessuna scrittura può sovrapporsi al lock.
  return runStorageExclusive(async () => {
    vaultKeyMaterial = null;
    persistedSnapshot = null;
    try {
      dbInstance?.close();
    } catch {
      // ignore
    }
    dbInstance = null;
  });
}

function writeAllToDb(
  db: Database,
  state: PersistedState,
  previous: PersistedSnapshot | null | ChangedTables
): void {
  const changes: ChangedTables =
    previous === null
      ? diffTables(state, null)
      : 'prefsJson' in previous
      ? diffTables(state, previous)
      : previous;
  if (!Object.values(changes).some(Boolean)) return;

  db.run('BEGIN TRANSACTION;');
  try {
    if (changes.accounts) {
      db.run('DELETE FROM accounts;');
      const insAcc = db.prepare(`
        INSERT INTO accounts (
          id, name, type, initial_balance_cents, initial_balance_date, institution, notes,
          is_pinned, is_default, is_hidden_from_totals, is_broker, is_archived,
          credit_limit_cents, statement_close_day, debit_day, linked_checking_account_id,
          parent_account_id, show_bank_logo, icon, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `);
      state.accounts.forEach((a, idx) => {
        insAcc.run([
          a.id,
          a.name,
          a.type,
          a.initialBalanceCents,
          a.initialBalanceDate,
          a.institution ?? null,
          a.notes ?? null,
          a.isPinned ? 1 : 0,
          a.isDefault ? 1 : 0,
          a.isHiddenFromTotals ? 1 : 0,
          a.isBroker ? 1 : 0,
          a.isArchived ? 1 : 0,
          a.creditLimitCents ?? null,
          a.statementCloseDay ?? null,
          a.debitDay ?? null,
          a.linkedCheckingAccountId ?? null,
          a.parentAccountId ?? null,
          a.showBankLogo === false ? 0 : 1,
          a.icon ?? null,
          idx,
        ]);
      });
      insAcc.free();
    }

    if (changes.categories) {
      db.run('DELETE FROM categories;');
      const insCat = db.prepare(`
        INSERT INTO categories (id, name, kind, parent_id, icon, sort_order)
        VALUES (?, ?, ?, ?, ?, ?);
      `);
      state.categories.forEach((c, idx) => {
        insCat.run([c.id, c.name, c.kind, c.parentId ?? null, c.icon || 'tag', idx]);
      });
      insCat.free();
    }

    if (changes.payees) {
      db.run('DELETE FROM payees;');
      const insPay = db.prepare(`
        INSERT INTO payees (id, name, default_category_id, usage_count)
        VALUES (?, ?, ?, ?);
      `);
      state.payees.forEach((p) => {
        insPay.run([p.id, p.name, p.defaultCategoryId ?? null, p.usageCount ?? 0]);
      });
      insPay.free();
    }

    if (changes.transactions) {
      db.run('DELETE FROM transactions;');
      const insTx = db.prepare(`
        INSERT INTO transactions (
          id, date, amount_cents, kind, account_id, to_account_id,
          category_id, category, payee, is_reimbursement, note, recurring_rule_id, created_at,
          is_investment_move, investment_ref_id, is_debt_credit_move, debt_credit_ref_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `);
      state.transactions.forEach((t) => {
        insTx.run([
          t.id,
          t.date,
          t.amountCents,
          t.kind,
          t.accountId,
          t.toAccountId ?? null,
          t.categoryId ?? null,
          t.category,
          t.payee ?? null,
          t.isReimbursement ? 1 : 0,
          t.note ?? '',
          t.recurringRuleId ?? null,
          t.createdAt ?? null,
          t.isInvestmentMove ? 1 : 0,
          t.investmentRefId ?? null,
          t.isDebtCreditMove ? 1 : 0,
          t.debtCreditRefId ?? null,
        ]);
      });
      insTx.free();
    }

    if (changes.debtsCredits) {
      db.run('DELETE FROM debts_credits;');
      const insDc = db.prepare(`
        INSERT INTO debts_credits (
          id, person_name, direction, principal_cents, settled_cents, date, due_date, note,
          account_id, initial_tx_id, repayments_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `);
      state.debtsCredits.forEach((d) => {
        insDc.run([
          d.id,
          d.personName,
          d.direction,
          d.principalCents,
          d.settledCents,
          d.date,
          d.dueDate ?? null,
          d.note ?? '',
          d.accountId ?? null,
          d.initialTxId ?? null,
          d.repayments ? JSON.stringify(d.repayments) : null,
        ]);
      });
      insDc.free();
    }

    if (changes.recurringRules) {
      db.run('DELETE FROM recurring_rules;');
      const insRec = db.prepare(`
        INSERT INTO recurring_rules (
          id, title, kind, amount_cents, account_id, to_account_id,
          category_id, category, payee, frequency, day_of_month,
          next_run_date, last_generated_date, is_active,
          repeat_interval, period, total_occurrences, occurrences_done, auto_confirm, is_subscription
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `);
      state.recurringRules.forEach((rawRule) => {
        const r = normalizeRecurringRule(rawRule);
        insRec.run([
          r.id,
          r.title,
          r.kind,
          r.amountCents,
          r.accountId,
          r.toAccountId ?? null,
          r.categoryId ?? null,
          r.category,
          r.payee ?? null,
          legacyFrequencyFromSchedule(r.interval, r.period),
          r.dayOfMonth,
          r.nextRunDate,
          r.lastGeneratedDate ?? null,
          r.isActive ? 1 : 0,
          r.interval,
          r.period,
          r.totalOccurrences,
          r.occurrencesDone,
          r.autoConfirm ? 1 : 0,
          r.isSubscription ? 1 : 0,
        ]);
      });
      insRec.free();
    }

    if (changes.brokers) {
      db.run('DELETE FROM brokers;');
      const insBr = db.prepare(
        'INSERT INTO brokers (id, name, note, show_broker_logo, show_asset_logos, show_asset_names, linked_account_id) VALUES (?, ?, ?, ?, ?, ?, ?);'
      );
      state.brokers.forEach((b) => {
        insBr.run([
          b.id,
          b.name,
          b.note ?? null,
          b.showBrokerLogo === false ? 0 : 1,
          b.showAssetLogos === false ? 0 : 1,
          b.showAssetNames === false ? 0 : 1,
          b.linkedAccountId ?? null,
        ]);
      });
      insBr.free();
    }

    if (changes.assets) {
      db.run('DELETE FROM assets;');
      const insAs = db.prepare(`
        INSERT INTO assets (
          id, broker_id, asset_class, ticker, name, isin,
          quantity, avg_unit_price_cents, lots_json,
          nominal_value_cents, purchase_cost_cents, maturity_date,
          current_value_cents, last_valued_at,
          price_source, last_price_sync_at, last_price_error, quote_currency,
          purchase_price_pct, bond_fees_cents, bond_taxes_cents, purchase_date,
          sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `);
      state.assets.forEach((a, idx) => {
        insAs.run([
          a.id,
          a.brokerId,
          a.assetClass,
          a.ticker,
          a.name,
          a.isin ?? null,
          a.quantity ?? null,
          a.avgUnitPriceCents ?? null,
          a.lots ? JSON.stringify(a.lots) : null,
          a.nominalValueCents ?? null,
          a.purchaseCostCents ?? null,
          a.maturityDate ?? null,
          a.currentValueCents,
          a.lastValuedAt,
          a.priceSource ?? 'manual',
          a.lastPriceSyncAt ?? null,
          a.lastPriceError ?? null,
          a.quoteCurrency ?? 'EUR',
          a.purchasePricePct ?? null,
          a.bondFeesCents ?? null,
          a.bondTaxesCents ?? null,
          a.purchaseDate ?? null,
          a.sortOrder ?? idx,
        ]);
      });
      insAs.free();
    }

    if (changes.valuations) {
      // ADR-038: storico valutazioni per la linea ambra del grafico.
      db.run('DELETE FROM asset_valuations;');
      const insVal = db.prepare(
        'INSERT INTO asset_valuations (id, asset_id, valued_at, value_cents, source) VALUES (?, ?, ?, ?, ?);'
      );
      (state.valuations ?? []).forEach((v) => {
        insVal.run([v.id, v.assetId, v.valuedAt, v.valueCents, v.source]);
      });
      insVal.free();
    }

    if (changes.trash) {
      db.run('DELETE FROM trash_entries;');
      const insTrash = db.prepare(
        'INSERT INTO trash_entries (id, kind, deleted_at, payload_json) VALUES (?, ?, ?, ?);'
      );
      (state.trash ?? []).forEach((entry) => {
        insTrash.run([entry.id, entry.kind, entry.deletedAt, JSON.stringify(entry)]);
      });
      insTrash.free();
    }

    if (changes.prefs) {
      db.run('DELETE FROM app_settings;');
      const insSet = db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?);');
      insSet.run(['prefs', JSON.stringify(state.prefs)]);
      insSet.free();
    }

    db.run('COMMIT;');
  } catch (err) {
    db.run('ROLLBACK;');
    throw err;
  }
}

function queryRows(db: Database, sql: string): Record<string, unknown>[] {
  const res = db.exec(sql);
  if (!res.length) return [];
  const { columns, values } = res[0];
  return values.map((row) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return obj;
  });
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (raw == null) return fallback;
  try {
    return JSON.parse(String(raw)) as T;
  } catch (err) {
    console.warn('JSON non valido nel vault, uso fallback:', err);
    return fallback;
  }
}

function readAllFromDb(db: Database, fallback: PersistedState): PersistedState {
  const accounts: Account[] = queryRows(db, 'SELECT * FROM accounts ORDER BY sort_order ASC').map((r) => ({
    id: String(r.id),
    name: String(r.name),
    type: r.type as Account['type'],
    initialBalanceCents: Number(r.initial_balance_cents ?? 0),
    initialBalanceDate: String(r.initial_balance_date),
    institution: r.institution ? String(r.institution) : undefined,
    notes: r.notes ? String(r.notes) : undefined,
    isPinned: Number(r.is_pinned) === 1,
    isDefault: Number(r.is_default) === 1,
    isHiddenFromTotals: Number(r.is_hidden_from_totals) === 1,
    isBroker: Number(r.is_broker) === 1,
    isArchived: Number(r.is_archived) === 1,
    creditLimitCents: r.credit_limit_cents != null ? Number(r.credit_limit_cents) : undefined,
    statementCloseDay: r.statement_close_day != null ? Number(r.statement_close_day) : undefined,
    debitDay: r.debit_day != null ? Number(r.debit_day) : undefined,
    linkedCheckingAccountId: r.linked_checking_account_id ? String(r.linked_checking_account_id) : undefined,
    parentAccountId: r.parent_account_id ? String(r.parent_account_id) : undefined,
    showBankLogo: Number(r.show_bank_logo ?? 1) === 1,
    icon: r.icon ? String(r.icon) : undefined,
  }));

  const categories: Category[] = queryRows(db, 'SELECT * FROM categories ORDER BY sort_order ASC').map((r) => ({
    id: String(r.id),
    name: String(r.name),
    kind: r.kind as Category['kind'],
    parentId: r.parent_id ? String(r.parent_id) : null,
    icon: String(r.icon || 'tag'),
  }));

  const payees: Payee[] = queryRows(db, 'SELECT * FROM payees ORDER BY usage_count DESC').map((r) => ({
    id: String(r.id),
    name: String(r.name),
    defaultCategoryId: r.default_category_id ? String(r.default_category_id) : undefined,
    usageCount: Number(r.usage_count ?? 0),
  }));

  const transactions: Transaction[] = queryRows(db, 'SELECT * FROM transactions ORDER BY date DESC').map((r) => ({
    id: String(r.id),
    date: String(r.date),
    amountCents: Number(r.amount_cents),
    kind: r.kind as Transaction['kind'],
    accountId: String(r.account_id),
    toAccountId: r.to_account_id ? String(r.to_account_id) : undefined,
    categoryId: r.category_id ? String(r.category_id) : undefined,
    category: String(r.category),
    payee: r.payee ? String(r.payee) : undefined,
    isReimbursement: Number(r.is_reimbursement) === 1 ? true : undefined,
    note: String(r.note ?? ''),
    recurringRuleId: r.recurring_rule_id ? String(r.recurring_rule_id) : undefined,
    createdAt: r.created_at != null ? Number(r.created_at) : undefined,
    isInvestmentMove: Number(r.is_investment_move ?? 0) === 1 ? true : undefined,
    investmentRefId: r.investment_ref_id ? String(r.investment_ref_id) : undefined,
    isDebtCreditMove: Number(r.is_debt_credit_move ?? 0) === 1 ? true : undefined,
    debtCreditRefId: r.debt_credit_ref_id ? String(r.debt_credit_ref_id) : undefined,
  }));

  const debtsCredits: DebtCredit[] = queryRows(db, 'SELECT * FROM debts_credits ORDER BY date DESC').map((r) => {
    let repayments: DebtCredit['repayments'] = undefined;
    if (r.repayments_json) {
      try {
        const parsed = JSON.parse(String(r.repayments_json));
        if (Array.isArray(parsed)) repayments = parsed;
      } catch {
        repayments = undefined;
      }
    }
    return {
      id: String(r.id),
      personName: String(r.person_name),
      direction: r.direction as DebtCredit['direction'],
      principalCents: Number(r.principal_cents),
      settledCents: Number(r.settled_cents ?? 0),
      date: String(r.date),
      dueDate: r.due_date ? String(r.due_date) : undefined,
      note: String(r.note ?? ''),
      accountId: r.account_id ? String(r.account_id) : undefined,
      initialTxId: r.initial_tx_id ? String(r.initial_tx_id) : undefined,
      repayments,
    };
  });

  const recurringRules: RecurringRule[] = queryRows(db, 'SELECT * FROM recurring_rules').map((r) => {
    const hasPeriod = Boolean(r.period);
    return normalizeRecurringRule({
      id: String(r.id),
      title: String(r.title),
      kind: r.kind as RecurringRule['kind'],
      amountCents: Number(r.amount_cents),
      accountId: String(r.account_id),
      toAccountId: r.to_account_id ? String(r.to_account_id) : undefined,
      categoryId: r.category_id ? String(r.category_id) : undefined,
      category: String(r.category),
      payee: r.payee ? String(r.payee) : undefined,
      frequency: r.frequency ? String(r.frequency) : undefined,
      interval: hasPeriod && r.repeat_interval != null ? Number(r.repeat_interval) : undefined,
      period: hasPeriod ? (String(r.period) as RecurringRule['period']) : undefined,
      totalOccurrences: Number(r.total_occurrences ?? 0),
      occurrencesDone: Number(r.occurrences_done ?? 0),
      autoConfirm: r.auto_confirm == null ? true : Number(r.auto_confirm) === 1,
      isSubscription: Number(r.is_subscription ?? 0) === 1,
      dayOfMonth: Number(r.day_of_month),
      nextRunDate: String(r.next_run_date),
      lastGeneratedDate: r.last_generated_date ? String(r.last_generated_date) : undefined,
      isActive: Number(r.is_active) === 1,
    });
  });

  const brokers: Broker[] = queryRows(db, 'SELECT * FROM brokers').map((r) => ({
    id: String(r.id),
    name: String(r.name),
    note: r.note ? String(r.note) : undefined,
    showBrokerLogo: r.show_broker_logo == null ? true : Number(r.show_broker_logo) === 1,
    showAssetLogos: r.show_asset_logos == null ? true : Number(r.show_asset_logos) === 1,
    showAssetNames: r.show_asset_names == null ? true : Number(r.show_asset_names) === 1,
    linkedAccountId: r.linked_account_id ? String(r.linked_account_id) : undefined,
  }));

  const assets: InvestmentAsset[] = queryRows(
    db,
    'SELECT * FROM assets ORDER BY sort_order ASC, rowid ASC'
  ).map((r) => ({
    id: String(r.id),
    brokerId: String(r.broker_id),
    assetClass: r.asset_class as InvestmentAsset['assetClass'],
    ticker: String(r.ticker),
    name: String(r.name),
    isin: r.isin ? String(r.isin) : '',
    quantity: r.quantity != null ? Number(r.quantity) : undefined,
    avgUnitPriceCents: r.avg_unit_price_cents != null ? Number(r.avg_unit_price_cents) : undefined,
    lots: parseJsonSafe<InvestmentAsset['lots']>(r.lots_json, undefined),
    nominalValueCents: r.nominal_value_cents != null ? Number(r.nominal_value_cents) : undefined,
    purchaseCostCents: r.purchase_cost_cents != null ? Number(r.purchase_cost_cents) : undefined,
    purchasePricePct: r.purchase_price_pct != null ? Number(r.purchase_price_pct) : undefined,
    bondFeesCents: r.bond_fees_cents != null ? Number(r.bond_fees_cents) : undefined,
    bondTaxesCents: r.bond_taxes_cents != null ? Number(r.bond_taxes_cents) : undefined,
    purchaseDate: r.purchase_date ? String(r.purchase_date) : undefined,
    maturityDate: r.maturity_date ? String(r.maturity_date) : undefined,
    currentValueCents: Number(r.current_value_cents),
    lastValuedAt: String(r.last_valued_at),
    priceSource: r.price_source === 'auto' ? 'auto' : 'manual',
    lastPriceSyncAt: r.last_price_sync_at ? String(r.last_price_sync_at) : undefined,
    lastPriceError: r.last_price_error ? String(r.last_price_error) : undefined,
    quoteCurrency:
      r.quote_currency === 'GBP' || r.quote_currency === 'USD' || r.quote_currency === 'CHF'
        ? r.quote_currency
        : 'EUR',
    sortOrder: r.sort_order != null ? Number(r.sort_order) : undefined,
  }));

  const valuations: AssetValuation[] = queryRows(
    db,
    'SELECT * FROM asset_valuations ORDER BY valued_at ASC, id ASC'
  ).map((r) => ({
    id: String(r.id),
    assetId: String(r.asset_id),
    valuedAt: String(r.valued_at),
    valueCents: Number(r.value_cents),
    source: r.source as AssetValuation['source'],
  }));

  const trash: TrashEntry[] = queryRows(db, 'SELECT * FROM trash_entries ORDER BY deleted_at DESC').flatMap((r): TrashEntry[] => {
    try {
      const parsed = JSON.parse(String(r.payload_json)) as TrashEntry;
      if (!parsed || !parsed.id || !parsed.kind) return [];
      if (parsed.kind === 'recurring') {
        return [{ ...parsed, recurringRule: normalizeRecurringRule(parsed.recurringRule) }];
      }
      if (parsed.kind === 'account') {
        return [
          {
            ...parsed,
            recurringRules: (parsed.recurringRules ?? []).map((rule) => normalizeRecurringRule(rule)),
          },
        ];
      }
      return [parsed];
    } catch {
      return [];
    }
  });

  const prefRow = queryRows(db, "SELECT value FROM app_settings WHERE key = 'prefs' LIMIT 1")[0];
  const storedPrefs = prefRow?.value
    ? parseJsonSafe<Partial<PersistedState['prefs']> | null>(prefRow.value, null)
    : null;
  const prefs = storedPrefs ? { ...fallback.prefs, ...storedPrefs } : fallback.prefs;

  return {
    accounts,
    categories,
    payees,
    transactions,
    debtsCredits,
    recurringRules,
    brokers,
    assets,
    valuations,
    trash,
    prefs,
  };
}
