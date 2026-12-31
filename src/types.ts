export type ThemeMode = 'dark' | 'light';
export type PaletteId = 'yellow' | 'berry' | 'indigo' | 'terracotta' | 'sand' | 'turquoise';
export type TableDensity = 'comfortable' | 'compact';
export type PeriodGrouping = 'none' | 'month' | 'day';
export type DateFormatId =
  | 'dd-mm-yyyy'
  | 'dd/mm/yyyy'
  | 'dd.mm.yyyy'
  | 'yyyy-mm-dd'
  | 'mm/dd/yyyy'
  | 'd-mmm-yyyy'
  | 'd-mmmm-yyyy';
export type AppView =
  | 'dashboard'
  | 'calendar'
  | 'movements'
  | 'budget'
  | 'planned'
  | 'investments'
  | 'accounts'
  | 'cards'
  | 'debts_credits'
  | 'settings';
export type Timeframe = '1M' | '3M' | '6M' | 'YTD' | '1A' | 'ALL';

export type HomeSectionId = 'netWorth' | 'chart' | 'heatmap' | 'monthCashflow' | 'monthCompare' | 'accounts' | 'recentTx';

export type AccountType = 'checking' | 'card' | 'cash' | 'savings_deposit';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initialBalanceCents: number;
  initialBalanceDate: string;
  institution?: string;
  notes?: string;
  isPinned?: boolean;
  isDefault?: boolean;
  isHiddenFromTotals?: boolean; // ADR-022: "nascosto" — escluso da Patrimonio e Bilanci
  isBroker?: boolean; // Classificazione conto come Broker (es. Directa)
  isArchived?: boolean;
  /** ADR-068: mostra il logo dell'istituto (per-conto; default OFF sui nuovi conti). */
  showBankLogo?: boolean;
  /** ADR-068: icona personalizzata del conto (chiave CategoryIcon). */
  icon?: string;
  /** ADR-034: conto Revolut principale a cui appartiene questo Pocket (un solo livello). */
  parentAccountId?: string;
  // Credit card specific fields
  creditLimitCents?: number;
  statementCloseDay?: number;
  debitDay?: number;
  linkedCheckingAccountId?: string;
}

export type TransactionKind = 'income' | 'expense' | 'transfer';

export interface Category {
  id: string;
  name: string;
  kind: 'income' | 'expense';
  parentId: string | null;
  icon: string; // Lucide icon key
}

export interface Payee {
  id: string;
  name: string;
  defaultCategoryId?: string;
  usageCount: number;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  amountCents: number; // Always positive integer cents
  kind: TransactionKind;
  accountId: string;
  toAccountId?: string; // Only for transfer
  categoryId?: string; // Hierarchical category or subcategory id
  category: string; // Display fallback
  payee?: string; // Beneficiario (o "Da" per entrata/rimborso)
  isReimbursement?: boolean; // Se entrata: compensa la categoria di spesa selezionata
  note: string;
  recurringRuleId?: string;
  /** Timestamp di creazione in ms epoch (usato per ordinare le spese dello stesso giorno). */
  createdAt?: number;
  /** ADR-073: movimento generato da acquisto ETF/BOT collegato al conto liquidità del broker. */
  isInvestmentMove?: boolean;
  investmentRefId?: string;
  /** Movimento collegato a un Credito/Debito o rimborso: aggiorna il saldo conto ma è escluso dal Bilancio mensile. */
  isDebtCreditMove?: boolean;
  debtCreditRefId?: string;
}

export type DebtCreditDirection = 'credit' | 'debit';

export interface DebtCreditRepayment {
  id: string;
  amountCents: number;
  date: string; // YYYY-MM-DD
  accountId?: string;
  note?: string;
  txId?: string;
}

export interface DebtCredit {
  id: string;
  personName: string;
  direction: DebtCreditDirection;
  principalCents: number;
  settledCents: number;
  date: string;
  dueDate?: string;
  note: string;
  /** Conto opzionale collegato alla creazione (es. prestito concesso/ricevuto). */
  accountId?: string;
  /** Id del movimento iniziale collegato su `transactions`. */
  initialTxId?: string;
  /** Storico dei singoli rimborsi registrati. */
  repayments?: DebtCreditRepayment[];
}

export type RecurringPeriod = 'day' | 'week' | 'month' | 'year';
export type LegacyRecurringFrequency = 'weekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'yearly';

export interface RecurringRule {
  id: string;
  title: string;
  kind: TransactionKind;
  amountCents: number;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  category: string;
  payee?: string;
  /** ADR-035: "Ripeti ogni interval period" (es. ogni 2 mesi). */
  interval: number;
  period: RecurringPeriod;
  /** ADR-035: numero totale di occorrenze (0 = illimitato). */
  totalOccurrences: number;
  /** ADR-035: occorrenze già consumate (generate, confermate o saltate). */
  occurrencesDone: number;
  /** ADR-035: false = conferma manuale alla scadenza (niente inserimento automatico). */
  autoConfirm: boolean;
  /** ADR-035: "È un abbonamento?" (solo spese) → tab Abbonamenti. */
  isSubscription?: boolean;
  dayOfMonth: number;
  nextRunDate: string;
  lastGeneratedDate?: string; // Idempotency guard (ADR-011) / ultima occorrenza consumata
  isActive: boolean;
}

