import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  LayoutDashboard,
  Lock,
  UserRound,
  Menu,
  Moon,
  PieChart as PieChartIcon,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  TrendingUp,
  Undo2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { getInstalledAppVersion } from './utils/appUpdater';
import {
  DEFAULT_HOME_SECTIONS,
  DEMO_PRICE_SYNC_AT,
  DEMO_TODAY,
  initialAccounts,
  initialAssets,
  initialBrokers,
  initialCategories,
  initialDebtsCredits,
  initialPayees,
  initialRecurringRules,
  initialTransactions,
  initialValuations,
  initialWealthHistory,
} from './data/demoData';
import type {
  Account,
  AppView,
  AssetValuation,
  Broker,
  Category,
  DateFormatId,
  DebtCredit,
  DebtCreditDirection,
  HomeSectionId,
  InvestmentAsset,
  Payee,
  PeriodGrouping,
  PaletteId,
  RecurringRule,
  ThemeMode,
  Timeframe,
  Transaction,
  TransactionKind,
  TrashEntry,
  WealthPoint,
} from './types';
import {
  DEFAULT_DATE_FORMAT,
  formatEur,
  formatMonthLabel,
  formatPct,
  getCostBasisCents,
  getLocalIsoDate,
  normalizeDateFormat,
  parseItalianAmountToCents,
  setActiveDateFormat,
} from './utils/format';
import { newId } from './utils/ids';
import { useTodayIso } from './hooks/useTodayIso';
import { useModalA11y } from './hooks/useModalA11y';
import { AccountIcon } from './components/AccountIcon';
import {
  advanceAfterManualOccurrence,
  isRecurringRuleCompleted,
  makeOccurrenceTransaction,
  normalizeRecurringRule,
  runDueRecurringRules,
} from './utils/recurring';
import { collectAccountBundleWithPockets, makeTrashEntryId, purgeExpiredTrash } from './utils/trash';
import { getPocketDescendantIds, moveAccountBlock, movePocketAccount } from './utils/accounts';
import { resolvePaletteId } from './utils/theme';
import { propagateCategoryUpdate, validateCategoryUpdate } from './utils/categories';
import {
  clearStoredTxKindFilters,
  isTxKindFilterAll,
  matchesTxKindFilters,
  readStoredTxKindFilters,
  toggleTxKindFilter,
  writeStoredTxKindFilters,
} from './utils/txKindFilters';
import { normalizeHomeSections } from './utils/homeSections';
import { getFabDelayIndex } from './utils/fabOrder';
import { matchesPayeeFilter } from './utils/payeeFilter';
import { SUCCESS_FEEDBACK_MS, withMinimumBusyDuration } from './utils/feedback';
import { computeAccountBalances } from './utils/balances';
import { getAutoLockTimeoutMs, isAutoLockElapsed, normalizeAutoLockMinutes } from './utils/autoLock';
import {
  getLocalDayKey,
  isAutoBackupDue,
  loadAutoBackupMeta,
  loadAutoBackupSettings,
  normalizeAutoBackupSettings,
  saveAutoBackupMeta,
  saveAutoBackupSettings,
  selectAutoBackupsToPrune,
  type AutoBackupMeta,
  type AutoBackupSettings,
} from './utils/autoBackup';
import {
  buildBackupFilename,
  resolveManualExportFilename,
} from './utils/backupNaming';
import {
  XLSX_MIME_TYPE,
  buildReconciliationFilename,
  buildReconciliationXlsxBytes,
} from './utils/reconciliationXlsx';
import {
  getInvestmentsFreshness,
  isValidIsin,
  normalizeIsin,
  upsertAssetValuation,
} from './utils/investments';
import {
  buildInvestmentsHistoryWithBackfill,
  isDerivedInvestmentTransaction,
  sanitizeBrokerLinkedAccounts,
  syncBrokerInvestmentTransactions,
} from './utils/investmentSync';
import { fetchEulerpoolEtfQuote } from './utils/eulerpool';
import {
  VaultCorruptError,
  VaultPasswordError,
  VaultPasswordRequiredError,
  changeVaultPassword,
  disableVaultEncryption,
  enableVaultEncryption,
  exportDatabaseBytes,
  exportRawVaultBytes,
  importSentinelBackupBytes,
  initDatabase,
  isVaultEncryptionActive,
  lockVault,
  persistState,
  resetLocalVault,
  unlockVault,
  type PersistedState,
} from './db/database';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import {
  getAutoBackupStorageAdapter,
  getDesktopAppVersion,
  isAutoBackupSupported,
  applyTaskSwitcherPreviewsPreference,
  isAndroidTaskSwitcherPreviewsSupported,
  isTauriRuntime,
  saveVaultFile,
  shareVaultFile,
} from './utils/nativeVault';
import type { FastBudgetImportResult } from './db/fastBudgetImporter';
import { filterHistoryByTimeframe, WealthChart } from './components/WealthChart';
import { MonthCompareStrip } from './components/MonthCompareStrip';
import { TransactionsTable } from './components/TransactionsTable';
import { BudgetView } from './components/BudgetView';
import { CalendarView } from './components/CalendarView';
import { PlannedView } from './components/PlannedView';
import { InvestmentsView } from './components/InvestmentsView';
import { AccountsView } from './components/AccountsView';
import { CreditCardsView } from './components/CreditCardsView';
import { DebtsCreditsView } from './components/DebtsCreditsView';
import { SettingsView } from './components/SettingsView';
import { FormattedAmount } from './components/FormattedAmount';
import {
  MonthlyHeatmap,
  loadHeatmapColorScheme,
  saveHeatmapColorScheme,
  type HeatmapColorScheme,
} from './components/MonthlyHeatmap';
import { MonthlyCashflowWidget } from './components/MonthlyCashflowWidget';
import {
  loadAmountDisplayMode,
  saveAmountDisplayMode,
  type AmountDisplayMode,
} from './components/LedAmountDisplay';
import { QuickAddModal, type EntryTab } from './components/QuickAddModal';
import {
  CustomizeHomeModal,
  type HomeCustomizationDraft,
  type HomeSectionConfig,
} from './components/CustomizeHomeModal';
import { AccountModal, type AccountDeleteImpact } from './components/AccountModal';
import { ReconcileModal } from './components/ReconcileModal';
import { PlannedModal } from './components/PlannedModal';
import { BrokerModal } from './components/BrokerModal';
import { AssetModal } from './components/AssetModal';
import { InvestmentsFreshnessBadge } from './components/InvestmentsFreshnessBadge';
import {
  EMPTY_TX_FILTERS,
  TransactionFiltersModal,
  type TransactionFiltersState,
} from './components/TransactionFiltersModal';
import { VaultLockScreen } from './components/VaultLockScreen';
import { VaultRecoveryScreen } from './components/VaultRecoveryScreen';
import { BackupPasswordModal } from './components/BackupPasswordModal';
import { ExportResultDialog, type ExportOutcome } from './components/ExportResultDialog';
import { BRAND } from './config/brand';
import { BootSplash } from './components/BootSplash';

const SECONDARY_NAV: { id: AppView; label: string; icon: React.ReactNode }[] = (
  [
    { id: 'budget', label: 'Bilancio', icon: <PieChartIcon size={18} strokeWidth={1.5} /> },
    { id: 'calendar', label: 'Calendario', icon: <CalendarDays size={18} strokeWidth={1.5} /> },
    { id: 'cards', label: 'Carte di Credito', icon: <CreditCard size={18} strokeWidth={1.5} /> },
    { id: 'accounts', label: 'Conti', icon: <Wallet size={18} strokeWidth={1.5} /> },
    { id: 'debts_credits', label: 'Crediti e Debiti', icon: <Users size={18} strokeWidth={1.5} /> },
    { id: 'investments', label: 'Investimenti', icon: <TrendingUp size={18} strokeWidth={1.5} /> },
    { id: 'planned', label: 'Pianificate', icon: <Repeat size={18} strokeWidth={1.5} /> },
    { id: 'movements', label: 'Transazioni', icon: <ArrowLeftRight size={18} strokeWidth={1.5} /> },
  ] as { id: AppView; label: string; icon: React.ReactNode }[]
).sort((a, b) => a.label.localeCompare(b.label, 'it'));

interface ToastAction {
  label: string;
  onClick: () => void;
}

type ToastTone = 'success' | 'error';

interface ToastState {
  msg: string;
  action?: ToastAction;
  tone: ToastTone;
}

function makeDemoSeed(): PersistedState {
  return {
    accounts: initialAccounts,
    categories: initialCategories,
    payees: initialPayees,
    transactions: initialTransactions,
    debtsCredits: initialDebtsCredits,
    recurringRules: initialRecurringRules,
    brokers: initialBrokers,
    assets: initialAssets,
    valuations: initialValuations,
    trash: [],
    prefs: {
      theme: 'dark',
      palette: 'yellow',
      recentTxLimit: 6,
      homeSections: DEFAULT_HOME_SECTIONS,
      budgetSortDesc: false,
      showTransfersInRecent: true,
      defaultExpenseAccountId: 'acc-cc',
      defaultIncomeAccountId: 'acc-cc',
      periodGrouping: 'month',
      payeeCategorySuggestionsEnabled: true,
      dateFormat: DEFAULT_DATE_FORMAT,
      showBankLogos: true,
      investmentsEnabled: true,
      eulerpoolApiKey: '',
      lastPriceAttemptAt: DEMO_PRICE_SYNC_AT,
      lastPriceSyncAt: DEMO_PRICE_SYNC_AT,
      allowTaskSwitcherPreviews: false,
      isDemoMode: true,
    },
  };
}

