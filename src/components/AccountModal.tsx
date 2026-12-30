import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ChevronRight,
  EyeOff,
  Scale,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type { Account, AccountType } from '../types';
import { formatEur, getLocalIsoDate, parseItalianAmountToCents } from '../utils/format';
import { newId } from '../utils/ids';
import { resolveBankLogoId } from '../utils/bankLogos';
import { TRASH_RETENTION_DAYS } from '../utils/trash';
import { POCKET_CAPABLE_BANKS, getRevolutPrimaryAccounts, sameAccountLabel } from '../utils/accounts';
import { AccountIcon } from './AccountIcon';
import { AccountIconPicker, ACCOUNT_ICON_OPTIONS } from './AccountIconPicker';
import { InstitutionPickerModal } from './InstitutionPickerModal';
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

const SmallSwitch: React.FC<{ checked: boolean; disabled?: boolean }> = ({ checked, disabled }) => (
  <span
    aria-hidden="true"
    className="relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors"
    style={{
      backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-elevated)',
      borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
      opacity: disabled ? 0.4 : 1,
    }}
  >
    <span
      className="inline-block h-2.5 w-2.5 rounded-full transition-transform"
      style={{
        backgroundColor: checked ? '#F8FAFC' : 'var(--text-secondary)',
        transform: checked ? 'translateX(14px)' : 'translateX(2px)',
      }}
    />
  </span>
);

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
  const [type, setType] = useState<AccountType>(isCard ? 'card' : 'checking');
  const [institution, setInstitution] = useState('');
  const [institutionPickerOpen, setInstitutionPickerOpen] = useState(false);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [showBankLogo, setShowBankLogo] = useState(false);
  const [icon, setIcon] = useState('');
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
    setInstitutionPickerOpen(false);
    setIconPickerOpen(false);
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
      setType(safeType);
      setInstitution(editInst);
      setShowBankLogo(editingAccount.showBankLogo !== false);
      setIcon(editingAccount.icon ?? '');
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
      setType(mode === 'card' ? 'card' : 'checking');
      setInstitution('');
      setShowBankLogo(false);
      setIcon('');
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
  const hasInstitution = institutionTrimmed.length > 0;
  const institutionLogoId = resolveBankLogoId(institution);
  const bankLogoVisible = showBankLogo && hasInstitution;
  const hasChildPockets = editingAccount
    ? allAccounts.some((a) => a.parentAccountId === editingAccount.id)
    : false;
  const supportsPocket = Boolean(institutionLogoId && POCKET_CAPABLE_BANKS.has(institutionLogoId));
  const canShowPocketToggle =
    !isCard && !hasChildPockets && (supportsPocket || Boolean(editingAccount?.parentAccountId));
  const pocketActive = isPocket && canShowPocketToggle;
  const effectiveName = name.trim();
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
      showBankLogo: hasInstitution ? showBankLogo : false,
      icon: icon || undefined,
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
  const previewAccount = {
    institution: institutionTrimmed,
    showBankLogo: bankLogoVisible,
    icon: icon || undefined,
    type: isCard ? ('card' as const) : type,
    isBroker,
  };
  const selectedIconLabel = ACCOUNT_ICON_OPTIONS.find((opt) => opt.key === icon)?.label;

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={onClose}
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Riga 1: Banca + tasto corto scelta banca + icona preview risultante */}
          <div className="flex items-center gap-2.5">
            <span
              className="w-12 shrink-0 text-[13px] font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Banca
            </span>
            <button
              type="button"
              data-institution-trigger
              onClick={() => setInstitutionPickerOpen(true)}
              className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-[15px] outline-none transition-colors hover:bg-[var(--bg-elevated)] focus:border-[var(--accent-primary)]"
              style={fieldStyle}
            >
              <span
                className="truncate font-medium"
                style={{ color: hasInstitution ? 'var(--text-primary)' : 'var(--text-muted)' }}
              >
                {hasInstitution ? institutionTrimmed : 'Scegli banca'}
              </span>
              <ChevronRight size={16} strokeWidth={1.6} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
            </button>
            <span
              data-institution-preview={institutionLogoId ?? 'generic'}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor:
                  bankLogoVisible || icon || (showBrokerStyle && !isCard)
                    ? 'var(--accent-soft)'
                    : 'var(--bg-canvas)',
                border: '1px solid var(--border-hairline)',
                color:
                  bankLogoVisible || icon || (showBrokerStyle && !isCard)
                    ? 'var(--accent-primary)'
                    : 'var(--text-muted)',
              }}
              title="Anteprima icona conto"
            >
              <AccountIcon
                account={previewAccount}
                size={21}
                strokeWidth={1.7}
                showBroker={investmentsEnabled}
              />
            </span>
          </div>

          {/* Riga 2: Nome conto */}
          <div className="flex items-center gap-2.5">
            <span
              className="w-12 shrink-0 text-[13px] font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              Nome
            </span>
            <input
              type="text"
              placeholder={
                isCard
                  ? 'Es. Fineco Credit'
                  : pocketActive
                  ? 'Es. Vacanze, Bollette'
                  : 'Es. Portafoglio, Revolut'
              }
              aria-label={isCard ? 'Nome carta' : 'Nome conto'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
              style={fieldStyle}
            />
          </div>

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

          {/* Riga 4 (solo se supportato): Pocket toggle + Conto primario */}
          {canShowPocketToggle && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={isPocket}
                data-pocket-toggle
                aria-label="È un Pocket"
                onClick={() => {
                  const checked = !isPocket;
                  setIsPocket(checked);
                  if (checked) {
                    if (sameAccountLabel(name, institutionTrimmed)) setName('');
                    if (!parentAccountId && parentCandidates[0]) setParentAccountId(parentCandidates[0].id);
                  }
                }}
                className="m3-pressable flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors"
                style={{
                  backgroundColor: isPocket ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  border: `1px solid ${isPocket ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                  color: isPocket ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <span className="whitespace-nowrap">Pocket</span>
                <SmallSwitch checked={isPocket} />
              </button>

              <div className="min-w-0 flex-1">
                <PickerSelect
                  value={parentAccountId}
                  onChange={setParentAccountId}
                  disabled={!isPocket || parentOptions.length === 0}
                  ariaLabel="Conto principale del Pocket"
                  title="Conto principale del Pocket"
                  placeholder={parentOptions.length > 0 ? 'Conto primario' : 'Nessun conto'}
                  options={parentOptions.map((a) => ({ value: a.id, label: a.name }))}
                  triggerClassName="min-h-11 w-full rounded-xl px-3 py-2 text-[14px]"
                  triggerStyle={fieldStyle}
                />
              </div>
            </div>
          )}

          {/* Riga 5: Logo banca | Icona custom (2 box separati, stessa animazione/allineamento di Nascosto/Broker) */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={bankLogoVisible}
              disabled={!hasInstitution}
              data-account-show-bank-logo
              onClick={() => {
                const next = !bankLogoVisible;
                setShowBankLogo(next);
                if (next && icon) setIcon('');
              }}
              className="m3-pressable flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-[14px] transition-colors disabled:cursor-not-allowed disabled:opacity-45"
              style={{
                backgroundColor: bankLogoVisible ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                border: `1px solid ${bankLogoVisible ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                color: bankLogoVisible ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <span className="truncate font-medium">Logo banca</span>
              <SmallSwitch checked={bankLogoVisible} disabled={!hasInstitution} />
            </button>

            <div
              className={`m3-pressable flex min-h-11 items-center justify-between gap-1.5 rounded-xl px-3 py-2 transition-colors ${
                bankLogoVisible ? 'opacity-45' : ''
              }`}
              style={{
                backgroundColor:
                  !bankLogoVisible && icon ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                border: `1px solid ${
                  !bankLogoVisible
                    ? icon
                      ? 'var(--accent-primary)'
                      : 'var(--border-strong)'
                    : 'var(--border-hairline)'
                }`,
                color: !bankLogoVisible
                  ? icon
                    ? 'var(--accent-primary)'
                    : 'var(--text-primary)'
                  : 'var(--text-muted)',
              }}
            >
              <button
                type="button"
                data-account-icon-trigger
                disabled={bankLogoVisible}
                onClick={() => setIconPickerOpen(true)}
                aria-label="Scegli icona custom"
                title={selectedIconLabel ?? 'Scegli icona custom'}
                className="flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-1.5 text-left disabled:cursor-not-allowed"
              >
                <span className="truncate text-[13px] font-medium">Icona custom</span>
                <span className="shrink-0">
                  <AccountIcon
                    account={icon ? { ...previewAccount, showBankLogo: false } : previewAccount}
                    size={17}
                    showBroker={false}
                  />
                </span>
              </button>
              {icon && !bankLogoVisible && (
                <button
                  type="button"
                  onClick={() => setIcon('')}
                  aria-label="Rimuovi icona custom"
                  title="Rimuovi icona"
                  className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)]"
                  style={{ color: 'var(--semantic-negative)' }}
                >
                  <Trash2 size={13} strokeWidth={1.9} />
                </button>
              )}
            </div>
          </div>

          {/* Riga 6: Nascosto | Broker (2 colonne larghe 50%/50%, zero sovrapposizioni) */}
          <div
            data-account-options-row
            className={`grid gap-2.5 ${!isCard && investmentsEnabled ? 'grid-cols-2' : 'grid-cols-1'}`}
          >
            <button
              type="button"
              role="switch"
              aria-checked={isHidden}
              data-account-hidden-toggle
              onClick={() => setIsHidden((v) => !v)}
              className="m3-pressable flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-[14px] transition-colors"
              style={{
                backgroundColor: isHidden ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                border: `1px solid ${isHidden ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                color: isHidden ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <EyeOff size={15} strokeWidth={1.6} className="shrink-0" />
                <span className="truncate font-medium">Nascosto</span>
              </span>
              <SmallSwitch checked={isHidden} />
            </button>

            {!isCard && investmentsEnabled && (
              <button
                type="button"
                role="switch"
                aria-checked={isBroker}
                data-account-broker-toggle
                onClick={() => setIsBroker((v) => !v)}
                className="m3-pressable flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-[14px] transition-colors"
                style={{
                  backgroundColor: isBroker ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  border: `1px solid ${isBroker ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                  color: isBroker ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <TrendingUp size={15} strokeWidth={1.6} className="shrink-0" />
                  <span className="truncate font-medium">Broker</span>
                </span>
                <SmallSwitch checked={isBroker} />
              </button>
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
              <span className="flex min-w-0 items-center gap-3">
                <Scale size={20} strokeWidth={1.8} className="shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <span className="truncate text-[15px] font-medium">Riallinea saldo reale</span>
              </span>
              <span className="shrink-0 text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>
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

      <InstitutionPickerModal
        open={institutionPickerOpen}
        value={institution}
        onSelect={(next) => {
          setInstitution(next);
          setInstitutionPickerOpen(false);
          if (!next.trim()) setShowBankLogo(false);
        }}
        onClose={() => setInstitutionPickerOpen(false)}
      />

      <AccountIconPicker
        open={iconPickerOpen}
        value={icon || undefined}
        onSelect={(next) => {
          setIcon(next);
          setShowBankLogo(false);
          setIconPickerOpen(false);
        }}
        onClear={() => {
          setIcon('');
          setIconPickerOpen(false);
        }}
        onClose={() => setIconPickerOpen(false)}
      />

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
