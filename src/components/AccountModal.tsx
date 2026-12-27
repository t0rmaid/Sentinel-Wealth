import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Banknote,
  Building2,
  CornerDownRight,
  CreditCard,
  EyeOff,
  Landmark,
  PiggyBank,
  Scale,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { Account, AccountType } from '../types';
import { formatEur, getLocalIsoDate, parseItalianAmountToCents } from '../utils/format';
import { newId } from '../utils/ids';
import { BANK_INSTITUTION_OPTIONS, BANK_LOGO_LABELS, resolveBankLogoId } from '../utils/bankLogos';
import { TRASH_RETENTION_DAYS } from '../utils/trash';
import { POCKET_CAPABLE_BANKS, getRevolutPrimaryAccounts, sameAccountLabel } from '../utils/accounts';
import { BankLogo } from './BankLogo';
import { ConfirmDialog } from './ConfirmDialog';
import { PickerSelect } from './PickerSelect';
import { useModalA11y } from '../hooks/useModalA11y';

export interface AccountDeleteImpact {
  balanceCents: number;
  transactionCount: number;
  transferCount: number;
  recurringCount: number;
  linkedCardsCount: number;
  /** ADR-034: Pocket Revolut inclusi nel bundle di eliminazione. */
  pocketCount: number;
}

interface AccountModalProps {
  open: boolean;
  mode: 'account' | 'card';
  editingAccount?: Account | null;
  checkingAccounts: Account[];
  /** ADR-034: elenco completo conti (per scegliere il genitore Revolut di un Pocket). */
  allAccounts: Account[];
  /** ADR-040: se il modulo Investimenti è OFF, nasconde l'opzione Broker (dati preservati). */
  investmentsEnabled?: boolean;
  deleteImpact?: AccountDeleteImpact;
  onClose: () => void;
  onSave: (account: Account) => void;
  onDelete?: (id: string) => void;
  /** ADR-050: apre il riallineamento saldo dalla schermata di modifica. */
  onReconcileAccount?: (account: Account) => void;
}