export interface Broker {
  id: string;
  name: string;
  note?: string;
  /** ADR-072: preferenze di visualizzazione per singolo broker (default true). */
  showBrokerLogo?: boolean;
  showAssetLogos?: boolean;
  showAssetNames?: boolean;
  /** ADR-073: conto di liquidità collegato al broker (scala automaticamente gli acquisti). */
  linkedAccountId?: string;
}

/** ADR-033: voci nel Cestino (soft-delete con ripristino entro 30 giorni). */
export type TrashEntryKind =
  | 'account'
  | 'transaction'
  | 'recurring'
  | 'debt_credit'
  | 'payee'
  | 'broker'
  | 'asset';

interface TrashEntryBase {
  id: string;
  kind: TrashEntryKind;
  deletedAt: string; // ISO datetime
}

export interface AccountTrashEntry extends TrashEntryBase {
  kind: 'account';
  account: Account;
  /** ADR-034: Pocket Revolut inclusi nel bundle atomico del conto genitore. */
  accounts?: Account[];
  /** Movimenti del conto (inclusi i trasferimenti da/verso altri conti). */
  transactions: Transaction[];
  /** Pianificate collegate al conto. */
  recurringRules: RecurringRule[];
}

export interface TransactionTrashEntry extends TrashEntryBase {
  kind: 'transaction';
  transaction: Transaction;
}

export interface RecurringTrashEntry extends TrashEntryBase {
  kind: 'recurring';
  recurringRule: RecurringRule;
}

export interface DebtCreditTrashEntry extends TrashEntryBase {
  kind: 'debt_credit';
  debtCredit: DebtCredit;
  /** Movimenti collegati (iniziale e rimborsi) rimossi insieme alla voce. */
  transactions?: Transaction[];
}

export interface PayeeTrashEntry extends TrashEntryBase {
  kind: 'payee';
  payee: Payee;
}

/** ADR-037: broker cestinato (solo se senza strumenti attivi). */
export interface BrokerTrashEntry extends TrashEntryBase {
  kind: 'broker';
  broker: Broker;
}

/** ADR-037: strumento cestinato; il ripristino richiede il broker ancora attivo. */
export interface AssetTrashEntry extends TrashEntryBase {
  kind: 'asset';
  asset: InvestmentAsset;
}

export type TrashEntry =
  | AccountTrashEntry
  | TransactionTrashEntry
  | RecurringTrashEntry
  | DebtCreditTrashEntry
  | PayeeTrashEntry
  | BrokerTrashEntry
  | AssetTrashEntry;

export interface EtfLot {
  id: string;
  date: string;
  quantity: number;
  unitPriceCents: number;
  feesCents: number;
  note?: string;
}

export type AssetClass = 'etf' | 'bond_bot';

/** ADR-039: provenienza del valore corrente (prezzo automatico o fallback manuale). */
export type AssetPriceSource = 'auto' | 'manual';

/** Valuta di quotazione restituita dall'API prezzi (default EUR). */
export type QuoteCurrency = 'EUR' | 'GBP' | 'USD' | 'CHF';

export interface InvestmentAsset {
  id: string;
  brokerId: string;
  assetClass: AssetClass;
  ticker: string;
  name: string;
  /** ADR-037: obbligatorio per tutti gli strumenti (ETF e BOT), chiave di lookup prezzi. */
  isin: string;
  /** Valuta in cui l'API restituisce il prezzo unitario (se != EUR viene convertita via BCE/Frankfurter). */
  quoteCurrency?: QuoteCurrency;
  quantity?: number;
  avgUnitPriceCents?: number;
  lots?: EtfLot[];
  nominalValueCents?: number;
  purchaseCostCents?: number;
  /** ADR-072: prezzo di acquisto BOT/obbligazione in base 100 (es. 97.158). */
  purchasePricePct?: number;
  /** ADR-072: commissioni e imposte dell'acquisto obbligazionario. */
  bondFeesCents?: number;
  bondTaxesCents?: number;
  /** ADR-073: data di acquisto BOT/obbligazione (YYYY-MM-DD). */
  purchaseDate?: string;
  maturityDate?: string;
  currentValueCents: number;
  /** Data (YYYY-MM-DD) a cui si riferisce l'ultimo valore noto (EOD per ETF Auto). */
  lastValuedAt: string;
  /** ADR-039: default 'manual' per compatibilità con dati esistenti. */
  priceSource?: AssetPriceSource;
  /** ADR-039: ultimo tentativo di sync riuscito per questo strumento (ISO datetime). */
  lastPriceSyncAt?: string;
  /** ADR-039: ultimo errore di sync per questo strumento (la UI mostra il fallback). */
  lastPriceError?: string;
  /** Ordine manuale di visualizzazione dentro il broker. */
  sortOrder?: number;
}

/** ADR-038: snapshot storico del valore di uno strumento per la linea Investimenti. */
export interface AssetValuation {
  id: string;
  assetId: string;
  /** Giorno della valutazione (YYYY-MM-DD). */
  valuedAt: string;
  valueCents: number;
  source: AssetPriceSource | 'initial';
}

export interface WealthPoint {
  date: string;
  netWorthCents: number;
  liquidityCents: number;
  creditsNetCents: number;
  investmentsCents: number;
  investmentsUpdated?: boolean;
}
