import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { Account, Category, RecurringPeriod, RecurringRule, TransactionKind } from '../types';
import { formatEur, getLocalIsoDate, parseItalianAmountToCents } from '../utils/format';
import { newId } from '../utils/ids';
import { normalizeRecurringRule } from '../utils/recurring';
import { TRASH_RETENTION_DAYS } from '../utils/trash';
import { getSelectableAccounts } from '../utils/accounts';
import { projectBalances } from '../utils/balances';
import { AccountSelect, CategorySelect, CustomDatePicker } from './CustomPickers';
import { PickerSelect } from './PickerSelect';
import { AccountBalanceBar, TransferAccountCards } from './AccountBalanceUI';
import { ConfirmDialog } from './ConfirmDialog';
import { useModalA11y } from '../hooks/useModalA11y';

interface PlannedModalProps {
  open: boolean;
  editingRule?: RecurringRule | null;
  accounts: Account[];
  categories: Category[];
  /** ADR-042: saldi correnti per l'anteprima Saldo → Dopo e le card trasferimento. */
  accountBalances?: ReadonlyMap<string, number>;
  /** ADR-042: maschera i saldi quando la privacy è attiva. */
  privacyMode?: boolean;
  onClose: () => void;
  onSave: (rule: RecurringRule) => void;
  onDelete?: (id: string) => void;
}

const PLANNED_EMPTY_BALANCES: ReadonlyMap<string, number> = new Map<string, number>();

