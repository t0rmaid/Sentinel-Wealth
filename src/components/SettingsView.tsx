import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  Layers,
  LoaderCircle,
  Lock,
  Merge,
  Palette,
  Pencil,
  PlusCircle,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  Upload,
  UserRound,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Account,
  Category,
  DateFormatId,
  PaletteId,
  Payee,
  PeriodGrouping,
  ThemeMode,
  TrashEntry,
} from '../types';
import { CategoryIcon } from './CategoryIcon';
import { CategoryIconPicker } from './CategoryIconPicker';
import { CategoryEditModal } from './CategoryEditModal';
import { AccountSelect } from './CustomPickers';
import { PickerSelect } from './PickerSelect';
import { PayeeModal } from './PayeeModal';
import type { FastBudgetImportResult } from '../db/fastBudgetImporter';
import { parseFastBudgetBak } from '../db/fastBudgetImporter';
import { DATE_FORMAT_OPTIONS, formatDateFull } from '../utils/format';
import { newId } from '../utils/ids';
import { TRASH_RETENTION_DAYS } from '../utils/trash';
import { isSystemCategory } from '../utils/categories';
import { findDuplicatePayeeGroups, pickPreferredPayee } from '../utils/payees';
import { SUCCESS_FEEDBACK_MS, withMinimumBusyDuration } from '../utils/feedback';
import { ConfirmDialog } from './ConfirmDialog';
import { TrashSection } from './TrashSection';
import { VaultSecuritySection } from './VaultSecuritySection';
import { ResetAppModal } from './ResetAppModal';
import { UpdateSection } from './UpdateSection';
import { BackupAutomaticiSection } from './BackupAutomaticiSection';
import { ExportNameModal } from './ExportNameModal';
import { AvatarCropModal } from './AvatarCropModal';
import {
  SettingsBadge,
  SettingsButton,
  SettingsCard,
  SettingsEmptyState,
  SettingsIconTile,
  SettingsListRow,
  SettingsNotice,
  SettingsRow,
  SettingsSection,
  SettingsSegmented,
  SettingsSwitch,
  settingsInputClass,
  settingsInputStyle,
  settingsTriggerClass,
  settingsTriggerStyle,
} from './settings/SettingsUI';
import type { AutoBackupMeta, AutoBackupSettings } from '../utils/autoBackup';
import type { BackupKind } from '../utils/backupNaming';
import type { AmountDisplayMode } from './LedAmountDisplay';
import {
  HEATMAP_SCHEME_OPTIONS,
  type HeatmapColorScheme,
} from './MonthlyHeatmap';

type SettingsTab = 'general' | 'security' | 'categories' | 'payees' | 'database';

const PALETTE_OPTIONS: ReadonlyArray<{
  id: PaletteId;
  label: string;
  dark: string;
  light: string;
}> = [
  { id: 'yellow', label: 'Giallo', dark: '#F2C94C', light: '#8A6A00' },
  { id: 'berry', label: 'Ciclamino', dark: '#E58FCB', light: '#9A2F70' },
  { id: 'indigo', label: 'Indaco', dark: '#9B8AFB', light: '#5B4BC4' },
  { id: 'terracotta', label: 'Terracotta', dark: '#E09A6A', light: '#A85A2A' },
  { id: 'sand', label: 'Sabbia', dark: '#D8C5A6', light: '#745C40' },
  { id: 'turquoise', label: 'Turchese', dark: '#45D6C8', light: '#0F766E' },
];

interface DbStats {
  accountsActive: number;
  accountsHidden: number;
  accountsArchived: number;
  cards: number;
  categories: number;
  payees: number;
  transactions: number;
  transfers: number;
  planned: number;
  debtsCredits: number;
  brokers: number;
  assets: number;
}