const ACCOUNT_TYPE_OPTIONS: { id: Exclude<AccountType, 'card'>; label: string; icon: React.ReactNode }[] = [
  { id: 'checking', label: 'Corrente', icon: <Landmark size={14} strokeWidth={1.5} /> },
  { id: 'savings_deposit', label: 'Deposito', icon: <PiggyBank size={14} strokeWidth={1.5} /> },
  { id: 'cash', label: 'Contanti', icon: <Banknote size={14} strokeWidth={1.5} /> },
];

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  mode,
  editingAccount,
  checkingAccounts,
  allAccounts,
  investmentsEnabled = true,
  deleteImpact,
  onClose,
  onSave,
  onDelete,
  onReconcileAccount,
}) => {
  const isCard = mode === 'card' || editingAccount?.type === 'card';
  const [name, setName] = useState('');
  // ADR-032: con istituto compilato si sceglie tra "Come istituto" (nome = istituto) e "Personalizzato".
  const [nameMode, setNameMode] = useState<'institution' | 'custom'>('institution');
  const [type, setType] = useState<AccountType>(isCard ? 'card' : 'checking');
  const [institution, setInstitution] = useState('');
  const [institutionOpen, setInstitutionOpen] = useState(false);
  const [initialBalanceText, setInitialBalanceText] = useState('0,00');
  const [isHidden, setIsHidden] = useState(false);
  const [isBroker, setIsBroker] = useState(false);
  const [isArchived, setIsArchived] = useState(false);
  const [limitText, setLimitText] = useState('2000,00');
  const [closeDay, setCloseDay] = useState('31');
  const [debitDay, setDebitDay] = useState('10');
  const [linkedId, setLinkedId] = useState('');
  // ADR-034: Pocket Revolut (sottoconto di un conto Revolut principale).
  const [isPocket, setIsPocket] = useState(false);
  const [parentAccountId, setParentAccountId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDeleteOpen(false);
    setInstitutionOpen(false);
    if (editingAccount) {
      // ADR-050: normalizza i campi anche per conti importati da .bak/backup datati.
      const editName = String(editingAccount.name ?? '');
      const editInst = String(editingAccount.institution ?? '').trim();
      const rawInitial = Number(editingAccount.initialBalanceCents);
      const safeInitial = Number.isFinite(rawInitial) ? rawInitial : 0;
      const rawType = editingAccount.type;
      const safeType: AccountType =
        rawType === 'card' || rawType === 'savings_deposit' || rawType === 'cash' || rawType === 'checking'
          ? rawType
          : 'checking';
      const rawCloseDay = Number(editingAccount.statementCloseDay);
      const rawDebitDay = Number(editingAccount.debitDay);
      const rawLimit = Number(editingAccount.creditLimitCents);
      setName(editName);
      setNameMode(editInst && editName.trim() !== editInst ? 'custom' : 'institution');
      setType(safeType);
      setInstitution(editInst);
      setInitialBalanceText((safeInitial / 100).toFixed(2).replace('.', ','));
      setIsHidden(Boolean(editingAccount.isHiddenFromTotals));
      setIsBroker(Boolean(editingAccount.isBroker));
      setIsArchived(Boolean(editingAccount.isArchived));
      setLimitText(
        Number.isFinite(rawLimit) && editingAccount.creditLimitCents != null
          ? (rawLimit / 100).toFixed(2).replace('.', ',')
          : '2000,00'
      );
      setCloseDay(String(Number.isFinite(rawCloseDay) && rawCloseDay > 0 ? rawCloseDay : 31));
      setDebitDay(String(Number.isFinite(rawDebitDay) && rawDebitDay > 0 ? rawDebitDay : 10));
      setLinkedId(
        editingAccount.linkedCheckingAccountId ?? checkingAccounts[0]?.id ?? ''
      );
      setIsPocket(Boolean(editingAccount.parentAccountId));
      const editingParentCandidates = getRevolutPrimaryAccounts(allAccounts, {
        excludeId: editingAccount.id,
        includeAccountId: editingAccount.parentAccountId,
      });
      setParentAccountId(editingAccount.parentAccountId ?? editingParentCandidates[0]?.id ?? '');
    } else {
      setName('');
      setNameMode('institution');
      setType(mode === 'card' ? 'card' : 'checking');
      setInstitution('');
      setInitialBalanceText('0,00');
      setIsHidden(false);
      setIsBroker(false);
      setIsArchived(false);
      setLimitText('2000,00');
      setCloseDay('31');
      setDebitDay('10');
      setLinkedId(checkingAccounts[0]?.id ?? '');
      setIsPocket(false);
      setParentAccountId('');
    }
  }, [open, editingAccount, mode, checkingAccounts, allAccounts]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  const institutionTrimmed = institution.trim();
  const instQuery = institutionTrimmed.toLowerCase();
  const institutionSuggestions = BANK_INSTITUTION_OPTIONS.filter(
    (opt) =>
      opt.toLowerCase() !== instQuery &&
      (!instQuery || opt.toLowerCase().includes(instQuery))
  ).slice(0, 8);
  const hasInstitution = institutionTrimmed.length > 0;
  const institutionLogoId = resolveBankLogoId(institution);
  const hasChildPockets = editingAccount
    ? allAccounts.some((a) => a.parentAccountId === editingAccount.id)
    : false;
  const supportsPocket = Boolean(institutionLogoId && POCKET_CAPABLE_BANKS.has(institutionLogoId));
  const canShowPocketToggle =
    !isCard && !hasChildPockets && (supportsPocket || Boolean(editingAccount?.parentAccountId));
  const pocketActive = isPocket && canShowPocketToggle;
  const isInstitutionMode = hasInstitution && nameMode === 'institution' && !pocketActive;
  const effectiveName = isInstitutionMode ? institutionTrimmed : name.trim();
  const parentCandidates = getRevolutPrimaryAccounts(allAccounts, {
    excludeId: editingAccount?.id,
    includeAccountId: editingAccount?.parentAccountId,
  });
  const currentParent = allAccounts.find((a) => a.id === parentAccountId);
  const parentOptions =
    currentParent && !parentCandidates.some((a) => a.id === currentParent.id)
      ? [...parentCandidates, currentParent]
      : parentCandidates;

  const parseSignedCents = (raw: string): number => {
    const trimmed = raw.trim();
    const neg = trimmed.startsWith('-');
    const abs = trimmed.replace(/^-/, '');
    const cleaned = abs.replace(/\s/g, '').replace('€', '').replace(/\./g, '').replace(',', '.');
    const num = Number(cleaned);
    if (!Number.isFinite(num)) return 0;
    const cents = Math.round(num * 100);
    return neg ? -cents : cents;
  };

  const buildAccount = (overrideArchived?: boolean): Account => {
    const todayIso = getLocalIsoDate();
    return {
      id: editingAccount?.id ?? newId(isCard ? 'card' : 'acc'),
      name: effectiveName,
      type: isCard ? 'card' : type,
      institution: institutionTrimmed || undefined,
      initialBalanceCents: parseSignedCents(initialBalanceText),
      initialBalanceDate: editingAccount?.initialBalanceDate ?? todayIso,
      isPinned: editingAccount?.isPinned ?? false,
      isDefault: editingAccount?.isDefault ?? false,
      isHiddenFromTotals: isHidden,
      isBroker: isCard ? false : isBroker,
      isArchived: overrideArchived ?? isArchived,
      parentAccountId: pocketActive ? parentAccountId || undefined : undefined,
      ...(isCard
        ? {
            creditLimitCents: parseItalianAmountToCents(limitText) ?? 0,
            statementCloseDay: Math.max(1, Math.min(31, Number(closeDay) || 31)),
            debitDay: Math.max(1, Math.min(28, Number(debitDay) || 10)),
            linkedCheckingAccountId: linkedId || undefined,
          }
        : {}),
    };
  };

  const validatePocket = (): boolean => {
    if (!pocketActive) return true;
    if (!supportsPocket) {
      setError('I Pocket sono disponibili per i conti Revolut e Buddybank.');
      return false;
    }
    if (!parentAccountId) {
      setError('Scegli il conto principale del Pocket.');
      return false;
    }
    if (sameAccountLabel(effectiveName, institutionTrimmed)) {
      setError('Scegli un nome personalizzato per il Pocket (diverso dalla banca).');
      return false;
    }
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveName) {
      setError(pocketActive ? 'Inserisci un nome per il Pocket.' : 'Inserisci un nome valido.');
      return;
    }
    if (!validatePocket()) return;
    onSave(buildAccount());
    onClose();
  };

  const handleToggleArchive = () => {
    if (!editingAccount) return;
    if (!effectiveName) {
      setError(pocketActive ? 'Inserisci un nome per il Pocket.' : 'Inserisci un nome valido.');
      return;
    }
    if (!validatePocket()) return;
    onSave(buildAccount(!isArchived));
    onClose();
  };

  const inputClass =
    'w-full rounded-xl px-3.5 py-2.5 text-base outline-none transition-colors focus:border-[var(--accent-primary)]';
  const fieldStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-input)',
    border: '1px solid var(--border-hairline)',
    color: 'var(--text-primary)',
  };

  const showBrokerStyle = investmentsEnabled && isBroker;
  const headerIcon = institutionLogoId ? (
    <BankLogo id={institutionLogoId} size={22} />
  ) : isCard ? (
    <CreditCard size={20} strokeWidth={1.6} />
  ) : showBrokerStyle ? (
    <TrendingUp size={20} strokeWidth={1.6} />
  ) : (
    <Landmark size={20} strokeWidth={1.6} />
  );

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        className="m3-sheet-enter max-h-[94dvh] w-full max-w-[480px] overflow-y-auto overscroll-contain rounded-t-[26px] p-5 pb-6 outline-none sm:rounded-[20px] sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle (mobile) */}
        <div className="mb-3 flex justify-center sm:hidden">
          <span
            className="h-1 w-9 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>

        {/* Header */}
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor:
                  (showBrokerStyle && !isCard) || institutionLogoId ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                color:
                  (showBrokerStyle && !isCard) || institutionLogoId ? 'var(--accent-primary)' : 'var(--text-primary)',
              }}
            >
              {headerIcon}
            </span>
            <div className="min-w-0">
              <h2 className="text-[18px] font-semibold leading-tight" style={{ color: 'var(--text-primary)' }}>
                {editingAccount
                  ? isCard
                    ? 'Modifica carta'
                    : 'Modifica conto'
                  : isCard
                  ? 'Nuova carta di credito'
                  : 'Nuovo conto'}
              </h2>
              <div className="flex items-center gap-2">
                {effectiveName && (
                  <span
                    data-account-preview-name
                    className="truncate text-sm font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {effectiveName}
                  </span>
                )}
                {(pocketActive || Boolean(editingAccount?.parentAccountId)) && (
                  <span
                    data-modal-pocket-badge
                    className="rounded px-1.5 py-0.5 text-[11px] font-medium"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    Pocket
                  </span>
                )}
                {isArchived && (
                  <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
                    Archiviato
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="m3-pressable flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Chiudi"
          >
            <X size={20} strokeWidth={1.6} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Banca / Istituto first (ADR-032): live logo preview + suggerimenti custom (ADR-050, niente datalist nativo) */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: institutionLogoId ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  color: institutionLogoId ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
                title={institutionLogoId ? `Logo ${BANK_LOGO_LABELS[institutionLogoId]}` : 'Banca o istituto'}
                data-institution-preview={institutionLogoId ?? 'generic'}
              >
                {institutionLogoId ? (
                  <BankLogo id={institutionLogoId} size={19} />
                ) : (
                  <Building2 size={17} strokeWidth={1.5} />
                )}
              </span>
              <div className="relative min-w-0 flex-1">
                <input
                  type="text"
                  placeholder="Banca / Istituto (opzionale)"
                  aria-label="Banca / Istituto"
                  aria-expanded={institutionOpen}
                  aria-controls="account-institution-suggestions"
                  autoComplete="off"
                  value={institution}
                  onChange={(e) => {
                    setInstitution(e.target.value);
                    setInstitutionOpen(true);
                  }}
                  onFocus={() => setInstitutionOpen(true)}
                  onBlur={() => {
                    window.setTimeout(() => setInstitutionOpen(false), 120);
                  }}
                  className={inputClass}
                  style={fieldStyle}
                />
                {institutionOpen && institutionSuggestions.length > 0 && (
                  <div
                    id="account-institution-suggestions"
                    role="listbox"
                    aria-label="Suggerimenti banca o istituto"
                    className="fade-in absolute top-[calc(100%+4px)] right-0 left-0 z-30 max-h-48 overflow-y-auto rounded-xl p-1.5"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      border: '1px solid var(--border-strong)',
                      boxShadow: '0 12px 32px rgba(0, 0, 0, 0.3)',
                    }}
                  >
                    {institutionSuggestions.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        role="option"
                        aria-selected={institution.trim() === opt}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setInstitution(opt);
                          setInstitutionOpen(false);
                        }}
                        className="flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 py-2 text-left text-sm hover:bg-[var(--bg-surface)]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {hasInstitution && !pocketActive && (
              <div
                role="group"
                aria-label="Nome del conto"
                className="grid grid-cols-2 gap-1 rounded-xl p-1"
                style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
              >
                {(
                  [
                    { id: 'institution', label: 'Come istituto' },
                    { id: 'custom', label: 'Personalizzato' },
                  ] as const
                ).map((opt) => {
                  const active = nameMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        if (opt.id === 'custom') {
                          // Passando a Personalizzato si parte dal nome corrente (istituto).
                          if (nameMode === 'institution') setName(institutionTrimmed);
                          setNameMode('custom');
                        } else {
                          setNameMode('institution');
                        }
                      }}
                      className="m3-pressable cursor-pointer rounded-lg py-1.5 text-sm font-medium transition-colors"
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
            )}

            <div className="relative flex items-center gap-2.5">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
                title="Nome"
              >
                <Wallet size={15} strokeWidth={1.5} />
              </span>
              <input
                type="text"
                placeholder={
                  isCard
                    ? 'Nome carta (es. Fineco Credit)'
                    : pocketActive
                    ? 'Nome Pocket (es. Vacanze, Bollette)'
                    : hasInstitution
                    ? 'Nome personalizzato (es. Revolut Pocket)'
                    : 'Nome conto (es. Directa, Intesa)'
                }
                aria-label={isCard ? 'Nome carta' : 'Nome conto'}
                value={isInstitutionMode ? institutionTrimmed : name}
                readOnly={isInstitutionMode}
                onChange={(e) => {
                  if (!isInstitutionMode) setName(e.target.value);
                }}
                className={`${inputClass} ${isInstitutionMode ? 'cursor-default opacity-80' : ''}`}
                style={fieldStyle}
              />
            </div>
          </div>

          {/* Account Type Segmented Selector */}
          {!isCard && (
            <div
              className="grid grid-cols-3 gap-1 rounded-xl p-1"
              style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
            >
              {ACCOUNT_TYPE_OPTIONS.map((opt) => {
                const active = type === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setType(opt.id)}
                    className="m3-pressable flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                      border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                    }}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Balance & (if Card) Plafond */}
          <div className={`grid gap-3 ${isCard ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div
              className="flex items-center justify-between rounded-xl px-3.5 py-2.5"
              style={{ backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-hairline)' }}
            >
              <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
                Saldo iniziale
              </span>
              <div className="flex items-center gap-1">
                <span className="text-base font-medium" style={{ color: 'var(--text-muted)' }}>
                  €
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={initialBalanceText}
                  onChange={(e) => setInitialBalanceText(e.target.value)}
                  className="w-28 bg-transparent text-right text-base font-semibold tabular-nums outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            {isCard && (
              <div
                className="flex items-center justify-between rounded-xl px-3.5 py-2.5"
                style={{ backgroundColor: 'var(--bg-input)', border: '1px solid var(--border-hairline)' }}
              >
                <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}>
                  Plafond
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-base font-medium" style={{ color: 'var(--text-muted)' }}>
                    €
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={limitText}
                    onChange={(e) => setLimitText(e.target.value)}
                    className="w-24 bg-transparent text-right text-base font-semibold tabular-nums outline-none"
                    style={{ color: 'var(--text-primary)' }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Card cycle fields */}
          {isCard && (
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-sm" style={{ color: 'var(--text-muted)' }}>
                  Chiusura (g.)
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={closeDay}
                  onChange={(e) => setCloseDay(e.target.value)}
                  className="w-full rounded-xl px-2.5 py-2 text-base tabular-nums outline-none"
                  style={fieldStyle}
                />
              </div>
              <div>
                <label className="mb-1 block text-sm" style={{ color: 'var(--text-muted)' }}>
                  Addebito (g.)
                </label>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={debitDay}
                  onChange={(e) => setDebitDay(e.target.value)}
                  className="w-full rounded-xl px-2.5 py-2 text-base tabular-nums outline-none"
                  style={fieldStyle}
                />
              </div>
              <div className="min-w-0">
                <label className="mb-1 block text-sm" style={{ color: 'var(--text-muted)' }}>
                  Su conto
                </label>
                <PickerSelect
                  value={linkedId}
                  onChange={setLinkedId}
                  ariaLabel="Conto di addebito"
                  title="Conto di addebito"
                  placeholder="Nessuno"
                  options={[
                    { value: '', label: 'Nessuno' },
                    ...checkingAccounts.map((a) => ({ value: a.id, label: a.name })),
                  ]}
                  triggerClassName="min-h-11 w-full rounded-xl px-2.5 py-2 text-sm"
                  triggerStyle={fieldStyle}
                />
              </div>
            </div>
          )}

          {/* Options row: Conto nascosto + Broker + (solo Revolut) Pocket nella stessa riga */}
          <div className="space-y-2.5">
            <div
              data-account-options-row
              className={`grid gap-2 ${
                isCard
                  ? 'grid-cols-1'
                  : canShowPocketToggle
                  ? investmentsEnabled
                    ? 'grid-cols-3'
                    : 'grid-cols-2'
                  : investmentsEnabled
                  ? 'grid-cols-2'
                  : 'grid-cols-1'
              }`}
            >
              <label
                title="Conto nascosto"
                className={`m3-pressable flex cursor-pointer items-center rounded-xl transition-colors ${
                  canShowPocketToggle && !isCard
                    ? 'gap-1.5 px-2 py-2.5 text-sm'
                    : 'gap-2.5 px-3 py-2.5 text-sm'
                }`}
                style={{
                  backgroundColor: isHidden ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  border: `1px solid ${isHidden ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                  color: isHidden ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={isHidden}
                  onChange={(e) => setIsHidden(e.target.checked)}
                  className={`shrink-0 accent-[var(--accent-primary)] ${
                    canShowPocketToggle && !isCard ? 'h-3 w-3' : 'h-3.5 w-3.5'
                  }`}
                />
                <EyeOff
                  size={canShowPocketToggle && !isCard ? 12 : 13}
                  strokeWidth={1.5}
                  className="shrink-0"
                />
                <span className="truncate font-medium">Nascosto</span>
              </label>

              {!isCard && investmentsEnabled && (
                <label
                  title="Broker"
                  className={`m3-pressable flex cursor-pointer items-center rounded-xl transition-colors ${
                    canShowPocketToggle
                      ? 'gap-1.5 px-2 py-2.5 text-sm'
                      : 'gap-2.5 px-3 py-2.5 text-sm'
                  }`}
                  style={{
                    backgroundColor: isBroker ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    border: `1px solid ${isBroker ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                    color: isBroker ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isBroker}
                    onChange={(e) => setIsBroker(e.target.checked)}
                    className={`shrink-0 accent-[var(--accent-primary)] ${
                      canShowPocketToggle ? 'h-3 w-3' : 'h-3.5 w-3.5'
                    }`}
                  />
                  <TrendingUp
                    size={canShowPocketToggle ? 12 : 13}
                    strokeWidth={1.5}
                    className="shrink-0"
                  />
                  <span className="truncate font-medium">Broker</span>
                </label>
              )}

              {/* ADR-034: Pocket Revolut — visibile solo per conti con istituto Revolut (non carte, senza Pocket figli) */}
              {canShowPocketToggle && (
                <label
                  title="È un Pocket"
                  className="m3-pressable flex cursor-pointer items-center gap-1.5 rounded-xl px-2 py-2.5 text-sm transition-colors"
                  style={{
                    backgroundColor: isPocket ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    border: `1px solid ${isPocket ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                    color: isPocket ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isPocket}
                    data-pocket-toggle
                    aria-label="È un Pocket"
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIsPocket(checked);
                      if (checked) {
                        setNameMode('custom');
                        if (nameMode === 'institution' || sameAccountLabel(name, institutionTrimmed)) setName('');
                        if (!parentAccountId && parentCandidates[0]) setParentAccountId(parentCandidates[0].id);
                      }
                    }}
                    className="h-3 w-3 shrink-0 accent-[var(--accent-primary)]"
                  />
                  <CornerDownRight size={12} strokeWidth={1.5} className="shrink-0" />
                  <span className="truncate font-medium">Pocket</span>
                </label>
              )}
            </div>

            {canShowPocketToggle && isPocket && (
              <div>
                <label className="mb-1 block text-sm" style={{ color: 'var(--text-muted)' }}>
                  Conto principale
                </label>
                {parentOptions.length > 0 ? (
                  <PickerSelect
                    value={parentAccountId}
                    onChange={setParentAccountId}
                    ariaLabel="Conto principale del Pocket"
                    title="Conto principale del Pocket"
                    placeholder="Scegli conto"
                    options={parentOptions.map((a) => ({ value: a.id, label: a.name }))}
                    triggerClassName="min-h-11 w-full rounded-xl px-3 py-2.5 text-base"
                    triggerStyle={fieldStyle}
                  />
                ) : (
                  <div className="text-sm" style={{ color: 'var(--semantic-negative)' }}>
                    Crea prima un conto Revolut o Buddybank principale (non Pocket) per ospitare questo Pocket.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ADR-050: il riallineamento saldo vive nella schermata di modifica */}
          {editingAccount && onReconcileAccount && (
            <button
              type="button"
              data-account-reconcile
              onClick={() => {
                const account = editingAccount;
                onClose();
                onReconcileAccount(account);
              }}
              className="m3-pressable flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-elevated)]"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <Scale size={16} strokeWidth={1.6} style={{ color: 'var(--accent-primary)' }} />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">Riallinea saldo reale</span>
                  <span className="block text-sm" style={{ color: 'var(--text-muted)' }}>
                    Registra una rettifica senza cambiare il saldo iniziale
                  </span>
                </span>
              </span>
              <span className="shrink-0 text-sm font-medium" style={{ color: 'var(--accent-primary)' }}>
                Apri
              </span>
            </button>
          )}

          {error && (
            <div className="text-sm font-medium" style={{ color: 'var(--semantic-negative)' }}>
              {error}
            </div>
          )}

          {/* Footer: su mobile azioni distruttive/archivio sopra, Annulla/Salva sotto */}
          <div className="hairline-t mt-3 flex flex-col gap-2.5 pt-4 sm:flex-row sm:items-center sm:justify-between">
            {editingAccount && (
              <div className="flex items-center gap-2">
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="m3-pressable inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9 sm:flex-none"
                    style={{ color: 'var(--semantic-negative)', border: '1px solid var(--border-hairline)' }}
                    title="Elimina"
                  >
                    <Trash2 size={18} strokeWidth={1.6} />
                    <span>Elimina</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleArchive}
                  className="m3-pressable inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9 sm:flex-none"
                  style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
                  title={isArchived ? 'Ripristina conto' : 'Archivia conto'}
                >
                  {isArchived ? (
                    <>
                      <ArchiveRestore size={18} strokeWidth={1.6} />
                      <span>Ripristina</span>
                    </>
                  ) : (
                    <>
                      <Archive size={18} strokeWidth={1.6} />
                      <span>Archivia</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
              <button
                type="button"
                onClick={onClose}
                className="m3-pressable min-h-11 flex-1 cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9 sm:flex-none"
                style={{ color: 'var(--text-secondary)', border: '1px solid var(--border-hairline)' }}
              >
                Annulla
              </button>
              <button
                type="submit"
                className="m3-pressable min-h-11 flex-1 cursor-pointer rounded-xl px-5 py-2.5 text-sm font-semibold sm:min-h-9 sm:flex-none"
                style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                Salva
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>

      {editingAccount && (
        <ConfirmDialog
          open={confirmDeleteOpen}
          title={isCard ? 'Spostare la carta nel Cestino?' : 'Spostare il conto nel Cestino?'}
          description={
            <>
              {isCard ? 'La carta' : 'Il conto'} «{editingAccount.name}»
              {deleteImpact && deleteImpact.pocketCount > 0
                ? `, i Pocket collegati (${deleteImpact.pocketCount}) e i relativi movimenti`
                : ' e i movimenti collegati'}{' '}
              verranno spostati nel Cestino. Potrai ripristinarli entro {TRASH_RETENTION_DAYS} giorni.
            </>
          }
          confirmLabel="Sposta nel Cestino"
          cancelLabel="Annulla"
          tone="danger"
          secondaryAction={
            !isArchived
              ? {
                  label: 'Archivia invece',
                  icon: <Archive size={14} strokeWidth={1.5} />,
                  onClick: () => {
                    setConfirmDeleteOpen(false);
                    handleToggleArchive();
                  },
                }
              : undefined
          }
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={() => {
            setConfirmDeleteOpen(false);
            onDelete?.(editingAccount.id);
            onClose();
          }}
        >
          {deleteImpact && (
            <div
              className="space-y-1.5 rounded-xl p-3 text-sm"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <span style={{ color: 'var(--text-muted)' }}>Saldo attuale</span>
                <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatEur(deleteImpact.balanceCents, { signed: true })}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span style={{ color: 'var(--text-muted)' }}>Movimenti collegati</span>
                <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {deleteImpact.transactionCount}
                  {deleteImpact.transferCount > 0 ? ` (di cui ${deleteImpact.transferCount} trasferimenti)` : ''}
                </span>
              </div>
              {deleteImpact.pocketCount > 0 && (
                <div className="flex items-center justify-between gap-3">
                  <span style={{ color: 'var(--text-muted)' }}>Pocket inclusi</span>
                  <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {deleteImpact.pocketCount}
                  </span>
                </div>
              )}
              {deleteImpact.recurringCount > 0 && (
                <div className="flex items-center justify-between gap-3">
                  <span style={{ color: 'var(--text-muted)' }}>Pianificate collegate</span>
                  <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {deleteImpact.recurringCount}
                  </span>
                </div>
              )}
              {deleteImpact.linkedCardsCount > 0 && (
                <div className="flex items-center justify-between gap-3">
                  <span style={{ color: 'var(--text-muted)' }}>Carte collegate</span>
                  <span className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {deleteImpact.linkedCardsCount}
                  </span>
                </div>
              )}
              {deleteImpact.balanceCents !== 0 && (
                <div
                  className="flex items-start gap-1.5 pt-1.5 text-sm leading-snug"
                  style={{ color: 'var(--semantic-negative)' }}
                >
                  <AlertTriangle size={12} strokeWidth={1.6} className="mt-0.5 shrink-0" />
                  <span>
                    C'è ancora denaro su {isCard ? 'questa carta' : 'questo conto'}: valuta se archiviarlo invece di
                    eliminarlo.
                  </span>
                </div>
              )}
            </div>
          )}
        </ConfirmDialog>
      )}
    </>
  );
};
