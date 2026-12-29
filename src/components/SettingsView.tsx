import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  LoaderCircle,
  Lock,
  Merge,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UserRound,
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
import type { AutoBackupMeta, AutoBackupSettings } from '../utils/autoBackup';
import type { BackupKind } from '../utils/backupNaming';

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
}

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'general', label: 'Generale' },
  { id: 'security', label: 'Sicurezza' },
  { id: 'categories', label: 'Categorie' },
  { id: 'payees', label: 'Beneficiari' },
  { id: 'database', label: 'Database e Cestino' },
];

const SettingsSwitch: React.FC<{ checked: boolean; onChange: () => void; label: string }> = ({
  checked,
  onChange,
  label,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl sm:h-9 sm:w-11"
  >
    <span
      aria-hidden="true"
      className="relative inline-flex h-5 w-9 items-center rounded-full border transition-colors"
      style={{
        backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-elevated)',
        borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
      }}
    >
      <span
        className="inline-block h-3.5 w-3.5 rounded-full transition-transform"
        style={{
          backgroundColor: checked ? '#F8FAFC' : 'var(--text-secondary)',
          transform: checked ? 'translateX(17px)' : 'translateX(2px)',
        }}
      />
    </span>
  </button>
);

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
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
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
    <div className="space-y-1">
      <div
        className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em]"
        style={{ color: 'var(--text-secondary)' }}
      >
        <span
          className="inline-block h-3.5 w-[3px] rounded-full"
          style={{ backgroundColor: 'var(--accent-primary)' }}
          aria-hidden="true"
        />
        {title} ({parents.length})
      </div>
      {parents.map((p) => {
        const subs = categories.filter((c) => c.parentId === p.id);
        const expanded = expandedParentIds.has(p.id);
        const isSystem = isSystemCategory(p);
        const hasSubs = subs.length > 0;
        return (
          <div key={p.id} className="hairline-b" data-category-row={p.id}>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  if (hasSubs) toggleParent(p.id);
                  else openCategoryEdit(p);
                }}
                className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between py-2.5 text-left hover:bg-[var(--bg-surface)]"
              >
                <span
                  className="flex min-w-0 items-center gap-2.5 text-base font-medium"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <span className="w-4 shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {hasSubs ? (
                      expanded ? (
                        <ChevronDown size={16} strokeWidth={1.6} />
                      ) : (
                        <ChevronRight size={16} strokeWidth={1.6} />
                      )
                    ) : null}
                  </span>
                  <CategoryIcon name={p.icon} size={17} />
                  <span className="truncate">{p.name}</span>
                  {isSystem && (
                    <span
                      data-system-category-badge
                      title="Categoria di sistema: non modificabile"
                      aria-label="Categoria di sistema"
                      className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium"
                      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}
                    >
                      <Lock size={11} strokeWidth={1.6} />
                      Sistema
                    </span>
                  )}
                </span>
                {hasSubs && (
                  <span className="shrink-0 pr-1 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {subs.length} sott.
                  </span>
                )}
              </button>
              {!isSystem && (
                <button
                  type="button"
                  data-category-edit={p.id}
                  onClick={() => openCategoryEdit(p)}
                  aria-label={`Modifica categoria ${p.name}`}
                  title="Modifica categoria"
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <Pencil size={14} strokeWidth={1.6} />
                </button>
              )}
            </div>
            {expanded && hasSubs && (
              <div className="space-y-0.5 pb-2.5 pl-8">
                {subs.map((s) => {
                  const subSystem = isSystemCategory(s);
                  return (
                    <div key={s.id} className="flex items-center gap-0.5" data-category-row={s.id}>
                      <button
                        type="button"
                        disabled={subSystem}
                        onClick={() => openCategoryEdit(s)}
                        className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-1 text-left text-sm hover:bg-[var(--bg-surface)] disabled:cursor-default"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <CategoryIcon name={s.icon || p.icon} size={15} />
                        <span className="truncate">{s.name}</span>
                      </button>
                      {!subSystem && (
                        <button
                          type="button"
                          data-category-edit={s.id}
                          onClick={() => openCategoryEdit(s)}
                          aria-label={`Modifica sottocategoria ${s.name}`}
                          title="Modifica sottocategoria"
                          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Pencil size={13} strokeWidth={1.6} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="fade-in max-w-2xl space-y-6">
      {/* Clean tab switcher: singola riga con scroll orizzontale su mobile e desktop */}
      <div className="hairline-b flex gap-1.5 overflow-x-auto pb-3 sm:gap-1">
        {TABS.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-settings-tab={t.id}
              onClick={() => setActiveTab(t.id)}
              className="min-h-10 shrink-0 cursor-pointer whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium sm:min-h-9 sm:px-3 sm:py-1.5 sm:text-xs"
              style={{
                backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: GENERALE */}
      {activeTab === 'general' && (
        <section className="space-y-6">
          {/* Profilo personale (sidebar avatar + nome) */}
          <div className="hairline-b pb-5" data-profile-settings>
            <div className="mb-3 flex items-center gap-2">
              <UserRound size={16} strokeWidth={1.7} style={{ color: 'var(--accent-primary)' }} />
              <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                Profilo
              </h2>
            </div>

            <div
              className="flex items-center gap-3.5 rounded-2xl p-3.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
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
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  aria-label="Carica foto"
                  className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full"
                  style={{
                    backgroundColor: 'var(--accent-fill)',
                    color: 'var(--on-accent)',
                    border: '2px solid var(--bg-surface)',
                  }}
                >
                  <Camera size={12} strokeWidth={2.2} />
                </button>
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
                    className="min-h-[38px] min-w-0 flex-1 rounded-xl px-3 py-1.5 text-[14px] font-medium outline-none focus:border-[var(--accent-primary)]"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      border: '1px solid var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  {profileAvatarDataUrl && (
                    <button
                      type="button"
                      onClick={() => onChangeProfileAvatar?.(undefined)}
                      aria-label="Rimuovi foto profilo"
                      title="Rimuovi foto"
                      className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)]"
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
            </div>
          </div>

          <AvatarCropModal
            open={Boolean(cropImageSrc)}
            imageSrc={cropImageSrc}
            onCancel={() => setCropImageSrc(null)}
            onConfirm={(dataUrl) => {
              onChangeProfileAvatar?.(dataUrl);
              setCropImageSrc(null);
            }}
          />

          {/* Default Expense & Income accounts */}
          <div className="hairline-b space-y-4 pb-6">
            <div>
              <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Conti predefiniti
              </div>
              <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Stellina in Conti: rossa uscite, verde entrate.
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div className="min-w-0">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--semantic-negative)' }}>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: 'var(--semantic-negative)' }} />
                  <span className="truncate">Predefinito uscite</span>
                </div>
                <AccountSelect
                  value={defaultExpenseAccountId}
                  accounts={accounts.filter((a) => !a.isArchived)}
                  onChange={onChangeDefaultExpenseAccount}
                />
              </div>

              <div className="min-w-0">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium" style={{ color: 'var(--semantic-positive)' }}>
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: 'var(--semantic-positive)' }} />
                  <span className="truncate">Predefinito entrate</span>
                </div>
                <AccountSelect
                  value={defaultIncomeAccountId}
                  accounts={accounts.filter((a) => !a.isArchived)}
                  onChange={onChangeDefaultIncomeAccount}
                />
              </div>
            </div>
          </div>

          {/* Date format (ADR-032, ADR-051: controllo e anteprima impilati e allineati) */}
          <div className="hairline-b pb-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
              <div className="min-w-0">
                <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                  Formato data
                </div>
                <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Per campi data, scadenze e dettagli.
                </div>
              </div>
              <div className="w-full shrink-0 sm:w-[300px]">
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
                  triggerClassName="min-h-11 w-full px-3 py-2 text-sm font-medium sm:min-h-9 sm:px-2.5 sm:py-1.5 sm:text-xs"
                  triggerStyle={{
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--text-primary)',
                  }}
                />
                <div
                  data-date-preview
                  aria-live="polite"
                  className="mt-2 flex min-h-6 items-center justify-between gap-2 px-1 text-xs tabular-nums"
                >
                  <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                    Anteprima
                  </span>
                  <span className="min-w-0 truncate text-right font-medium" style={{ color: 'var(--text-primary)' }}>
                    {formatDateFull('2026-12-20', dateFormat)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Payee category suggestions toggle (ADR-032) */}
          <div className="hairline-b flex items-center justify-between gap-4 pb-5">
            <div>
              <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Suggerimenti categoria da beneficiario
              </div>
              <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Suggerisce la categoria dallo storico del beneficiario.
              </div>
            </div>
            <SettingsSwitch
              checked={payeeCategorySuggestionsEnabled}
              onChange={onTogglePayeeCategorySuggestions}
              label="Suggerimenti categoria da beneficiario"
            />
          </div>

          {/* Period separators in transaction lists */}
          <div className="hairline-b flex flex-wrap items-center justify-between gap-4 pb-5">
            <div>
              <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Separatore periodi nelle liste
              </div>
              <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Divide le transazioni per mese o giorno.
              </div>
            </div>

            <div
              className="inline-flex p-0.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              {(
                [
                  { id: 'none', label: 'Nessuno' },
                  { id: 'month', label: 'Mese' },
                  { id: 'day', label: 'Giorno' },
                ] as const
              ).map((opt) => {
                const active = periodGrouping === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangePeriodGrouping(opt.id)}
                    className="m3-pressable cursor-pointer rounded-md px-3 py-1 text-xs font-medium"
                    style={{
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Transfers in recent */}
          <div className="hairline-b flex items-center justify-between gap-4 pb-5">
            <div>
              <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Mostra trasferimenti in Transazioni recenti
              </div>
              <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Nasconde i trasferimenti da Home.
              </div>
            </div>
            <SettingsSwitch
              checked={showTransfersInRecent}
              onChange={onToggleTransfersInRecent}
              label="Mostra trasferimenti in Transazioni recenti"
            />
          </div>

          {/* ADR-040: Moduli opzionali */}
          <div className="hairline-b space-y-4 pb-5" data-settings-modules>
            <div>
              <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Moduli
              </div>
              <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                I moduli disattivati mantengono i dati.
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                  Investimenti
                </div>
                <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  ETF, BOT e prezzi automatici, separati dai conti.
                </div>
              </div>
              <SettingsSwitch
                checked={investmentsEnabled}
                onChange={onToggleInvestments}
                label="Investimenti"
              />
            </div>

            {!investmentsEnabled && (
              <div
                data-investments-disabled-actions
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3.5 py-3"
                style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-hairline)' }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    Elimina dati investimenti
                  </div>
                  <div className="mt-0.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    Cancella tutti i dati investimenti. Irreversibile.
                  </div>
                </div>
                <button
                  type="button"
                  data-delete-investments
                  onClick={() => setConfirmDeleteInvestments(true)}
                  className="ml-auto inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9 sm:py-1.5"
                  style={{ border: '1px solid var(--border-hairline)', color: 'var(--semantic-negative)' }}
                >
                  <Trash2 size={13} strokeWidth={1.5} />
                  Elimina dati investimenti
                </button>
              </div>
            )}
          </div>

          {/* Palette colore Material 3 Expressive */}
          {onChangePalette && (
            <div className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                  Palette colore
                </div>
                <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Tinta dell’app.
                </div>
              </div>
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
                      className="m3-pressable flex h-10 w-10 cursor-pointer items-center justify-center rounded-full"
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
            </div>
          )}

          {/* Aggiornamenti app (ADR-053): controllo manuale via GitHub Releases */}
          <div className="hairline-t pt-5">
            <UpdateSection />
          </div>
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

      {/* TAB 2: CATEGORIE (collapsed accordion, clean!) */}
      {activeTab === 'categories' && (
        <section className="space-y-6">
          <form onSubmit={handleCatSubmit} className="space-y-2" data-category-form>
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Tipo categoria"
                className="inline-flex shrink-0 gap-1 rounded-lg p-0.5"
                style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
              >
                {(
                  [
                    { id: 'expense', label: 'Spese' },
                    { id: 'income', label: 'Guadagni' },
                  ] as const
                ).map((opt) => {
                  const active = newCatKind === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-category-kind={opt.id}
                      aria-pressed={active}
                      onClick={() => {
                        setNewCatKind(opt.id);
                        setNewCatParentId('');
                      }}
                      className="cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                        border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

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
                className="min-w-0 flex-1"
                triggerClassName="min-h-11 w-full px-2.5 py-1.5 text-xs sm:min-h-9"
                triggerStyle={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                aria-label="Nome nuova categoria"
                placeholder="Nome categoria"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                className="min-h-11 min-w-0 flex-1 px-3 py-2 text-sm sm:min-h-9"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-sm)',
                  color: 'var(--text-primary)',
                }}
              />

              <div className="shrink-0">
                <button
                  type="button"
                  data-open-icon-picker
                  onClick={() => setIconPickerOpen(true)}
                  title="Scegli icona"
                  aria-label="Scegli icona"
                  aria-haspopup="dialog"
                  aria-expanded={iconPickerOpen}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: `1px solid ${iconPickerOpen ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                    color: 'var(--text-primary)',
                  }}
                >
                  <CategoryIcon name={newCatIcon} size={18} />
                </button>
              </div>

              <button
                type="submit"
                data-add-category
                aria-label="Aggiungi categoria"
                title="Aggiungi categoria"
                disabled={!newCatName.trim()}
                className="m3-pressable flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40 sm:h-9 sm:w-9"
                style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
              >
                <Check size={18} strokeWidth={2} />
                <span className="sr-only">Aggiungi</span>
              </button>
            </div>
          </form>

          {renderCategoryGroup('Spese', expenseParents)}
          {renderCategoryGroup('Guadagni', incomeParents)}
        </section>
      )}

      {/* TAB 3: BENEFICIARI */}
      {activeTab === 'payees' && (
        <section className="space-y-4" data-payees-section>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:w-72">
              <Search
                size={15}
                strokeWidth={1.5}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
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
                className="min-h-11 w-full rounded-xl py-2.5 pr-3 pl-9 text-sm outline-none focus:border-[var(--accent-primary)] sm:min-h-9 sm:py-2 sm:text-xs"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {filteredPayees.length.toLocaleString('it-IT')}{' '}
              {filteredPayees.length === 1 ? 'beneficiario' : 'beneficiari'}
            </div>
          </div>

          {duplicatePayeeGroups.length > 0 && (
            <div
              data-duplicate-payees-panel
              className="space-y-3 rounded-2xl p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex items-start gap-3">
                <span
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  aria-hidden="true"
                >
                  <Merge size={15} strokeWidth={1.7} />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                    Possibili duplicati ({duplicatePayeeGroups.length})
                  </div>
                  <div className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Scegli il nome da mantenere e unisci.
                  </div>
                </div>
              </div>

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
                            className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-left"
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
                                  border: `1.5px solid ${selected ? 'var(--accent-primary)' : 'var(--border-strong)'}`,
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
                                className="truncate text-sm font-medium"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {p.name}
                              </span>
                            </span>
                            <span
                              className="shrink-0 text-xs tabular-nums"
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
                      <button
                        type="button"
                        data-merge-duplicates={group.key}
                        onClick={() => {
                          onMergePayeeGroup(sourceIds, target.id);
                          setDuplicateTargets((prev) => {
                            const next = { ...prev };
                            delete next[group.key];
                            return next;
                          });
                        }}
                        className="m3-pressable inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium"
                        style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                      >
                        <Merge size={13} strokeWidth={1.8} />
                        Unisci {sourceIds.length === 1 ? '1 duplicato' : `${sourceIds.length} duplicati`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {filteredPayees.length === 0 ? (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              Nessun beneficiario trovato.
            </div>
          ) : (
            <>
              <div>
                {filteredPayees.slice(0, payeeVisibleCount).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    data-payee-row={p.id}
                    onClick={() => setManagedPayeeId(p.id)}
                    aria-label={`Modifica beneficiario ${p.name}, ${p.usageCount} utilizzi`}
                    className="hairline-b flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[var(--bg-surface)] active:bg-[var(--bg-surface)]"
                  >
                    <span
                      className="min-w-0 flex-1 truncate text-sm font-medium"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {p.name}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span
                        className="text-xs tabular-nums whitespace-nowrap"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {p.usageCount} {p.usageCount === 1 ? 'uso' : 'usi'}
                      </span>
                      <ChevronRight
                        size={15}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        style={{ color: 'var(--text-muted)' }}
                      />
                    </span>
                  </button>
                ))}
              </div>

              {filteredPayees.length > payeeVisibleCount && (
                <button
                  type="button"
                  onClick={() => setPayeeVisibleCount((n) => n + 80)}
                  className="m3-pressable inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                  style={{ border: '1px solid var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  Mostra altri ({filteredPayees.length - payeeVisibleCount})
                </button>
              )}
            </>
          )}
        </section>
      )}

      {/* TAB 4: DATABASE & CESTINO (Conti/Spese + Cestino + DB Investimenti separato) */}
      {activeTab === 'database' && (
        <div className="space-y-8">
          {/* SECTION 0: Cestino (ADR-033) */}
          <TrashSection
            trash={trash}
            onRestore={onRestoreTrash}
            onPurge={onPurgeTrashEntry}
            onEmpty={onEmptyTrash}
          />

          {/* ADR-060: backup automatici giornalieri (sopra i backup manuali) */}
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

          {/* SECTION A: Main Cashflow & Accounts DB */}
          <section className="hairline-b space-y-5 pb-8">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database size={16} strokeWidth={1.5} style={{ color: 'var(--accent-primary)' }} />
                <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Database Conti e Movimenti
                </h2>
              </div>
              <span className="rounded px-2 py-0.5 text-[10px] font-medium" style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)', border: '1px solid var(--border-hairline)' }}>
                {isDemoMode ? 'Dati demo' : 'Dati reali'}
              </span>
            </div>

            {/* Compact live statistics grid */}
            <div
              className="grid grid-cols-2 gap-x-6 gap-y-3 p-4 text-xs tabular-nums sm:grid-cols-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Movimenti</div>
                <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {dbStats.transactions.toLocaleString('it-IT')}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Trasferimenti</div>
                <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {dbStats.transfers.toLocaleString('it-IT')}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Conti attivi</div>
                <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {dbStats.accountsActive}
                  <span className="ml-1 text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                    (+{dbStats.accountsHidden + dbStats.accountsArchived})
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Carte credito</div>
                <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {dbStats.cards}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Categorie</div>
                <div className="mt-0.5 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {dbStats.categories}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Beneficiari</div>
                <div className="mt-0.5 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {dbStats.payees.toLocaleString('it-IT')}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Pianificate</div>
                <div className="mt-0.5 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {dbStats.planned}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Crediti / Debiti</div>
                <div className="mt-0.5 text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {dbStats.debtsCredits}
                </div>
              </div>
            </div>

            {/* Clean button grid — zero awkward wrapping on mobile */}
            <div data-database-actions className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
              <input ref={fbInputRef} type="file" accept=".bak,.sqlite,.db" className="hidden" onChange={handlePickFastBudgetFile} />
              <button
                type="button"
                onClick={() => fbInputRef.current?.click()}
                disabled={fbLoading}
                className="col-span-2 inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium disabled:opacity-50 sm:col-span-1 sm:min-h-9"
                style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
              >
                <Upload size={14} strokeWidth={1.75} />
                {fbLoading ? 'Analisi...' : 'Importa .bak'}
              </button>

              <button
                type="button"
                data-export-db
                onClick={() => setExportNameKind('vault')}
                disabled={exportBackupBusy}
                aria-busy={exportBackupBusy || undefined}
                title="Esporta backup cifrato .vault"
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:cursor-wait disabled:opacity-60 sm:min-h-9"
                style={{
                  border: `1px solid ${exportBackupSuccess ? 'var(--semantic-positive)' : 'var(--border-hairline)'}`,
                  color: exportBackupSuccess ? 'var(--semantic-positive)' : 'var(--text-primary)',
                }}
              >
                {exportBackupBusy ? (
                  <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
                ) : exportBackupSuccess ? (
                  <Check size={13} strokeWidth={2.1} />
                ) : (
                  <Download size={13} strokeWidth={1.5} />
                )}
                {exportBackupBusy ? 'Esportazione…' : exportBackupSuccess ? 'Fatto ✓' : 'Esporta DB'}
              </button>

              <input ref={backupInputRef} type="file" accept=".vault,.sqlite,.db" className="hidden" onChange={handlePickSentinelBackup} />
              <button
                type="button"
                data-restore-db
                onClick={() => backupInputRef.current?.click()}
                disabled={restoreBusy}
                aria-busy={restoreBusy || undefined}
                title="Ripristina da file .vault"
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:cursor-wait disabled:opacity-60 sm:min-h-9"
                style={{
                  border: `1px solid ${restoreSuccess ? 'var(--semantic-positive)' : 'var(--border-hairline)'}`,
                  color: restoreSuccess ? 'var(--semantic-positive)' : 'var(--text-secondary)',
                }}
              >
                {restoreBusy ? (
                  <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
                ) : restoreSuccess ? (
                  <Check size={13} strokeWidth={2.1} />
                ) : null}
                {restoreBusy ? 'Ripristino…' : restoreSuccess ? 'Fatto ✓' : 'Ripristina DB'}
              </button>

              <button
                type="button"
                data-load-demo
                onClick={() => void handleResetDemoDataClick()}
                disabled={demoBusy}
                aria-busy={demoBusy || undefined}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:cursor-wait disabled:opacity-60 sm:min-h-9"
                style={{
                  border: `1px solid ${demoSuccess ? 'var(--semantic-positive)' : 'var(--border-hairline)'}`,
                  color: demoSuccess ? 'var(--semantic-positive)' : 'var(--text-secondary)',
                }}
              >
                {demoBusy ? (
                  <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
                ) : demoSuccess ? (
                  <Check size={13} strokeWidth={2.1} />
                ) : (
                  <RotateCcw size={13} strokeWidth={1.5} />
                )}
                {demoBusy ? 'Caricamento…' : demoSuccess ? 'Demo caricata ✓' : 'Carica dati demo'}
              </button>

              <button
                type="button"
                data-reset-app-button
                onClick={() => setResetModalOpen(true)}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9"
                style={{ border: '1px solid var(--border-hairline)', color: 'var(--semantic-negative)' }}
              >
                <Trash2 size={13} strokeWidth={1.5} />
                Reset totale app
              </button>
            </div>

            {fbError && <div className="text-xs font-medium" style={{ color: 'var(--semantic-negative)' }}>{fbError}</div>}

            {fbPreview && (
              <div
                className="fade-in space-y-3 p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--accent-primary)',
                  borderRadius: 'var(--radius-md)',
                }}
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                    Anteprima importazione (offline)
                  </h3>
                  <button type="button" onClick={() => setFbPreview(null)} className="cursor-pointer p-0.5" style={{ color: 'var(--text-muted)' }}>
                    <X size={14} strokeWidth={1.5} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs tabular-nums sm:grid-cols-3">
                  <div><span style={{ color: 'var(--text-muted)' }}>Conti attivi:</span> <strong>{fbPreview.summary.accountsActive}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Conti nascosti:</span> <strong>{fbPreview.summary.accountsHidden}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Archiviati:</span> <strong>{fbPreview.summary.accountsArchived}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Carte credito:</span> <strong>{fbPreview.summary.creditCards}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Categorie:</span> <strong>{fbPreview.summary.categoriesTotal}</strong> ({fbPreview.summary.subcategoriesTotal} sott.)</div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Trasferimenti:</span> <strong>{fbPreview.summary.transfersPaired.toLocaleString('it-IT')}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Movimenti unici:</span> <strong>{fbPreview.summary.transactionsTotal.toLocaleString('it-IT')}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Rimborsi:</span> <strong>{fbPreview.summary.reimbursementsCount}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Pianificate / C-D:</span> <strong>{fbPreview.summary.scheduledCount} / {fbPreview.summary.debtsCount}</strong></div>
                </div>

                {fbPreview.summary.dateMin && fbPreview.summary.dateMax && (
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Periodo rilevato: {formatDateFull(fbPreview.summary.dateMin)} → {formatDateFull(fbPreview.summary.dateMax)}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setFbPreview(null)} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3 py-1.5 text-xs sm:min-h-9" style={{ color: 'var(--text-secondary)' }}>
                    Annulla
                  </button>
                  <button
                    type="button"
                    data-confirm-fastbudget-import
                    onClick={() => void handleConfirmFastBudgetImport()}
                    disabled={fbCommitBusy}
                    aria-busy={fbCommitBusy || undefined}
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium disabled:cursor-wait disabled:opacity-70 sm:min-h-9"
                    style={{ backgroundColor: 'var(--semantic-positive-fill)', color: 'var(--on-accent)' }}
                  >
                    {fbCommitBusy && <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />}
                    {fbCommitBusy ? 'Importazione…' : 'Conferma e importa tutto'}
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* SECTION B: Separate Investments Database (independent from Fast Budget) — hidden when module OFF (ADR-040) */}
          {investmentsEnabled && (
          <section className="space-y-4" data-investments-database>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database size={16} strokeWidth={1.5} style={{ color: 'var(--chart-investments)' }} />
                <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Database Investimenti
                </h2>
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Indipendente dai conti
              </span>
            </div>

            <div
              className="grid grid-cols-2 gap-6 p-4 text-xs tabular-nums"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Broker</div>
                <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {dbStats.brokers}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>Strumenti (ETF / BOT)</div>
                <div className="mt-0.5 text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {dbStats.assets}
                </div>
              </div>
            </div>

            {/* ADR-039: chiave API Eulerpool (salvata solo in locale) */}
            <div
              data-eulerpool-key-section
              className="space-y-2 rounded-xl p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Prezzi automatici ETF · Eulerpool
                </div>
                <span
                  data-eulerpool-key-status
                  className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: eulerpoolApiKey ? 'var(--semantic-positive)' : 'var(--text-muted)',
                  }}
                >
                  {eulerpoolApiKey ? 'Chiave salvata localmente' : 'Nessuna chiave'}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <input
                  type="password"
                  autoComplete="off"
                  aria-label="Chiave API Eulerpool"
                  placeholder={eulerpoolApiKey ? 'Inserisci una nuova chiave per sostituirla' : 'Incolla qui la chiave API Eulerpool'}
                  value={eulerpoolKeyInput}
                  onChange={(e) => setEulerpoolKeyInput(e.target.value)}
                  className="min-w-0 flex-1 px-3 py-2 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  data-save-eulerpool-key
                  disabled={!eulerpoolKeyInput.trim()}
                  onClick={() => {
                    const clean = eulerpoolKeyInput.trim();
                    if (!clean) return;
                    onSaveEulerpoolApiKey(clean);
                    setEulerpoolKeyInput('');
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-40"
                  style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
                >
                  <Check size={13} strokeWidth={1.75} />
                  Salva chiave
                </button>
                {eulerpoolApiKey && (
                  <button
                    type="button"
                    data-remove-eulerpool-key
                    onClick={() => onSaveEulerpoolApiKey('')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                    style={{ border: '1px solid var(--border-hairline)', color: 'var(--semantic-negative)' }}
                  >
                    Rimuovi
                  </button>
                )}
              </div>
              <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {lastPriceSyncAt
                  ? `Ultimo aggiornamento riuscito: ${lastPriceSyncAt.slice(0, 16).replace('T', ' ')}`
                  : 'Nessun aggiornamento automatico ancora eseguito.'}
              </div>
              {lastPriceSyncError && (
                <div className="text-[11px] font-medium" style={{ color: 'var(--semantic-warning)' }}>
                  Ultimo errore: {lastPriceSyncError}
                </div>
              )}
              <div
                data-eulerpool-note
                className="mt-2 flex items-stretch gap-2.5 pt-1"
                style={{ borderTop: '1px solid var(--border-hairline)' }}
              >
                <span
                  aria-hidden="true"
                  className="w-[3px] shrink-0 rounded-full"
                  style={{ backgroundColor: 'var(--semantic-warning)' }}
                />
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Prezzi EOD ETF via API Eulerpool (ISIN). Chiave gratuita su{' '}
                  <a
                    href="https://eulerpool.com/developers/register"
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    eulerpool.com/developers/register
                  </a>
                  , salvata solo qui. Senza chiave o ISIN non coperto resta il valore manuale.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                data-export-investments
                onClick={() => setExportNameKind('investments')}
                disabled={exportInvestmentsBusy}
                aria-busy={exportInvestmentsBusy || undefined}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:cursor-wait disabled:opacity-60 sm:min-h-9"
                style={{
                  border: `1px solid ${exportInvestmentsSuccess ? 'var(--semantic-positive)' : 'var(--border-hairline)'}`,
                  color: exportInvestmentsSuccess ? 'var(--semantic-positive)' : 'var(--text-primary)',
                }}
              >
                {exportInvestmentsBusy ? (
                  <LoaderCircle size={13} strokeWidth={1.7} className="animate-spin" />
                ) : exportInvestmentsSuccess ? (
                  <Check size={13} strokeWidth={2.1} />
                ) : (
                  <Download size={13} strokeWidth={1.5} />
                )}
                {exportInvestmentsBusy
                  ? 'Esportazione…'
                  : exportInvestmentsSuccess
                  ? 'Fatto ✓'
                  : 'Esporta investimenti'}
              </button>
              <button
                type="button"
                onClick={onResetInvestments}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9"
                style={{ border: '1px solid var(--border-hairline)', color: 'var(--semantic-negative)' }}
              >
                <Trash2 size={13} strokeWidth={1.5} />
                Reset investimenti
              </button>
            </div>
          </section>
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