export function App() {
  const localTodayIso = useTodayIso();
  const [dbReady, setDbReady] = useState(false);
  // ADR-043: stato del caveau cifrato (Master Password).
  const [vaultEncrypted, setVaultEncrypted] = useState(false);
  const [vaultLocked, setVaultLocked] = useState(false);
  const [vaultCorrupt, setVaultCorrupt] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);
  const [autoLockMinutes, setAutoLockMinutes] = useState<number>(0);
  const [backupImportRequest, setBackupImportRequest] = useState<Uint8Array | null>(null);
  const [backupImportError, setBackupImportError] = useState<string | null>(null);
  const [backupImportBusy, setBackupImportBusy] = useState(false);
  // ADR-060: backup automatici giornalieri (impostazioni in localStorage, bridge nativo).
  const [autoBackupSettings, setAutoBackupSettings] = useState<AutoBackupSettings>(() =>
    loadAutoBackupSettings()
  );
  const [autoBackupMeta, setAutoBackupMeta] = useState<AutoBackupMeta>(() => loadAutoBackupMeta());
  const [autoBackupBusy, setAutoBackupBusy] = useState(false);
  const [autoBackupManualFeedback, setAutoBackupManualFeedback] = useState<'idle' | 'running' | 'success'>('idle');
  const autoBackupManualFeedbackRef = useRef(false);
  const autoBackupFeedbackTimerRef = useRef<number | null>(null);
  const autoBackupAvailable = useMemo(() => isAutoBackupSupported(), []);
  const [currentDayKey, setCurrentDayKey] = useState<string>(() => getLocalDayKey());
  const [autoBackupResumeTick, setAutoBackupResumeTick] = useState(0);
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [theme, setTheme] = useState<ThemeMode>('dark');
  // ADR-065: anteprime multitasking Android (default OFF = FLAG_SECURE attivo).
  const [allowTaskSwitcherPreviews, setAllowTaskSwitcherPreviews] = useState<boolean>(false);
  const taskSwitcherPreviewsSupported = useMemo(() => isAndroidTaskSwitcherPreviewsSupported(), []);
  const [palette, setPalette] = useState<PaletteId>(() => {
    try {
      // ADR-068: migrazione automatica slate→yellow, malva→turquoise, sage→berry.
      return resolvePaletteId(localStorage.getItem('pw_palette'));
    } catch {
      return 'yellow';
    }
  });

  useEffect(() => {
    document.documentElement.dataset.palette = palette;
    try {
      localStorage.setItem('pw_palette', palette);
    } catch {
      // ignore storage errors
    }
  }, [palette]);

  // ADR-061: versione dell'app desktop Tauri (comando Rust `app_version`).
  const [desktopVersion, setDesktopVersion] = useState<string | null>(null);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let active = true;
    void getDesktopAppVersion().then((version) => {
      if (active && version) setDesktopVersion(version);
    });
    return () => {
      active = false;
    };
  }, []);
  const installedVersionLabel = useMemo(() => {
    const info = getInstalledAppVersion();
    if (info.versionCode > 0) return `v${info.versionName}`;
    if (desktopVersion) return `Desktop v${desktopVersion}`;
    if (isTauriRuntime()) return 'Desktop';
    return 'Web';
  }, [desktopVersion]);
  const [view, setView] = useState<AppView>('dashboard');
  const [budgetMonthKey, setBudgetMonthKey] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useModalA11y<HTMLElement>(mobileMenuOpen, () => setMobileMenuOpen(false));
  const [timeframe, setTimeframe] = useState<Timeframe>('1A');
  const [showInvestments, setShowInvestments] = useState<boolean>(true);
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);
  const [amountDisplayMode, setAmountDisplayMode] = useState<AmountDisplayMode>(() =>
    loadAmountDisplayMode()
  );
  const handleChangeAmountDisplayMode = (mode: AmountDisplayMode) => {
    setAmountDisplayMode(mode);
    saveAmountDisplayMode(mode);
  };
  const [heatmapColorScheme, setHeatmapColorScheme] = useState<HeatmapColorScheme>(() =>
    loadHeatmapColorScheme()
  );
  const handleChangeHeatmapColorScheme = (scheme: HeatmapColorScheme) => {
    setHeatmapColorScheme(scheme);
    saveHeatmapColorScheme(scheme);
  };
  const [fabOpen, setFabOpen] = useState<boolean>(false);

  // Modals
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddTab, setQuickAddTab] = useState<EntryTab>('expense');
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [accountModalMode, setAccountModalMode] = useState<'account' | 'card'>('account');
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [reconcileTarget, setReconcileTarget] = useState<Account | null>(null);
  const [plannedModalOpen, setPlannedModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);
  // ADR-037: modali CRUD Investimenti.
  const [brokerModalOpen, setBrokerModalOpen] = useState(false);
  const [editingBroker, setEditingBroker] = useState<Broker | null>(null);
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<InvestmentAsset | null>(null);
  const [assetModalBrokerId, setAssetModalBrokerId] = useState<string | undefined>(undefined);

  // Persistent domain state (backed by SQLite / sql.js + IndexedDB)
  const [homeSections, setHomeSections] = useState<HomeSectionConfig[]>(DEFAULT_HOME_SECTIONS);
  const [recentTxLimit, setRecentTxLimit] = useState<number>(6);
  const [showTransfersInRecent, setShowTransfersInRecent] = useState<boolean>(true);
  const [budgetSortDesc, setBudgetSortDesc] = useState<boolean>(false);
  const [defaultExpenseAccountId, setDefaultExpenseAccountId] = useState<string>('acc-cc');
  const [defaultIncomeAccountId, setDefaultIncomeAccountId] = useState<string>('acc-cc');
  const [periodGrouping, setPeriodGrouping] = useState<PeriodGrouping>('month');
  const [payeeCategorySuggestionsEnabled, setPayeeCategorySuggestionsEnabled] = useState<boolean>(true);
  const [dateFormat, setDateFormatState] = useState<DateFormatId>(DEFAULT_DATE_FORMAT);
  const [showBankLogos, setShowBankLogos] = useState<boolean>(true);
  const [profileName, setProfileName] = useState<string>('');
  const [profileAvatarDataUrl, setProfileAvatarDataUrl] = useState<string | undefined>(undefined);
  const [settingsResetKey, setSettingsResetKey] = useState<number>(0);
  // ADR-039/040: modulo Investimenti, chiave Eulerpool e freschezza prezzi.
  const [investmentsEnabled, setInvestmentsEnabled] = useState<boolean>(true);
  const [eulerpoolApiKey, setEulerpoolApiKey] = useState<string>('');
  const [lastPriceAttemptAt, setLastPriceAttemptAt] = useState<string | undefined>(DEMO_PRICE_SYNC_AT);
  const [lastPriceSyncAt, setLastPriceSyncAt] = useState<string | undefined>(DEMO_PRICE_SYNC_AT);
  const [lastPriceSyncError, setLastPriceSyncError] = useState<string | undefined>(undefined);
  const [priceSyncing, setPriceSyncing] = useState<boolean>(false);
  const [offline, setOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [accounts, setAccounts] = useState<Account[]>(initialAccounts);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [payees, setPayees] = useState<Payee[]>(initialPayees);
  const [transactions, setTransactions] = useState<Transaction[]>(initialTransactions);
  const [debtsCredits, setDebtsCredits] = useState<DebtCredit[]>(initialDebtsCredits);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>(initialRecurringRules);
  const [brokers, setBrokers] = useState<Broker[]>(initialBrokers);
  const [assets, setAssets] = useState<InvestmentAsset[]>(initialAssets);
  // ADR-038: snapshot storico valutazioni strumenti (carry-forward nel grafico).
  const [valuations, setValuations] = useState<AssetValuation[]>(initialValuations);
  // ADR-033: Cestino (soft-delete con ripristino entro 30 giorni).
  const [trash, setTrash] = useState<TrashEntry[]>([]);

  // Transazioni filters & clickable year selector
  const [txKindFilters, setTxKindFilters] = useState<TransactionKind[]>(() =>
    readStoredTxKindFilters()
  );

  useEffect(() => {
    writeStoredTxKindFilters(txKindFilters);
  }, [txKindFilters]);
  const [txYear, setTxYear] = useState<number>(() => Number(getLocalIsoDate().slice(0, 4)));
  const [txYearPickerOpen, setTxYearPickerOpen] = useState<boolean>(false);
  const [txMonthFilter, setTxMonthFilter] = useState<string | null>(null);
  const [txReturnBudgetMonth, setTxReturnBudgetMonth] = useState<string | null>(null);
  const [txSearch, setTxSearch] = useState('');
  const [txFilters, setTxFilters] = useState<TransactionFiltersState>(EMPTY_TX_FILTERS);
  const [filtersModalOpen, setFiltersModalOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [toast, setToast] = useState<ToastState | null>(null);
  // ADR-048: esito persistente delle esportazioni (dialog con file, percorso e condivisione).
  const [exportOutcome, setExportOutcome] = useState<ExportOutcome | null>(null);
  const [exportingReconciliation, setExportingReconciliation] = useState(false);
  // ADR-036: fase di uscita del toast per l'animazione (poi smontato).
  const [toastLeaving, setToastLeaving] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const toastLeaveTimerRef = useRef<number | null>(null);
  const TOAST_EXIT_MS = 170;
  const beginToastLeave = () => {
    setToastLeaving(true);
    if (toastLeaveTimerRef.current) window.clearTimeout(toastLeaveTimerRef.current);
    toastLeaveTimerRef.current = window.setTimeout(() => {
      setToast(null);
      setToastLeaving(false);
      toastLeaveTimerRef.current = null;
    }, TOAST_EXIT_MS);
  };
  const showToast = (msg: string, action?: ToastAction, tone: ToastTone = 'success') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    if (toastLeaveTimerRef.current) {
      window.clearTimeout(toastLeaveTimerRef.current);
      toastLeaveTimerRef.current = null;
    }
    setToastLeaving(false);
    setToast({ msg, action, tone });
    // ADR-048: i messaggi lunghi restano leggibili più a lungo (min 2,8 s, max 5,2 s).
    const duration = action
      ? 6000
      : Math.max(tone === 'error' ? 4200 : 2800, Math.min(5200, msg.length * 48));
    toastTimerRef.current = window.setTimeout(beginToastLeave, duration);
  };
  useEffect(
    () => () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (toastLeaveTimerRef.current) window.clearTimeout(toastLeaveTimerRef.current);
      if (autoBackupFeedbackTimerRef.current) window.clearTimeout(autoBackupFeedbackTimerRef.current);
    },
    []
  );

  // ADR-033: refs sempre aggiornati per operazioni Cestino/ripristino/annulla senza closure stale.
  const accountsRef = useRef(accounts);
  accountsRef.current = accounts;
  const transactionsRef = useRef(transactions);
  transactionsRef.current = transactions;
  const recurringRulesRef = useRef(recurringRules);
  recurringRulesRef.current = recurringRules;
  const payeesRef = useRef(payees);
  payeesRef.current = payees;
  const debtsCreditsRef = useRef(debtsCredits);
  debtsCreditsRef.current = debtsCredits;
  const trashRef = useRef(trash);
  trashRef.current = trash;
  const brokersRef = useRef(brokers);
  brokersRef.current = brokers;
  const assetsRef = useRef(assets);
  assetsRef.current = assets;
  const valuationsRef = useRef(valuations);
  valuationsRef.current = valuations;
  const investmentsEnabledRef = useRef(investmentsEnabled);
  investmentsEnabledRef.current = investmentsEnabled;
  const eulerpoolApiKeyRef = useRef(eulerpoolApiKey);
  eulerpoolApiKeyRef.current = eulerpoolApiKey;
  const priceSyncingRef = useRef(false);
  // ADR-060: refs e coda serializzata per backup automatici/pulizia senza race.
  const autoBackupSettingsRef = useRef(autoBackupSettings);
  autoBackupSettingsRef.current = autoBackupSettings;
  const autoBackupMetaRef = useRef(autoBackupMeta);
  autoBackupMetaRef.current = autoBackupMeta;
  const autoBackupQueueRef = useRef<Promise<void>>(Promise.resolve());
  const autoBackupPendingCountRef = useRef(0);
  const dbReadyRef = useRef(dbReady);
  dbReadyRef.current = dbReady;
  const vaultLockedRef = useRef(vaultLocked);
  vaultLockedRef.current = vaultLocked;
  const vaultCorruptRef = useRef(vaultCorrupt);
  vaultCorruptRef.current = vaultCorrupt;
  const isDemoModeRef = useRef(isDemoMode);
  isDemoModeRef.current = isDemoMode;
  const hasBackupableData =
    accounts.length > 0 ||
    payees.length > 0 ||
    transactions.length > 0 ||
    debtsCredits.length > 0 ||
    recurringRules.length > 0 ||
    brokers.length > 0 ||
    assets.length > 0 ||
    valuations.length > 0;
  const hasBackupableDataRef = useRef(hasBackupableData);
  hasBackupableDataRef.current = hasBackupableData;
  // ADR-043: stato decifrato in attesa dell'animazione di sblocco, guardia di blocco e auto-lock.
  const pendingUnlockStateRef = useRef<PersistedState | null>(null);
  const lockingRef = useRef(false);
  const lockVaultRef = useRef<() => Promise<void>>(async () => {});
  const lastActivityRef = useRef<number>(Date.now());

  // ADR-032/047: sincronizza il formato data attivo usato da formatDateFull() senza side effect in render.
  useLayoutEffect(() => {
    setActiveDateFormat(dateFormat);
  }, [dateFormat]);

  // Helper to apply loaded state cleanly
  const applyLoadedState = (st: PersistedState) => {
    setAccounts(st.accounts);
    setCategories(st.categories);
    setPayees(st.payees);
    setTransactions(st.transactions);
    setDebtsCredits(st.debtsCredits);
    setRecurringRules(st.recurringRules);
    setBrokers(st.brokers);
    setAssets(st.assets);
    // ADR-038: compatibilità con vault precedenti privi di snapshot valutazioni.
    const loadedValuations: AssetValuation[] =
      st.valuations && st.valuations.length > 0
        ? st.valuations
        : st.assets.map((a) => ({
            id: `val-init-${a.id}`,
            assetId: a.id,
            valuedAt: a.lastValuedAt,
            valueCents: a.currentValueCents,
            source: a.priceSource === 'auto' ? 'auto' : 'initial',
          }));
    setValuations(loadedValuations);
    setTrash(st.trash ?? []);
    setTheme(st.prefs.theme);
    let localPalette: string | null = null;
    try {
      localPalette = localStorage.getItem('pw_palette');
    } catch {
      localPalette = null;
    }
    setPalette(resolvePaletteId(st.prefs.palette ?? localPalette));
    setInvestmentsEnabled(st.prefs.investmentsEnabled ?? true);
    setEulerpoolApiKey(st.prefs.eulerpoolApiKey ?? '');
    setLastPriceAttemptAt(
      st.prefs.lastPriceAttemptAt ?? (st.prefs.isDemoMode ? DEMO_PRICE_SYNC_AT : undefined)
    );
    setLastPriceSyncAt(st.prefs.lastPriceSyncAt ?? (st.prefs.isDemoMode ? DEMO_PRICE_SYNC_AT : undefined));
    setLastPriceSyncError(st.prefs.lastPriceSyncError);
    setRecentTxLimit(st.prefs.recentTxLimit);
    const savedSections = normalizeHomeSections(st.prefs.homeSections ?? []);
    const hasNetWorth = savedSections.some((s) => s.id === 'netWorth');
    setHomeSections(
      hasNetWorth
        ? savedSections
        : [{ id: 'netWorth', label: 'Patrimonio netto', enabled: true }, ...savedSections]
    );
    setShowTransfersInRecent(st.prefs.showTransfersInRecent ?? true);
    setBudgetSortDesc(Boolean(st.prefs.budgetSortDesc));
    setDefaultExpenseAccountId(st.prefs.defaultExpenseAccountId ?? st.accounts.find((a) => a.isDefault)?.id ?? st.accounts[0]?.id ?? '');
    setDefaultIncomeAccountId(st.prefs.defaultIncomeAccountId ?? st.accounts.find((a) => a.isDefault)?.id ?? st.accounts[0]?.id ?? '');
    setPeriodGrouping(st.prefs.periodGrouping ?? 'month');
    setPayeeCategorySuggestionsEnabled(st.prefs.payeeCategorySuggestionsEnabled ?? true);
    setDateFormatState(normalizeDateFormat(st.prefs.dateFormat ?? DEFAULT_DATE_FORMAT));
    setShowBankLogos(st.prefs.showBankLogos ?? true);
    setProfileName(st.prefs.profileName ?? '');
    setProfileAvatarDataUrl(st.prefs.profileAvatarDataUrl);
    setAutoLockMinutes(normalizeAutoLockMinutes(st.prefs.autoLockMinutes ?? 0));
    const previewsEnabled = Boolean(st.prefs.allowTaskSwitcherPreviews);
    setAllowTaskSwitcherPreviews(previewsEnabled);
    applyTaskSwitcherPreviewsPreference(previewsEnabled);
    setIsDemoMode(st.prefs.isDemoMode);
    setTxYear(Number((st.prefs.isDemoMode ? DEMO_TODAY : getLocalIsoDate()).slice(0, 4)));
  };

  // ADR-033/035/043: idratazione condivisa tra avvio normale, sblocco e ripristino backup.
  const finalizeLoadedState = (loaded: PersistedState) => {
    // ADR-033: pulizia automatica delle voci del Cestino oltre i 30 giorni.
    const loadedTrash = loaded.trash ?? [];
    const validTrash = purgeExpiredTrash(loadedTrash, new Date());
    if (validTrash.length !== loadedTrash.length) {
      // ADR-038: rimuove anche gli snapshot valutazione degli strumenti scaduti dal Cestino.
      const removedAssetIds = new Set<string>();
      const validIds = new Set(validTrash.map((e) => e.id));
      for (const e of loadedTrash) {
        if (!validIds.has(e.id) && e.kind === 'asset') removedAssetIds.add(e.asset.id);
      }
      if (removedAssetIds.size > 0 && loaded.valuations) {
        loaded.valuations = loaded.valuations.filter((v) => !removedAssetIds.has(v.assetId));
      }
      loaded.trash = validTrash;
    }
    const todayIso = getLocalIsoDate();
    // Only auto-execute real recurring rules when in real mode (not demo dates in 2027)
    if (!loaded.prefs.isDemoMode) {
      const { generated, updatedRules } = runDueRecurringRules(
        loaded.recurringRules,
        loaded.transactions,
        todayIso
      );
      // ADR-035: applica sempre le regole aggiornate (avanzamento data/occorrenze), anche senza nuovi movimenti.
      loaded.recurringRules = updatedRules;
      if (generated.length > 0) {
        loaded.transactions = [...generated, ...loaded.transactions];
        showToast(`${generated.length} pianificat${generated.length === 1 ? 'a' : 'e'} inserit${generated.length === 1 ? 'a' : 'e'} automaticamente`);
      }
    }

    applyLoadedState(loaded);
    setVaultEncrypted(isVaultEncryptionActive());
    setVaultLocked(false);
    setVaultCorrupt(false);
    setBootError(null);
    setDbReady(true);

    // Support direct home-screen shortcut/widget ?action=expense or native quick_action extra
    let actionParam = new URLSearchParams(window.location.search).get('action');
    if (!actionParam) {
      try {
        const nativeBridge = (window as unknown as { SentinelNative?: { consumePendingQuickAction?: () => string } })
          .SentinelNative;
        const nativeAction = nativeBridge?.consumePendingQuickAction?.();
        if (nativeAction) actionParam = nativeAction;
      } catch {
        // Ignore bridge read errors
      }
    }
    if (actionParam === 'expense' || actionParam === 'income' || actionParam === 'transfer') {
      setView('dashboard');
      setEditingTransaction(null);
      setQuickAddTab(actionParam);
      setQuickAddOpen(true);
      // ADR-057: Android WebView può ignorare l'autofocus al cold start; chiediamo l'IME nativo.
      window.setTimeout(() => {
        try {
          const nativeBridge = (window as unknown as { SentinelNative?: { showKeyboard?: () => void } })
            .SentinelNative;
          nativeBridge?.showKeyboard?.();
        } catch {
          // Ignore bridge errors
        }
      }, 280);
    }
  };

  // Boot real SQLite database + run idempotent recurring rules
  useEffect(() => {
    let active = true;
    setBootError(null);
    initDatabase(makeDemoSeed())
      .then((loaded) => {
        if (!active) return;
        finalizeLoadedState(loaded);
      })
      .catch((err) => {
        if (!active) return;
        // ADR-043: caveau cifrato → schermata di sblocco (nessun dato caricato in memoria).
        if (err instanceof VaultPasswordRequiredError) {
          setDbReady(false);
          setVaultLocked(true);
          return;
        }
        // ADR-047: caveau esistente ma illeggibile: nessun seed/overwrite automatico.
        if (err instanceof VaultCorruptError) {
          setDbReady(false);
          setVaultLocked(false);
          setVaultCorrupt(true);
          return;
        }
        // Errore generico di lettura/init: NON caricare il seed demo e NON rendere
        // pronto il DB, altrimenti il salvataggio potrebbe sovrascrivere il caveau.
        console.error('SQLite init failed:', err);
        setDbReady(false);
        setVaultLocked(false);
        setBootError(err instanceof Error && err.message ? err.message : 'Errore imprevisto');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootAttempt]);

  // ADR-056: gestisce il tap sul widget 1x1 / shortcut quando l'app è già aperta e sbloccata.
  useEffect(() => {
    if (!dbReady || vaultLocked) return;
    const onQuickAction = (evt: Event) => {
      const detail = (evt as CustomEvent<string>).detail;
      if (detail !== 'expense' && detail !== 'income' && detail !== 'transfer') return;
      try {
        const nativeBridge = (window as unknown as { SentinelNative?: { consumePendingQuickAction?: () => string } })
          .SentinelNative;
        nativeBridge?.consumePendingQuickAction?.();
      } catch {
        // Ignore bridge read errors
      }
      setView('dashboard');
      setEditingTransaction(null);
      setQuickAddTab(detail);
      setQuickAddOpen(true);
      window.setTimeout(() => {
        try {
          const nativeBridge = (window as unknown as { SentinelNative?: { showKeyboard?: () => void } })
            .SentinelNative;
          nativeBridge?.showKeyboard?.();
        } catch {
          // Ignore bridge errors
        }
      }, 180);
    };
    window.addEventListener('sentinel-quick-action', onQuickAction);
    return () => window.removeEventListener('sentinel-quick-action', onQuickAction);
  }, [dbReady, vaultLocked]);

  // ADR-043: verifica la password e prepara lo stato; l'ingresso avviene al termine dell'animazione.
  const handleUnlockVault = async (password: string): Promise<string | null> => {
    try {
      const loaded = await unlockVault(password, makeDemoSeed());
      pendingUnlockStateRef.current = loaded;
      return null;
    } catch (err) {
      if (err instanceof VaultPasswordError) return 'Password non corretta.';
      return err instanceof Error ? err.message : 'Impossibile sbloccare il caveau.';
    }
  };

  const handleUnlockAnimationDone = () => {
    const loaded = pendingUnlockStateRef.current;
    pendingUnlockStateRef.current = null;
    if (!loaded) return;
    finalizeLoadedState(loaded);
  };

  // Auto-persist every change into SQLite + IndexedDB (debounced)
  const saveTimerRef = useRef<number | null>(null);
  const persistErrorNotifiedRef = useRef(false);
  const buildPersistedState = (): PersistedState => ({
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
    prefs: {
      theme,
      palette,
      recentTxLimit,
      homeSections,
      budgetSortDesc,
      showTransfersInRecent,
      defaultExpenseAccountId,
      defaultIncomeAccountId,
      periodGrouping,
      payeeCategorySuggestionsEnabled,
      dateFormat,
      showBankLogos,
      profileName: profileName.trim() || undefined,
      profileAvatarDataUrl,
      investmentsEnabled,
      eulerpoolApiKey,
      lastPriceAttemptAt,
      lastPriceSyncAt,
      lastPriceSyncError,
      autoLockMinutes,
      allowTaskSwitcherPreviews,
      isDemoMode,
    },
  });
  useEffect(() => {
    if (!dbReady) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      persistState(buildPersistedState())
        .then(() => {
          persistErrorNotifiedRef.current = false;
        })
        .catch((err) => {
          console.error('Persist error:', err);
          if (!persistErrorNotifiedRef.current) {
            persistErrorNotifiedRef.current = true;
            showToast('Salvataggio non riuscito. Controlla lo spazio disponibile.', undefined, 'error');
          }
        });
    }, 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dbReady,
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
    theme,
    palette,
    recentTxLimit,
    homeSections,
    budgetSortDesc,
    showTransfersInRecent,
    defaultExpenseAccountId,
    defaultIncomeAccountId,
    periodGrouping,
    payeeCategorySuggestionsEnabled,
    dateFormat,
    showBankLogos,
    profileName,
    profileAvatarDataUrl,
    investmentsEnabled,
    eulerpoolApiKey,
    lastPriceAttemptAt,
    lastPriceSyncAt,
    lastPriceSyncError,
    autoLockMinutes,
    allowTaskSwitcherPreviews,
    isDemoMode,
  ]);

  // ADR-039: rileva connessione/offline per il badge di freschezza prezzi.
  useEffect(() => {
    const updateOnline = () => setOffline(!navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    updateOnline();
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  // ADR-040: se il modulo Investimenti è OFF non deve mai restare aperta la vista Investimenti.
  useEffect(() => {
    if (!investmentsEnabled && view === 'investments') {
      setView('dashboard');
    }
  }, [investmentsEnabled, view]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    const dark = theme === 'dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0E1114' : '#F4F3EF');
    // ADR-047: sincronizza le system bar Android con il tema attivo (no-op sul web).
    const nativeBridge = (
      window as unknown as { SentinelNative?: { setTheme?: (darkTheme: boolean) => void } }
    ).SentinelNative;
    try {
      nativeBridge?.setTheme?.(dark);
    } catch {
      // Bridge nativo non disponibile: il tema resta gestito dal CSS.
    }
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (inInput) return;
      // ADR-047: le scorciatoie non interferiscono con modali o scorciatoie di sistema.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setEditingTransaction(null);
        setQuickAddTab('expense');
        setQuickAddOpen(true);
      }
      if (e.key === '/' && view === 'movements') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view]);

  // Accounting calculations (respecting hidden accounts ADR-022!)
  const hiddenAccountIds = useMemo(
    () => new Set(accounts.filter((a) => a.isHiddenFromTotals || a.isArchived).map((a) => a.id)),
    [accounts]
  );

  const visibleTransactions = useMemo(
    () => transactions.filter((t) => !hiddenAccountIds.has(t.accountId)),
    [transactions, hiddenAccountIds]
  );

  const accountBalances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  // ADR-033 + ADR-034: impatto dell'eliminazione (con eventuali Pocket Revolut) mostrato in AccountModal.
  const accountDeleteImpact = useMemo<AccountDeleteImpact | undefined>(() => {
    if (!editingAccount) return undefined;
    const pocketIds = getPocketDescendantIds(accounts, editingAccount.id);
    const ids = new Set<string>([editingAccount.id, ...pocketIds]);
    const linkedTx = transactions.filter(
      (t) => ids.has(t.accountId) || (t.toAccountId ? ids.has(t.toAccountId) : false)
    );
    return {
      balanceCents: accountBalances.get(editingAccount.id) ?? 0,
      transactionCount: linkedTx.length,
      transferCount: linkedTx.filter((t) => t.kind === 'transfer' && t.accountId !== t.toAccountId).length,
      recurringCount: recurringRules.filter(
        (r) => ids.has(r.accountId) || (r.toAccountId ? ids.has(r.toAccountId) : false)
      ).length,
      linkedCardsCount: accounts.filter(
        (a) => a.type === 'card' && a.linkedCheckingAccountId && ids.has(a.linkedCheckingAccountId)
      ).length,
      pocketCount: pocketIds.length,
    };
  }, [editingAccount, accountBalances, transactions, recurringRules, accounts]);

  const todayIso = isDemoMode ? DEMO_TODAY : localTodayIso;
  const monthPrefix = todayIso.slice(0, 7);
  const prevMonthPrefix = useMemo(() => {
    const [y, m] = monthPrefix.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, [monthPrefix]);

  const cardUsedThisCycle = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.kind === 'expense' && tx.date.startsWith(monthPrefix)) {
        map.set(tx.accountId, (map.get(tx.accountId) ?? 0) + tx.amountCents);
      }
    }
    return map;
  }, [transactions, monthPrefix]);

  const liveLiquidityCents = useMemo(
    () =>
      accounts
        .filter((a) => !a.isHiddenFromTotals && !a.isArchived)
        .reduce((s, a) => s + (accountBalances.get(a.id) ?? 0), 0),
    [accounts, accountBalances]
  );

  const creditsNetCents = useMemo(
    () =>
      debtsCredits.reduce((s, dc) => {
        const rem = Math.max(0, dc.principalCents - dc.settledCents);
        return s + (dc.direction === 'credit' ? rem : -rem);
      }, 0),
    [debtsCredits]
  );

  const investmentsTotalCents = useMemo(
    () => assets.reduce((s, a) => s + a.currentValueCents, 0),
    [assets]
  );
  const investmentsCostCents = useMemo(
    () => assets.reduce((s, a) => s + getCostBasisCents(a), 0),
    [assets]
  );
  const investmentsDeltaCents = investmentsTotalCents - investmentsCostCents;
  const investmentsDeltaPct = investmentsCostCents > 0 ? investmentsDeltaCents / investmentsCostCents : 0;
  // ADR-040: con modulo OFF gli investimenti sono esclusi da patrimonio netto e storico.
  const effectiveInvestmentsTotalCents = investmentsEnabled ? investmentsTotalCents : 0;

  // Opzione B: Crediti e Debiti esclusi dal Patrimonio netto (solo Liquidità + Investimenti).
  const netWorthCents = liveLiquidityCents + effectiveInvestmentsTotalCents;

  // ADR-039: stato sintetico freschezza prezzi (fresh/stale/offline/error/manual, soglia 3 giorni).
  const investmentsFreshness = useMemo(
    () =>
      getInvestmentsFreshness({
        assets: investmentsEnabled ? assets : [],
        todayIso,
        offline,
        lastPriceSyncAt,
        lastPriceSyncError,
      }),
    [assets, investmentsEnabled, todayIso, offline, lastPriceSyncAt, lastPriceSyncError]
  );

  // ADR-074: se un conto collegato viene eliminato, archiviato o non è più idoneo,
  // azzera il collegamento sul broker (il sync dei movimenti deriva da questo stato).
  useEffect(() => {
    if (!dbReady || vaultLocked || isDemoMode) return;
    setBrokers((prev) => {
      const sanitized = sanitizeBrokerLinkedAccounts(prev, accounts);
      return sanitized.changed ? sanitized.brokers : prev;
    });
  }, [dbReady, vaultLocked, isDemoMode, accounts]);

  // ADR-073/074: sincronizza automaticamente gli acquisti ETF/BOT sul conto liquidità collegato al broker.
  useEffect(() => {
    if (!dbReady || vaultLocked || isDemoMode) return;
    setTransactions((prev) => {
      const synced = syncBrokerInvestmentTransactions(brokers, assets, prev, accounts);
      return synced.changed ? synced.transactions : prev;
    });
  }, [dbReady, vaultLocked, isDemoMode, brokers, assets, accounts]);

  // Dynamic monthly wealth history + ADR-038/073 real investments series with purchase-date backfill.
  const wealthHistory: WealthPoint[] = useMemo(() => {
    if (isDemoMode) {
      const dates = initialWealthHistory.map((p) => p.date);
      const invSeries = investmentsEnabled
        ? buildInvestmentsHistoryWithBackfill(valuations, assets, dates)
        : dates.map(() => 0);
      return initialWealthHistory.map((pt, idx) => {
        if (idx === dates.length - 1) {
          return {
            ...pt,
            netWorthCents,
            liquidityCents: liveLiquidityCents,
            creditsNetCents,
            investmentsCents: effectiveInvestmentsTotalCents,
          };
        }
        const inv = invSeries[idx] ?? 0;
        return {
          ...pt,
          investmentsCents: inv,
          netWorthCents: pt.liquidityCents + inv,
        };
      });
    }

    // Real mode: aggregate monthly cash delta forward from initial balances
    const baseLiq = accounts
      .filter((a) => !a.isHiddenFromTotals && !a.isArchived)
      .reduce((s, a) => s + a.initialBalanceCents, 0);

    const byMonth = new Map<string, number>();
    for (const tx of visibleTransactions) {
      const key = tx.date.slice(0, 7);
      const d =
        tx.kind === 'income'
          ? tx.amountCents
          : tx.kind === 'expense' || tx.isInvestmentMove
          ? -tx.amountCents
          : 0;
      byMonth.set(key, (byMonth.get(key) ?? 0) + d);
    }
    const keys = Array.from(byMonth.keys()).sort();
    if (!keys.length) {
      const today = getLocalIsoDate();
      return [
        {
          date: today,
          netWorthCents,
          liquidityCents: liveLiquidityCents,
          creditsNetCents,
          investmentsCents: effectiveInvestmentsTotalCents,
        },
      ];
    }

    const dates = keys.map((mKey) => `${mKey}-28`);
    const invSeries = investmentsEnabled
      ? buildInvestmentsHistoryWithBackfill(valuations, assets, dates)
      : dates.map(() => 0);

    let running = baseLiq;
    const pts: WealthPoint[] = keys.map((mKey, idx) => {
      running += byMonth.get(mKey) ?? 0;
      const isLast = idx === keys.length - 1;
      const inv = isLast ? effectiveInvestmentsTotalCents : invSeries[idx] ?? 0;
      return {
        date: dates[idx],
        netWorthCents: isLast ? netWorthCents : running + creditsNetCents + inv,
        liquidityCents: running,
        creditsNetCents,
        investmentsCents: inv,
      };
    });
    return pts;
  }, [
    isDemoMode,
    accounts,
    visibleTransactions,
    netWorthCents,
    liveLiquidityCents,
    creditsNetCents,
    effectiveInvestmentsTotalCents,
    investmentsEnabled,
    assets,
    valuations,
  ]);

  const baselineNetWorthCents = wealthHistory[0]?.netWorthCents ?? 0;
  const periodBaselineCents = useMemo(() => {
    if (timeframe === 'ALL' || !wealthHistory.length) return baselineNetWorthCents;
    const active = filterHistoryByTimeframe(wealthHistory, timeframe);
    return active[0]?.netWorthCents ?? baselineNetWorthCents;
  }, [wealthHistory, timeframe, baselineNetWorthCents]);

  const deltaFromBaselineCents = netWorthCents - periodBaselineCents;
  const deltaFromBaselinePct =
    periodBaselineCents !== 0 ? deltaFromBaselineCents / Math.abs(periodBaselineCents) : 0;

  const summarizeMonth = (prefix: string) => {
    let inc = 0;
    let exp = 0;
    for (const tx of visibleTransactions) {
      if (!tx.date.startsWith(prefix)) continue;
      if (tx.isDebtCreditMove) continue;
      if (tx.kind === 'income' && tx.isReimbursement) exp -= tx.amountCents;
      else if (tx.kind === 'income') inc += tx.amountCents;
      else if (tx.kind === 'expense') exp += tx.amountCents;
    }
    return { incomeCents: inc, expenseCents: exp };
  };

  const currentMonthSum = useMemo(() => summarizeMonth(monthPrefix), [visibleTransactions, monthPrefix]);
  const prevMonthSum = useMemo(() => summarizeMonth(prevMonthPrefix), [visibleTransactions, prevMonthPrefix]);

  const sortedTransactions = useMemo(
    () =>
      [...transactions].sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        const ca = a.createdAt ?? 0;
        const cb = b.createdAt ?? 0;
        if (ca !== cb) return cb - ca;
        return b.id.localeCompare(a.id);
      }),
    [transactions]
  );

  const availableTxYears = useMemo(() => {
    const years = new Set<number>([Number(localTodayIso.slice(0, 4))]);
    for (const tx of transactions) {
      const y = Number(tx.date.slice(0, 4));
      if (Number.isFinite(y) && y > 1990) years.add(y);
    }
    return Array.from(years).sort((a, b) => a - b);
  }, [transactions, localTodayIso]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    const minCents = txFilters.valueEnabled && txFilters.valueMinText.trim()
      ? parseItalianAmountToCents(txFilters.valueMinText)
      : null;
    const maxCents = txFilters.valueEnabled && txFilters.valueMaxText.trim()
      ? parseItalianAmountToCents(txFilters.valueMaxText)
      : null;

    // Expand selected category id to include its children if it's a parent
    let allowedCatIds: Set<string> | null = null;
    if (txFilters.categoryEnabled && txFilters.categoryId) {
      allowedCatIds = new Set([txFilters.categoryId]);
      for (const c of categories) {
        if (c.parentId === txFilters.categoryId) allowedCatIds.add(c.id);
      }
    }

    return sortedTransactions.filter((tx) => {
      if (txMonthFilter) {
        if (!tx.date.startsWith(txMonthFilter)) return false;
      } else if (txFilters.periodEnabled) {
        if (txFilters.dateFrom && tx.date < txFilters.dateFrom) return false;
        if (txFilters.dateTo && tx.date > txFilters.dateTo) return false;
      } else {
        if (!tx.date.startsWith(String(txYear))) return false;
      }

      if (!matchesTxKindFilters(tx.kind, txKindFilters)) return false;
      if (allowedCatIds && (!tx.categoryId || !allowedCatIds.has(tx.categoryId))) return false;
      if (
        txFilters.payeeEnabled &&
        txFilters.payeeName.trim() &&
        !matchesPayeeFilter(tx.payee, txFilters.payeeName)
      ) {
        return false;
      }
      if (minCents !== null && tx.amountCents < minCents) return false;
      if (maxCents !== null && tx.amountCents > maxCents) return false;
      if (!q) return true;
      return (
        tx.note.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        (tx.payee?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [sortedTransactions, categories, txYear, txKindFilters, txMonthFilter, txFilters, txSearch]);

  const filteredNetCents = useMemo(
    () =>
      filteredTransactions.reduce((sum, tx) => {
        if (tx.kind === 'income') return sum + tx.amountCents;
        if (tx.kind === 'expense') return sum - tx.amountCents;
        return sum;
      }, 0),
    [filteredTransactions]
  );

  const activeFiltersCount =
    (txFilters.categoryEnabled ? 1 : 0) +
    (txFilters.payeeEnabled && txFilters.payeeName.trim() ? 1 : 0) +
    (txFilters.periodEnabled ? 1 : 0) +
    (txFilters.valueEnabled ? 1 : 0);

  const pinnedAccounts = useMemo(() => accounts.filter((a) => a.isPinned && !a.isArchived), [accounts]);
  const checkingAccounts = useMemo(() => accounts.filter((a) => a.type === 'checking' && !a.isArchived), [accounts]);

  const dashboardScrollRef = useRef<number>(0);
  const prevViewRef = useRef<AppView>(view);

  useEffect(() => {
    const prev = prevViewRef.current;
    prevViewRef.current = view;
    if (prev === view) return;
    if (view === 'dashboard') {
      const targetY = dashboardScrollRef.current;
      requestAnimationFrame(() => window.scrollTo({ top: targetY, behavior: 'auto' }));
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [view]);

  const navigateTo = (nextView: AppView) => {
    if (view === 'dashboard' && nextView !== 'dashboard') {
      dashboardScrollRef.current = window.scrollY;
    }
    if (nextView === 'budget') setBudgetMonthKey(null);
    if (nextView === 'movements') {
      setTxMonthFilter(null);
      setTxReturnBudgetMonth(null);
    }
    if (nextView === 'settings') {
      setSettingsResetKey((k) => k + 1);
    }
    if (nextView === 'settings' || nextView === 'investments') {
      // ADR-066/069: in Impostazioni e Investimenti il FAB non è montato; evita stato aperto residuo.
      setFabOpen(false);
    }
    setView(nextView);
    setMobileMenuOpen(false);
  };

  const openBudgetAtMonth = (monthKey?: string) => {
    // navigateTo('budget') azzera il mese: impostiamo quello scelto DOPO, così il dettaglio si apre subito.
    navigateTo('budget');
    if (monthKey) setBudgetMonthKey(monthKey);
  };

  const openMonthMovements = (monthKey: string, kind: 'all' | TransactionKind) => {
    setTxMonthFilter(monthKey);
    setTxReturnBudgetMonth(monthKey);
    setTxKindFilters(kind === 'all' ? [] : [kind]);
    setTxSearch('');
    setTxFilters(EMPTY_TX_FILTERS);
    setTxYear(Number(monthKey.slice(0, 4)) || Number(localTodayIso.slice(0, 4)));
    setView('movements');
    setMobileMenuOpen(false);
  };

  const openEditTransaction = (tx: Transaction) => {
    if (isDerivedInvestmentTransaction(tx)) {
      showToast(
        "Movimento generato automaticamente dall'acquisto: modificalo dallo strumento in Investimenti.",
        undefined,
        'error'
      );
      return;
    }
    setEditingTransaction(tx);
    setQuickAddTab(tx.kind);
    setQuickAddOpen(true);
  };

  // Handlers
  const syncPayee = (payeeName: string | undefined, categoryId: string | undefined) => {
    if (!payeeName || !payeeName.trim()) return;
    const clean = payeeName.trim();
    setPayees((prev) => {
      const existing = prev.find((p) => p.name.toLowerCase() === clean.toLowerCase());
      if (existing) {
        return prev.map((p) =>
          p.id === existing.id
            ? { ...p, usageCount: p.usageCount + 1, defaultCategoryId: categoryId ?? p.defaultCategoryId }
            : p
        );
      }
      return [{ id: newId('pay'), name: clean, defaultCategoryId: categoryId, usageCount: 1 }, ...prev];
    });
  };

  const handleAddTransaction = (payload: Omit<Transaction, 'id'>) => {
    setTransactions((prev) => [
      { id: newId('tx'), ...payload, createdAt: payload.createdAt ?? Date.now() },
      ...prev,
    ]);
    syncPayee(payload.payee, payload.categoryId);
    showToast(
      payload.isReimbursement
        ? 'Rimborso registrato'
        : payload.kind === 'transfer'
        ? 'Trasferimento registrato'
        : payload.kind === 'income'
        ? 'Guadagno salvato'
        : 'Spesa salvata'
    );
  };

  const handleUpdateTransaction = (id: string, payload: Omit<Transaction, 'id'>) => {
    const existing = transactionsRef.current.find((t) => t.id === id);
    if (existing && isDerivedInvestmentTransaction(existing)) {
      showToast(
        "I movimenti generati dagli investimenti si modificano dallo strumento collegato.",
        undefined,
        'error'
      );
      return;
    }
    setTransactions((prev) => prev.map((t) => (t.id === id ? { ...t, ...payload } : t)));
    syncPayee(payload.payee, payload.categoryId);
    showToast('Movimento aggiornato');
  };

  // ---------------------------------------------------------------------------
  // ADR-033: Cestino — cestinazione, ripristino (anche Annulla da toast), pulizia
  // ---------------------------------------------------------------------------
  const restoreTrashEntry = (entry: TrashEntry): boolean => {
    if (entry.kind === 'transaction') {
      const tx = entry.transaction;
      const accs = accountsRef.current;
      const missingAccount =
        !accs.some((a) => a.id === tx.accountId) ||
        (tx.kind === 'transfer' && Boolean(tx.toAccountId) && !accs.some((a) => a.id === tx.toAccountId));
      if (missingAccount) {
        showToast('Ripristina prima il conto collegato al movimento', undefined, 'error');
        return false;
      }
      if (!transactionsRef.current.some((t) => t.id === tx.id)) {
        setTransactions((prev) => (prev.some((t) => t.id === tx.id) ? prev : [tx, ...prev]));
      }
      setTrash((prev) => prev.filter((e) => e.id !== entry.id));
      showToast('Movimento ripristinato');
      return true;
    }

    if (entry.kind === 'account') {
      const acc = entry.account;
      const bundledPockets = entry.accounts ?? [];
      const bundleAccounts = [acc, ...bundledPockets];
      const accs = accountsRef.current;
      // ADR-034: un Pocket ripristinato da solo richiede il conto Revolut genitore ancora attivo.
      for (const ba of bundleAccounts) {
        if (
          ba.parentAccountId &&
          !bundleAccounts.some((x) => x.id === ba.parentAccountId) &&
          !accs.some((a) => a.id === ba.parentAccountId)
        ) {
          showToast('Ripristina prima il conto Revolut principale del Pocket', undefined, 'error');
          return false;
        }
      }
      const missingAccounts = bundleAccounts.filter((ba) => !accs.some((a) => a.id === ba.id));
      if (missingAccounts.length > 0) {
        setAccounts((prev) => {
          const existing = new Set(prev.map((a) => a.id));
          return [...prev, ...missingAccounts.filter((ba) => !existing.has(ba.id))];
        });
      }
      const validIds = new Set(accs.map((a) => a.id));
      for (const ba of bundleAccounts) validIds.add(ba.id);
      let skipped = 0;
      const existingTxIds = new Set(transactionsRef.current.map((t) => t.id));
      const restorableTx: Transaction[] = [];
      for (const tx of entry.transactions) {
        if (existingTxIds.has(tx.id)) continue;
        const accountsOk =
          validIds.has(tx.accountId) &&
          (tx.kind !== 'transfer' || !tx.toAccountId || validIds.has(tx.toAccountId));
        if (accountsOk) restorableTx.push(tx);
        else skipped += 1;
      }
      if (restorableTx.length > 0) {
        setTransactions((prev) => {
          const ids = new Set(prev.map((t) => t.id));
          return [...restorableTx.filter((t) => !ids.has(t.id)), ...prev];
        });
      }
      const existingRuleIds = new Set(recurringRulesRef.current.map((r) => r.id));
      const restorableRules: RecurringRule[] = [];
      for (const rule of entry.recurringRules) {
        if (existingRuleIds.has(rule.id)) continue;
        const accountsOk = validIds.has(rule.accountId) && (!rule.toAccountId || validIds.has(rule.toAccountId));
        if (accountsOk) restorableRules.push(rule);
        else skipped += 1;
      }
      if (restorableRules.length > 0) {
        setRecurringRules((prev) => {
          const ids = new Set(prev.map((r) => r.id));
          return [...prev, ...restorableRules.filter((r) => !ids.has(r.id))];
        });
      }
      setTrash((prev) => prev.filter((e) => e.id !== entry.id));
      const baseToast =
        acc.type === 'card'
          ? 'Carta ripristinata'
          : bundledPockets.length > 0
          ? `Conto e ${bundledPockets.length} Pocket ripristinat${bundledPockets.length === 1 ? 'o' : 'i'}`
          : 'Conto ripristinato';
      showToast(skipped > 0 ? `${baseToast} (${skipped} voci collegate non ripristinabili)` : baseToast);
      return true;
    }

    if (entry.kind === 'recurring') {
      const rule = normalizeRecurringRule(entry.recurringRule);
      const accs = accountsRef.current;
      const missingAccount =
        !accs.some((a) => a.id === rule.accountId) ||
        (rule.kind === 'transfer' && Boolean(rule.toAccountId) && !accs.some((a) => a.id === rule.toAccountId));
      if (missingAccount) {
        showToast('Ripristina prima il conto collegato alla pianificata', undefined, 'error');
        return false;
      }
      if (!recurringRulesRef.current.some((r) => r.id === rule.id)) {
        setRecurringRules((prev) => (prev.some((r) => r.id === rule.id) ? prev : [...prev, rule]));
      }
      setTrash((prev) => prev.filter((e) => e.id !== entry.id));
      showToast('Pianificata ripristinata');
      return true;
    }

    if (entry.kind === 'debt_credit') {
      const dc = entry.debtCredit;
      if (!debtsCreditsRef.current.some((d) => d.id === dc.id)) {
        setDebtsCredits((prev) => (prev.some((d) => d.id === dc.id) ? prev : [dc, ...prev]));
      }
      // Ripristina anche i movimenti collegati (iniziale e rimborsi) se il conto esiste ancora.
      const accs = accountsRef.current;
      const existingTxIds = new Set(transactionsRef.current.map((t) => t.id));
      let skipped = 0;
      const restorableTx: Transaction[] = [];
      for (const tx of entry.transactions ?? []) {
        if (existingTxIds.has(tx.id)) continue;
        const accountOk =
          accs.some((a) => a.id === tx.accountId) &&
          (tx.kind !== 'transfer' || !tx.toAccountId || accs.some((a) => a.id === tx.toAccountId));
        if (accountOk) restorableTx.push(tx);
        else skipped += 1;
      }
      if (restorableTx.length > 0) {
        setTransactions((prev) => {
          const ids = new Set(prev.map((t) => t.id));
          return [...restorableTx.filter((t) => !ids.has(t.id)), ...prev];
        });
      }
      setTrash((prev) => prev.filter((e) => e.id !== entry.id));
      const baseToast = dc.direction === 'credit' ? 'Credito ripristinato' : 'Debito ripristinato';
      showToast(
        skipped > 0 ? `${baseToast} (${skipped} movimenti collegati non ripristinabili)` : baseToast
      );
      return true;
    }

    if (entry.kind === 'broker') {
      const broker = entry.broker;
      if (!brokersRef.current.some((b) => b.id === broker.id)) {
        setBrokers((prev) => (prev.some((b) => b.id === broker.id) ? prev : [...prev, broker]));
      }
      setTrash((prev) => prev.filter((e) => e.id !== entry.id));
      showToast('Broker ripristinato');
      return true;
    }

    if (entry.kind === 'asset') {
      const asset = entry.asset;
      if (!brokersRef.current.some((b) => b.id === asset.brokerId)) {
        showToast('Ripristina prima il broker collegato allo strumento', undefined, 'error');
        return false;
      }
      if (!assetsRef.current.some((a) => a.id === asset.id)) {
        setAssets((prev) => (prev.some((a) => a.id === asset.id) ? prev : [...prev, asset]));
      }
      setTrash((prev) => prev.filter((e) => e.id !== entry.id));
      showToast('Strumento ripristinato');
      return true;
    }

    const payee = entry.payee;
    const dup = payeesRef.current.some(
      (p) => p.id === payee.id || p.name.trim().toLowerCase() === payee.name.trim().toLowerCase()
    );
    if (!dup) {
      setPayees((prev) => (prev.some((p) => p.id === payee.id) ? prev : [...prev, payee]));
    }
    setTrash((prev) => prev.filter((e) => e.id !== entry.id));
    showToast(dup ? 'Beneficiario già presente' : 'Beneficiario ripristinato');
    return true;
  };

  const handleRestoreTrash = (entryId: string) => {
    const entry = trashRef.current.find((e) => e.id === entryId);
    if (entry) restoreTrashEntry(entry);
  };

  const handlePurgeTrashEntry = (entryId: string) => {
    const entry = trashRef.current.find((e) => e.id === entryId);
    if (entry?.kind === 'account') {
      // ADR-034: l'eliminazione definitiva del bundle azzera i riferimenti anche per i Pocket inclusi.
      const purgedAccountIds = new Set([
        entry.account.id,
        ...(entry.accounts ?? []).map((a) => a.id),
      ]);
      setAccounts((prev) =>
        prev.map((a) =>
          a.linkedCheckingAccountId && purgedAccountIds.has(a.linkedCheckingAccountId)
            ? { ...a, linkedCheckingAccountId: undefined }
            : a
        )
      );
    }
    // ADR-037/038: l'eliminazione definitiva di uno strumento rimuove anche i suoi snapshot valutazione.
    if (entry?.kind === 'asset') {
      const assetId = entry.asset.id;
      setValuations((prev) => prev.filter((v) => v.assetId !== assetId));
    }
    setTrash((prev) => prev.filter((e) => e.id !== entryId));
    showToast('Elemento eliminato definitivamente');
  };

  const handleEmptyTrash = () => {
    // ADR-040: con modulo Investimenti OFF le voci broker/strumenti restano nascoste e non vengono cancellate.
    const entriesToClear = investmentsEnabledRef.current
      ? trashRef.current
      : trashRef.current.filter((e) => e.kind !== 'broker' && e.kind !== 'asset');
    const clearedIds = new Set(entriesToClear.map((e) => e.id));
    const purgedAssetIds = new Set<string>();
    for (const e of entriesToClear) {
      if (e.kind === 'asset') purgedAssetIds.add(e.asset.id);
    }
    if (purgedAssetIds.size > 0) {
      setValuations((prev) => prev.filter((v) => !purgedAssetIds.has(v.assetId)));
    }
    const accountIds = new Set<string>();
    for (const e of entriesToClear) {
      if (e.kind !== 'account') continue;
      accountIds.add(e.account.id);
      for (const pocket of e.accounts ?? []) accountIds.add(pocket.id);
    }
    if (accountIds.size > 0) {
      setAccounts((prev) =>
        prev.map((a) =>
          a.linkedCheckingAccountId && accountIds.has(a.linkedCheckingAccountId)
            ? { ...a, linkedCheckingAccountId: undefined }
            : a
        )
      );
    }
    setTrash((prev) => prev.filter((e) => !clearedIds.has(e.id)));
    showToast('Cestino svuotato');
  };

  const handleDeleteTransaction = (id: string) => {
    const tx = transactionsRef.current.find((t) => t.id === id);
    if (!tx) return;
    if (isDerivedInvestmentTransaction(tx)) {
      showToast(
        "I movimenti generati dagli investimenti si rimuovono modificando lo strumento in Investimenti.",
        undefined,
        'error'
      );
      return;
    }
    const entry: TrashEntry = {
      id: makeTrashEntryId(),
      kind: 'transaction',
      deletedAt: new Date().toISOString(),
      transaction: tx,
    };
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    setTrash((prev) => [entry, ...prev]);
    showToast('Spostato nel Cestino', { label: 'Annulla', onClick: () => restoreTrashEntry(entry) });
  };

  const handleReconcileConfirm = (payload: {
    accountId: string;
    deltaCents: number;
    kind: TransactionKind;
    isReimbursement?: boolean;
    categoryId: string;
    categoryName: string;
    note: string;
  }) => {
    const entryDate = isDemoMode ? DEMO_TODAY : getLocalIsoDate();
    setTransactions((prev) => [
      {
        id: newId('tx-rec'),
        date: entryDate,
        amountCents: Math.abs(payload.deltaCents),
        kind: payload.kind,
        accountId: payload.accountId,
        categoryId: payload.categoryId,
        category: payload.categoryName,
        isReimbursement: payload.isReimbursement,
        note: payload.note,
      },
      ...prev,
    ]);
    showToast(payload.isReimbursement ? 'Riallineato come rimborso' : 'Riallineato come spesa');
  };

  const handleSaveAccount = (acc: Account) => {
    setAccounts((prev) => {
      const existing = prev.find((a) => a.id === acc.id);
      const archiveChanged = Boolean(existing) && Boolean(existing?.isArchived) !== Boolean(acc.isArchived);
      const next = existing ? prev.map((a) => (a.id === acc.id ? acc : a)) : [...prev, acc];
      if (!archiveChanged) return next;
      // ADR-034: Archivia/Ripristina sul conto genitore si propaga ai Pocket Revolut.
      return next.map((a) =>
        a.parentAccountId === acc.id ? { ...a, isArchived: Boolean(acc.isArchived) } : a
      );
    });
    showToast(acc.type === 'card' ? 'Carta salvata' : 'Conto salvato');
  };

  const handleDeleteAccount = (id: string) => {
    const acc = accountsRef.current.find((a) => a.id === id);
    if (!acc) return;
    // ADR-033 + ADR-034: bundle atomico esteso a eventuali Pocket Revolut e relativi movimenti/pianificate.
    const bundle = collectAccountBundleWithPockets(
      acc,
      accountsRef.current,
      transactionsRef.current,
      recurringRulesRef.current
    );
    const removedIds = new Set<string>([id, ...bundle.accounts.map((a) => a.id)]);
    const entry: TrashEntry = {
      id: makeTrashEntryId(),
      kind: 'account',
      deletedAt: new Date().toISOString(),
      account: acc,
      accounts: bundle.accounts.length > 0 ? bundle.accounts : undefined,
      transactions: bundle.transactions,
      recurringRules: bundle.recurringRules,
    };
    setAccounts((prev) => prev.filter((a) => !removedIds.has(a.id)));
    setTransactions(
      (prev) =>
        prev.filter(
          (t) => !removedIds.has(t.accountId) && (!t.toAccountId || !removedIds.has(t.toAccountId))
        )
    );
    setRecurringRules(
      (prev) =>
        prev.filter(
          (r) => !removedIds.has(r.accountId) && (!r.toAccountId || !removedIds.has(r.toAccountId))
        )
    );
    const fallbackId =
      accountsRef.current.find(
        (a) => !removedIds.has(a.id) && !a.isArchived && a.type !== 'card'
      )?.id ?? '';
    setDefaultExpenseAccountId((prev) => (removedIds.has(prev) ? fallbackId : prev));
    setDefaultIncomeAccountId((prev) => (removedIds.has(prev) ? fallbackId : prev));
    setTrash((prev) => [entry, ...prev]);
    showToast('Spostato nel Cestino', {
      label: 'Annulla',
      onClick: () => restoreTrashEntry(entry),
    });
  };

  const handleSavePlanned = (rule: RecurringRule) => {
    const normalized = normalizeRecurringRule(rule);
    setRecurringRules((prev) => {
      const exists = prev.some((r) => r.id === normalized.id);
      if (exists) return prev.map((r) => (r.id === normalized.id ? normalized : r));
      return [...prev, normalized];
    });
    showToast('Pianificata salvata');
  };

  // ADR-035: conferma manuale / salto di una occorrenza scaduta (regole con autoConfirm = false).
  const handleConfirmPlanned = (id: string) => {
    const raw = recurringRulesRef.current.find((r) => r.id === id);
    if (!raw) return;
    const rule = normalizeRecurringRule(raw);
    if (!rule.isActive || rule.autoConfirm || isRecurringRuleCompleted(rule)) return;
    const dueDate = rule.nextRunDate;
    const tx = makeOccurrenceTransaction(rule, dueDate);
    if (!transactionsRef.current.some((t) => t.id === tx.id)) {
      setTransactions((prev) => (prev.some((t) => t.id === tx.id) ? prev : [tx, ...prev]));
    }
    setRecurringRules((prev) =>
      prev.map((r) => (r.id === id ? advanceAfterManualOccurrence(normalizeRecurringRule(r), dueDate) : r))
    );
    showToast('Pianificata confermata');
  };

  const handleSkipPlanned = (id: string) => {
    const raw = recurringRulesRef.current.find((r) => r.id === id);
    if (!raw) return;
    const rule = normalizeRecurringRule(raw);
    if (!rule.isActive || rule.autoConfirm || isRecurringRuleCompleted(rule)) return;
    const dueDate = rule.nextRunDate;
    setRecurringRules((prev) =>
      prev.map((r) => (r.id === id ? advanceAfterManualOccurrence(normalizeRecurringRule(r), dueDate) : r))
    );
    showToast('Occorrenza saltata');
  };

  const handleDeletePlanned = (id: string) => {
    const rule = recurringRulesRef.current.find((r) => r.id === id);
    if (!rule) return;
    const entry: TrashEntry = {
      id: makeTrashEntryId(),
      kind: 'recurring',
      deletedAt: new Date().toISOString(),
      recurringRule: rule,
    };
    setRecurringRules((prev) => prev.filter((r) => r.id !== id));
    setTrash((prev) => [entry, ...prev]);
    showToast('Spostato nel Cestino', { label: 'Annulla', onClick: () => restoreTrashEntry(entry) });
  };

  const handleAddDebtCredit = (payload: {
    personName: string;
    direction: DebtCreditDirection;
    principalCents: number;
    date: string;
    dueDate?: string;
    accountId?: string;
    note: string;
  }) => {
    const dcId = newId('dc');
    let initialTxId: string | undefined;
    if (payload.accountId) {
      initialTxId = newId('txdc');
      const isCredit = payload.direction === 'credit';
      const newTx: Transaction = {
        id: initialTxId,
        date: payload.date,
        amountCents: payload.principalCents,
        kind: isCredit ? 'expense' : 'income',
        accountId: payload.accountId,
        category: isCredit ? 'Credito concesso' : 'Debito ricevuto',
        payee: payload.personName,
        note: payload.note || (isCredit ? `Credito verso ${payload.personName}` : `Debito con ${payload.personName}`),
        createdAt: Date.now(),
        isDebtCreditMove: true,
        debtCreditRefId: dcId,
      };
      setTransactions((prev) => [newTx, ...prev]);
    }
    const cleanName = payload.personName.trim();
    if (cleanName) {
      setPayees((prev) => {
        const exists = prev.some((p) => p.name.toLowerCase() === cleanName.toLowerCase());
        if (exists) return prev;
        return [...prev, { id: newId('pay'), name: cleanName, usageCount: 1 }];
      });
    }
    setDebtsCredits((prev) => [
      {
        id: dcId,
        personName: cleanName,
        direction: payload.direction,
        principalCents: payload.principalCents,
        settledCents: 0,
        date: payload.date,
        dueDate: payload.dueDate,
        note: payload.note,
        accountId: payload.accountId,
        initialTxId,
        repayments: [],
      },
      ...prev,
    ]);
    showToast(payload.direction === 'credit' ? 'Credito registrato' : 'Debito registrato');
  };

  const handleAddRepayment = (
    debtCreditId: string,
    payload: {
      amountCents: number;
      date: string;
      accountId?: string;
      note?: string;
    }
  ) => {
    const dc = debtsCreditsRef.current.find((d) => d.id === debtCreditId);
    if (!dc) return;
    const remaining = Math.max(0, dc.principalCents - dc.settledCents);
    const effectiveCents = Math.min(remaining, payload.amountCents);
    if (effectiveCents <= 0) return;

    const repayId = newId('dcr');
    let txId: string | undefined;
    if (payload.accountId) {
      txId = newId('txdc');
      const isCredit = dc.direction === 'credit';
      const repayTx: Transaction = {
        id: txId,
        date: payload.date,
        amountCents: effectiveCents,
        kind: isCredit ? 'income' : 'expense',
        accountId: payload.accountId,
        category: isCredit ? 'Rimborso ricevuto' : 'Rimborso versato',
        payee: dc.personName,
        note: payload.note || (isCredit ? `Rimborso da ${dc.personName}` : `Rimborso a ${dc.personName}`),
        createdAt: Date.now(),
        isDebtCreditMove: true,
        debtCreditRefId: dc.id,
      };
      setTransactions((prev) => [repayTx, ...prev]);
    }

    setDebtsCredits((prev) =>
      prev.map((d) => {
        if (d.id !== debtCreditId) return d;
        const nextRepayments = [
          ...(d.repayments ?? []),
          {
            id: repayId,
            amountCents: effectiveCents,
            date: payload.date,
            accountId: payload.accountId,
            note: payload.note,
            txId,
          },
        ];
        return {
          ...d,
          settledCents: Math.min(d.principalCents, d.settledCents + effectiveCents),
          repayments: nextRepayments,
        };
      })
    );
    showToast(effectiveCents >= remaining ? 'Voce saldata' : 'Rimborso registrato');
  };

  const handleDeleteRepayment = (debtCreditId: string, repaymentId: string) => {
    const dc = debtsCreditsRef.current.find((d) => d.id === debtCreditId);
    if (!dc) return;
    const repaymentsBefore = dc.repayments ?? [];
    const repay = repaymentsBefore.find((r) => r.id === repaymentId);
    if (!repay) return;
    const repayIndex = repaymentsBefore.findIndex((r) => r.id === repaymentId);
    const repayTx = repay.txId
      ? transactionsRef.current.find((t) => t.id === repay.txId)
      : undefined;
    if (repay.txId) {
      setTransactions((prev) => prev.filter((t) => t.id !== repay.txId));
    }
    setDebtsCredits((prev) =>
      prev.map((d) => {
        if (d.id !== debtCreditId) return d;
        const nextRepayments = (d.repayments ?? []).filter((r) => r.id !== repaymentId);
        return {
          ...d,
          settledCents: Math.max(0, d.settledCents - repay.amountCents),
          repayments: nextRepayments,
        };
      })
    );
    showToast('Rimborso rimosso', {
      label: 'Annulla',
      onClick: () => {
        if (repayTx) {
          setTransactions((prev) =>
            prev.some((t) => t.id === repayTx.id) ? prev : [repayTx, ...prev]
          );
        }
        setDebtsCredits((prev) =>
          prev.map((d) => {
            if (d.id !== debtCreditId) return d;
            const list = d.repayments ?? [];
            if (list.some((r) => r.id === repaymentId)) return d;
            const nextRepayments = [...list];
            nextRepayments.splice(Math.min(Math.max(repayIndex, 0), nextRepayments.length), 0, repay);
            return {
              ...d,
              settledCents: Math.min(d.principalCents, d.settledCents + repay.amountCents),
              repayments: nextRepayments,
            };
          })
        );
      },
    });
  };

  const handleDeleteDebt = (id: string) => {
    const dc = debtsCreditsRef.current.find((d) => d.id === id);
    if (!dc) return;
    const linkedTxIds = new Set<string>();
    if (dc.initialTxId) linkedTxIds.add(dc.initialTxId);
    (dc.repayments ?? []).forEach((r) => {
      if (r.txId) linkedTxIds.add(r.txId);
    });
    const linkedTransactions = transactionsRef.current.filter((t) => linkedTxIds.has(t.id));
    const entry: TrashEntry = {
      id: makeTrashEntryId(),
      kind: 'debt_credit',
      deletedAt: new Date().toISOString(),
      debtCredit: dc,
      transactions: linkedTransactions,
    };
    if (linkedTransactions.length > 0) {
      setTransactions((prev) => prev.filter((t) => !linkedTxIds.has(t.id)));
    }
    setDebtsCredits((prev) => prev.filter((d) => d.id !== id));
    setTrash((prev) => [entry, ...prev]);
    showToast('Spostato nel Cestino', { label: 'Annulla', onClick: () => restoreTrashEntry(entry) });
  };

  const handleDeletePayee = (id: string) => {
    const payee = payeesRef.current.find((p) => p.id === id);
    if (!payee) return;
    const entry: TrashEntry = {
      id: makeTrashEntryId(),
      kind: 'payee',
      deletedAt: new Date().toISOString(),
      payee,
    };
    setPayees((prev) => prev.filter((p) => p.id !== id));
    setTrash((prev) => [entry, ...prev]);
    showToast('Spostato nel Cestino', { label: 'Annulla', onClick: () => restoreTrashEntry(entry) });
  };

  const handleMergePayee = (sourceId: string, targetId: string) => {
    const src = payees.find((p) => p.id === sourceId);
    const tgt = payees.find((p) => p.id === targetId);
    if (!src || !tgt) return;
    setTransactions((prev) =>
      prev.map((t) =>
        t.payee && t.payee.toLowerCase() === src.name.toLowerCase() ? { ...t, payee: tgt.name } : t
      )
    );
    setPayees((prev) =>
      prev
        .filter((p) => p.id !== sourceId)
        .map((p) => (p.id === targetId ? { ...p, usageCount: p.usageCount + src.usageCount } : p))
    );
    showToast(`Unito "${src.name}" in "${tgt.name}"`);
  };

  /** Unisce più duplicati in un colpo solo (usato dal rilevatore manuale Beneficiari). */
  const handleMergePayeeGroup = (sourceIds: string[], targetId: string) => {
    const ids = new Set(sourceIds.filter((id) => id !== targetId));
    const sources = payees.filter((p) => ids.has(p.id));
    const tgt = payees.find((p) => p.id === targetId);
    if (!tgt || sources.length === 0) return;
    const sourceNames = new Set(sources.map((s) => s.name.toLowerCase()));
    const addedUsage = sources.reduce((sum, s) => sum + s.usageCount, 0);
    setTransactions((prev) =>
      prev.map((t) =>
        t.payee && sourceNames.has(t.payee.toLowerCase()) ? { ...t, payee: tgt.name } : t
      )
    );
    setPayees((prev) =>
      prev
        .filter((p) => !ids.has(p.id))
        .map((p) => (p.id === targetId ? { ...p, usageCount: p.usageCount + addedUsage } : p))
    );
    showToast(
      sources.length === 1
        ? `Unito "${sources[0].name}" in "${tgt.name}"`
        : `${sources.length} beneficiari uniti in "${tgt.name}"`
    );
  };

  const handleCommitFastBudgetImport = async (result: FastBudgetImportResult) => {
    const nextTrash = trash.filter((e) => e.kind === 'broker' || e.kind === 'asset');
    setAccounts(result.accounts);
    setCategories(result.categories);
    setPayees(result.payees);
    setTransactions(result.transactions);
    setRecurringRules(result.recurringRules);
    setDebtsCredits(result.debtsCredits);
    setTrash(nextTrash);
    setIsDemoMode(false);
    setView('dashboard');
    const nextExpenseDefault =
      result.accounts.find((a) => a.isDefault)?.id ?? result.accounts[0]?.id ?? '';
    const nextIncomeDefault = nextExpenseDefault;
    setDefaultExpenseAccountId(nextExpenseDefault);
    setDefaultIncomeAccountId(nextIncomeDefault);
    const nextState: PersistedState = {
      accounts: result.accounts,
      categories: result.categories,
      payees: result.payees,
      transactions: result.transactions,
      debtsCredits: result.debtsCredits,
      recurringRules: result.recurringRules,
      brokers,
      assets,
      valuations,
      trash: nextTrash,
      prefs: {
        ...buildPersistedState().prefs,
        defaultExpenseAccountId: nextExpenseDefault,
        defaultIncomeAccountId: nextIncomeDefault,
        isDemoMode: false,
      },
    };
    const saved = await persistSnapshotNow(nextState, 'Salvataggio importazione non riuscito.');
    if (saved) {
      showToast(
        `Importati ${result.summary.transactionsTotal.toLocaleString('it-IT')} movimenti da Fast Budget!`
      );
    }
  };

  // ADR-043: Master Password del caveau (attiva, cambia, disattiva, blocca).
  const cancelPendingSave = () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  };

  /** Salvataggio immediato e indipendente dal debounce (reset, demo, import). */
  const persistSnapshotNow = async (
    state: PersistedState,
    errorMessage: string
  ): Promise<boolean> => {
    cancelPendingSave();
    try {
      await persistState(state);
      persistErrorNotifiedRef.current = false;
      return true;
    } catch (err) {
      console.error('Persist error:', err);
      showToast(errorMessage, undefined, 'error');
      return false;
    }
  };

  // ---------------------------------------------------------------------------
  // ADR-060: backup automatici giornalieri + rotazione (solo file `sentinel-…-auto-`).
  // ---------------------------------------------------------------------------
  const persistAutoBackupMetaState = (next: AutoBackupMeta) => {
    autoBackupMetaRef.current = next;
    setAutoBackupMeta(next);
    saveAutoBackupMeta(next);
  };

  const persistAutoBackupSettingsState = (next: AutoBackupSettings) => {
    const normalized = normalizeAutoBackupSettings(next);
    autoBackupSettingsRef.current = normalized;
    setAutoBackupSettings(normalized);
    saveAutoBackupSettings(normalized);
  };

  const handleChangeAutoBackupSettings = (patch: Partial<AutoBackupSettings>) => {
    persistAutoBackupSettingsState({ ...autoBackupSettingsRef.current, ...patch });
  };

  const enqueueAutoBackupTask = (task: () => Promise<void>): Promise<void> => {
    autoBackupPendingCountRef.current += 1;
    setAutoBackupBusy(true);
    const run = autoBackupQueueRef.current.then(task, task);
    autoBackupQueueRef.current = run
      .catch(() => {})
      .finally(() => {
        autoBackupPendingCountRef.current = Math.max(0, autoBackupPendingCountRef.current - 1);
        if (autoBackupPendingCountRef.current === 0) setAutoBackupBusy(false);
      });
    return run;
  };

  const pruneAutoBackupsWithAdapter = async (
    settings: AutoBackupSettings,
    adapter: NonNullable<ReturnType<typeof getAutoBackupStorageAdapter>>,
    investmentsActive: boolean
  ): Promise<string | null> => {
    try {
      const files = await adapter.list();
      const investmentsOn = settings.includeInvestmentsJson && investmentsActive;
      const toDelete = selectAutoBackupsToPrune(files, {
        retention: settings.retention,
        includeInvestmentsJson: investmentsOn,
      });
      let failures = 0;
      for (const name of toDelete) {
        try {
          await adapter.remove(name);
        } catch (err) {
          failures += 1;
          console.warn('Auto backup prune failed:', name, err);
        }
      }
      return failures > 0
        ? `Pulizia dei backup meno recenti non riuscita (${failures} file).`
        : null;
    } catch (err) {
      console.warn('Auto backup list failed:', err);
      return 'Impossibile leggere la cartella dei backup per la pulizia.';
    }
  };

  const runRetentionPrune = async (settings: AutoBackupSettings) => {
    const adapter = getAutoBackupStorageAdapter();
    if (!adapter) return;
    if (
      !dbReadyRef.current ||
      vaultLockedRef.current ||
      vaultCorruptRef.current ||
      isDemoModeRef.current
    ) {
      return;
    }
    const warning = await pruneAutoBackupsWithAdapter(settings, adapter, investmentsEnabledRef.current);
    const current = autoBackupMetaRef.current;
    if (warning) {
      if (current.lastPruneWarning !== warning) {
        persistAutoBackupMetaState({ ...current, lastPruneWarning: warning });
      }
    } else if (current.lastPruneWarning) {
      persistAutoBackupMetaState({ ...current, lastPruneWarning: undefined });
    }
  };
  const runRetentionPruneRef = useRef(runRetentionPrune);
  runRetentionPruneRef.current = runRetentionPrune;

  const autoBackupDirtyRef = useRef(false);
  const autoBackupBaselineReadyRef = useRef(false);

  const performAutoBackup = async (trigger: 'auto' | 'manual' | 'exit'): Promise<boolean> => {
    const adapter = getAutoBackupStorageAdapter();
    if (!adapter) return false;
    if (
      !dbReadyRef.current ||
      vaultLockedRef.current ||
      vaultCorruptRef.current ||
      isDemoModeRef.current
    ) {
      return false;
    }
    const settings = autoBackupSettingsRef.current;
    const now = new Date();
    if (trigger === 'auto') {
      if (!settings.enabled) return false;
      // ADR-060: niente backup di un caveau appena azzerato/vuoto durante il catch-up.
      if (!hasBackupableDataRef.current) return false;
      if (!isAutoBackupDue(autoBackupMetaRef.current, now, settings.frequency)) return false;
    } else if (trigger === 'exit') {
      if (!settings.enabled || !settings.backupOnExitIfChanged) return false;
      if (!hasBackupableDataRef.current || !autoBackupDirtyRef.current) return false;
    }
    const attemptIso = now.toISOString();
    let nextMeta: AutoBackupMeta = {
      ...autoBackupMetaRef.current,
      lastAttemptAt: attemptIso,
      lastError: undefined,
      lastPruneWarning: undefined,
      lastInvestmentsWarning: undefined,
    };
    try {
      cancelPendingSave();
      await persistState(buildPersistedState());
      const bytes = await exportDatabaseBytes();
      const vaultName = buildBackupFilename('vault', now, 'auto');
      const savedVault = await adapter.save(bytes, vaultName, 'application/octet-stream');
      nextMeta = {
        ...nextMeta,
        lastSuccessDate: getLocalDayKey(now),
        lastSuccessAt: now.toISOString(),
        lastVaultFilename: savedVault.filename,
      };
      // Salviamo subito il successo del caveau: un errore successivo (JSON investimenti
      // o pulizia) non deve far ripetere il backup del giorno.
      autoBackupDirtyRef.current = false;
      persistAutoBackupMetaState(nextMeta);

      if (settings.includeInvestmentsJson && investmentsEnabledRef.current) {
        try {
          const payload = JSON.stringify(
            {
              version: 1,
              exportedAt: now.toISOString(),
              brokers: brokersRef.current,
              assets: assetsRef.current,
            },
            null,
            2
          );
          const invBytes = new TextEncoder().encode(payload);
          const invName = buildBackupFilename('investments', now, 'auto');
          const savedInv = await adapter.save(invBytes, invName, 'application/json');
          nextMeta = { ...nextMeta, lastInvestmentsFilename: savedInv.filename };
          persistAutoBackupMetaState(nextMeta);
        } catch (err) {
          console.error('Auto investments backup failed:', err);
          const msg =
            err instanceof Error && err.message ? err.message : 'esportazione non riuscita.';
          nextMeta = {
            ...nextMeta,
            lastInvestmentsWarning: `Backup automatico investimenti non riuscito: ${msg}`,
          };
          persistAutoBackupMetaState(nextMeta);
        }
      }

      const pruneWarning = await pruneAutoBackupsWithAdapter(
        settings,
        adapter,
        investmentsEnabledRef.current
      );
      if (pruneWarning) {
        nextMeta = { ...nextMeta, lastPruneWarning: pruneWarning };
        persistAutoBackupMetaState(nextMeta);
      }
      return true;
    } catch (err) {
      console.error('Auto backup failed:', err);
      const message =
        err instanceof Error && err.message ? err.message : 'Backup automatico non riuscito.';
      persistAutoBackupMetaState({ ...nextMeta, lastError: message });
      return false;
    }
  };
  const performAutoBackupRef = useRef(performAutoBackup);
  performAutoBackupRef.current = performAutoBackup;

  const autoBackupAutoQueuedRef = useRef(false);
  const handleRunAutoBackupNow = () => {
    if (!autoBackupAvailable) return;
    if (autoBackupPendingCountRef.current > 0) return;
    if (autoBackupManualFeedbackRef.current) return;
    autoBackupManualFeedbackRef.current = true;
    if (autoBackupFeedbackTimerRef.current) {
      window.clearTimeout(autoBackupFeedbackTimerRef.current);
      autoBackupFeedbackTimerRef.current = null;
    }
    setAutoBackupManualFeedback('running');
    void enqueueAutoBackupTask(async () => {
      let ok = false;
      try {
        await withMinimumBusyDuration(async () => {
          ok = await performAutoBackupRef.current('manual');
        });
      } catch (err) {
        console.error('Manual backup failed:', err);
        ok = false;
      }
      autoBackupManualFeedbackRef.current = false;
      setAutoBackupManualFeedback(ok ? 'success' : 'idle');
      if (ok) {
        showToast('Backup creato');
        autoBackupFeedbackTimerRef.current = window.setTimeout(() => {
          autoBackupFeedbackTimerRef.current = null;
          setAutoBackupManualFeedback('idle');
        }, SUCCESS_FEEDBACK_MS);
      } else {
        showToast('Backup non riuscito', undefined, 'error');
      }
    });
  };

  // ADR-060: rileva cambio giorno e rientro in app (visibilità/focus/resume nativo).
  useEffect(() => {
    const refreshDay = () => setCurrentDayKey(getLocalDayKey());
    const onResume = () => {
      refreshDay();
      setAutoBackupResumeTick((t) => t + 1);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        onResume();
      } else if (document.visibilityState === 'hidden') {
        if (autoBackupDirtyRef.current && !autoBackupAutoQueuedRef.current) {
          autoBackupAutoQueuedRef.current = true;
          void enqueueAutoBackupTask(async () => {
            try {
              await performAutoBackupRef.current('exit');
            } finally {
              autoBackupAutoQueuedRef.current = false;
            }
          });
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onResume);
    const intervalId = window.setInterval(refreshDay, 60_000);
    let capDisposed = false;
    let capHandle: { remove: () => Promise<void> | void } | null = null;
    if (Capacitor.isNativePlatform()) {
      const addResume = (
        CapApp as unknown as {
          addListener?: (
            event: string,
            cb: () => void
          ) => Promise<{ remove: () => Promise<void> | void }>;
        }
      ).addListener;
      if (typeof addResume === 'function') {
        void Promise.resolve(addResume.call(CapApp, 'resume', onResume))
          .then((handle) => {
            if (capDisposed) void handle?.remove?.();
            else capHandle = handle;
          })
          .catch(() => {});
      }
    }
    return () => {
      capDisposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onResume);
      window.clearInterval(intervalId);
      if (capHandle) void capHandle.remove();
    };
  }, []);

  // Segna il DB come modificato dall'ultimo backup (ignora il caricamento iniziale).
  useEffect(() => {
    if (!dbReady || vaultLocked || vaultCorrupt || isDemoMode) {
      autoBackupBaselineReadyRef.current = false;
      return;
    }
    if (!autoBackupBaselineReadyRef.current) {
      autoBackupBaselineReadyRef.current = true;
      return;
    }
    autoBackupDirtyRef.current = true;
  }, [
    dbReady,
    vaultLocked,
    vaultCorrupt,
    isDemoMode,
    accounts,
    categories,
    payees,
    transactions,
    debtsCredits,
    recurringRules,
    brokers,
    assets,
    trash,
  ]);

  // Catch-up all'apertura/sblocco/cambio giorno/rientro secondo la frequenza scelta.
  const autoBackupDue =
    autoBackupAvailable &&
    dbReady &&
    !vaultLocked &&
    !vaultCorrupt &&
    !isDemoMode &&
    autoBackupSettings.enabled &&
    hasBackupableData &&
    isAutoBackupDue(autoBackupMeta, new Date(), autoBackupSettings.frequency);
  useEffect(() => {
    if (!autoBackupDue || autoBackupAutoQueuedRef.current) return;
    autoBackupAutoQueuedRef.current = true;
    void enqueueAutoBackupTask(async () => {
      try {
        await performAutoBackupRef.current('auto');
      } finally {
        autoBackupAutoQueuedRef.current = false;
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoBackupDue, autoBackupResumeTick, currentDayKey]);

  // Pulizia immediata quando cambiano conservazione o export investimenti.
  useEffect(() => {
    if (!autoBackupAvailable || !dbReady || vaultLocked || vaultCorrupt || isDemoMode) return;
    void enqueueAutoBackupTask(() => runRetentionPruneRef.current(autoBackupSettingsRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    autoBackupAvailable,
    dbReady,
    vaultLocked,
    vaultCorrupt,
    isDemoMode,
    autoBackupSettings.retention,
    autoBackupSettings.includeInvestmentsJson,
  ]);

  const clearSensitiveDomainState = () => {
    setAccounts([]);
    setCategories([]);
    setPayees([]);
    setTransactions([]);
    setDebtsCredits([]);
    setRecurringRules([]);
    setBrokers([]);
    setAssets([]);
    setValuations([]);
    setTrash([]);
    setEulerpoolApiKey('');
    setLastPriceAttemptAt(undefined);
    setLastPriceSyncAt(undefined);
    setLastPriceSyncError(undefined);
    setMobileMenuOpen(false);
    setFabOpen(false);
    setQuickAddOpen(false);
    setEditingTransaction(null);
    setCustomizeOpen(false);
    setAccountModalOpen(false);
    setEditingAccount(null);
    setReconcileTarget(null);
    setPlannedModalOpen(false);
    setEditingRule(null);
    setBrokerModalOpen(false);
    setEditingBroker(null);
    setAssetModalOpen(false);
    setEditingAsset(null);
    setFiltersModalOpen(false);
    setTxYearPickerOpen(false);
    setPrivacyMode(false);
    setToast(null);
    setBackupImportRequest(null);
    setBackupImportError(null);
    pendingUnlockStateRef.current = null;
  };

  const handleEnableVaultPassword = async (password: string) => {
    cancelPendingSave();
    await persistState(buildPersistedState());
    await enableVaultEncryption(password);
    setVaultEncrypted(true);
  };

  const handleChangeVaultPassword = async (currentPassword: string, nextPassword: string) => {
    cancelPendingSave();
    await persistState(buildPersistedState());
    await changeVaultPassword(currentPassword, nextPassword);
    setVaultEncrypted(true);
    showToast('Password aggiornata');
  };

  const handleDisableVaultPassword = async (currentPassword: string) => {
    cancelPendingSave();
    await persistState(buildPersistedState());
    await disableVaultEncryption(currentPassword);
    setVaultEncrypted(false);
    showToast('Password disattivata');
  };

  const handleLockVault = async () => {
    if (lockingRef.current) return;
    lockingRef.current = true;
    try {
      cancelPendingSave();
      try {
        await persistState(buildPersistedState());
      } catch (err) {
        // Non bloccare il caveau se il salvataggio fallisce: si perderebbero
        // le modifiche non ancora persistite. L'utente può riprovare.
        console.error('Persist before lock failed:', err);
        lastActivityRef.current = Date.now();
        showToast('Blocco non riuscito: salvataggio dati non riuscito.', undefined, 'error');
        return;
      }
      await lockVault();
      setDbReady(false);
      clearSensitiveDomainState();
      setVaultLocked(true);
    } finally {
      lockingRef.current = false;
    }
  };
  lockVaultRef.current = handleLockVault;

  // ADR-043: blocco automatico dopo inattività o rientro dal background.
  useEffect(() => {
    if (!dbReady || vaultLocked || !vaultEncrypted || autoLockMinutes <= 0) return;
    const timeoutMs = getAutoLockTimeoutMs(autoLockMinutes);
    lastActivityRef.current = Date.now();
    const onActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const activityEvents: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'mousemove'];
    activityEvents.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }));
    const check = () => {
      if (isAutoLockElapsed(lastActivityRef.current, Date.now(), autoLockMinutes)) {
        void lockVaultRef.current();
      }
    };
    const intervalId = window.setInterval(check, Math.max(1000, Math.min(15000, Math.floor(timeoutMs / 4))));
    const onVisibility = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      activityEvents.forEach((ev) => window.removeEventListener(ev, onActivity));
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dbReady, vaultLocked, vaultEncrypted, autoLockMinutes]);

  // Android hardware/gesture Back button: close open overlays/drawer first, then go back to Dashboard
  const backStateRef = useRef({
    exportDialogOpen: Boolean(exportOutcome),
    mobileMenuOpen,
    fabOpen,
    quickAddOpen,
    accountModalOpen,
    reconcileOpen: Boolean(reconcileTarget),
    plannedModalOpen,
    brokerModalOpen,
    assetModalOpen,
    customizeOpen,
    filtersModalOpen,
    txYearPickerOpen,
    view,
  });
  backStateRef.current = {
    exportDialogOpen: Boolean(exportOutcome),
    mobileMenuOpen,
    fabOpen,
    quickAddOpen,
    accountModalOpen,
    reconcileOpen: Boolean(reconcileTarget),
    plannedModalOpen,
    brokerModalOpen,
    assetModalOpen,
    customizeOpen,
    filtersModalOpen,
    txYearPickerOpen,
    view,
  };

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    let handlePromise: Promise<{ remove: () => Promise<void> }> | null = null;
    handlePromise = CapApp.addListener('backButton', () => {
      const s = backStateRef.current;
      if (document.querySelector('[data-picker-open="true"]')) {
        window.dispatchEvent(new Event('sentinel-close-picker'));
      } else if (document.querySelector('[data-payee-modal="true"]')) {
        window.dispatchEvent(new Event('sentinel-close-payee-modal'));
      } else if (s.exportDialogOpen) {
        setExportOutcome(null);
      } else if (s.mobileMenuOpen) {
        setMobileMenuOpen(false);
      } else if (s.filtersModalOpen) {
        setFiltersModalOpen(false);
      } else if (s.txYearPickerOpen) {
        setTxYearPickerOpen(false);
      } else if (s.quickAddOpen) {
        setQuickAddOpen(false);
      } else if (s.accountModalOpen) {
        setAccountModalOpen(false);
      } else if (s.reconcileOpen) {
        setReconcileTarget(null);
      } else if (s.plannedModalOpen) {
        setPlannedModalOpen(false);
      } else if (s.brokerModalOpen) {
        setBrokerModalOpen(false);
      } else if (s.assetModalOpen) {
        setAssetModalOpen(false);
      } else if (s.customizeOpen) {
        setCustomizeOpen(false);
      } else if (s.fabOpen) {
        setFabOpen(false);
      } else if (s.view !== 'dashboard') {
        setView('dashboard');
      } else {
        void CapApp.exitApp();
      }
    });
    return () => {
      disposed = true;
      if (handlePromise && disposed) {
        void handlePromise.then((h) => h.remove());
      }
    };
  }, []);

  // ADR-047: ripristino backup dalla schermata di blocco (stessa logica della modale password).
  const handleRestoreBackupFromLock = async (bytes: Uint8Array): Promise<string | null> => {
    cancelPendingSave();
    try {
      const loaded = await importSentinelBackupBytes(bytes, makeDemoSeed());
      setBackupImportRequest(null);
      setBackupImportError(null);
      finalizeLoadedState(loaded);
      showToast('Backup ripristinato');
      return null;
    } catch (err) {
      if (err instanceof VaultPasswordRequiredError) {
        setBackupImportError(null);
        setBackupImportRequest(bytes);
        return null;
      }
      if (err instanceof VaultPasswordError) {
        setBackupImportError('Password non corretta.');
        setBackupImportRequest(bytes);
        return null;
      }
      console.warn('Backup import from lock failed:', err);
      return 'File di backup non valido';
    }
  };

  // ADR-047: azzeramento esplicito del caveau bloccato (password dimenticata).
  const handleWipeVaultFromLock = async (): Promise<string | null> => {
    try {
      cancelPendingSave();
      setBackupImportRequest(null);
      setBackupImportError(null);
      const seed = await resetLocalVault(makeDemoSeed());
      pendingUnlockStateRef.current = null;
      finalizeLoadedState(seed);
      return null;
    } catch (err) {
      console.error('Vault reset failed:', err);
      return 'Impossibile azzerare il caveau. Riprova.';
    }
  };

  // ADR-047: download della copia grezza del caveau corrotto prima del reset.
  const handleDownloadCorruptVault = async (): Promise<string | null> => {
    let shareBytes: Uint8Array | null = null;
    let shareName = '';
    try {
      const bytes = await exportRawVaultBytes();
      if (!bytes || bytes.byteLength === 0) return 'Nessun file di caveau da salvare.';
      shareBytes = bytes;
      const stamp = getLocalIsoDate();
      const filename = `sentinel-wealth-corrotta-${stamp}.vault`;
      shareName = filename;
      const saved = await saveVaultFile(bytes, filename, 'application/octet-stream');
      if (saved.mode === 'native') {
        setExportOutcome({
          tone: 'success',
          title: 'Copia grezza salvata',
          description: 'Conservala prima di procedere con il ripristino del caveau.',
          filename: saved.filename,
          location: saved.location,
          sizeBytes: saved.sizeBytes,
          onShare: () => shareVaultFile(bytes, saved.filename),
          shareLabel: saved.platform === 'desktop' ? 'Apri cartella' : undefined,
        });
      } else {
        setExportOutcome({
          tone: 'success',
          title: 'Copia grezza scaricata',
          description: 'Download avviato dal browser. Controlla la cartella Download.',
          filename,
          sizeBytes: saved.sizeBytes,
        });
      }
      return null;
    } catch (err) {
      console.error('Corrupt vault export failed:', err);
      const message =
        err instanceof Error && err.message ? err.message : 'Impossibile salvare il file del caveau.';
      const fallbackBytes = shareBytes;
      if (fallbackBytes) {
        setExportOutcome({
          tone: 'error',
          title: 'Salvataggio copia grezza non riuscito',
          description: message,
          filename: shareName,
          onShare: () => shareVaultFile(fallbackBytes, shareName),
          shareLabel: isTauriRuntime() ? 'Apri cartella' : 'Condividi invece',
        });
      }
      return message;
    }
  };

  // ADR-047: reset confermato del caveau corrotto (solo dopo azione esplicita).
  const handleResetCorruptVault = async (): Promise<string | null> => {
    try {
      cancelPendingSave();
      const seed = await resetLocalVault(makeDemoSeed());
      finalizeLoadedState(seed);
      setVaultCorrupt(false);
      return null;
    } catch (err) {
      console.error('Corrupt vault reset failed:', err);
      return 'Impossibile ricreare il caveau. Riprova.';
    }
  };

  const handleExportBackup = async (customName?: string): Promise<boolean> => {
    setExportOutcome(null);
    let shareBytes: Uint8Array | null = null;
    let shareName = '';
    try {
      cancelPendingSave();
      await persistState(buildPersistedState());
      const bytes = await exportDatabaseBytes();
      shareBytes = bytes;
      const now = new Date();
      // ADR-060: nome personalizzato facoltativo; vuoto → nome automatico con data/ora locale.
      const resolvedName = resolveManualExportFilename(customName, 'vault', now);
      const filename = resolvedName.ok
        ? resolvedName.filename
        : buildBackupFilename('vault', now, 'manual');
      shareName = filename;
      const encrypted = isVaultEncryptionActive();
      const saved = await saveVaultFile(bytes, filename, 'application/octet-stream');
      if (saved.mode === 'native') {
        setExportOutcome({
          tone: 'success',
          title: encrypted ? 'Backup cifrato esportato' : 'Backup esportato',
          description: 'Il file è pronto nella cartella Documenti e può essere sincronizzato o condiviso.',
          filename: saved.filename,
          location: saved.location,
          sizeBytes: saved.sizeBytes,
          onShare: () => shareVaultFile(bytes, saved.filename),
          shareLabel: saved.platform === 'desktop' ? 'Apri cartella' : undefined,
        });
      } else {
        setExportOutcome({
          tone: 'success',
          title: encrypted ? 'Backup cifrato esportato' : 'Backup esportato',
          description: 'Download avviato dal browser. Controlla la cartella Download.',
          filename,
          sizeBytes: saved.sizeBytes,
        });
      }
      return true;
    } catch (err) {
      console.error('Backup export failed:', err);
      const fallbackBytes = shareBytes;
      setExportOutcome({
        tone: 'error',
        title: 'Esportazione non riuscita',
        description: err instanceof Error && err.message ? err.message : 'Impossibile salvare il backup.',
        filename: fallbackBytes ? shareName : undefined,
        onShare: fallbackBytes ? () => shareVaultFile(fallbackBytes, shareName) : undefined,
        shareLabel: 'Condividi invece',
      });
      return false;
    }
  };

  const handleImportSentinelBackup = async (bytes: Uint8Array): Promise<boolean> => {
    cancelPendingSave();
    try {
      const loaded = await importSentinelBackupBytes(bytes, makeDemoSeed());
      finalizeLoadedState(loaded);
      setVaultEncrypted(isVaultEncryptionActive());
      showToast('Backup ripristinato');
      return true;
    } catch (err) {
      if (err instanceof VaultPasswordRequiredError) {
        setBackupImportError(null);
        setBackupImportRequest(bytes);
        return false;
      }
      if (err instanceof VaultPasswordError) {
        setBackupImportError('Password non corretta.');
        setBackupImportRequest(bytes);
        return false;
      }
      console.warn('Backup import failed:', err);
      showToast('File di backup non valido', undefined, 'error');
      return false;
    }
  };

  const handleSubmitBackupPassword = async (password: string) => {
    if (!backupImportRequest || backupImportBusy) return;
    cancelPendingSave();
    setBackupImportBusy(true);
    setBackupImportError(null);
    try {
      const loaded = await importSentinelBackupBytes(backupImportRequest, makeDemoSeed(), password);
      finalizeLoadedState(loaded);
      setVaultEncrypted(isVaultEncryptionActive());
      setBackupImportRequest(null);
      setBackupImportError(null);
      showToast('Backup ripristinato');
    } catch (err) {
      if (err instanceof VaultPasswordError) {
        setBackupImportError('Password non corretta.');
      } else {
        setBackupImportError(err instanceof Error ? err.message : 'File di backup non valido.');
      }
    } finally {
      setBackupImportBusy(false);
    }
  };

  const handleCancelBackupPassword = () => {
    if (backupImportBusy) return;
    setBackupImportRequest(null);
    setBackupImportError(null);
  };

  const handleExportReconciliation = async (): Promise<void> => {
    if (exportingReconciliation) return;
    setExportingReconciliation(true);
    setExportOutcome(null);
    let shareBytes: Uint8Array | null = null;
    let shareName = '';
    try {
      const now = new Date();
      const bytes = buildReconciliationXlsxBytes(accounts, accountBalances);
      const filename = buildReconciliationFilename(now);
      shareBytes = bytes;
      shareName = filename;
      const saved = await saveVaultFile(bytes, filename, XLSX_MIME_TYPE);
      if (saved.mode === 'native') {
        setExportOutcome({
          tone: 'success',
          title: 'Recap esportato',
          description: 'Il file Excel è pronto nella cartella Documenti.',
          filename: saved.filename,
          location: saved.location,
          sizeBytes: saved.sizeBytes,
          onShare: () => shareVaultFile(bytes, saved.filename),
          shareLabel: saved.platform === 'desktop' ? 'Apri cartella' : undefined,
        });
      } else {
        setExportOutcome({
          tone: 'success',
          title: 'Recap esportato',
          description: 'Il file Excel è pronto nella cartella Documenti.',
          filename,
          sizeBytes: saved.sizeBytes,
        });
      }
    } catch (err) {
      console.error('Reconciliation export failed:', err);
      const fallbackBytes = shareBytes;
      setExportOutcome({
        tone: 'error',
        title: 'Esportazione recap non riuscita',
        description:
          err instanceof Error && err.message
            ? err.message
            : 'Impossibile salvare il foglio di recap.',
        filename: fallbackBytes ? shareName : undefined,
        onShare: fallbackBytes ? () => shareVaultFile(fallbackBytes, shareName) : undefined,
        shareLabel: 'Condividi invece',
      });
    } finally {
      setExportingReconciliation(false);
    }
  };

  const handleExportInvestmentsBackup = async (customName?: string): Promise<boolean> => {
    setExportOutcome(null);
    let shareBytes: Uint8Array | null = null;
    let shareName = '';
    try {
      const now = new Date();
      const payload = JSON.stringify({ version: 1, exportedAt: now.toISOString(), brokers, assets }, null, 2);
      const bytes = new TextEncoder().encode(payload);
      shareBytes = bytes;
      // ADR-060: nome personalizzato facoltativo; vuoto → nome automatico con data/ora locale.
      const resolvedName = resolveManualExportFilename(customName, 'investments', now);
      const filename = resolvedName.ok
        ? resolvedName.filename
        : buildBackupFilename('investments', now, 'manual');
      shareName = filename;
      const saved = await saveVaultFile(bytes, filename, 'application/json');
      if (saved.mode === 'native') {
        setExportOutcome({
          tone: 'success',
          title: 'Investimenti esportati',
          description: 'Il file JSON è pronto nella cartella Documenti e può essere condiviso o archiviato.',
          filename: saved.filename,
          location: saved.location,
          sizeBytes: saved.sizeBytes,
          onShare: () => shareVaultFile(bytes, saved.filename),
          shareLabel: saved.platform === 'desktop' ? 'Apri cartella' : undefined,
        });
      } else {
        setExportOutcome({
          tone: 'success',
          title: 'Investimenti esportati',
          description: 'Download avviato dal browser. Controlla la cartella Download.',
          filename,
          sizeBytes: saved.sizeBytes,
        });
      }
      return true;
    } catch (err) {
      console.error('Investments export failed:', err);
      const fallbackBytes = shareBytes;
      setExportOutcome({
        tone: 'error',
        title: 'Esportazione investimenti non riuscita',
        description: err instanceof Error && err.message ? err.message : 'Impossibile salvare il file degli investimenti.',
        filename: fallbackBytes ? shareName : undefined,
        onShare: fallbackBytes ? () => shareVaultFile(fallbackBytes, shareName) : undefined,
        shareLabel: 'Condividi invece',
      });
      return false;
    }
  };

  const handleResetInvestments = () => {
    setBrokers([]);
    setAssets([]);
    setValuations([]);
    setTrash((prev) => prev.filter((e) => e.kind !== 'broker' && e.kind !== 'asset'));
    setLastPriceAttemptAt(undefined);
    setLastPriceSyncAt(undefined);
    setLastPriceSyncError(undefined);
    showToast('Database investimenti azzerato');
  };

  const dbStats = useMemo(
    () => ({
      accountsActive: accounts.filter((a) => a.type !== 'card' && !a.isHiddenFromTotals && !a.isArchived).length,
      accountsHidden: accounts.filter((a) => a.isHiddenFromTotals).length,
      accountsArchived: accounts.filter((a) => a.isArchived).length,
      cards: accounts.filter((a) => a.type === 'card').length,
      categories: categories.length,
      payees: payees.length,
      transactions: transactions.length,
      transfers: transactions.filter((t) => t.kind === 'transfer').length,
      planned: recurringRules.length,
      debtsCredits: debtsCredits.length,
      brokers: brokers.length,
      assets: assets.length,
    }),
    [accounts, categories, payees, transactions, recurringRules, debtsCredits, brokers, assets]
  );

  const resetTxKindFiltersPreference = () => {
    clearStoredTxKindFilters();
    setTxKindFilters([]);
  };

  const handleResetDemoData = async () => {
    const seed = makeDemoSeed();
    applyLoadedState(seed);
    resetTxKindFiltersPreference();
    const saved = await persistSnapshotNow(seed, 'Salvataggio dati demo non riuscito.');
    if (saved) showToast('Dati demo ripristinati');
  };

  const handleWipeAllData = async () => {
    const wipedCategories: Category[] = [
      { id: 'cat-reconcile', name: 'Rettifica saldo', kind: 'expense', parentId: null, icon: 'scale' },
    ];
    const nextState: PersistedState = {
      accounts: [],
      categories: wipedCategories,
      payees: [],
      transactions: [],
      debtsCredits: [],
      recurringRules: [],
      brokers: [],
      assets: [],
      valuations: [],
      trash: [],
      prefs: {
        ...buildPersistedState().prefs,
        theme,
        palette: 'yellow',
        recentTxLimit: 6,
        homeSections: DEFAULT_HOME_SECTIONS,
        budgetSortDesc: false,
        showTransfersInRecent: true,
        defaultExpenseAccountId: '',
        defaultIncomeAccountId: '',
        periodGrouping: 'month',
        payeeCategorySuggestionsEnabled: true,
        dateFormat: DEFAULT_DATE_FORMAT,
        showBankLogos: true,
        profileName: undefined,
        profileAvatarDataUrl: undefined,
        investmentsEnabled: true,
        eulerpoolApiKey: '',
        lastPriceAttemptAt: undefined,
        lastPriceSyncAt: undefined,
        lastPriceSyncError: undefined,
        autoLockMinutes: 0,
        allowTaskSwitcherPreviews: false,
        isDemoMode: false,
      },
    };
    setAccounts([]);
    setCategories(wipedCategories);
    setPayees([]);
    setTransactions([]);
    setDebtsCredits([]);
    setRecurringRules([]);
    setBrokers([]);
    setAssets([]);
    setValuations([]);
    setTrash([]);
    setEulerpoolApiKey('');
    setLastPriceAttemptAt(undefined);
    setLastPriceSyncAt(undefined);
    setLastPriceSyncError(undefined);
    setIsDemoMode(false);
    // Preferenze riportate ai default; Master Password e tema restano invariati.
    setPalette('yellow');
    setHomeSections(DEFAULT_HOME_SECTIONS);
    setRecentTxLimit(6);
    setShowTransfersInRecent(true);
    setBudgetSortDesc(false);
    setDefaultExpenseAccountId('');
    setDefaultIncomeAccountId('');
    setPeriodGrouping('month');
    setPayeeCategorySuggestionsEnabled(true);
    setDateFormatState(DEFAULT_DATE_FORMAT);
    setShowBankLogos(true);
    setProfileName('');
    setProfileAvatarDataUrl(undefined);
    setInvestmentsEnabled(true);
    setAutoLockMinutes(0);
    setAllowTaskSwitcherPreviews(false);
    applyTaskSwitcherPreviewsPreference(false);
    // ADR-050: il reset non cambia la schermata corrente (si resta in Impostazioni o nella vista aperta).
    setMobileMenuOpen(false);
    setFabOpen(false);
    setQuickAddOpen(false);
    setEditingTransaction(null);
    setCustomizeOpen(false);
    setAccountModalOpen(false);
    setEditingAccount(null);
    setReconcileTarget(null);
    setPlannedModalOpen(false);
    setEditingRule(null);
    setBrokerModalOpen(false);
    setEditingBroker(null);
    setAssetModalOpen(false);
    setEditingAsset(null);
    setFiltersModalOpen(false);
    setTxYearPickerOpen(false);
    setTxMonthFilter(null);
    setTxReturnBudgetMonth(null);
    resetTxKindFiltersPreference();
    setTxSearch('');
    setTxFilters(EMPTY_TX_FILTERS);
    setPrivacyMode(false);
    const saved = await persistSnapshotNow(nextState, 'Reset non salvato. Riprova.');
    if (saved) showToast('Reset completato');
  };

  // ---------------------------------------------------------------------------
  // ADR-037/038/039: Investimenti — CRUD broker/strumenti, lotti, valutazioni, prezzi
  // ---------------------------------------------------------------------------
  const handleSaveBroker = (broker: Broker) => {
    const exists = brokersRef.current.some((b) => b.id === broker.id);
    setBrokers((prev) => {
      const has = prev.some((b) => b.id === broker.id);
      return has ? prev.map((b) => (b.id === broker.id ? broker : b)) : [...prev, broker];
    });
    showToast(exists ? 'Broker aggiornato' : 'Broker aggiunto');
  };

  const handleDeleteBroker = (broker: Broker) => {
    if (assetsRef.current.some((a) => a.brokerId === broker.id)) {
      showToast('Sposta o elimina prima gli strumenti collegati', undefined, 'error');
      return false;
    }
    const entry: TrashEntry = {
      id: makeTrashEntryId(),
      kind: 'broker',
      deletedAt: new Date().toISOString(),
      broker,
    };
    setBrokers((prev) => prev.filter((b) => b.id !== broker.id));
    setTrash((prev) => [entry, ...prev]);
    showToast('Spostato nel Cestino', { label: 'Annulla', onClick: () => restoreTrashEntry(entry) });
    return true;
  };

  const handleSaveAsset = (asset: InvestmentAsset) => {
    const existing = assetsRef.current.find((a) => a.id === asset.id);
    const valueChanged =
      !existing ||
      existing.currentValueCents !== asset.currentValueCents ||
      existing.lastValuedAt !== asset.lastValuedAt;
    setAssets((prev) => {
      const has = prev.some((a) => a.id === asset.id);
      return has ? prev.map((a) => (a.id === asset.id ? asset : a)) : [...prev, asset];
    });
    if (valueChanged) {
      setValuations((prev) =>
        upsertAssetValuation(prev, {
          assetId: asset.id,
          valuedAt: asset.lastValuedAt,
          valueCents: asset.currentValueCents,
          source: asset.priceSource === 'auto' ? 'auto' : 'manual',
        })
      );
    }
    showToast(existing ? 'Strumento aggiornato' : 'Strumento aggiunto');
  };

  const handleDeleteAsset = (asset: InvestmentAsset) => {
    const entry: TrashEntry = {
      id: makeTrashEntryId(),
      kind: 'asset',
      deletedAt: new Date().toISOString(),
      asset,
    };
    setAssets((prev) => prev.filter((a) => a.id !== asset.id));
    setTrash((prev) => [entry, ...prev]);
    showToast('Spostato nel Cestino', { label: 'Annulla', onClick: () => restoreTrashEntry(entry) });
  };

  const handleUpdateAssetValue = (assetId: string, newValueCents: number) => {
    const entryDate = isDemoMode ? DEMO_TODAY : getLocalIsoDate();
    setAssets((prev) =>
      prev.map((a) =>
        a.id === assetId
          ? {
              ...a,
              currentValueCents: newValueCents,
              lastValuedAt: entryDate,
              priceSource: 'manual',
              lastPriceError: undefined,
            }
          : a
      )
    );
    setValuations((prev) =>
      upsertAssetValuation(prev, {
        assetId,
        valuedAt: entryDate,
        valueCents: newValueCents,
        source: 'manual',
      })
    );
    showToast('Valore aggiornato');
  };

  const syncEtfPrices = async (force: boolean) => {
    if (priceSyncingRef.current) return;
    if (!investmentsEnabledRef.current) return;
    const apiKey = eulerpoolApiKeyRef.current.trim();
    if (!apiKey) {
      if (force) {
        showToast('Inserisci la chiave API Eulerpool in Impostazioni → Database → Investimenti', undefined, 'error');
      }
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (force) showToast('Sei offline: impossibile aggiornare i prezzi', undefined, 'error');
      return;
    }
    const realToday = getLocalIsoDate();
    const etfAssets = assetsRef.current.filter(
      (a) => a.assetClass === 'etf' && a.isin && isValidIsin(normalizeIsin(a.isin))
    );
    if (etfAssets.length === 0) {
      if (force) showToast('Nessun ETF con ISIN valido da aggiornare', undefined, 'error');
      return;
    }
    const targets = force
      ? etfAssets
      : etfAssets.filter((a) => !a.lastPriceSyncAt || a.lastPriceSyncAt.slice(0, 10) < realToday);
    if (targets.length === 0) {
      if (force) showToast('Prezzi ETF già aggiornati oggi');
      return;
    }

    priceSyncingRef.current = true;
    setPriceSyncing(true);
    const attemptAt = new Date().toISOString();
    setLastPriceAttemptAt(attemptAt);

    const successes: Array<{ assetId: string; valueCents: number; quoteDate: string }> = [];
    const failures: Array<{ assetId: string; message: string }> = [];

    for (const asset of targets) {
      // Rilegge l'asset più recente per usare la quantità aggiornata.
      const latestAsset = assetsRef.current.find((a) => a.id === asset.id) ?? asset;
      const result = await fetchEulerpoolEtfQuote({
        isin: latestAsset.isin,
        apiKey,
        quoteCurrency: latestAsset.quoteCurrency ?? 'EUR',
      });
      if (result.ok) {
        const quantity = latestAsset.quantity ?? 0;
        successes.push({
          assetId: latestAsset.id,
          valueCents: Math.round(result.priceCents * quantity),
          quoteDate: result.quoteDate,
        });
      } else {
        failures.push({ assetId: latestAsset.id, message: result.message });
      }
    }

    const finishedAt = new Date().toISOString();
    if (successes.length > 0) {
      const successByAsset = new Map(successes.map((s) => [s.assetId, s]));
      setAssets((prev) =>
        prev.map((a) => {
          const s = successByAsset.get(a.id);
          if (!s) return a;
          return {
            ...a,
            currentValueCents: s.valueCents,
            lastValuedAt: s.quoteDate,
            priceSource: 'auto',
            lastPriceSyncAt: finishedAt,
            lastPriceError: undefined,
          };
        })
      );
      setValuations((prev) => {
        let next = prev;
        for (const s of successes) {
          next = upsertAssetValuation(next, {
            assetId: s.assetId,
            valuedAt: s.quoteDate,
            valueCents: s.valueCents,
            source: 'auto',
          });
        }
        return next;
      });
      setLastPriceSyncAt(finishedAt);
      setLastPriceSyncError(undefined);
    }
    if (failures.length > 0) {
      const failureByAsset = new Map(failures.map((f) => [f.assetId, f.message]));
      setAssets((prev) =>
        prev.map((a) => {
          const msg = failureByAsset.get(a.id);
          // ADR-039: marca comunque il tentativo del giorno (cache giornaliera per strumento).
          return msg ? { ...a, lastPriceError: msg, lastPriceSyncAt: finishedAt } : a;
        })
      );
    }
    if (successes.length === 0 && failures.length > 0) {
      setLastPriceSyncError(failures[0].message);
    }

    priceSyncingRef.current = false;
    setPriceSyncing(false);

    if (successes.length > 0 && failures.length === 0) {
      showToast(`Prezzi aggiornati per ${successes.length} ETF`);
    } else if (successes.length > 0) {
      showToast(
        `Prezzi aggiornati per ${successes.length} ETF · ${failures.length} non aggiornat${failures.length === 1 ? 'o' : 'i'} (fallback manuale)`,
        undefined,
        'error'
      );
    } else if (failures.length > 0) {
      showToast('Aggiornamento prezzi non riuscito: mantenuti i valori salvati', undefined, 'error');
    }
  };

  const syncPricesRef = useRef(syncEtfPrices);
  syncPricesRef.current = syncEtfPrices;

  const handleRefreshPrices = () => {
    void syncPricesRef.current(true);
  };

  // ADR-039: sync automatico all'avvio, al ritorno online o quando cambia la chiave;
  // una sola volta al giorno per strumento (cache tramite lastPriceSyncAt).
  const autoSyncStampRef = useRef<string | null>(null);
  useEffect(() => {
    if (!dbReady || !investmentsEnabled || offline) return;
    const key = eulerpoolApiKey.trim();
    if (!key) return;
    const realToday = getLocalIsoDate();
    const targets = assetsRef.current.filter(
      (a) =>
        a.assetClass === 'etf' &&
        a.isin &&
        isValidIsin(normalizeIsin(a.isin)) &&
        (!a.lastPriceSyncAt || a.lastPriceSyncAt.slice(0, 10) < realToday)
    );
    if (targets.length === 0) return;
    const stamp = `${key}|${targets.map((t) => t.id).join(',')}`;
    if (autoSyncStampRef.current === stamp) return;
    autoSyncStampRef.current = stamp;
    void syncPricesRef.current(false);
  }, [dbReady, investmentsEnabled, offline, eulerpoolApiKey, assets]);

  const handleSaveEulerpoolApiKey = (key: string) => {
    const clean = key.trim();
    eulerpoolApiKeyRef.current = clean;
    setEulerpoolApiKey(clean);
    setLastPriceSyncError(undefined);
    autoSyncStampRef.current = null;
    if (clean) {
      showToast('Chiave API Eulerpool salvata');
      void syncPricesRef.current(true);
    } else {
      showToast('Chiave API Eulerpool rimossa');
    }
  };

  const handleDeleteInvestmentsData = () => {
    setBrokers([]);
    setAssets([]);
    setValuations([]);
    setTrash((prev) => prev.filter((e) => e.kind !== 'broker' && e.kind !== 'asset'));
    eulerpoolApiKeyRef.current = '';
    setEulerpoolApiKey('');
    setLastPriceAttemptAt(undefined);
    setLastPriceSyncAt(undefined);
    setLastPriceSyncError(undefined);
    autoSyncStampRef.current = null;
    showToast('Dati investimenti eliminati');
  };

  const handleToggleInvestments = () => {
    const next = !investmentsEnabledRef.current;
    investmentsEnabledRef.current = next;
    setInvestmentsEnabled(next);
    showToast(next ? 'Modulo Investimenti attivato' : 'Modulo Investimenti disattivato');
  };

  /** ADR-088: applica in blocco la bozza di Personalizza Home (solo con "Fatto"). */
  const handleApplyHomeCustomization = (next: HomeCustomizationDraft) => {
    setHomeSections(normalizeHomeSections(next.sections));
    setRecentTxLimit(next.recentTxLimit);
    setAccounts((prev) => {
      const pinned = new Set(next.pinnedAccountIds);
      const updated = prev.map((a) => ({ ...a, isPinned: pinned.has(a.id) }));
      for (let i = 0; i < next.pinnedAccountIds.length; i++) {
        const targetId = next.pinnedAccountIds[i];
        const currentPinned = updated.filter((a) => a.isPinned).map((a) => a.id);
        if (currentPinned[i] === targetId) continue;
        const fromIdx = updated.findIndex((a) => a.id === targetId);
        const toIdx = updated.findIndex((a) => a.id === currentPinned[i]);
        if (fromIdx === -1 || toIdx === -1) continue;
        const [item] = updated.splice(fromIdx, 1);
        updated.splice(toIdx, 0, item);
      }
      return updated;
    });
  };

  /** ADR-034/065: riordino touch dei conti con spostamento atomico del blocco conto+Pocket. */
  const handleMoveAccount = (accountId: string, delta: number, visibleIds: string[]) => {
    setAccounts((prev) => {
      const target = prev.find((a) => a.id === accountId);
      if (!target) return prev;
      return target.parentAccountId
        ? movePocketAccount(prev, accountId, delta, visibleIds)
        : moveAccountBlock(prev, accountId, delta, visibleIds);
    });
  };

  /** Riordino touch degli strumenti all'interno del proprio broker. */
  const handleMoveAsset = (assetId: string, delta: number) => {
    setAssets((prev) => {
      const target = prev.find((a) => a.id === assetId);
      if (!target) return prev;
      const siblings = prev.filter((a) => a.brokerId === target.brokerId);
      const fromIdx = siblings.findIndex((a) => a.id === assetId);
      const toIdx = fromIdx + delta;
      if (fromIdx < 0 || toIdx < 0 || toIdx >= siblings.length) return prev;
      const reordered = [...siblings];
      const [item] = reordered.splice(fromIdx, 1);
      reordered.splice(toIdx, 0, item);
      let cursor = 0;
      return prev
        .map((a) => (a.brokerId === target.brokerId ? reordered[cursor++] : a))
        .map((a, idx) => ({ ...a, sortOrder: idx }));
    });
  };

  const handleUpdateCategory = (previous: Category, updated: Category) => {
    const result = validateCategoryUpdate(categories, previous.id, {
      name: updated.name,
      kind: updated.kind,
      parentId: updated.parentId,
      icon: updated.icon,
    });
    if (!result.ok) {
      showToast(result.error, undefined, 'error');
      return;
    }
    const nextCategory = result.category;
    setCategories((prev) => prev.map((c) => (c.id === nextCategory.id ? nextCategory : c)));
    setTransactions((prev) => propagateCategoryUpdate(previous, nextCategory, prev, []).transactions);
    setRecurringRules((prev) => propagateCategoryUpdate(previous, nextCategory, [], prev).recurringRules);
    showToast('Categoria aggiornata');
  };

  const handleToggleTaskSwitcherPreviews = () => {
    if (!taskSwitcherPreviewsSupported) return;
    const next = !allowTaskSwitcherPreviews;
    setAllowTaskSwitcherPreviews(next);
    applyTaskSwitcherPreviewsPreference(next);
    showToast(next ? 'Anteprime multitasking attivate' : 'Anteprime multitasking disattivate');
  };

  const viewTitle: Record<AppView, string> = {
    dashboard: 'Dashboard',
    calendar: 'Calendario',
    movements: 'Transazioni',
    budget: 'Bilancio',
    planned: 'Pianificate',
    investments: 'Investimenti',
    accounts: 'Conti',
    cards: 'Carte di Credito',
    debts_credits: 'Crediti e Debiti',
    settings: 'Impostazioni',
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <div className="flex items-center gap-2.5">
            <img
              src={BRAND.logoUrl}
              alt={BRAND.name}
              className="h-8 w-8 shrink-0 rounded-lg object-contain p-[3px]"
              style={{ backgroundColor: '#1A2438', border: '1px solid var(--border-hairline)' }}
            />
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {BRAND.name}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] lg:hidden"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Chiudi menu"
          >
            <X size={20} strokeWidth={1.6} />
          </button>
        </div>

        <nav aria-label="Navigazione principale">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="relative flex min-h-[46px] w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-[16px] font-medium lg:min-h-0 lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[15px]"
            style={{
              borderRadius: 'var(--radius-sm)',
              backgroundColor: view === 'dashboard' ? 'var(--bg-elevated)' : 'transparent',
              color: view === 'dashboard' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            {view === 'dashboard' && (
              <span
                aria-hidden="true"
                className="h-4 w-[3px] shrink-0 rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
            )}
            <span style={{ color: 'var(--chart-investments)' }}>
              <LayoutDashboard size={18} strokeWidth={1.65} />
            </span>
            Dashboard
          </button>

          <div className="mt-1.5 space-y-1 lg:mt-1 lg:space-y-0.5">
            {SECONDARY_NAV.filter((item) => investmentsEnabled || item.id !== 'investments').map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className="relative flex min-h-[46px] w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-[16px] font-medium lg:min-h-0 lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[15px]"
                  style={{
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="h-4 w-[3px] shrink-0 rounded-full"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    />
                  )}
                  <span style={{ color: active ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                    {item.icon}
                  </span>
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="hairline-t pt-4">
          <button
            type="button"
            onClick={() => navigateTo('settings')}
            className="relative flex min-h-[46px] w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-[16px] font-medium lg:min-h-0 lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-[15px]"
            style={{
              borderRadius: 'var(--radius-sm)',
              backgroundColor: view === 'settings' ? 'var(--bg-elevated)' : 'transparent',
              color: view === 'settings' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            {view === 'settings' && (
              <span
                aria-hidden="true"
                className="h-4 w-[3px] shrink-0 rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
            )}
            <Settings
              size={18}
              strokeWidth={1.6}
              style={{ color: view === 'settings' ? 'var(--accent-primary)' : 'var(--text-muted)' }}
            />
            Impostazioni
          </button>
        </div>
      </div>

      {/* Footer profilo utente: avatar con cornice palette + nome + versione app (Opzione A) */}
      <div className="hairline-t pt-2.5">
        <button
          type="button"
          data-sidebar-profile
          onClick={() => navigateTo('settings')}
          className="m3-pressable flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--bg-elevated)] lg:px-2.5"
        >
          <span
            className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full"
            style={{
              border: '2.5px solid var(--accent-primary)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-muted)',
            }}
          >
            {profileAvatarDataUrl ? (
              <img
                src={profileAvatarDataUrl}
                alt={profileName.trim() || 'Profilo'}
                className="h-full w-full object-cover"
              />
            ) : (
              <UserRound size={22} strokeWidth={1.7} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div
              className="truncate text-[15px] font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              {profileName.trim() || 'Profilo'}
            </div>
            <div className="truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {isDemoMode ? 'Dati demo · SQLite' : installedVersionLabel}
            </div>
          </div>
        </button>
      </div>
    </div>
  );

  const isChartVisible = homeSections.some((s) => s.id === 'chart' && s.enabled);
  // ADR-040: con modulo OFF le voci broker/strumenti nel Cestino sono nascoste ma preservate.
  const visibleTrash = investmentsEnabled
    ? trash
    : trash.filter((e) => e.kind !== 'broker' && e.kind !== 'asset');

  const renderHomeSection = (id: HomeSectionId) => {
    if (id === 'heatmap') {
      return (
        <MonthlyHeatmap
          key="heatmap"
          transactions={visibleTransactions}
          todayIso={todayIso}
          privacyMode={privacyMode}
          colorScheme={heatmapColorScheme}
        />
      );
    }
    if (id === 'monthCashflow') {
      return (
        <MonthlyCashflowWidget
          key="monthCashflow"
          transactions={visibleTransactions}
          todayIso={todayIso}
          privacyMode={privacyMode}
        />
      );
    }
    if (id === 'netWorth') {
      return (
        <section key="netWorth" aria-label="Patrimonio netto" className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Patrimonio netto
            </span>
            <button
              type="button"
              onClick={() => setPrivacyMode((p) => !p)}
              aria-label={privacyMode ? 'Mostra importi' : 'Nascondi importi'}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-surface)] sm:h-6 sm:w-6"
              style={{ color: privacyMode ? 'var(--accent-primary)' : 'var(--text-muted)' }}
            >
              {privacyMode ? <EyeOff size={16} strokeWidth={1.6} className="sm:h-[14px] sm:w-[14px]" /> : <Eye size={16} strokeWidth={1.6} className="sm:h-[14px] sm:w-[14px]" />}
            </button>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <div
              className="relative inline-grid text-[32px] font-semibold leading-tight tracking-tight tabular-nums sm:text-[40px]"
              style={{ color: 'var(--text-primary)' }}
            >
              <span className={`col-start-1 row-start-1 ${privacyMode ? 'invisible' : ''}`} aria-hidden={privacyMode}>
                <FormattedAmount cents={netWorthCents} />
              </span>
              {privacyMode && (
                <span className="col-start-1 row-start-1 flex items-center" aria-label="Importo nascosto">
                  {formatEur(netWorthCents, { masked: true })}
                </span>
              )}
            </div>
            {isChartVisible && (
              <div
                className="relative inline-grid text-sm font-medium tabular-nums"
                style={{
                  color: deltaFromBaselineCents >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)',
                }}
              >
                <span
                  className={`col-start-1 row-start-1 inline-flex items-center gap-1.5 ${privacyMode ? 'invisible' : ''}`}
                  aria-hidden={privacyMode}
                >
                  <span>{formatEur(deltaFromBaselineCents, { signed: true })}</span>
                  <span>({formatPct(deltaFromBaselinePct)})</span>
                </span>
                {privacyMode && (
                  <span className="col-start-1 row-start-1 inline-flex items-center gap-1.5" aria-label="Variazione nascosta">
                    <span>{formatEur(deltaFromBaselineCents, { signed: true, masked: true })}</span>
                    <span>(•••%)</span>
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs leading-none tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            <span className="inline-flex min-h-6 items-center gap-1">
              <span>Liquidità</span>
              <span className="relative inline-grid">
                <span className={`col-start-1 row-start-1 ${privacyMode ? 'invisible' : ''}`} aria-hidden={privacyMode}>
                  <FormattedAmount cents={liveLiquidityCents} decimalClassName="text-[0.78em] opacity-60 font-medium" />
                </span>
                {privacyMode && (
                  <span className="col-start-1 row-start-1">
                    {formatEur(liveLiquidityCents, { masked: true })}
                  </span>
                )}
              </span>
            </span>
            {investmentsEnabled && (
              <button
                type="button"
                data-home-investments
                onClick={() => navigateTo('investments')}
                title="Apri il modulo Investimenti"
                className="inline-flex min-h-6 cursor-pointer items-center gap-1.5 rounded-md text-left hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span className="inline-flex items-center gap-1">
                  <span>Investimenti</span>
                  <span className="relative inline-grid">
                    <span className={`col-start-1 row-start-1 ${privacyMode ? 'invisible' : ''}`} aria-hidden={privacyMode}>
                      <FormattedAmount cents={investmentsTotalCents} decimalClassName="text-[0.78em] opacity-60 font-medium" />
                      {investmentsCostCents > 0 && (
                        <>
                          {' '}
                          <span
                            style={{
                              color:
                                investmentsDeltaCents >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)',
                            }}
                          >
                            ({formatPct(investmentsDeltaPct)})
                          </span>
                        </>
                      )}
                    </span>
                    {privacyMode && (
                      <span className="col-start-1 row-start-1">
                        {formatEur(investmentsTotalCents, { masked: true })}
                        {investmentsCostCents > 0 && (
                          <>
                            {' '}
                            <span
                              style={{
                                color:
                                  investmentsDeltaCents >= 0 ? 'var(--semantic-positive)' : 'var(--semantic-negative)',
                              }}
                            >
                              (•••%)
                            </span>
                          </>
                        )}
                      </span>
                    )}
                  </span>
                </span>
                <InvestmentsFreshnessBadge freshness={investmentsFreshness} compact />
              </button>
            )}
          </div>
        </section>
      );
    }

    if (id === 'chart') {
      return (
        <div key="chart" className="space-y-6">
          <WealthChart
            history={wealthHistory}
            baselineNetWorthCents={baselineNetWorthCents}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            showInvestments={showInvestments}
            onToggleInvestments={() => setShowInvestments((s) => !s)}
            investmentsEnabled={investmentsEnabled}
            privacyMode={privacyMode}
          />
        </div>
      );
    }

    if (id === 'monthCompare') {
      return (
        <MonthCompareStrip
          key="monthCompare"
          current={{ monthKey: monthPrefix, label: formatMonthLabel(monthPrefix), status: 'in_progress', ...currentMonthSum }}
          previous={{ monthKey: prevMonthPrefix, label: formatMonthLabel(prevMonthPrefix), status: 'closed', ...prevMonthSum }}
          onOpenBudget={openBudgetAtMonth}
        />
      );
    }

    if (id === 'accounts') {
      return (
        <section key="accounts" aria-label="Conti preferiti" className="hairline-b pb-3">
          <div className="mb-1.5 flex items-baseline justify-between">
            <h2
              className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.1em]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span
                className="inline-block h-3.5 w-[3px] rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
                aria-hidden="true"
              />
              Conti preferiti
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('accounts')}
              className="cursor-pointer text-[13px] font-medium hover:underline"
              style={{ color: 'var(--accent-primary)' }}
            >
              Vedi tutti
            </button>
          </div>
          <div className="grid grid-cols-1 gap-0 md:grid-cols-2 md:gap-y-3 lg:grid-cols-4">
            {pinnedAccounts.map((acc, idx) => {
              const bal = accountBalances.get(acc.id) ?? 0;
              const isRowStartDesktop = idx % 4 === 0;

              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => {
                    // Apre direttamente la scheda del conto/carta selezionato, restando in Home.
                    setEditingAccount(acc);
                    setAccountModalMode(acc.type === 'card' ? 'card' : 'account');
                    setAccountModalOpen(true);
                  }}
                  className={`flex min-h-[44px] cursor-pointer items-center justify-between py-2 text-left transition-colors hover:bg-[var(--bg-surface)] md:block md:min-h-0 md:py-0 ${
                    idx > 0 ? 'hairline-t md:border-t-0' : ''
                  } ${!isRowStartDesktop ? 'lg:hairline-l lg:pl-5' : ''} md:pr-4`}
                >
                  <div className="min-w-0 pr-3 md:pr-0">
                    <div className="flex items-center gap-2 text-[16px] md:gap-1.5 md:text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                      <span className="shrink-0" style={{ color: 'var(--text-secondary)' }}>
                        <AccountIcon account={acc} size={18} showBroker />
                      </span>
                      <span className="truncate font-medium md:font-normal" style={{ color: 'var(--text-primary)' }}>{acc.name}</span>
                      {acc.parentAccountId && (
                        <span
                          data-pocket-badge
                          className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                        >
                          Pocket
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right md:text-left">
                    <div
                      className="relative inline-grid text-[16px] font-semibold tabular-nums md:mt-1 md:text-[17px]"
                      style={{
                        color:
                          bal > 0
                            ? 'var(--semantic-positive)'
                            : bal < 0
                            ? 'var(--semantic-negative)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      <span className={`col-start-1 row-start-1 ${privacyMode ? 'invisible' : ''}`} aria-hidden={privacyMode}>
                        <FormattedAmount cents={bal} decimalClassName="text-[0.74em] opacity-[0.68] font-medium" />
                      </span>
                      {privacyMode && (
                        <span className="col-start-1 row-start-1 flex justify-end md:justify-start">
                          {formatEur(bal, { masked: true })}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      );
    }

    if (id === 'recentTx') {
      const recentRows = showTransfersInRecent
        ? sortedTransactions
        : sortedTransactions.filter((t) => t.kind !== 'transfer');

      return (
        <section key="recentTx" aria-label="Transazioni recenti">
          <div className="mb-1.5 flex items-baseline justify-between">
            <h2
              className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span
                className="inline-block h-3.5 w-[3px] rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
                aria-hidden="true"
              />
              Transazioni recenti
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('movements')}
              className="cursor-pointer text-xs font-medium hover:underline"
              style={{ color: 'var(--accent-primary)' }}
            >
              Vedi tutte
            </button>
          </div>
          <TransactionsTable
            transactions={recentRows}
            accounts={accounts}
            categories={categories}
            limit={recentTxLimit}
            groupBy={periodGrouping}
            showMore={false}
            onSelectTransaction={openEditTransaction}
            onDeleteTransaction={handleDeleteTransaction}
          />
        </section>
      );
    }

    return null;
  };

  if (vaultLocked) {
    return (
      <>
        <VaultLockScreen
          onSubmit={handleUnlockVault}
          onUnlocked={handleUnlockAnimationDone}
          onRestoreBackup={handleRestoreBackupFromLock}
          onWipeVault={handleWipeVaultFromLock}
        />
        <BackupPasswordModal
          open={Boolean(backupImportRequest)}
          busy={backupImportBusy}
          error={backupImportError}
          onSubmit={handleSubmitBackupPassword}
          onCancel={handleCancelBackupPassword}
        />
      </>
    );
  }

  if (vaultCorrupt) {
    return (
      <>
        <VaultRecoveryScreen
          onDownloadRaw={handleDownloadCorruptVault}
          onResetVault={handleResetCorruptVault}
        />
        <ExportResultDialog outcome={exportOutcome} onClose={() => setExportOutcome(null)} />
      </>
    );
  }

  if (bootError) {
    return (
      <div
        data-boot-error
        className="flex min-h-screen w-full items-center justify-center p-4"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        <div
          className="w-full max-w-[420px] rounded-[22px] p-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
          }}
        >
          <h1 className="text-[19px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Impossibile caricare i dati
          </h1>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Il caveau non è stato modificato. Controlla lo spazio disponibile e riprova.
          </p>
          <p className="mt-2 break-words text-xs" style={{ color: 'var(--text-muted)' }}>
            {bootError}
          </p>
          <button
            type="button"
            onClick={() => setBootAttempt((n) => n + 1)}
            className="mt-5 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
            style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
          >
            <RefreshCw size={16} strokeWidth={1.8} />
            Riprova
          </button>
        </div>
      </div>
    );
  }

  if (!dbReady) {
    return <BootSplash />;
  }

  return (
    <div className="flex min-h-full w-full" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Desktop Left Sidebar */}
      <aside className="hairline-r hidden w-[224px] shrink-0 lg:block" style={{ backgroundColor: 'var(--bg-canvas)' }}>
        {renderSidebarContent()}
      </aside>

      {/* Mobile Left Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="presentation">
          <div
            className="absolute inset-0 touch-none"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.5)' }}
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            ref={mobileMenuRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu di navigazione"
            tabIndex={-1}
            className="hairline-r fade-in relative z-10 h-full w-[280px] max-w-[82vw] overflow-y-auto overscroll-contain"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="hairline-b sticky top-0 z-20 flex h-16 items-center justify-between gap-3 px-4 sm:h-14 sm:gap-4 sm:px-6 lg:px-8"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Apri menu"
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-surface)] sm:h-8 sm:w-8 sm:rounded-md lg:hidden"
              style={{ color: 'var(--text-primary)' }}
            >
              <Menu size={22} strokeWidth={1.6} />
            </button>
            <h1 className="text-base font-semibold tracking-tight sm:text-[15px]" style={{ color: 'var(--text-primary)' }}>
              {viewTitle[view]}
            </h1>
            <span className="hidden items-center gap-1.5 text-[11px] sm:inline-flex" style={{ color: 'var(--text-muted)' }}>
              <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--semantic-positive)' }} />
              SQLite locale
            </span>
          </div>

          <div className="flex items-center gap-2">
            {view === 'dashboard' && (
              <button
                type="button"
                onClick={() => setCustomizeOpen(true)}
                aria-label="Personalizza Home"
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center gap-1.5 text-[11px] font-medium hover:bg-[var(--bg-elevated)] sm:h-auto sm:w-auto sm:px-2.5 sm:py-1"
                style={{
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                <SlidersHorizontal size={17} strokeWidth={1.6} className="sm:h-3 sm:w-3" />
                <span className="hidden sm:inline">Personalizza</span>
              </button>
            )}
            {vaultEncrypted && (
              <button
                type="button"
                data-quick-lock
                onClick={() => {
                  void handleLockVault();
                }}
                aria-label="Blocca ora"
                title="Blocca ora"
                className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl transition-colors hover:brightness-110 sm:h-8 sm:w-8 sm:rounded-md"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Lock size={18} strokeWidth={1.7} className="sm:h-[15px] sm:w-[15px]" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="inline-flex h-11 w-11 cursor-pointer items-center justify-center sm:h-8 sm:w-8 lg:hidden"
              style={{ borderRadius: 'var(--radius-sm)', color: 'var(--text-secondary)' }}
              aria-label="Cambia tema"
            >
              {theme === 'dark' ? <Sun size={20} strokeWidth={1.6} /> : <Moon size={20} strokeWidth={1.6} />}
            </button>
          </div>
        </header>

        <div className="flex flex-1">
          <main
            className={`min-w-0 flex-1 px-4 pt-3.5 pb-24 sm:px-6 sm:pt-5 lg:px-8 ${
              view === 'dashboard' ? 'lg:pb-24' : 'lg:pb-10'
            }`}
          >
            <div className="mx-auto max-w-[1080px]">
              {/* DASHBOARD */}
              {view === 'dashboard' && (
                <div className="fade-in space-y-4 sm:space-y-5">
                  {homeSections.filter((s) => s.enabled).map((s) => renderHomeSection(s.id))}
                </div>
              )}

              {view === 'calendar' && (
                <CalendarView
                  transactions={visibleTransactions}
                  recurringRules={recurringRules}
                  categories={categories}
                  accounts={accounts}
                  todayIso={todayIso}
                  onSelectTransaction={openEditTransaction}
                />
              )}

              {view === 'budget' && (
                <BudgetView
                  transactions={visibleTransactions}
                  categories={categories}
                  initialMonthKey={budgetMonthKey}
                  onClearInitialMonth={() => setBudgetMonthKey(null)}
                  onOpenMonthMovements={openMonthMovements}
                  sortDesc={budgetSortDesc}
                  onToggleSortDesc={() => setBudgetSortDesc((v) => !v)}
                />
              )}

              {view === 'planned' && (
                <PlannedView
                  rules={recurringRules}
                  accounts={accounts}
                  todayIso={todayIso}
                  onConfirmRule={handleConfirmPlanned}
                  onSkipRule={handleSkipPlanned}
                  onAddRule={() => {
                    setEditingRule(null);
                    setPlannedModalOpen(true);
                  }}
                  onEditRule={(rule) => {
                    setEditingRule(rule);
                    setPlannedModalOpen(true);
                  }}
                />
              )}

              {view === 'movements' && (
                <div className="fade-in space-y-5">
                  {txReturnBudgetMonth && (
                    <div className="hairline-b pb-3">
                      <button
                        type="button"
                        onClick={() => {
                          const target = txReturnBudgetMonth;
                          setTxReturnBudgetMonth(null);
                          setTxMonthFilter(null);
                          openBudgetAtMonth(target);
                        }}
                        className="m3-pressable inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2 py-1 text-xs font-medium hover:bg-[var(--bg-surface)]"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        <ChevronLeft size={14} strokeWidth={1.75} />
                        Torna al Bilancio ({formatMonthLabel(txReturnBudgetMonth)})
                      </button>
                    </div>
                  )}

                  {/* Centered Clickable Year Switcher (like Bilancio) */}
                  {!txMonthFilter && (
                    <div className="relative flex items-center justify-center gap-5 py-0.5">
                      <button
                        type="button"
                        disabled={txFilters.periodEnabled || txYear <= (availableTxYears[0] ?? txYear)}
                        onClick={() => {
                          setTxYear((y) => y - 1);
                          setTxYearPickerOpen(false);
                        }}
                        aria-label="Anno precedente"
                        className="m3-pressable cursor-pointer rounded-xl p-1.5 hover:bg-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-25"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ChevronLeft size={18} strokeWidth={1.75} />
                      </button>

                      <button
                        type="button"
                        disabled={txFilters.periodEnabled}
                        onClick={() => setTxYearPickerOpen((o) => !o)}
                        className="m3-pressable min-w-[78px] cursor-pointer rounded-xl px-3 py-1 text-center text-xl font-semibold tracking-tight tabular-nums hover:bg-[var(--bg-surface)] disabled:cursor-default disabled:opacity-45"
                        style={{ color: 'var(--text-primary)' }}
                        title="Clicca per scegliere un anno"
                      >
                        {txYear}
                      </button>

                      <button
                        type="button"
                        disabled={txFilters.periodEnabled || txYear >= (availableTxYears[availableTxYears.length - 1] ?? txYear)}
                        onClick={() => {
                          setTxYear((y) => y + 1);
                          setTxYearPickerOpen(false);
                        }}
                        aria-label="Anno successivo"
                        className="m3-pressable cursor-pointer rounded-xl p-1.5 hover:bg-[var(--bg-surface)] disabled:cursor-not-allowed disabled:opacity-25"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ChevronRight size={18} strokeWidth={1.75} />
                      </button>

                      {txYearPickerOpen && (
                        <>
                          <div className="fixed inset-0 z-20" onClick={() => setTxYearPickerOpen(false)} />
                          <div
                            className="fade-in absolute top-11 z-30 grid w-[224px] grid-cols-3 gap-1.5 p-2.5"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              border: '1px solid var(--border-strong)',
                              borderRadius: 'var(--radius-md)',
                            }}
                          >
                            {availableTxYears.map((yr) => {
                              const active = yr === txYear;
                              return (
                                <button
                                  key={yr}
                                  type="button"
                                  onClick={() => {
                                    setTxYear(yr);
                                    setTxYearPickerOpen(false);
                                  }}
                                  className="m3-pressable cursor-pointer rounded-lg py-2 text-xs font-semibold tabular-nums hover:bg-[var(--bg-surface)]"
                                  style={{
                                    backgroundColor: active ? 'var(--accent-fill)' : 'transparent',
                                    color: active ? 'var(--on-accent)' : 'var(--text-primary)',
                                  }}
                                >
                                  {yr}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        role="group"
                        aria-label="Filtra per tipo movimento"
                        className="inline-flex flex-wrap items-center gap-1 rounded-xl p-0.5"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          border: '1px solid var(--border-hairline)',
                          borderRadius: '12px',
                        }}
                      >
                        {(() => {
                          const allActive = isTxKindFilterAll(txKindFilters);
                          const chipDefs = [
                            {
                              id: 'expense' as const,
                              label: 'Uscite',
                              color: 'var(--semantic-negative)',
                              soft: 'var(--semantic-negative-soft)',
                            },
                            {
                              id: 'income' as const,
                              label: 'Entrate',
                              color: 'var(--semantic-positive)',
                              soft: 'var(--semantic-positive-soft)',
                            },
                            {
                              id: 'transfer' as const,
                              label: 'Trasferimenti',
                              color: 'var(--semantic-transfer)',
                              soft: 'var(--semantic-transfer-soft)',
                            },
                          ];
                          return (
                            <>
                              <button
                                type="button"
                                data-tx-kind-filter="all"
                                aria-pressed={allActive}
                                onClick={() => setTxKindFilters([])}
                                className="m3-pressable min-h-10 cursor-pointer px-3 py-2 text-sm font-medium sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-xs"
                                style={{
                                  borderRadius: allActive ? '9px' : '6px',
                                  backgroundColor: allActive ? 'var(--accent-soft)' : 'transparent',
                                  color: allActive ? 'var(--accent-primary)' : 'var(--text-muted)',
                                  border: `1px solid ${allActive ? 'var(--accent-primary)' : 'transparent'}`,
                                }}
                              >
                                Tutti
                              </button>
                              {chipDefs.map((f) => {
                                const active = !allActive && txKindFilters.includes(f.id);
                                return (
                                  <button
                                    key={f.id}
                                    type="button"
                                    data-tx-kind-filter={f.id}
                                    aria-pressed={active}
                                    onClick={() => setTxKindFilters((prev) => toggleTxKindFilter(prev, f.id))}
                                    className="m3-pressable min-h-10 cursor-pointer px-3 py-2 text-sm font-medium sm:min-h-0 sm:px-2.5 sm:py-1 sm:text-xs"
                                    style={{
                                      borderRadius: active ? '9px' : '6px',
                                      backgroundColor: active ? f.soft : 'transparent',
                                      color: active ? f.color : 'var(--text-muted)',
                                      border: `1px solid ${active ? f.color : 'transparent'}`,
                                    }}
                                  >
                                    {f.label}
                                  </button>
                                );
                              })}
                            </>
                          );
                        })()}
                      </div>

                      {txMonthFilter && (
                        <button
                          type="button"
                          onClick={() => {
                            if (txReturnBudgetMonth) {
                              const target = txReturnBudgetMonth;
                              setTxReturnBudgetMonth(null);
                              setTxMonthFilter(null);
                              openBudgetAtMonth(target);
                            } else {
                              setTxMonthFilter(null);
                            }
                          }}
                          className="m3-pressable inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            border: '1px solid var(--accent-primary)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          <span>{formatMonthLabel(txMonthFilter)}</span>
                          <X size={12} strokeWidth={2} />
                        </button>
                      )}
                    </div>

                    <div className="flex w-full items-center gap-2 sm:w-auto">
                      <div className="relative flex-1 sm:w-56">
                        <Search
                          size={14}
                          strokeWidth={1.5}
                          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
                          style={{ color: 'var(--text-muted)' }}
                        />
                        <input
                          ref={searchInputRef}
                          type="text"
                          aria-label="Cerca transazioni"
                          placeholder="Cerca beneficiario, nota"
                          value={txSearch}
                          onChange={(e) => setTxSearch(e.target.value)}
                          className="min-h-11 w-full py-2 pr-12 pl-9 text-sm sm:min-h-9 sm:py-1.5 sm:pr-9 sm:pl-8 sm:text-xs"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            border: '1px solid var(--border-hairline)',
                            borderRadius: '10px',
                            color: 'var(--text-primary)',
                          }}
                        />
                        {txSearch.length > 0 && (
                          <button
                            type="button"
                            data-clear-tx-search
                            onClick={() => {
                              setTxSearch('');
                              searchInputRef.current?.focus();
                            }}
                            aria-label="Cancella ricerca"
                            title="Cancella ricerca"
                            className="m3-pressable absolute top-1/2 right-0 inline-flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:right-0.5 sm:h-8 sm:w-8"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <X size={15} strokeWidth={2} />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setFiltersModalOpen(true)}
                        aria-label={activeFiltersCount > 0 ? `Filtri (${activeFiltersCount} attivi)` : 'Filtri'}
                        title="Filtri"
                        className="m3-pressable relative inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
                        style={{
                          backgroundColor: activeFiltersCount > 0 ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          border: `1px solid ${activeFiltersCount > 0 ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                          color: activeFiltersCount > 0 ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        <SlidersHorizontal size={16} strokeWidth={1.8} />
                        {activeFiltersCount > 0 && (
                          <span
                            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums"
                            style={{
                              backgroundColor: 'var(--accent-fill)',
                              color: 'var(--on-accent)',
                            }}
                          >
                            {activeFiltersCount}
                          </span>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Active result summary (only shown when a filter/search is active) */}
                  {(activeFiltersCount > 0 ||
                    txSearch.trim().length > 0 ||
                    !isTxKindFilterAll(txKindFilters) ||
                    Boolean(txMonthFilter)) && (
                    <div className="flex items-center justify-end text-xs tabular-nums">
                      <span
                        className="font-semibold"
                        style={{
                          color:
                            filteredNetCents > 0
                              ? 'var(--semantic-positive)'
                              : filteredNetCents < 0
                              ? 'var(--text-primary)'
                              : 'var(--text-muted)',
                        }}
                      >
                        Saldo filtrato: {formatEur(filteredNetCents, { signed: true })}
                      </span>
                    </div>
                  )}

                  <TransactionsTable
                    transactions={filteredTransactions}
                    accounts={accounts}
                    categories={categories}
                    limit={250}
                    groupBy={periodGrouping}
                    onSelectTransaction={openEditTransaction}
                  />
                </div>
              )}

              {view === 'investments' && investmentsEnabled && (
                <InvestmentsView
                  brokers={brokers}
                  assets={assets}
                  accounts={accounts}
                  accountBalances={accountBalances}
                  transactions={transactions}
                  freshness={investmentsFreshness}
                  priceSyncing={priceSyncing}
                  onRefreshPrices={handleRefreshPrices}
                  onUpdateAssetValue={handleUpdateAssetValue}
                  onAddBroker={() => {
                    setEditingBroker(null);
                    setBrokerModalOpen(true);
                  }}
                  onEditBroker={(broker) => {
                    setEditingBroker(broker);
                    setBrokerModalOpen(true);
                  }}
                  onAddAsset={(brokerId) => {
                    setEditingAsset(null);
                    setAssetModalBrokerId(brokerId);
                    setAssetModalOpen(true);
                  }}
                  onEditAsset={(asset) => {
                    setEditingAsset(asset);
                    setAssetModalBrokerId(asset.brokerId);
                    setAssetModalOpen(true);
                  }}
                  onDeleteAsset={handleDeleteAsset}
                  onEditTransaction={openEditTransaction}
                  onMoveAsset={handleMoveAsset}
                />
              )}

              {view === 'accounts' && (
                <AccountsView
                  accounts={accounts}
                  accountBalances={accountBalances}
                  defaultExpenseAccountId={defaultExpenseAccountId}
                  defaultIncomeAccountId={defaultIncomeAccountId}
                  investmentsEnabled={investmentsEnabled}
                  onAddAccount={() => {
                    setEditingAccount(null);
                    setAccountModalMode('account');
                    setAccountModalOpen(true);
                  }}
                  onEditAccount={(acc) => {
                    setEditingAccount(acc);
                    setAccountModalMode('account');
                    setAccountModalOpen(true);
                  }}
                  onMoveAccount={handleMoveAccount}
                  onExportReconciliation={handleExportReconciliation}
                  exportingReconciliation={exportingReconciliation}
                />
              )}

              {view === 'cards' && (
                <CreditCardsView
                  accounts={accounts}
                  accountBalances={accountBalances}
                  cardUsedThisCycle={cardUsedThisCycle}
                  defaultExpenseAccountId={defaultExpenseAccountId}
                  defaultIncomeAccountId={defaultIncomeAccountId}
                  onAddCard={() => {
                    setEditingAccount(null);
                    setAccountModalMode('card');
                    setAccountModalOpen(true);
                  }}
                  onEditCard={(card) => {
                    setEditingAccount(card);
                    setAccountModalMode('card');
                    setAccountModalOpen(true);
                  }}
                />
              )}

              {view === 'debts_credits' && (
                <DebtsCreditsView
                  debtsCredits={debtsCredits}
                  accounts={accounts}
                  accountBalances={accountBalances}
                  payees={payees}
                  todayIso={todayIso}
                  onAddDebtCredit={handleAddDebtCredit}
                  onAddRepayment={handleAddRepayment}
                  onDeleteRepayment={handleDeleteRepayment}
                  onDeleteDebt={handleDeleteDebt}
                />
              )}

              {view === 'settings' && (
                <SettingsView
                  accounts={accounts}
                  categories={categories}
                  payees={payees}
                  isDemoMode={isDemoMode}
                  dbStats={dbStats}
                  showTransfersInRecent={showTransfersInRecent}
                  defaultExpenseAccountId={defaultExpenseAccountId}
                  defaultIncomeAccountId={defaultIncomeAccountId}
                  periodGrouping={periodGrouping}
                  payeeCategorySuggestionsEnabled={payeeCategorySuggestionsEnabled}
                  dateFormat={dateFormat}
                  theme={theme}
                  palette={palette}
                  onChangePalette={setPalette}
                  profileName={profileName}
                  profileAvatarDataUrl={profileAvatarDataUrl}
                  onChangeProfileName={setProfileName}
                  onChangeProfileAvatar={setProfileAvatarDataUrl}
                  resetKey={settingsResetKey}
                  amountDisplayMode={amountDisplayMode}
                  onChangeAmountDisplayMode={handleChangeAmountDisplayMode}
                  heatmapColorScheme={heatmapColorScheme}
                  onChangeHeatmapColorScheme={handleChangeHeatmapColorScheme}
                  onToggleTransfersInRecent={() => setShowTransfersInRecent((v) => !v)}
                  onTogglePayeeCategorySuggestions={() => {
                    const next = !payeeCategorySuggestionsEnabled;
                    setPayeeCategorySuggestionsEnabled(next);
                    showToast(next ? 'Suggerimenti categoria attivati' : 'Suggerimenti categoria disattivati');
                  }}
                  onChangeDateFormat={(format) => {
                    setDateFormatState(format);
                    showToast('Formato data aggiornato');
                  }}
                  onChangeDefaultExpenseAccount={(id) => {
                    setDefaultExpenseAccountId(id);
                    showToast('Predefinito uscite aggiornato');
                  }}
                  onChangeDefaultIncomeAccount={(id) => {
                    setDefaultIncomeAccountId(id);
                    showToast('Predefinito entrate aggiornato');
                  }}
                  onChangePeriodGrouping={setPeriodGrouping}
                  onAddCategory={(cat) => {
                    setCategories((prev) => [...prev, cat]);
                    showToast('Categoria aggiunta');
                  }}
                  onUpdateCategory={handleUpdateCategory}
                  onRenamePayee={(id, newName) => {
                    const old = payees.find((p) => p.id === id);
                    setPayees((prev) => prev.map((p) => (p.id === id ? { ...p, name: newName } : p)));
                    if (old) {
                      setTransactions((prev) =>
                        prev.map((t) =>
                          t.payee && t.payee.toLowerCase() === old.name.toLowerCase() ? { ...t, payee: newName } : t
                        )
                      );
                    }
                    showToast('Beneficiario rinominato');
                  }}
                  onDeletePayee={handleDeletePayee}
                  onMergePayee={handleMergePayee}
                  onMergePayeeGroup={handleMergePayeeGroup}
                  trash={visibleTrash}
                  onRestoreTrash={handleRestoreTrash}
                  onPurgeTrashEntry={handlePurgeTrashEntry}
                  onEmptyTrash={handleEmptyTrash}
                  onExportBackup={handleExportBackup}
                  onImportSentinelBackup={handleImportSentinelBackup}
                  onCommitFastBudgetImport={handleCommitFastBudgetImport}
                  onResetDemoData={handleResetDemoData}
                  onWipeAllData={handleWipeAllData}
                  onExportInvestmentsBackup={handleExportInvestmentsBackup}
                  onResetInvestments={handleResetInvestments}
                  autoBackupAvailable={autoBackupAvailable}
                  autoBackupSettings={autoBackupSettings}
                  autoBackupMeta={autoBackupMeta}
                  autoBackupBusy={autoBackupBusy}
                  autoBackupManualFeedback={autoBackupManualFeedback}
                  onChangeAutoBackupSettings={handleChangeAutoBackupSettings}
                  onRunAutoBackupNow={handleRunAutoBackupNow}
                  investmentsEnabled={investmentsEnabled}
                  onToggleInvestments={handleToggleInvestments}
                  eulerpoolApiKey={eulerpoolApiKey}
                  lastPriceSyncAt={lastPriceSyncAt}
                  lastPriceSyncError={lastPriceSyncError}
                  onSaveEulerpoolApiKey={handleSaveEulerpoolApiKey}
                  onDeleteInvestmentsData={handleDeleteInvestmentsData}
                  vaultEncrypted={vaultEncrypted}
                  autoLockMinutes={autoLockMinutes}
                  onChangeAutoLockMinutes={(minutes) => setAutoLockMinutes(normalizeAutoLockMinutes(minutes))}
                  onEnableVaultPassword={handleEnableVaultPassword}
                  onChangeVaultPassword={handleChangeVaultPassword}
                  onDisableVaultPassword={handleDisableVaultPassword}
                  onLockVault={handleLockVault}
                  taskSwitcherPreviewsSupported={taskSwitcherPreviewsSupported}
                  allowTaskSwitcherPreviews={allowTaskSwitcherPreviews}
                  onToggleTaskSwitcherPreviews={handleToggleTaskSwitcherPreviews}
                />
              )}
            </div>
          </main>
        </div>
      </div>

      {/* Bottom-right Expandable FAB "+" — visibile solo in Dashboard */}
      {view === 'dashboard' && (
        <>
      <div
        aria-hidden="true"
        data-open={fabOpen ? 'true' : 'false'}
        className="fab-backdrop fixed inset-0 z-30"
        style={{ backgroundColor: 'rgba(0, 0, 0, 0.28)' }}
        onClick={() => setFabOpen(false)}
      />
      <div className="pointer-events-none fixed right-5 bottom-5 z-40 flex flex-col items-end gap-3 lg:right-6 lg:bottom-6 lg:gap-2">
        <div
          data-fab-menu
          data-open={fabOpen ? 'true' : 'false'}
          aria-hidden={!fabOpen}
          className="fab-menu flex flex-col items-end gap-2.5 pb-1.5 lg:gap-1.5"
        >
          {(
            [
              { tab: 'transfer', label: 'Trasferisci', icon: <ArrowLeftRight size={20} strokeWidth={1.7} className="lg:h-[14px] lg:w-[14px]" />, color: 'var(--semantic-transfer)' },
              { tab: 'income', label: 'Entrata', icon: <ArrowDownLeft size={20} strokeWidth={1.7} className="lg:h-[14px] lg:w-[14px]" />, color: 'var(--semantic-positive)' },
              { tab: 'expense', label: 'Spesa', icon: <ArrowUpRight size={20} strokeWidth={1.7} className="lg:h-[14px] lg:w-[14px]" />, color: 'var(--semantic-negative)' },
            ] as const
          ).map((opt, idx) => (
            <button
              key={opt.tab}
              type="button"
              tabIndex={fabOpen ? 0 : -1}
              data-fab-item={opt.tab}
              onClick={() => {
                setFabOpen(false);
                setEditingTransaction(null);
                setQuickAddTab(opt.tab);
                setQuickAddOpen(true);
              }}
              className="fab-item m3-pressable flex min-h-[50px] cursor-pointer items-center gap-3 px-5 py-3 text-sm font-semibold shadow-lg lg:min-h-0 lg:gap-2.5 lg:px-3.5 lg:py-2 lg:text-xs lg:font-medium lg:shadow-none"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-pill)',
                color: 'var(--text-primary)',
                ['--fab-index' as string]: getFabDelayIndex(fabOpen, idx, 3),
              } as React.CSSProperties}
            >
              <span>{opt.label}</span>
              <span style={{ color: opt.color }}>{opt.icon}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          data-fab-toggle
          onClick={() => setFabOpen((o) => !o)}
          aria-label={fabOpen ? 'Chiudi menu rapido' : 'Apri menu rapido'}
          aria-expanded={fabOpen}
          className={`fab-morph fab-morph-closed m3-pressable pointer-events-auto flex cursor-pointer items-center justify-center ${
            fabOpen
              ? 'h-[64px] w-[64px] shadow-lg lg:h-14 lg:w-14'
              : 'h-[56px] w-[56px] shadow-md'
          }`}
          style={{
            color: 'var(--text-primary)',
            borderRadius: fabOpen ? '9999px' : '18px',
          }}
        >
          <Plus
            size={28}
            strokeWidth={2.1}
            className="fab-icon h-7 w-7 lg:h-[22px] lg:w-[22px]"
            style={{ transform: fabOpen ? 'rotate(45deg)' : 'rotate(0deg)' }}
          />
        </button>
      </div>
        </>
      )}

      {/* Modals */}
      <QuickAddModal
        open={quickAddOpen}
        initialTab={quickAddTab}
        editingTransaction={editingTransaction}
        defaultExpenseAccountId={defaultExpenseAccountId}
        defaultIncomeAccountId={defaultIncomeAccountId}
        enablePayeeSuggestions={payeeCategorySuggestionsEnabled}
        accountBalances={accountBalances}
        privacyMode={privacyMode}
        todayIso={todayIso}
        onClose={() => {
          setQuickAddOpen(false);
          setEditingTransaction(null);
        }}
        accounts={accounts}
        categories={categories}
        payees={payees}
        transactions={transactions}
        onAddTransaction={handleAddTransaction}
        onUpdateTransaction={handleUpdateTransaction}
        onDeleteTransaction={handleDeleteTransaction}
        onAddDebtCredit={handleAddDebtCredit}
        amountDisplayMode={amountDisplayMode}
      />

      <TransactionFiltersModal
        open={filtersModalOpen}
        todayIso={todayIso}
        filters={txFilters}
        categories={categories}
        payees={payees}
        transactions={transactions}
        onClose={() => setFiltersModalOpen(false)}
        onApply={setTxFilters}
        onReset={() => setTxFilters(EMPTY_TX_FILTERS)}
      />

      <CustomizeHomeModal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        sections={homeSections}
        onApply={handleApplyHomeCustomization}
        recentTxLimit={recentTxLimit}
        accounts={accounts}
      />

      <AccountModal
        open={accountModalOpen}
        mode={accountModalMode}
        editingAccount={editingAccount}
        checkingAccounts={checkingAccounts}
        allAccounts={accounts}
        investmentsEnabled={investmentsEnabled}
        deleteImpact={accountDeleteImpact}
        onClose={() => {
          setAccountModalOpen(false);
          setEditingAccount(null);
        }}
        onSave={handleSaveAccount}
        onDelete={handleDeleteAccount}
        onReconcileAccount={(account) => {
          setAccountModalOpen(false);
          setEditingAccount(null);
          setReconcileTarget(account);
        }}
      />

      <ReconcileModal
        open={Boolean(reconcileTarget)}
        account={reconcileTarget}
        currentBalanceCents={reconcileTarget ? accountBalances.get(reconcileTarget.id) ?? 0 : 0}
        categories={categories}
        onClose={() => setReconcileTarget(null)}
        onConfirm={handleReconcileConfirm}
      />

      <PlannedModal
        open={plannedModalOpen}
        editingRule={editingRule}
        accounts={accounts}
        categories={categories}
        accountBalances={accountBalances}
        privacyMode={privacyMode}
        onClose={() => {
          setPlannedModalOpen(false);
          setEditingRule(null);
        }}
        onSave={handleSavePlanned}
        onDelete={handleDeletePlanned}
      />

      <BrokerModal
        open={brokerModalOpen}
        editingBroker={editingBroker}
        accounts={accounts}
        assetCount={editingBroker ? assets.filter((a) => a.brokerId === editingBroker.id).length : 0}
        onClose={() => {
          setBrokerModalOpen(false);
          setEditingBroker(null);
        }}
        onSave={handleSaveBroker}
        onAddAsset={(brokerId) => {
          setEditingAsset(null);
          setAssetModalBrokerId(brokerId);
          setAssetModalOpen(true);
        }}
        onDeleteBroker={handleDeleteBroker}
      />

      <AssetModal
        open={assetModalOpen}
        editingAsset={editingAsset}
        initialBrokerId={assetModalBrokerId}
        brokers={brokers}
        todayIso={todayIso}
        onClose={() => {
          setAssetModalOpen(false);
          setEditingAsset(null);
          setAssetModalBrokerId(undefined);
        }}
        onSave={handleSaveAsset}
        onDelete={handleDeleteAsset}
      />

      <BackupPasswordModal
        open={Boolean(backupImportRequest)}
        busy={backupImportBusy}
        error={backupImportError}
        onSubmit={handleSubmitBackupPassword}
        onCancel={handleCancelBackupPassword}
      />

      {/* ADR-048: esito persistente e condivisibile delle esportazioni. */}
      <ExportResultDialog outcome={exportOutcome} onClose={() => setExportOutcome(null)} />

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[45] flex justify-center px-4">
          <div
            data-app-toast
            data-toast-tone={toast.tone}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
            className={`${toastLeaving ? 'toast-leave' : 'toast-enter'} pointer-events-auto flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium shadow-lg`}
            style={{
              maxWidth: 'min(32rem, 100%)',
              backgroundColor: 'var(--bg-elevated)',
              border: '1px solid var(--border-strong)',
              borderRadius: 'var(--radius-xl)',
              color: 'var(--text-primary)',
            }}
          >
            {toast.tone === 'error' ? (
              <X
                size={15}
                strokeWidth={2.4}
                className="shrink-0"
                style={{ color: 'var(--semantic-negative)' }}
                aria-hidden="true"
              />
            ) : (
              <Check
                size={15}
                strokeWidth={2.4}
                className="shrink-0"
                style={{ color: 'var(--semantic-positive)' }}
                aria-hidden="true"
              />
            )}
            <span className="min-w-0 text-left leading-relaxed break-words">{toast.msg}</span>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  const action = toast.action;
                  if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
                  // Avvia l'uscita animata; se l'azione mostra un nuovo toast, showToast la annulla.
                  beginToastLeave();
                  action?.onClick();
                }}
                className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 py-0.5 text-xs font-semibold sm:min-h-7"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                {toast.action.label === 'Annulla' && (
                  <Undo2 size={13} strokeWidth={2.1} aria-hidden="true" />
                )}
                {toast.action.label}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