export const PlannedModal: React.FC<PlannedModalProps> = ({
  open,
  editingRule,
  accounts,
  categories,
  accountBalances,
  privacyMode = false,
  onClose,
  onSave,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<TransactionKind>('expense');
  const [amountText, setAmountText] = useState('');
  const [payee, setPayee] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState('');
  // ADR-035: "Ripeti ogni N periodo" + "Numero di volte" + conferma automatica/abbonamento.
  const [intervalText, setIntervalText] = useState('1');
  const [period, setPeriod] = useState<RecurringPeriod>('month');
  const [totalOccurrencesText, setTotalOccurrencesText] = useState('0');
  const [autoConfirm, setAutoConfirm] = useState(true);
  const [isSubscription, setIsSubscription] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [nextRunDate, setNextRunDate] = useState(() => getLocalIsoDate());
  const [dateOpen, setDateOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDateOpen(false);
    setConfirmDeleteOpen(false);
    if (editingRule) {
      const r = normalizeRecurringRule(editingRule);
      setTitle(r.title);
      setKind(r.kind);
      setAmountText((r.amountCents / 100).toFixed(2).replace('.', ','));
      setPayee(r.payee ?? '');
      const editAvailable = getSelectableAccounts(accounts, [r.accountId, r.toAccountId]);
      setAccountId(r.accountId);
      setToAccountId(
        r.toAccountId ??
          editAvailable.find((a) => a.id !== r.accountId)?.id ??
          accounts.find((a) => a.id !== r.accountId)?.id ??
          r.accountId
      );
      setCategoryId(
        r.categoryId ??
          categories.find((c) => c.kind === (r.kind === 'income' ? 'income' : 'expense'))?.id ??
          ''
      );
      setIntervalText(String(r.interval));
      setPeriod(r.period);
      setTotalOccurrencesText(String(r.totalOccurrences));
      setAutoConfirm(r.autoConfirm);
      setIsSubscription(Boolean(r.isSubscription));
      setIsActive(r.isActive);
      setNextRunDate(r.nextRunDate);
    } else {
      setTitle('');
      setKind('expense');
      setAmountText('');
      setPayee('');
      const available = getSelectableAccounts(accounts);
      const defaultAcc = available.find((a) => a.isDefault) ?? available[0];
      setAccountId(defaultAcc?.id ?? accounts[0]?.id ?? '');
      setToAccountId(
        available.find((a) => a.id !== defaultAcc?.id)?.id ??
          accounts.find((a) => a.id !== defaultAcc?.id)?.id ??
          defaultAcc?.id ??
          ''
      );
      setCategoryId(categories.find((c) => c.kind === 'expense')?.id ?? '');
      setIntervalText('1');
      setPeriod('month');
      setTotalOccurrencesText('0');
      setAutoConfirm(true);
      setIsSubscription(false);
      setIsActive(true);
      setNextRunDate(getLocalIsoDate());
    }
  }, [open, editingRule, accounts, categories]);

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose);

  if (!open) return null;

  // ADR-042: stesse card trasferimento e saldo proiettato di QuickAdd.
  const balances = accountBalances ?? PLANNED_EMPTY_BALANCES;
  const amountCents = parseItalianAmountToCents(amountText);
  const selectableAccounts = getSelectableAccounts(accounts, [
    accountId,
    toAccountId,
    editingRule?.accountId,
    editingRule?.toAccountId,
  ]);
  const selectedAccount = selectableAccounts.find((a) => a.id === accountId) ?? accounts.find((a) => a.id === accountId);
  const singleProjection =
    kind === 'transfer'
      ? null
      : projectBalances(balances, { kind, amountCents, accountId });
  const handleSwapTransfer = () => {
    setAccountId(toAccountId);
    setToAccountId(accountId);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseItalianAmountToCents(amountText);
    if (!title.trim() || !cents) {
      setError('Inserisci titolo e importo validi.');
      return;
    }
    const intervalNum = Math.round(Number(intervalText));
    if (!Number.isFinite(intervalNum) || intervalNum < 1) {
      setError('"Ripeti ogni" deve essere un numero maggiore di zero.');
      return;
    }
    const totalNum = Math.round(Number(totalOccurrencesText || '0'));
    if (!Number.isFinite(totalNum) || totalNum < 0) {
      setError('"Numero di volte" deve essere 0 (illimitata) o un numero positivo.');
      return;
    }
    if (kind === 'transfer' && accountId === toAccountId) {
      setError('Scegli due conti diversi per il trasferimento.');
      return;
    }
    const chosenCat = categories.find((c) => c.id === categoryId);
    const rule = normalizeRecurringRule({
      id: editingRule?.id ?? newId('rec'),
      title: title.trim(),
      kind,
      amountCents: cents,
      accountId,
      toAccountId: kind === 'transfer' ? toAccountId : undefined,
      categoryId: kind === 'transfer' ? undefined : categoryId,
      category: kind === 'transfer' ? 'Trasferimento' : chosenCat?.name ?? 'Altro',
      payee: payee.trim() || undefined,
      interval: intervalNum,
      period,
      totalOccurrences: totalNum,
      occurrencesDone: editingRule?.occurrencesDone ?? 0,
      autoConfirm,
      isSubscription: kind === 'expense' ? isSubscription : false,
      dayOfMonth: Number(nextRunDate.slice(8)) || 1,
      nextRunDate,
      lastGeneratedDate: editingRule?.lastGeneratedDate,
      isActive: editingRule ? isActive : true,
    });
    onSave(rule);
    onClose();
  };

  const fieldStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-input)',
    border: '1px solid var(--border-hairline)',
    borderRadius: 'var(--radius-sm)',
    color: 'var(--text-primary)',
  };

  const toggleClass = (active: boolean) =>
    `m3-pressable flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-xs transition-colors ${
      active ? 'font-medium' : ''
    }`;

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
          className="fade-in max-h-[92dvh] w-full max-w-[460px] overflow-y-auto overscroll-contain p-5 outline-none sm:p-6"
          style={{
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-xl)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {editingRule ? 'Modifica pianificata' : 'Nuova pianificata'}
            </h2>
            <button type="button" onClick={onClose} className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9" style={{ color: 'var(--text-muted)' }} aria-label="Chiudi">
              <X size={16} strokeWidth={1.5} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-3 gap-1 p-0.5" style={{ backgroundColor: 'var(--bg-canvas)', borderRadius: 'var(--radius-sm)' }}>
              {(
                [
                  { id: 'expense', label: 'Spesa' },
                  { id: 'income', label: 'Guadagno' },
                  { id: 'transfer', label: 'Trasferimento' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setKind(opt.id);
                    if (opt.id !== 'transfer') {
                      setCategoryId(categories.find((c) => c.kind === opt.id)?.id ?? '');
                    }
                    if (opt.id !== 'expense') setIsSubscription(false);
                    if (opt.id === 'transfer' && accountId === toAccountId) {
                      const other = selectableAccounts.find((a) => a.id !== accountId);
                      if (other) setToAccountId(other.id);
                    }
                  }}
                  className="cursor-pointer rounded-md py-1.5 text-xs font-medium"
                  style={{
                    backgroundColor:
                      kind === opt.id
                        ? opt.id === 'expense'
                          ? 'var(--semantic-negative-soft)'
                          : opt.id === 'income'
                          ? 'var(--semantic-positive-soft)'
                          : 'var(--accent-soft)'
                        : 'transparent',
                    color:
                      kind === opt.id
                        ? opt.id === 'expense'
                          ? 'var(--semantic-negative)'
                          : opt.id === 'income'
                          ? 'var(--semantic-positive)'
                          : 'var(--accent-primary)'
                        : 'var(--text-muted)',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              autoFocus
              placeholder="Titolo (es. Affitto, Fibra, Pocket Revolut)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm"
              style={fieldStyle}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                inputMode="decimal"
                placeholder="€ 0,00"
                aria-label="Importo"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value)}
                className="px-3 py-2 text-sm font-semibold tabular-nums"
                style={fieldStyle}
              />
              <input
                type="text"
                placeholder="Beneficiario (opzionale)"
                aria-label="Beneficiario"
                value={payee}
                onChange={(e) => setPayee(e.target.value)}
                className="px-3 py-2 text-sm"
                style={fieldStyle}
              />
            </div>

            {/* ADR-035: ripetizione libera (ogni N giorni/settimane/mesi/anni) + numero di volte */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Ripeti ogni
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    step={1}
                    aria-label="Ripeti ogni (numero)"
                    data-repeat-interval
                    value={intervalText}
                    onChange={(e) => setIntervalText(e.target.value)}
                    className="w-[62px] px-2 py-2 text-sm tabular-nums"
                    style={fieldStyle}
                  />
                  <PickerSelect
                    ariaLabel="Periodo di ripetizione"
                    title="Periodo di ripetizione"
                    dataAttrs={{ 'data-repeat-period': '' }}
                    value={period}
                    onChange={(v) => setPeriod(v as RecurringPeriod)}
                    options={[
                      { value: 'day', label: 'Giorno' },
                      { value: 'week', label: 'Settimana' },
                      { value: 'month', label: 'Mese' },
                      { value: 'year', label: 'Anno' },
                    ]}
                    className="min-w-0 flex-1"
                    triggerClassName="min-h-11 w-full px-2 py-2 text-sm sm:min-h-9"
                    triggerStyle={fieldStyle}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Numero di volte <span style={{ opacity: 0.75 }}>(0 = illimitata)</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  aria-label="Numero di volte"
                  data-total-occurrences
                  value={totalOccurrencesText}
                  onChange={(e) => setTotalOccurrencesText(e.target.value)}
                  className="w-full px-3 py-2 text-sm tabular-nums"
                  style={fieldStyle}
                />
              </div>
            </div>

            {kind !== 'transfer' && (
              <CategorySelect
                value={categoryId}
                categories={categories}
                kind={kind === 'income' ? 'income' : 'expense'}
                onChange={setCategoryId}
              />
            )}

            {kind === 'transfer' ? (
              <TransferAccountCards
                accounts={selectableAccounts}
                accountId={accountId}
                toAccountId={toAccountId}
                onChangeFrom={setAccountId}
                onChangeTo={setToAccountId}
                onSwap={handleSwapTransfer}
                balances={balances}
                privacyMode={privacyMode}
                amountCents={amountCents}
              />
            ) : (
              <div>
                <div className="flex items-center gap-2">
                  <AccountSelect
                    value={accountId}
                    accounts={selectableAccounts}
                    onChange={setAccountId}
                    balances={balances}
                    privacyMode={privacyMode}
                  />
                </div>
                {singleProjection && (
                  <AccountBalanceBar
                    account={selectedAccount}
                    currentCents={singleProjection.sourceBeforeCents}
                    afterCents={singleProjection.sourceAfterCents}
                    kind={kind === 'income' ? 'income' : 'expense'}
                    privacyMode={privacyMode}
                  />
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Prossima esecuzione
              </label>
              <CustomDatePicker value={nextRunDate} onChange={setNextRunDate} open={dateOpen} onOpenChange={setDateOpen} />
            </div>

            {/* ADR-035: conferma automatica + flag abbonamento (solo spese) */}
            <div className={`grid gap-2.5 ${kind === 'expense' ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <label
                className={toggleClass(autoConfirm)}
                title="ON: la transazione viene inserita automaticamente alla scadenza. OFF: ti verrà chiesta conferma."
                style={{
                  backgroundColor: autoConfirm ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                  border: `1px solid ${autoConfirm ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                  color: autoConfirm ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={autoConfirm}
                  data-auto-confirm
                  onChange={(e) => setAutoConfirm(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                />
                <span>Conferma automatica</span>
              </label>

              {kind === 'expense' && (
                <label
                  className={toggleClass(isSubscription)}
                  title="Mostra questa spesa ricorrente nel tab Abbonamenti di Pianificate."
                  style={{
                    backgroundColor: isSubscription ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    border: `1px solid ${isSubscription ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                    color: isSubscription ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isSubscription}
                    data-subscription-toggle
                    onChange={(e) => setIsSubscription(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                  />
                  <span>È un abbonamento</span>
                </label>
              )}
            </div>

            {editingRule && (
              <label
                className={toggleClass(isActive)}
                style={{
                  backgroundColor: isActive ? 'var(--semantic-positive-soft)' : 'var(--bg-canvas)',
                  border: `1px solid ${isActive ? 'var(--semantic-positive)' : 'var(--border-hairline)'}`,
                  color: isActive ? 'var(--semantic-positive)' : 'var(--text-secondary)',
                }}
              >
                <input
                  type="checkbox"
                  checked={isActive}
                  data-planned-active-toggle
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[var(--semantic-positive)]"
                />
                <span>{isActive ? 'Attiva (in esecuzione automatica)' : 'In pausa'}</span>
              </label>
            )}

            {!autoConfirm && (
              <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                Alla scadenza la pianificata comparirà tra quelle da confermare: deciderai tu se inserirla o saltarla
                (utile per importi variabili come le bollette).
              </p>
            )}

            {error && <div className="text-xs font-medium" style={{ color: 'var(--semantic-negative)' }}>{error}</div>}

            <div className="hairline-t mt-4 flex items-center justify-between pt-3.5">
              {editingRule && onDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)]"
                  style={{ color: 'var(--semantic-negative)' }}
                >
                  <Trash2 size={13} strokeWidth={1.5} />
                  Elimina
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button type="button" onClick={onClose} className="cursor-pointer rounded-lg px-3.5 py-2 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Annulla
                </button>
                <button type="submit" className="cursor-pointer rounded-lg px-4 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}>
                  Salva
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {editingRule && onDelete && (
        <ConfirmDialog
          open={confirmDeleteOpen}
          title="Spostare la pianificata nel Cestino?"
          description={
            <>
              La pianificata verrà spostata nel Cestino e potrà essere ripristinata entro {TRASH_RETENTION_DAYS} giorni.
            </>
          }
          confirmLabel="Sposta nel Cestino"
          tone="danger"
          onCancel={() => setConfirmDeleteOpen(false)}
          onConfirm={() => {
            setConfirmDeleteOpen(false);
            onDelete(editingRule.id);
            onClose();
          }}
        >
          <div
            className="flex items-center justify-between gap-3 rounded-xl p-3 text-xs"
            style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
          >
            <span className="truncate" style={{ color: 'var(--text-muted)' }}>
              {editingRule.title}
            </span>
            <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatEur(editingRule.amountCents)}
            </span>
          </div>
        </ConfirmDialog>
      )}
    </>
  );
};