interface SettingsViewProps {
  accounts: Account[];
  categories: Category[];
  payees: Payee[];
  isDemoMode: boolean;
  dbStats: DbStats;
  showTransfersInRecent: boolean;
  defaultExpenseAccountId: string;
  defaultIncomeAccountId: string;
  periodGrouping: PeriodGrouping;
  payeeCategorySuggestionsEnabled: boolean;
  dateFormat: DateFormatId;
  theme?: ThemeMode;
  palette?: PaletteId;
  onChangePalette?: (palette: PaletteId) => void;
  onToggleTransfersInRecent: () => void;
  onTogglePayeeCategorySuggestions: () => void;
  onChangeDateFormat: (format: DateFormatId) => void;
  onChangeDefaultExpenseAccount: (accountId: string) => void;
  onChangeDefaultIncomeAccount: (accountId: string) => void;
  onChangePeriodGrouping: (mode: PeriodGrouping) => void;
  onAddCategory: (cat: Category) => void;
  onUpdateCategory: (previous: Category, updated: Category) => void;
  onRenamePayee: (id: string, newName: string) => void;
  onDeletePayee: (id: string) => void;
  onMergePayee: (sourceId: string, targetId: string) => void;
  onMergePayeeGroup: (sourceIds: string[], targetId: string) => void;
  trash: TrashEntry[];
  onRestoreTrash: (entryId: string) => void;
  onPurgeTrashEntry: (entryId: string) => void;
  onEmptyTrash: () => void;
  onExportBackup: (customName?: string) => void | Promise<boolean | void>;
  onImportSentinelBackup: (bytes: Uint8Array) => void | Promise<boolean | void>;
  onCommitFastBudgetImport: (result: FastBudgetImportResult) => void | Promise<void>;
  onResetDemoData: () => void | Promise<void>;
  onWipeAllData: () => void | Promise<void>;
  onExportInvestmentsBackup: (customName?: string) => void | Promise<boolean | void>;
  onResetInvestments: () => void;
  /** ADR-060: backup automatici giornalieri. */
  autoBackupAvailable: boolean;
  autoBackupSettings: AutoBackupSettings;
  autoBackupMeta: AutoBackupMeta;
  autoBackupBusy: boolean;
  autoBackupManualFeedback?: 'idle' | 'running' | 'success';
  onChangeAutoBackupSettings: (patch: Partial<AutoBackupSettings>) => void;
  onRunAutoBackupNow: () => void;
  /** ADR-040: modulo Investimenti (default ON; OFF nasconde UI ma preserva i dati). */
  investmentsEnabled: boolean;
  onToggleInvestments: () => void;
  /** ADR-039: chiave API Eulerpool salvata solo in locale. */
  eulerpoolApiKey: string;
  lastPriceSyncAt?: string;
  lastPriceSyncError?: string;
  onSaveEulerpoolApiKey: (key: string) => void;
  onDeleteInvestmentsData: () => void;
  /** ADR-043: Master Password del caveau. */
  vaultEncrypted: boolean;
  /** ADR-043: blocco automatico dopo N minuti di inattività (0 = mai). */
  autoLockMinutes: number;
  onChangeAutoLockMinutes: (minutes: number) => void;
  onEnableVaultPassword: (password: string) => Promise<void>;
  onChangeVaultPassword: (currentPassword: string, nextPassword: string) => Promise<void>;
  onDisableVaultPassword: (currentPassword: string) => Promise<void>;
  onLockVault: () => void | Promise<void>;
  taskSwitcherPreviewsSupported?: boolean;
  allowTaskSwitcherPreviews?: boolean;
  onToggleTaskSwitcherPreviews?: () => void;
  profileName?: string;
  profileAvatarDataUrl?: string;
  onChangeProfileName?: (name: string) => void;
  onChangeProfileAvatar?: (dataUrl: string | undefined) => void;
  /** Incrementato quando si entra/ritocca Impostazioni per riportare sempre al tab Generale. */
  resetKey?: number;
  /** Stile display importo sperimentale (Standard | Retro LED). */
  amountDisplayMode?: AmountDisplayMode;
  onChangeAmountDisplayMode?: (mode: AmountDisplayMode) => void;
  /** Schema colore Heat Map 12M (Rosso/Verde | Palette | Calda). */
  heatmapColorScheme?: HeatmapColorScheme;
  onChangeHeatmapColorScheme?: (scheme: HeatmapColorScheme) => void;
}

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'general', label: 'Generale' },
  { id: 'security', label: 'Sicurezza' },
  { id: 'categories', label: 'Categorie' },
  { id: 'payees', label: 'Beneficiari' },
  { id: 'database', label: 'Database e Cestino' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  accounts,
  categories,
  payees,
  isDemoMode,
  dbStats,
  showTransfersInRecent,
  defaultExpenseAccountId,
  defaultIncomeAccountId,
  periodGrouping,
  payeeCategorySuggestionsEnabled,
  dateFormat,
  theme = 'dark',
  palette = 'yellow',
  onChangePalette,
  onToggleTransfersInRecent,
  onTogglePayeeCategorySuggestions,
  onChangeDateFormat,
  onChangeDefaultExpenseAccount,
  onChangeDefaultIncomeAccount,
  onChangePeriodGrouping,
  onAddCategory,
  onUpdateCategory,
  onRenamePayee,
  onDeletePayee,
  onMergePayee,
  onMergePayeeGroup,
  trash,
  onRestoreTrash,
  onPurgeTrashEntry,
  onEmptyTrash,
  onExportBackup,
  onImportSentinelBackup,
  onCommitFastBudgetImport,
  onResetDemoData,
  onWipeAllData,
  onExportInvestmentsBackup,
  onResetInvestments,
  autoBackupAvailable,
  autoBackupSettings,
  autoBackupMeta,
  autoBackupBusy,
  autoBackupManualFeedback = 'idle',
  onChangeAutoBackupSettings,
  onRunAutoBackupNow,
  investmentsEnabled,
  onToggleInvestments,
  eulerpoolApiKey,
  lastPriceSyncAt,
  lastPriceSyncError,
  onSaveEulerpoolApiKey,
  onDeleteInvestmentsData,
  vaultEncrypted,
  autoLockMinutes,
  onChangeAutoLockMinutes,
  onEnableVaultPassword,
  onChangeVaultPassword,
  onDisableVaultPassword,
  onLockVault,
  taskSwitcherPreviewsSupported = false,
  allowTaskSwitcherPreviews = false,
  onToggleTaskSwitcherPreviews,
  profileName = '',
  profileAvatarDataUrl,
  onChangeProfileName,
  onChangeProfileAvatar,
  resetKey = 0,
  amountDisplayMode = 'standard',
  onChangeAmountDisplayMode,
  heatmapColorScheme = 'semantic',
  onChangeHeatmapColorScheme,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const tabsScrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollTabsLeft, setCanScrollTabsLeft] = useState(false);
  const [canScrollTabsRight, setCanScrollTabsRight] = useState(false);

  const updateTabsScrollHints = () => {
    const el = tabsScrollRef.current;
    if (!el) return;
    setCanScrollTabsLeft(el.scrollLeft > 4);
    setCanScrollTabsRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };

  useEffect(() => {
    setActiveTab('general');
    if (tabsScrollRef.current) {
      tabsScrollRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [resetKey]);

  useEffect(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    updateTabsScrollHints();
    const ro = new ResizeObserver(updateTabsScrollHints);
    ro.observe(el);
    window.addEventListener('resize', updateTabsScrollHints);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateTabsScrollHints);
    };
  }, [activeTab]);

  useEffect(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const activeBtn = el.querySelector<HTMLButtonElement>(`[data-settings-tab="${activeTab}"]`);
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
  }, [activeTab]);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [confirmDeleteInvestments, setConfirmDeleteInvestments] = useState(false);
  const [eulerpoolKeyInput, setEulerpoolKeyInput] = useState('');

  useEffect(() => {
    setEulerpoolKeyInput('');
  }, [eulerpoolApiKey, investmentsEnabled]);

  // Categories (collapsed by default!)
  const [expandedParentIds, setExpandedParentIds] = useState<Set<string>>(() => new Set());
  const [newCatName, setNewCatName] = useState('');
  // ADR-036: tipo della nuova categoria (prima era forzato a 'expense').
  const [newCatKind, setNewCatKind] = useState<'expense' | 'income'>('expense');
  const [newCatParentId, setNewCatParentId] = useState('');
  const [newCatIcon, setNewCatIcon] = useState('tag');
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  // ADR-065: modifica categoria/sottocategoria esistente (nome, tipo, parent, icona).
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  // Payees
  const [payeeSearch, setPayeeSearch] = useState('');
  const [managedPayeeId, setManagedPayeeId] = useState<string | null>(null);
  const [payeeVisibleCount, setPayeeVisibleCount] = useState(80);
  const [pendingPayeeDelete, setPendingPayeeDelete] = useState<Payee | null>(null);
  const [duplicateTargets, setDuplicateTargets] = useState<Record<string, string>>({});

  // Database & Import
  const fbInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [fbLoading, setFbLoading] = useState(false);
  const [fbError, setFbError] = useState<string | null>(null);
  const [fbPreview, setFbPreview] = useState<FastBudgetImportResult | null>(null);
  const [fbCommitBusy, setFbCommitBusy] = useState(false);
  const fbCommitBusyRef = useRef(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  // ADR-048: stato di esportazione per evitare doppi tap durante scrittura/cifratura.
  const [exportBackupBusy, setExportBackupBusy] = useState(false);
  const [exportInvestmentsBusy, setExportInvestmentsBusy] = useState(false);
  const exportBackupBusyRef = useRef(false);
  const exportInvestmentsBusyRef = useRef(false);
  // ADR-065: conferma breve dopo export/ripristino/demo, con durata minima dello spinner.
  const [exportBackupSuccess, setExportBackupSuccess] = useState(false);
  const [exportInvestmentsSuccess, setExportInvestmentsSuccess] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreSuccess, setRestoreSuccess] = useState(false);
  const restoreBusyRef = useRef(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoSuccess, setDemoSuccess] = useState(false);
  const demoBusyRef = useRef(false);
  const successTimersRef = useRef<Record<string, number>>({});
  // ADR-060: modale nome file facoltativo per gli export manuali.
  const [exportNameKind, setExportNameKind] = useState<BackupKind | null>(null);

  const flashSuccess = (key: string, set: React.Dispatch<React.SetStateAction<boolean>>) => {
    const existing = successTimersRef.current[key];
    if (existing) window.clearTimeout(existing);
    set(true);
    successTimersRef.current[key] = window.setTimeout(() => {
      delete successTimersRef.current[key];
      set(false);
    }, SUCCESS_FEEDBACK_MS);
  };

  useEffect(
    () => () => {
      Object.values(successTimersRef.current).forEach((timer) => window.clearTimeout(timer));
      successTimersRef.current = {};
    },
    []
  );

  const handleExportBackupClick = async (customName?: string) => {
    if (exportBackupBusyRef.current) return;
    exportBackupBusyRef.current = true;
    setExportBackupBusy(true);
    try {
      const ok = await withMinimumBusyDuration(
        async () => (await onExportBackup(customName)) !== false
      );
      if (ok) flashSuccess('exportBackup', setExportBackupSuccess);
    } catch (err) {
      console.error('Export backup feedback failed:', err);
    } finally {
      exportBackupBusyRef.current = false;
      setExportBackupBusy(false);
    }
  };

  const handleExportInvestmentsClick = async (customName?: string) => {
    if (exportInvestmentsBusyRef.current) return;
    exportInvestmentsBusyRef.current = true;
    setExportInvestmentsBusy(true);
    try {
      const ok = await withMinimumBusyDuration(
        async () => (await onExportInvestmentsBackup(customName)) !== false
      );
      if (ok) flashSuccess('exportInvestments', setExportInvestmentsSuccess);
    } catch (err) {
      console.error('Export investments feedback failed:', err);
    } finally {
      exportInvestmentsBusyRef.current = false;
      setExportInvestmentsBusy(false);
    }
  };

  const handleConfirmExportName = (customName: string) => {
    const kind = exportNameKind;
    setExportNameKind(null);
    if (kind === 'vault') {
      void handleExportBackupClick(customName);
    } else if (kind === 'investments') {
      void handleExportInvestmentsClick(customName);
    }
  };

  const expenseParents = categories.filter((c) => c.kind === 'expense' && !c.parentId);
  const incomeParents = categories.filter((c) => c.kind === 'income' && !c.parentId);

  const toggleParent = (id: string) => {
    setExpandedParentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCatName.trim();
    if (!clean) return;
    onAddCategory({
      id: newId('cat'),
      name: clean,
      kind: newCatKind,
      parentId: newCatParentId || null,
      icon: newCatIcon,
    });
    setNewCatName('');
    setIconPickerOpen(false);
  };

  const handlePickFastBudgetFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFbError(null);
    setFbLoading(true);
    try {
      const buf = await file.arrayBuffer();
      const parsed = await parseFastBudgetBak(new Uint8Array(buf));
      setFbPreview(parsed);
    } catch (err) {
      setFbError(err instanceof Error ? err.message : 'File non valido o non leggibile come SQLite Fast Budget.');
    } finally {
      setFbLoading(false);
      e.target.value = '';
    }
  };

  const handlePickSentinelBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (restoreBusyRef.current) {
      input.value = '';
      return;
    }
    restoreBusyRef.current = true;
    setRestoreBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const ok = await withMinimumBusyDuration(
        async () => (await onImportSentinelBackup(new Uint8Array(buf))) !== false
      );
      if (ok) flashSuccess('restore', setRestoreSuccess);
    } catch (err) {
      console.error('Restore backup feedback failed:', err);
    } finally {
      restoreBusyRef.current = false;
      setRestoreBusy(false);
      input.value = '';
    }
  };

  const handleResetDemoDataClick = async () => {
    if (demoBusyRef.current) return;
    demoBusyRef.current = true;
    setDemoBusy(true);
    try {
      await withMinimumBusyDuration(() => onResetDemoData());
      flashSuccess('demo', setDemoSuccess);
    } catch (err) {
      console.error('Demo reset feedback failed:', err);
    } finally {
      demoBusyRef.current = false;
      setDemoBusy(false);
    }
  };

  const handleConfirmFastBudgetImport = async () => {
    if (!fbPreview || fbCommitBusyRef.current) return;
    const preview = fbPreview;
    fbCommitBusyRef.current = true;
    setFbCommitBusy(true);
    try {
      await withMinimumBusyDuration(() => onCommitFastBudgetImport(preview));
      setFbPreview(null);
    } catch (err) {
      console.error('Fast Budget import feedback failed:', err);
    } finally {
      fbCommitBusyRef.current = false;
      setFbCommitBusy(false);
    }
  };

  const filteredPayees = payees.filter((p) =>
    p.name.toLowerCase().includes(payeeSearch.trim().toLowerCase())
  );
  const managedPayee = managedPayeeId
    ? payees.find((p) => p.id === managedPayeeId) ?? null
    : null;
  const duplicatePayeeGroups = useMemo(() => findDuplicatePayeeGroups(payees), [payees]);

  const openCategoryEdit = (cat: Category) => {
    if (isSystemCategory(cat)) return;
    setEditingCategory(cat);
  };

  const renderCategoryGroup = (title: string, parents: Category[]) => (
    <SettingsSection
      icon={<Tag size={16} strokeWidth={1.7} />}
      title={title}
      meta={<SettingsBadge>{parents.length}</SettingsBadge>}
    >
      {parents.length === 0 ? (
        <SettingsEmptyState>Nessuna categoria in questa sezione.</SettingsEmptyState>
      ) : (
        <SettingsCard divided>
          {parents.map((p) => {
            const subs = categories.filter((c) => c.parentId === p.id);
            const expanded = expandedParentIds.has(p.id);
            const isSystem = isSystemCategory(p);
            const hasSubs = subs.length > 0;
            return (
              <SettingsListRow
                key={p.id}
                dataAttrs={{ 'data-category-row': p.id }}
                leading={
                  <span className="flex items-center gap-2">
                    <span className="flex w-4 shrink-0 justify-center" style={{ color: 'var(--text-muted)' }}>
                      {hasSubs ? (
                        expanded ? (
                          <ChevronDown size={16} strokeWidth={1.6} />
                        ) : (
                          <ChevronRight size={16} strokeWidth={1.6} />
                        )
                      ) : null}
                    </span>
                    <SettingsIconTile tone="neutral">
                      <CategoryIcon name={p.icon} size={18} />
                    </SettingsIconTile>
                  </span>
                }
                title={
                  <span className="flex min-w-0 items-center gap-2 text-[16px]">
                    <span className="truncate">{p.name}</span>
                    {isSystem && (
                      <SettingsBadge
                        dataAttrs={{ 'data-system-category-badge': '' }}
                        tone="neutral"
                      >
                        <Lock size={10} strokeWidth={1.6} />
                        Sistema
                      </SettingsBadge>
                    )}
                  </span>
                }
                meta={hasSubs ? `${subs.length} sott.` : undefined}
                onClick={() => {
                  if (hasSubs) toggleParent(p.id);
                  else openCategoryEdit(p);
                }}
                showChevron={false}
                actions={
                  !isSystem ? (
                    <SettingsButton
                      variant="ghost"
                      size="icon"
                      shape="circle"
                      dataAttrs={{ 'data-category-edit': p.id }}
                      onClick={() => openCategoryEdit(p)}
                      aria-label={`Modifica categoria ${p.name}`}
                      title="Modifica categoria"
                    >
                      <Pencil size={14} strokeWidth={1.7} />
                    </SettingsButton>
                  ) : undefined
                }
              >
                {expanded && hasSubs && (
                  <div className="space-y-0.5 px-3.5 pb-3 pl-12">
                    {subs.map((s) => {
                      const subSystem = isSystemCategory(s);
                      return (
                        <div
                          key={s.id}
                          data-category-row={s.id}
                          className="flex items-center gap-0.5"
                        >
                          <button
                            type="button"
                            disabled={subSystem}
                            onClick={() => openCategoryEdit(s)}
                            className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[15px] transition-colors hover:bg-[var(--bg-elevated)] disabled:cursor-default disabled:opacity-70"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <CategoryIcon name={s.icon || p.icon} size={17} />
                            <span className="truncate">{s.name}</span>
                          </button>
                          {!subSystem && (
                            <SettingsButton
                              variant="ghost"
                              size="icon"
                              shape="circle"
                              dataAttrs={{ 'data-category-edit': s.id }}
                              onClick={() => openCategoryEdit(s)}
                              aria-label={`Modifica sottocategoria ${s.name}`}
                              title="Modifica sottocategoria"
                            >
                              <Pencil size={13} strokeWidth={1.7} />
                            </SettingsButton>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </SettingsListRow>
            );
          })}
        </SettingsCard>
      )}
    </SettingsSection>
  );

  return (
    <div className="fade-in max-w-2xl space-y-5 sm:space-y-6">
      {/* Tab switcher: singola riga scorrevole con dissolvenza e frecce laterali */}
      <div className="hairline-b relative pb-3">
        <div
          ref={tabsScrollRef}
          role="tablist"
          aria-label="Sezioni Impostazioni"
          onScroll={updateTabsScrollHints}
          className="no-scrollbar flex gap-1.5 overflow-x-auto sm:gap-1"
        >
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-settings-tab={t.id}
                onClick={() => setActiveTab(t.id)}
                className="min-h-11 shrink-0 cursor-pointer rounded-lg px-3.5 py-2 text-[13px] font-semibold whitespace-nowrap transition-colors sm:min-h-9 sm:px-3 sm:py-1.5 sm:text-xs"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  border: `1px solid ${active ? 'var(--accent-primary)' : 'transparent'}`,
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {canScrollTabsLeft && (
          <div className="settings-tabs-fade-left pointer-events-none absolute top-0 bottom-3 left-0 flex w-12 items-center justify-start sm:w-10">
            <button
              type="button"
              aria-label="Scorri sezioni a sinistra"
              onClick={() =>
                tabsScrollRef.current?.scrollBy({ left: -140, behavior: 'smooth' })
              }
              className="settings-tab-arrow pointer-events-auto flex h-11 w-11 cursor-pointer items-center justify-center rounded-full sm:h-8 sm:w-8"
            >
              <ChevronLeft size={15} strokeWidth={2} />
            </button>
          </div>
        )}

        {canScrollTabsRight && (
          <div className="settings-tabs-fade-right pointer-events-none absolute top-0 right-0 bottom-3 flex w-12 items-center justify-end sm:w-10">
            <button
              type="button"
              aria-label="Scorri sezioni a destra"
              onClick={() =>
                tabsScrollRef.current?.scrollBy({ left: 140, behavior: 'smooth' })
              }
              className="settings-tab-arrow pointer-events-auto flex h-11 w-11 cursor-pointer items-center justify-center rounded-full sm:h-8 sm:w-8"
            >
              <ChevronRight size={15} strokeWidth={2} />
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: GENERALE */}
      {activeTab === 'general' && (
        <section className="space-y-5 sm:space-y-6">
          {/* Profilo personale (sidebar avatar + nome) */}
          <SettingsSection
            icon={<UserRound size={16} strokeWidth={1.7} />}
            title="Profilo"
            dataAttrs={{ 'data-profile-settings': '' }}
          >
            <SettingsCard className="p-3.5 sm:p-4">
              <div className="flex items-center gap-3.5">
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    aria-label="Cambia foto profilo"
                    title="Cambia foto profilo"
                    className="m3-pressable relative flex h-14 w-14 cursor-pointer items-center justify-center overflow-hidden rounded-full"
                    style={{
                      border: '2px solid var(--accent-primary)',
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {profileAvatarDataUrl ? (
                      <img
                        src={profileAvatarDataUrl}
                        alt="Foto profilo"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserRound size={24} strokeWidth={1.6} />
                    )}
                  </button>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: 'var(--accent-fill)',
                      color: 'var(--on-accent)',
                      border: '2px solid var(--bg-surface)',
                    }}
                  >
                    <Camera size={12} strokeWidth={2.2} />
                  </span>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') setCropImageSrc(reader.result);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <label
                    htmlFor="settings-profile-name"
                    className="block text-[12px] font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Nome visualizzato
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="settings-profile-name"
                      type="text"
                      maxLength={32}
                      placeholder="Il tuo nome"
                      value={profileName}
                      onChange={(e) => onChangeProfileName?.(e.target.value)}
                      className={`${settingsInputClass} min-w-0 flex-1 font-medium`}
                      style={settingsInputStyle}
                    />
                    {profileAvatarDataUrl && (
                      <SettingsButton
                        variant="danger"
                        size="icon"
                        shape="circle"
                        onClick={() => onChangeProfileAvatar?.(undefined)}
                        aria-label="Rimuovi foto profilo"
                        title="Rimuovi foto"
                      >
                        <Trash2 size={14} strokeWidth={1.8} />
                      </SettingsButton>
                    )}
                  </div>
                </div>
              </div>
            </SettingsCard>
          </SettingsSection>

          <AvatarCropModal
            open={Boolean(cropImageSrc)}
            imageSrc={cropImageSrc}
            onCancel={() => setCropImageSrc(null)}
            onConfirm={(dataUrl) => {
              onChangeProfileAvatar?.(dataUrl);
              setCropImageSrc(null);
            }}
          />

          <SettingsSection icon={<Wallet size={16} strokeWidth={1.7} />} title="Conti e categorie">
            <SettingsCard divided>
              <SettingsRow
                title="Conti predefiniti"
                description="Stellina in Conti: rossa uscite, verde entrate."
              >
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  <div className="min-w-0">
                    <div
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium"
                      style={{ color: 'var(--semantic-negative)' }}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: 'var(--semantic-negative)' }}
                      />
                      <span className="truncate">Predefinito uscite</span>
                    </div>
                    <AccountSelect
                      value={defaultExpenseAccountId}
                      accounts={accounts.filter((a) => !a.isArchived)}
                      onChange={onChangeDefaultExpenseAccount}
                    />
                  </div>

                  <div className="min-w-0">
                    <div
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium"
                      style={{ color: 'var(--semantic-positive)' }}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: 'var(--semantic-positive)' }}
                      />
                      <span className="truncate">Predefinito entrate</span>
                    </div>
                    <AccountSelect
                      value={defaultIncomeAccountId}
                      accounts={accounts.filter((a) => !a.isArchived)}
                      onChange={onChangeDefaultIncomeAccount}
                    />
                  </div>
                </div>
              </SettingsRow>

              <SettingsRow
                title="Suggerimenti categoria da beneficiario"
                description="Suggerisce la categoria dallo storico del beneficiario."
                trailing={
                  <SettingsSwitch
                    checked={payeeCategorySuggestionsEnabled}
                    onChange={onTogglePayeeCategorySuggestions}
                    label="Suggerimenti categoria da beneficiario"
                  />
                }
              />
            </SettingsCard>
          </SettingsSection>

          <SettingsSection icon={<CalendarDays size={16} strokeWidth={1.7} />} title="Data e liste">
            <SettingsCard divided>
              <SettingsRow
                title="Formato data"
                description="Per campi data, scadenze e dettagli."
              >
                <div className="w-full sm:max-w-[320px]">
                  <PickerSelect
                    ariaLabel="Formato data"
                    title="Formato data"
                    value={dateFormat}
                    onChange={(v) => onChangeDateFormat(v as DateFormatId)}
                    options={DATE_FORMAT_OPTIONS.map((opt) => ({
                      value: opt.id,
                      label: `${opt.label} · ${formatDateFull('2026-12-20', opt.id)}`,
                    }))}
                    className="w-full"
                    triggerClassName={settingsTriggerClass}
                    triggerStyle={settingsTriggerStyle}
                  />
                  <div
                    data-date-preview
                    aria-live="polite"
                    className="mt-2 flex min-h-6 items-center justify-between gap-2 px-1 text-xs tabular-nums"
                  >
                    <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                      Anteprima
                    </span>
                    <span
                      className="min-w-0 truncate text-right font-medium"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatDateFull('2026-12-20', dateFormat)}
                    </span>
                  </div>
                </div>
              </SettingsRow>

              <SettingsRow
                title="Separatore periodi nelle liste"
                description="Divide le transazioni per mese o giorno."
              >
                <div className="w-full sm:max-w-[280px]">
                  <SettingsSegmented
                    options={[
                      { id: 'none', label: 'Nessuno' },
                      { id: 'month', label: 'Mese' },
                      { id: 'day', label: 'Giorno' },
                    ]}
                    value={periodGrouping}
                    onChange={onChangePeriodGrouping}
                    ariaLabel="Separatore periodi nelle liste"
                    fullWidth
                  />
                </div>
              </SettingsRow>

              <SettingsRow
                title="Mostra trasferimenti in Transazioni recenti"
                description="Nasconde i trasferimenti da Home."
                trailing={
                  <SettingsSwitch
                    checked={showTransfersInRecent}
                    onChange={onToggleTransfersInRecent}
                    label="Mostra trasferimenti in Transazioni recenti"
                  />
                }
              />
            </SettingsCard>
          </SettingsSection>

          {onChangePalette && (
            <SettingsSection icon={<Palette size={16} strokeWidth={1.7} />} title="Aspetto">
              <SettingsCard divided>
                <SettingsRow title="Palette colore" description="Tinta dell’app.">
                  <div
                    className="flex flex-wrap items-center gap-2 sm:gap-2.5"
                    role="radiogroup"
                    aria-label="Palette colore"
                    onKeyDown={(event) => {
                      if (!onChangePalette) return;
                      const currentIndex = PALETTE_OPTIONS.findIndex((opt) => opt.id === palette);
                      let nextIndex = -1;
                      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                        nextIndex = (currentIndex + 1) % PALETTE_OPTIONS.length;
                      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                        nextIndex = (currentIndex - 1 + PALETTE_OPTIONS.length) % PALETTE_OPTIONS.length;
                      } else if (event.key === 'Home') {
                        nextIndex = 0;
                      } else if (event.key === 'End') {
                        nextIndex = PALETTE_OPTIONS.length - 1;
                      }
                      if (nextIndex < 0) return;
                      event.preventDefault();
                      const next = PALETTE_OPTIONS[nextIndex];
                      onChangePalette(next.id);
                      event.currentTarget
                        .querySelector<HTMLButtonElement>(`[data-palette-option="${next.id}"]`)
                        ?.focus();
                    }}
                  >
                    {PALETTE_OPTIONS.map((opt) => {
                      const active = palette === opt.id;
                      const swatchColor = theme === 'light' ? opt.light : opt.dark;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={opt.label}
                          title={opt.label}
                          tabIndex={active ? 0 : -1}
                          data-palette-option={opt.id}
                          onClick={() => onChangePalette(opt.id)}
                          className="m3-pressable flex h-11 w-11 cursor-pointer items-center justify-center rounded-full sm:h-10 sm:w-10"
                          style={{
                            backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                            border: `2px solid ${active ? swatchColor : 'var(--border-hairline)'}`,
                          }}
                        >
                          <span
                            className="h-5 w-5 rounded-full"
                            style={{ backgroundColor: swatchColor }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </SettingsRow>
                {onChangeAmountDisplayMode && (
                  <SettingsRow
                    title="Stile display importo"
                    description="Effetto OLED LED dot-matrix nel campo importo."
                  >
                    <div
                      role="group"
                      aria-label="Stile display importo"
                      className="grid w-full grid-cols-2 gap-1.5 rounded-xl p-1 sm:max-w-[280px]"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={amountDisplayMode === 'standard'}
                        onClick={() => onChangeAmountDisplayMode('standard')}
                        className="min-h-10 cursor-pointer rounded-lg text-[13px] font-semibold transition-all sm:min-h-9"
                        style={{
                          backgroundColor:
                            amountDisplayMode === 'standard' ? 'var(--accent-soft)' : 'transparent',
                          border: `1px solid ${
                            amountDisplayMode === 'standard' ? 'var(--accent-primary)' : 'transparent'
                          }`,
                          color:
                            amountDisplayMode === 'standard'
                              ? 'var(--accent-primary)'
                              : 'var(--text-muted)',
                        }}
                      >
                        Standard
                      </button>
                      <button
                        type="button"
                        aria-pressed={amountDisplayMode === 'led'}
                        onClick={() => onChangeAmountDisplayMode('led')}
                        className="led-oled-surface min-h-10 cursor-pointer rounded-lg font-mono text-[12px] font-bold tracking-[0.12em] uppercase transition-all sm:min-h-9"
                        style={{
                          border: `1px solid ${
                            amountDisplayMode === 'led'
                              ? 'var(--accent-primary)'
                              : 'rgba(255,255,255,0.12)'
                          }`,
                          color:
                            amountDisplayMode === 'led'
                              ? 'var(--accent-primary)'
                              : 'rgba(232,236,240,0.75)',
                          textShadow:
                            amountDisplayMode === 'led'
                              ? '0 0 8px var(--accent-primary)'
                              : '0 0 4px rgba(255,255,255,0.22)',
                        }}
                      >
                        Retro LED
                      </button>
                    </div>
                  </SettingsRow>
                )}
              </SettingsCard>
            </SettingsSection>
          )}

          {onChangeHeatmapColorScheme && (
            <SettingsSection
              icon={<CalendarDays size={16} strokeWidth={1.7} />}
              title="Heat Map 12M"
              dataAttrs={{ 'data-settings-heatmap': '' }}
            >
              <SettingsCard>
                <SettingsRow
                  title="Tema colore"
                  description="Scala cromatica dei quadratini in Home."
                >
                  <div className="space-y-2.5">
                    <div className="w-full sm:max-w-[300px]">
                      <SettingsSegmented<HeatmapColorScheme>
                        options={HEATMAP_SCHEME_OPTIONS.map((o) => ({
                          id: o.id,
                          label: o.label,
                        }))}
                        value={heatmapColorScheme}
                        onChange={onChangeHeatmapColorScheme}
                        ariaLabel="Tema colore Heat Map 12M"
                        fullWidth
                      />
                    </div>
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      {(
                        HEATMAP_SCHEME_OPTIONS.find((o) => o.id === heatmapColorScheme)
                          ?.swatches ?? []
                      ).map((color, idx) => (
                        <span
                          key={idx}
                          className="h-3.5 w-3.5 rounded-[3px]"
                          style={{ background: color }}
                        />
                      ))}
                    </div>
                  </div>
                </SettingsRow>
              </SettingsCard>
            </SettingsSection>
          )}

          <SettingsSection
            icon={<Layers size={16} strokeWidth={1.7} />}
            title="Moduli"
            dataAttrs={{ 'data-settings-modules': '' }}
          >
            <SettingsCard divided>
              <SettingsRow
                title="Investimenti"
                description="ETF, BOT e prezzi automatici, separati dai conti."
                trailing={
                  <SettingsSwitch
                    checked={investmentsEnabled}
                    onChange={onToggleInvestments}
                    label="Investimenti"
                  />
                }
              />

              {!investmentsEnabled && (
                <div className="p-3.5" data-investments-disabled-actions>
                  <SettingsNotice tone="warning">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div
                          className="text-[13px] font-semibold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          Elimina dati investimenti
                        </div>
                        <div className="mt-0.5 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                          Cancella tutti i dati investimenti. Irreversibile.
                        </div>
                      </div>
                      <SettingsButton
                        variant="danger"
                        dataAttrs={{ 'data-delete-investments': '' }}
                        onClick={() => setConfirmDeleteInvestments(true)}
                      >
                        <Trash2 size={14} strokeWidth={1.7} />
                        Elimina dati investimenti
                      </SettingsButton>
                    </div>
                  </SettingsNotice>
                </div>
              )}
            </SettingsCard>
          </SettingsSection>

          <UpdateSection />
        </section>
      )}

      {/* TAB SICUREZZA (ADR-043): Master Password del caveau */}
      {activeTab === 'security' && (
        <VaultSecuritySection
          encrypted={vaultEncrypted}
          autoLockMinutes={autoLockMinutes}
          onChangeAutoLockMinutes={onChangeAutoLockMinutes}
          onExportBackup={onExportBackup}
          onEnable={onEnableVaultPassword}
          onChangePassword={onChangeVaultPassword}
          onDisable={onDisableVaultPassword}
          onLock={onLockVault}
          taskSwitcherPreviewsSupported={taskSwitcherPreviewsSupported}
          allowTaskSwitcherPreviews={allowTaskSwitcherPreviews}
          onToggleTaskSwitcherPreviews={onToggleTaskSwitcherPreviews}
        />
      )}

      {/* TAB 2: CATEGORIE */}
      {activeTab === 'categories' && (
        <section className="space-y-5 sm:space-y-6">
          <SettingsSection icon={<PlusCircle size={16} strokeWidth={1.7} />} title="Nuova categoria">
            <SettingsCard className="p-3.5 sm:p-4">
              <form onSubmit={handleCatSubmit} className="space-y-3" data-category-form>
                <div className="flex flex-wrap items-center gap-2">
                  <SettingsSegmented
                    ariaLabel="Tipo categoria"
                    value={newCatKind}
                    onChange={(kind) => {
                      setNewCatKind(kind);
                      setNewCatParentId('');
                    }}
                    options={[
                      { id: 'expense', label: 'Spese' },
                      { id: 'income', label: 'Guadagni' },
                    ]}
                    buttonDataAttrs={(id) => ({ 'data-category-kind': id })}
                  />

                  <PickerSelect
                    ariaLabel="Categoria principale"
                    title="Categoria principale"
                    value={newCatParentId}
                    onChange={setNewCatParentId}
                    placeholder="Categoria principale"
                    options={[
                      { value: '', label: 'Categoria principale' },
                      ...(newCatKind === 'expense' ? expenseParents : incomeParents).map((p) => ({
                        value: p.id,
                        label: `Dentro: ${p.name}`,
                      })),
                    ]}
                    className="min-w-[160px] flex-1"
                    triggerClassName={settingsTriggerClass}
                    triggerStyle={settingsTriggerStyle}
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label="Nome nuova categoria"
                    placeholder="Nome categoria"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    className={`${settingsInputClass} min-w-0 flex-1`}
                    style={settingsInputStyle}
                  />

                  <SettingsButton
                    variant="outline"
                    size="icon"
                    shape="rounded"
                    dataAttrs={{ 'data-open-icon-picker': '' }}
                    onClick={() => setIconPickerOpen(true)}
                    title="Scegli icona"
                    aria-label="Scegli icona"
                    aria-haspopup="dialog"
                    aria-expanded={iconPickerOpen}
                  >
                    <CategoryIcon name={newCatIcon} size={18} />
                  </SettingsButton>

                  <SettingsButton
                    type="submit"
                    variant="primary"
                    size="icon"
                    shape="rounded"
                    dataAttrs={{ 'data-add-category': '' }}
                    aria-label="Aggiungi categoria"
                    title="Aggiungi categoria"
                    disabled={!newCatName.trim()}
                  >
                    <Check size={18} strokeWidth={2} />
                  </SettingsButton>
                </div>
              </form>
            </SettingsCard>
          </SettingsSection>

          {renderCategoryGroup('Spese', expenseParents)}
          {renderCategoryGroup('Guadagni', incomeParents)}
        </section>
      )}

      {/* TAB 3: BENEFICIARI */}
      {activeTab === 'payees' && (
        <div className="space-y-5 sm:space-y-6" data-payees-section>
          {duplicatePayeeGroups.length > 0 && (
            <SettingsSection
              icon={<Merge size={16} strokeWidth={1.7} />}
              title="Possibili duplicati"
              description="Scegli il nome da mantenere e unisci."
              meta={<SettingsBadge tone="accent">{duplicatePayeeGroups.length}</SettingsBadge>}
            >
              <SettingsCard
                className="space-y-3 p-3.5 sm:p-4"
                dataAttrs={{ 'data-duplicate-payees-panel': '' }}
              >
                {duplicatePayeeGroups.map((group) => {
                  const preferred = pickPreferredPayee(group.payees);
                  const target =
                    group.payees.find((p) => p.id === duplicateTargets[group.key]) ?? preferred;
                  const sourceIds = group.payees.filter((p) => p.id !== target.id).map((p) => p.id);
                  return (
                    <div
                      key={group.key}
                      data-duplicate-group={group.key}
                      className="space-y-2 rounded-xl p-3"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    >
                      <div className="space-y-1">
                        {group.payees.map((p) => {
                          const selected = p.id === target.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              data-duplicate-target={p.id}
                              aria-pressed={selected}
                              onClick={() =>
                                setDuplicateTargets((prev) => ({ ...prev, [group.key]: p.id }))
                              }
                              className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--bg-elevated)]"
                              style={{
                                backgroundColor: selected ? 'var(--bg-elevated)' : 'transparent',
                                border: `1px solid ${selected ? 'var(--accent-primary)' : 'transparent'}`,
                              }}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full"
                                  style={{
                                    border: `1.5px solid ${
                                      selected ? 'var(--accent-primary)' : 'var(--border-strong)'
                                    }`,
                                  }}
                                >
                                  {selected && (
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: 'var(--accent-primary)' }}
                                    />
                                  )}
                                </span>
                                <span
                                  className="truncate text-[13px] font-medium"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {p.name}
                                </span>
                              </span>
                              <span
                                className="shrink-0 text-[12px] tabular-nums"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {p.usageCount} {p.usageCount === 1 ? 'uso' : 'usi'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Mantieni «{target.name}»{preferred.id === target.id ? ' (consigliato)' : ''}
                        </span>
                        <SettingsButton
                          variant="primary"
                          size="sm"
                          dataAttrs={{ 'data-merge-duplicates': group.key }}
                          onClick={() => {
                            onMergePayeeGroup(sourceIds, target.id);
                            setDuplicateTargets((prev) => {
                              const next = { ...prev };
                              delete next[group.key];
                              return next;
                            });
                          }}
                        >
                          <Merge size={13} strokeWidth={1.8} />
                          Unisci {sourceIds.length === 1 ? '1 duplicato' : `${sourceIds.length} duplicati`}
                        </SettingsButton>
                      </div>
                    </div>
                  );
                })}
              </SettingsCard>
            </SettingsSection>
          )}

          <SettingsSection
            icon={<Users size={16} strokeWidth={1.7} />}
            title="Beneficiari"
            meta={<SettingsBadge>{filteredPayees.length}</SettingsBadge>}
          >
            <SettingsCard divided>
              <div className="relative p-3.5">
                <Search
                  size={15}
                  strokeWidth={1.6}
                  className="pointer-events-none absolute top-1/2 left-6 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  placeholder="Cerca beneficiario..."
                  aria-label="Cerca beneficiario"
                  value={payeeSearch}
                  onChange={(e) => {
                    setPayeeSearch(e.target.value);
                    setPayeeVisibleCount(80);
                  }}
                  className={settingsInputClass}
                  style={{ ...settingsInputStyle, paddingLeft: 36 }}
                />
              </div>

              {filteredPayees.length === 0 ? (
                <div
                  className="px-4 py-8 text-center text-[13px]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Nessun beneficiario trovato.
                </div>
              ) : (
                <>
                  {filteredPayees.slice(0, payeeVisibleCount).map((p) => (
                    <SettingsListRow
                      key={p.id}
                      title={<span className="text-[15px] font-semibold">{p.name}</span>}
                      meta={`${p.usageCount} ${p.usageCount === 1 ? 'uso' : 'usi'}`}
                      onClick={() => setManagedPayeeId(p.id)}
                      ariaLabel={`Modifica beneficiario ${p.name}, ${p.usageCount} utilizzi`}
                      buttonDataAttrs={{ 'data-payee-row': p.id }}
                    />
                  ))}

                  {filteredPayees.length > payeeVisibleCount && (
                    <div className="p-3.5">
                      <SettingsButton
                        variant="outline"
                        fullWidth
                        onClick={() => setPayeeVisibleCount((n) => n + 80)}
                      >
                        Mostra altri ({filteredPayees.length - payeeVisibleCount})
                      </SettingsButton>
                    </div>
                  )}
                </>
              )}
            </SettingsCard>
          </SettingsSection>
        </div>
      )}

      {/* TAB 4: DATABASE & CESTINO */}
      {activeTab === 'database' && (
        <div className="space-y-7 sm:space-y-8">
          {/* Cestino (ADR-033) */}
          <TrashSection
            trash={trash}
            onRestore={onRestoreTrash}
            onPurge={onPurgeTrashEntry}
            onEmpty={onEmptyTrash}
          />

          {/* Backup automatici giornalieri (ADR-060) */}
          <BackupAutomaticiSection
            available={autoBackupAvailable}
            isDemoMode={isDemoMode}
            investmentsEnabled={investmentsEnabled}
            settings={autoBackupSettings}
            meta={autoBackupMeta}
            busy={autoBackupBusy}
            manualFeedback={autoBackupManualFeedback}
            onChangeSettings={onChangeAutoBackupSettings}
            onRunNow={onRunAutoBackupNow}
          />

          {/* Database principale Conti e Movimenti */}
          <SettingsSection
            icon={<Database size={16} strokeWidth={1.7} />}
            title="Database Conti e Movimenti"
            meta={<SettingsBadge>{isDemoMode ? 'Dati demo' : 'Dati reali'}</SettingsBadge>}
          >
            <SettingsCard divided>
              {/* Statistiche live */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-3 p-4 text-xs tabular-nums sm:grid-cols-4">
                <div>
                  <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                    Movimenti
                  </div>
                  <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {dbStats.transactions.toLocaleString('it-IT')}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                    Trasferimenti
                  </div>
                  <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {dbStats.transfers.toLocaleString('it-IT')}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                    Conti attivi
                  </div>
                  <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {dbStats.accountsActive}
                    <span className="ml-1 text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                      (+{dbStats.accountsHidden + dbStats.accountsArchived})
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                    Carte credito
                  </div>
                  <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {dbStats.cards}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                    Categorie
                  </div>
                  <div className="mt-0.5 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {dbStats.categories}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                    Beneficiari
                  </div>
                  <div className="mt-0.5 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {dbStats.payees.toLocaleString('it-IT')}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                    Pianificate
                  </div>
                  <div className="mt-0.5 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {dbStats.planned}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                    Crediti / Debiti
                  </div>
                  <div className="mt-0.5 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {dbStats.debtsCredits}
                  </div>
                </div>
              </div>

              {/* Azioni database ordinate: backup, import/demo, reset separato */}
              <div data-database-actions className="space-y-3 p-4">
                <input
                  ref={fbInputRef}
                  type="file"
                  accept=".bak,.sqlite,.db"
                  className="hidden"
                  onChange={handlePickFastBudgetFile}
                />
                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".vault,.sqlite,.db"
                  className="hidden"
                  onChange={handlePickSentinelBackup}
                />

                <div className="grid grid-cols-2 gap-2">
                  <SettingsButton
                    variant={exportBackupSuccess ? 'positive' : 'outline'}
                    className="w-full justify-center"
                    dataAttrs={{ 'data-export-db': '' }}
                    onClick={() => setExportNameKind('vault')}
                    disabled={exportBackupBusy}
                    aria-busy={exportBackupBusy || undefined}
                    title="Esporta backup cifrato .vault"
                  >
                    {exportBackupBusy ? (
                      <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
                    ) : exportBackupSuccess ? (
                      <Check size={13} strokeWidth={2.1} />
                    ) : (
                      <Download size={13} strokeWidth={1.6} />
                    )}
                    {exportBackupBusy ? 'Esportazione…' : exportBackupSuccess ? 'Fatto' : 'Esporta DB'}
                  </SettingsButton>

                  <SettingsButton
                    variant={restoreSuccess ? 'positive' : 'outline'}
                    className="w-full justify-center"
                    dataAttrs={{ 'data-restore-db': '' }}
                    onClick={() => backupInputRef.current?.click()}
                    disabled={restoreBusy}
                    aria-busy={restoreBusy || undefined}
                    title="Ripristina da file .vault"
                  >
                    {restoreBusy ? (
                      <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
                    ) : restoreSuccess ? (
                      <Check size={13} strokeWidth={2.1} />
                    ) : null}
                    {restoreBusy ? 'Ripristino…' : restoreSuccess ? 'Fatto' : 'Ripristina DB'}
                  </SettingsButton>

                  <SettingsButton
                    variant="primary"
                    className="w-full justify-center"
                    onClick={() => fbInputRef.current?.click()}
                    disabled={fbLoading}
                  >
                    <Upload size={14} strokeWidth={1.75} />
                    {fbLoading ? 'Analisi…' : 'Importa .bak'}
                  </SettingsButton>

                  <SettingsButton
                    variant={demoSuccess ? 'positive' : 'outline'}
                    className="w-full justify-center"
                    dataAttrs={{ 'data-load-demo': '' }}
                    onClick={() => void handleResetDemoDataClick()}
                    disabled={demoBusy}
                    aria-busy={demoBusy || undefined}
                  >
                    {demoBusy ? (
                      <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
                    ) : demoSuccess ? (
                      <Check size={13} strokeWidth={2.1} />
                    ) : (
                      <RotateCcw size={13} strokeWidth={1.6} />
                    )}
                    {demoBusy ? 'Caricamento…' : demoSuccess ? 'Caricata' : 'Dati demo'}
                  </SettingsButton>
                </div>

                <div
                  className="flex justify-end border-t pt-3"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <SettingsButton
                    variant="danger"
                    dataAttrs={{ 'data-reset-app-button': '' }}
                    onClick={() => setResetModalOpen(true)}
                  >
                    <Trash2 size={14} strokeWidth={1.7} />
                    Reset app
                  </SettingsButton>
                </div>
              </div>

              {fbError && (
                <div className="px-4 py-3.5">
                  <SettingsNotice tone="negative">
                    <span role="alert">{fbError}</span>
                  </SettingsNotice>
                </div>
              )}

              {fbPreview && (
                <div className="p-4">
                  <SettingsNotice tone="accent">
                    <div className="fade-in space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className="text-xs font-semibold tracking-wider uppercase"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          Anteprima importazione (offline)
                        </h3>
                        <SettingsButton
                          variant="ghost"
                          size="icon"
                          shape="circle"
                          onClick={() => setFbPreview(null)}
                          aria-label="Chiudi anteprima importazione"
                        >
                          <X size={14} strokeWidth={1.7} />
                        </SettingsButton>
                      </div>

                      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs tabular-nums sm:grid-cols-3">
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Conti attivi:</span>{' '}
                          <strong>{fbPreview.summary.accountsActive}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Conti nascosti:</span>{' '}
                          <strong>{fbPreview.summary.accountsHidden}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Archiviati:</span>{' '}
                          <strong>{fbPreview.summary.accountsArchived}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Carte credito:</span>{' '}
                          <strong>{fbPreview.summary.creditCards}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Categorie:</span>{' '}
                          <strong>{fbPreview.summary.categoriesTotal}</strong> (
                          {fbPreview.summary.subcategoriesTotal} sott.)
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Trasferimenti:</span>{' '}
                          <strong>{fbPreview.summary.transfersPaired.toLocaleString('it-IT')}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Movimenti unici:</span>{' '}
                          <strong>{fbPreview.summary.transactionsTotal.toLocaleString('it-IT')}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Rimborsi:</span>{' '}
                          <strong>{fbPreview.summary.reimbursementsCount}</strong>
                        </div>
                        <div>
                          <span style={{ color: 'var(--text-muted)' }}>Pianificate / C-D:</span>{' '}
                          <strong>
                            {fbPreview.summary.scheduledCount} / {fbPreview.summary.debtsCount}
                          </strong>
                        </div>
                      </div>

                      {fbPreview.summary.dateMin && fbPreview.summary.dateMax && (
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Periodo rilevato: {formatDateFull(fbPreview.summary.dateMin)} →{' '}
                          {formatDateFull(fbPreview.summary.dateMax)}
                        </div>
                      )}

                      <div className="flex flex-wrap justify-end gap-2 pt-1">
                        <SettingsButton variant="ghost" onClick={() => setFbPreview(null)}>
                          Annulla
                        </SettingsButton>
                        <SettingsButton
                          variant="positive"
                          dataAttrs={{ 'data-confirm-fastbudget-import': '' }}
                          onClick={() => void handleConfirmFastBudgetImport()}
                          disabled={fbCommitBusy}
                          aria-busy={fbCommitBusy || undefined}
                        >
                          {fbCommitBusy && (
                            <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
                          )}
                          {fbCommitBusy ? 'Importazione…' : 'Conferma e importa tutto'}
                        </SettingsButton>
                      </div>
                    </div>
                  </SettingsNotice>
                </div>
              )}
            </SettingsCard>
          </SettingsSection>

          {/* Database Investimenti separato (ADR-040) */}
          {investmentsEnabled && (
            <SettingsSection
              icon={<Database size={16} strokeWidth={1.7} />}
              title="Database Investimenti"
              meta={<SettingsBadge>Indipendente dai conti</SettingsBadge>}
              dataAttrs={{ 'data-investments-database': '' }}
            >
              <SettingsCard divided>
                <div className="grid grid-cols-2 gap-6 p-4 text-xs tabular-nums">
                  <div>
                    <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                      Broker
                    </div>
                    <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {dbStats.brokers}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
                      Strumenti (ETF / BOT)
                    </div>
                    <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {dbStats.assets}
                    </div>
                  </div>
                </div>

                {/* Chiave API Eulerpool (salvata solo in locale) */}
                <div data-eulerpool-key-section className="space-y-2.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className="min-w-0 truncate text-[14px] font-semibold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Chiave API Eulerpool
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <SettingsBadge
                        tone={eulerpoolApiKey ? 'positive' : 'neutral'}
                        dataAttrs={{ 'data-eulerpool-key-status': '' }}
                      >
                        {eulerpoolApiKey ? 'Attiva' : 'Assente'}
                      </SettingsBadge>
                      {eulerpoolApiKey && (
                        <button
                          type="button"
                          data-remove-eulerpool-key
                          aria-label="Rimuovi chiave API Eulerpool"
                          title="Rimuovi chiave API"
                          onClick={() => onSaveEulerpoolApiKey('')}
                          className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-8 sm:w-8"
                          style={{
                            border: '1px solid var(--border-hairline)',
                            color: 'var(--semantic-negative)',
                          }}
                        >
                          <Trash2 size={14} strokeWidth={1.8} />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      autoComplete="off"
                      aria-label="Chiave API Eulerpool"
                      placeholder={
                        eulerpoolApiKey
                          ? 'Nuova chiave per sostituire'
                          : 'Incolla la chiave API'
                      }
                      value={eulerpoolKeyInput}
                      onChange={(e) => setEulerpoolKeyInput(e.target.value)}
                      className={`${settingsInputClass} min-w-0 flex-1`}
                      style={settingsInputStyle}
                    />
                    <SettingsButton
                      variant="primary"
                      className="shrink-0"
                      dataAttrs={{ 'data-save-eulerpool-key': '' }}
                      disabled={!eulerpoolKeyInput.trim()}
                      onClick={() => {
                        const clean = eulerpoolKeyInput.trim();
                        if (!clean) return;
                        onSaveEulerpoolApiKey(clean);
                        setEulerpoolKeyInput('');
                      }}
                    >
                      <Check size={14} strokeWidth={2} />
                      Salva
                    </SettingsButton>
                  </div>
                  <div className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {lastPriceSyncAt
                      ? `Ultimo sync: ${lastPriceSyncAt.slice(0, 16).replace('T', ' ')}`
                      : 'Nessun aggiornamento automatico eseguito.'}
                  </div>
                  {lastPriceSyncError && (
                    <div className="text-[12px] font-medium" style={{ color: 'var(--semantic-warning)' }}>
                      Ultimo errore: {lastPriceSyncError}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 p-4">
                  <SettingsButton
                    variant={exportInvestmentsSuccess ? 'positive' : 'outline'}
                    className="w-full justify-center"
                    dataAttrs={{ 'data-export-investments': '' }}
                    onClick={() => setExportNameKind('investments')}
                    disabled={exportInvestmentsBusy}
                    aria-busy={exportInvestmentsBusy || undefined}
                  >
                    {exportInvestmentsBusy ? (
                      <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
                    ) : exportInvestmentsSuccess ? (
                      <Check size={13} strokeWidth={2.1} />
                    ) : (
                      <Download size={13} strokeWidth={1.6} />
                    )}
                    {exportInvestmentsBusy
                      ? 'Esportazione…'
                      : exportInvestmentsSuccess
                        ? 'Fatto'
                        : 'Esporta'}
                  </SettingsButton>
                  <SettingsButton
                    variant="danger"
                    className="w-full justify-center"
                    onClick={onResetInvestments}
                  >
                    <Trash2 size={14} strokeWidth={1.7} />
                    Reset investimenti
                  </SettingsButton>
                </div>
              </SettingsCard>
            </SettingsSection>
          )}
        </div>
      )}

      <CategoryIconPicker
        open={iconPickerOpen}
        value={newCatIcon}
        onSelect={(key) => {
          setNewCatIcon(key);
          setIconPickerOpen(false);
        }}
        onClose={() => setIconPickerOpen(false)}
      />

      <CategoryEditModal
        open={Boolean(editingCategory)}
        category={editingCategory}
        categories={categories}
        onClose={() => setEditingCategory(null)}
        onSave={(updated) => {
          if (editingCategory) onUpdateCategory(editingCategory, updated);
          setEditingCategory(null);
        }}
      />

      <ExportNameModal
        open={Boolean(exportNameKind)}
        kind={exportNameKind ?? 'vault'}
        onClose={() => setExportNameKind(null)}
        onConfirm={handleConfirmExportName}
      />

      <PayeeModal
        open={Boolean(managedPayee)}
        payee={managedPayee}
        payees={payees}
        onClose={() => setManagedPayeeId(null)}
        onRename={onRenamePayee}
        onMerge={onMergePayee}
        onRequestDelete={setPendingPayeeDelete}
      />

      <ResetAppModal
        open={resetModalOpen}
        onCancel={() => setResetModalOpen(false)}
        onConfirm={() => {
          setResetModalOpen(false);
          onWipeAllData();
        }}
      />

      <ConfirmDialog
        open={confirmDeleteInvestments}
        title="Eliminare tutti i dati investimenti?"
        description="Verranno cancellati definitivamente broker, strumenti, lotti, storico delle valutazioni, chiave API Eulerpool e le voci del Cestino di broker e strumenti. L’operazione non può essere annullata."
        confirmLabel="Elimina dati investimenti"
        tone="danger"
        onCancel={() => setConfirmDeleteInvestments(false)}
        onConfirm={() => {
          onDeleteInvestmentsData();
          setConfirmDeleteInvestments(false);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingPayeeDelete)}
        title="Spostare il beneficiario nel Cestino?"
        description={
          pendingPayeeDelete ? (
            <>
              «{pendingPayeeDelete.name}» verrà spostato nel Cestino e potrà essere ripristinato entro{' '}
              {TRASH_RETENTION_DAYS} giorni. I movimenti esistenti non cambiano.
            </>
          ) : undefined
        }
        confirmLabel="Sposta nel Cestino"
        tone="danger"
        onCancel={() => setPendingPayeeDelete(null)}
        onConfirm={() => {
          if (pendingPayeeDelete) onDeletePayee(pendingPayeeDelete.id);
          setPendingPayeeDelete(null);
        }}
      />
    </div>
  );
};
