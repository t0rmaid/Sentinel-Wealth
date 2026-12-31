import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { Account, DebtCredit, DebtCreditDirection, Payee } from '../types';
import { formatDateFull, formatEur, getLocalIsoDate, parseItalianAmountToCents } from '../utils/format';
import { TRASH_RETENTION_DAYS } from '../utils/trash';
import { useModalA11y } from '../hooks/useModalA11y';
import { ConfirmDialog } from './ConfirmDialog';
import { AccountSelect, CustomDatePicker } from './CustomPickers';

interface DebtsCreditsViewProps {
  debtsCredits: DebtCredit[];
  accounts: Account[];
  accountBalances: Map<string, number>;
  payees: Payee[];
  todayIso?: string;
  onAddDebtCredit: (payload: {
    personName: string;
    direction: DebtCreditDirection;
    principalCents: number;
    date: string;
    dueDate?: string;
    accountId?: string;
    note: string;
  }) => void;
  onAddRepayment: (
    debtCreditId: string,
    payload: {
      amountCents: number;
      date: string;
      accountId?: string;
      note?: string;
    }
  ) => void;
  onDeleteRepayment: (debtCreditId: string, repaymentId: string) => void;
  onDeleteDebt: (id: string) => void;
}

function diffDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const a = new Date(fy, (fm || 1) - 1, fd || 1).getTime();
  const b = new Date(ty, (tm || 1) - 1, td || 1).getTime();
  return Math.round((b - a) / 86_400_000);
}

const DueBadge: React.FC<{ dueDate?: string; isSettled: boolean; todayIso: string }> = ({
  dueDate,
  isSettled,
  todayIso,
}) => {
  if (isSettled || !dueDate) return null;
  const diff = diffDays(todayIso, dueDate);

  if (diff < 0) {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: 'var(--semantic-negative-soft)',
          border: '1px solid color-mix(in srgb, var(--semantic-negative) 35%, transparent)',
          color: 'var(--semantic-negative)',
        }}
      >
        Scaduta da {Math.abs(diff)} gg
      </span>
    );
  }
  if (diff === 0) {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: 'var(--semantic-warning-soft)',
          border: '1px solid color-mix(in srgb, var(--semantic-warning) 35%, transparent)',
          color: 'var(--semantic-warning)',
        }}
      >
        Scade oggi
      </span>
    );
  }
  if (diff <= 7) {
    return (
      <span
        className="inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
        style={{
          backgroundColor: 'var(--semantic-warning-soft)',
          border: '1px solid color-mix(in srgb, var(--semantic-warning) 35%, transparent)',
          color: 'var(--semantic-warning)',
        }}
      >
        Tra {diff} gg
      </span>
    );
  }
  return (
    <span className="shrink-0 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
      Scad. {formatDateFull(dueDate)}
    </span>
  );
};

/**
 * Crediti e Debiti — redesign definitivo (Opzione B):
 * - Nessun titolo/icona ridondante in alto; solo tasto "Nuovo" a destra.
 * - Solo 2 schede KPI: "Crediti da ricevere" (verde) e "Debiti da saldare" (rosso).
 * - Pagina unica (niente barra filtri), nessuna icona a sinistra, barretta verticale 3px verde/rossa.
 * - Causale dedicata sotto la barra di progresso; "Residui € X / di € Y" a destra.
 * - Sezione "Saldati" collassabile di default.
 * - Modale "Nuovo" senza titolo (sola X, tap fuori chiude se vuoto), toggle Credito/Debito,
 *   etichette dinamiche "A" / "Con" con autocomplete Beneficiari, CustomDatePicker per Scadenza,
 *   scelta Conto collegato (escluso dal Bilancio mensile).
 * - Bottom sheet dettaglio con registrazione rimborso manuale (Importo, Data, Conto, Nota),
 *   "Salda tutto" con conferma esplicita, e Storico rimborsi con eliminazione singola.
 */
function formatPosDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  const cents = Number(digits.slice(0, 11));
  return (cents / 100).toFixed(2).replace('.', ',');
}

function handlePosBackspace(current: string, setter: (v: string) => void) {
  const digits = current.replace(/\D/g, '').replace(/^0+/, '').slice(0, -1);
  if (!digits) {
    setter('');
  } else {
    const cents = Number(digits);
    setter((cents / 100).toFixed(2).replace('.', ','));
  }
}

export const DebtsCreditsView: React.FC<DebtsCreditsViewProps> = ({
  debtsCredits,
  accounts,
  accountBalances,
  payees,
  todayIso,
  onAddDebtCredit,
  onAddRepayment,
  onDeleteRepayment,
  onDeleteDebt,
}) => {
  const refToday = todayIso ?? getLocalIsoDate();
  const [settledOpen, setSettledOpen] = useState(false);

  // Dettaglio / rimborso
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [repayText, setRepayText] = useState('');
  const [repayDate, setRepayDate] = useState(refToday);
  const [repayAccountId, setRepayAccountId] = useState('');
  const [repayNote, setRepayNote] = useState('');
  const [repayError, setRepayError] = useState<string | null>(null);
  const [confirmSettleAllOpen, setConfirmSettleAllOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<DebtCredit | null>(null);

  // Modale Nuovo
  const [newOpen, setNewOpen] = useState(false);
  const [newDir, setNewDir] = useState<DebtCreditDirection>('credit');
  const [newPerson, setNewPerson] = useState('');
  const [newAmountText, setNewAmountText] = useState('');
  const [newDueDate, setNewDueDate] = useState('');
  const [newAccountId, setNewAccountId] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newError, setNewError] = useState<string | null>(null);
  const [payeeDropdownOpen, setPayeeDropdownOpen] = useState(false);
  const [newDuePickerOpen, setNewDuePickerOpen] = useState(false);
  const [repayDatePickerOpen, setRepayDatePickerOpen] = useState(false);

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !a.isArchived && a.type !== 'card'),
    [accounts]
  );

  const accountNameMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a.name])),
    [accounts]
  );

  const openItems = useMemo(
    () => debtsCredits.filter((dc) => dc.principalCents - dc.settledCents > 0),
    [debtsCredits]
  );
  const settledItems = useMemo(
    () => debtsCredits.filter((dc) => dc.principalCents - dc.settledCents <= 0),
    [debtsCredits]
  );

  const creditsOpen = useMemo(
    () =>
      openItems
        .filter((dc) => dc.direction === 'credit')
        .reduce((s, dc) => s + Math.max(0, dc.principalCents - dc.settledCents), 0),
    [openItems]
  );
  const debitsOpen = useMemo(
    () =>
      openItems
        .filter((dc) => dc.direction === 'debit')
        .reduce((s, dc) => s + Math.max(0, dc.principalCents - dc.settledCents), 0),
    [openItems]
  );

  const selectedItem = useMemo(
    () => (selectedId ? debtsCredits.find((dc) => dc.id === selectedId) ?? null : null),
    [debtsCredits, selectedId]
  );

  const payeeMatches = useMemo(() => {
    const q = newPerson.trim().toLowerCase();
    return payees
      .map((p) => p.name)
      .filter((name) => !q || name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [payees, newPerson]);

  const closeDetail = () => {
    setSelectedId(null);
    setRepayText('');
    setRepayNote('');
    setRepayError(null);
    setRepayDatePickerOpen(false);
    setConfirmSettleAllOpen(false);
  };

  const closeNew = () => {
    setNewOpen(false);
    setPayeeDropdownOpen(false);
    setNewDuePickerOpen(false);
    setNewError(null);
  };

  const isNewDirty = Boolean(
    newPerson.trim() || newAmountText.trim() || newDueDate || newNote.trim()
  );

  const openNewModal = () => {
    setNewDir('credit');
    setNewPerson('');
    setNewAmountText('');
    setNewDueDate('');
    setNewAccountId(activeAccounts[0]?.id ?? '');
    setNewNote('');
    setNewError(null);
    setPayeeDropdownOpen(false);
    setNewOpen(true);
  };

  const openDetailModal = (dc: DebtCredit) => {
    setSelectedId(dc.id);
    setRepayText('');
    setRepayDate(refToday);
    setRepayAccountId(dc.accountId && activeAccounts.some((a) => a.id === dc.accountId) ? dc.accountId : activeAccounts[0]?.id ?? '');
    setRepayNote('');
    setRepayError(null);
    setConfirmSettleAllOpen(false);
  };

  const detailDialogRef = useModalA11y<HTMLDivElement>(Boolean(selectedItem), closeDetail);
  const newDialogRef = useModalA11y<HTMLFormElement>(newOpen, closeNew);

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    const person = newPerson.trim();
    const cents = parseItalianAmountToCents(newAmountText);
    if (!person) {
      setNewError(newDir === 'credit' ? 'Inserisci il destinatario.' : 'Inserisci la persona.');
      return;
    }
    if (!cents || cents <= 0) {
      setNewError('Inserisci un importo valido maggiore di zero.');
      return;
    }
    onAddDebtCredit({
      personName: person,
      direction: newDir,
      principalCents: cents,
      date: refToday,
      dueDate: newDueDate || undefined,
      accountId: newAccountId || undefined,
      note: newNote.trim(),
    });
    closeNew();
  };

  const handleSubmitRepay = () => {
    if (!selectedItem) return;
    const cents = parseItalianAmountToCents(repayText);
    if (!cents || cents <= 0) {
      setRepayError('Inserisci un importo valido maggiore di zero.');
      return;
    }
    setRepayError(null);
    onAddRepayment(selectedItem.id, {
      amountCents: cents,
      date: repayDate || refToday,
      accountId: repayAccountId || undefined,
      note: repayNote.trim() || undefined,
    });
    setRepayText('');
    setRepayNote('');
  };

  const handleConfirmSettleAll = () => {
    if (!selectedItem) return;
    const remaining = Math.max(0, selectedItem.principalCents - selectedItem.settledCents);
    if (remaining > 0) {
      onAddRepayment(selectedItem.id, {
        amountCents: remaining,
        date: repayDate || refToday,
        accountId: repayAccountId || undefined,
        note: 'Saldo finale',
      });
    }
    setConfirmSettleAllOpen(false);
    setRepayText('');
    setRepayNote('');
  };

  const renderRow = (dc: DebtCredit) => {
    const remaining = Math.max(0, dc.principalCents - dc.settledCents);
    const isSettled = remaining === 0;
    const isCredit = dc.direction === 'credit';
    const pct =
      dc.principalCents > 0
        ? Math.min(100, Math.round((dc.settledCents / dc.principalCents) * 100))
        : 100;
    const accentColor = isSettled
      ? 'var(--semantic-positive)'
      : isCredit
      ? 'var(--semantic-positive)'
      : 'var(--semantic-negative)';
    const dirLabel = isCredit ? `Tu → ${dc.personName}` : `${dc.personName} → Tu`;

    return (
      <button
        key={dc.id}
        type="button"
        data-debt-row={dc.id}
        onClick={() => openDetailModal(dc)}
        className={`w-full cursor-pointer py-3.5 pr-4 pl-4 text-left transition-colors hover:bg-[var(--bg-elevated)]/40 ${
          isSettled ? 'opacity-65' : ''
        }`}
        style={{ borderLeft: `3px solid ${accentColor}` }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div
              className="truncate text-[14px] font-semibold leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              {dc.personName}
            </div>
            <div
              className="mt-0.5 truncate text-[12px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              {dirLabel}
            </div>
          </div>

          <div className="shrink-0 text-right tabular-nums">
            <div className="text-[14px] font-semibold" style={{ color: accentColor }}>
              {isSettled ? 'Saldato' : `Residui ${formatEur(remaining)}`}
            </div>
            <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              di {formatEur(dc.principalCents)}
            </div>
          </div>
        </div>

        <div className="mt-2.5 space-y-1.5">
          <div
            className="h-1.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--border-hairline)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pct}%`,
                backgroundColor: accentColor,
              }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
              Saldato {formatEur(dc.settledCents)} ·{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{pct}%</strong>
            </span>
            <DueBadge dueDate={dc.dueDate} isSettled={isSettled} todayIso={refToday} />
          </div>
          {dc.note && (
            <div
              className="pt-0.5 text-[12px] leading-snug"
              style={{ color: 'var(--text-muted)' }}
            >
              {dc.note}
            </div>
          )}
        </div>
      </button>
    );
  };

  const selectedRemaining = selectedItem
    ? Math.max(0, selectedItem.principalCents - selectedItem.settledCents)
    : 0;
  const selectedIsSettled = selectedRemaining === 0;
  const selectedIsCredit = selectedItem?.direction === 'credit';
  const selectedPct =
    selectedItem && selectedItem.principalCents > 0
      ? Math.min(100, Math.round((selectedItem.settledCents / selectedItem.principalCents) * 100))
      : 100;
  const selectedColor = selectedIsSettled
    ? 'var(--semantic-positive)'
    : selectedIsCredit
    ? 'var(--semantic-positive)'
    : 'var(--semantic-negative)';
  const selectedRepayments = useMemo(
    () =>
      selectedItem?.repayments
        ? [...selectedItem.repayments].sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [selectedItem]
  );

  return (
    <>
      <div className="fade-in max-w-2xl space-y-4">
        {/* KPI compatti subito in cima */}
        <div className="grid grid-cols-2 gap-2.5">
          <div
            className="rounded-2xl px-3.5 py-2.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Crediti da ricevere
            </div>
            <div
              className="mt-0.5 text-[16px] font-semibold tabular-nums"
              style={{ color: 'var(--semantic-positive)' }}
            >
              {formatEur(creditsOpen)}
            </div>
          </div>
          <div
            className="rounded-2xl px-3.5 py-2.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              Debiti da saldare
            </div>
            <div
              className="mt-0.5 text-[16px] font-semibold tabular-nums"
              style={{ color: 'var(--semantic-negative)' }}
            >
              {formatEur(debitsOpen)}
            </div>
          </div>
        </div>

        {/* Elenco voci aperte + tasto Nuovo allineato a destra */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="flex items-baseline gap-2">
              <span
                className="text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Voci aperte
              </span>
              <span className="text-[12px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {openItems.length}
              </span>
            </div>
            <button
              type="button"
              onClick={openNewModal}
              data-debt-new
              className="m3-pressable inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[12px] font-semibold sm:min-h-8"
              style={{
                backgroundColor: 'var(--accent-soft)',
                border: '1px solid var(--accent-primary)',
                color: 'var(--accent-primary)',
              }}
            >
              <Plus size={14} strokeWidth={2.2} />
              Nuovo
            </button>
          </div>

          <div
            className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            {openItems.length === 0 ? (
              <div className="p-8 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
                Nessun credito o debito aperto.
              </div>
            ) : (
              openItems.map(renderRow)
            )}
          </div>
        </div>

        {/* Sezione collassabile Saldati */}
        {settledItems.length > 0 && (
          <div className="space-y-2">
            <button
              type="button"
              aria-expanded={settledOpen}
              data-debt-settled-toggle
              onClick={() => setSettledOpen((v) => !v)}
              className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl px-1 text-left transition-colors hover:bg-[var(--bg-surface)] sm:min-h-9"
            >
              <span
                className="flex items-center gap-2 text-[11px] font-semibold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                <ChevronRight
                  size={14}
                  strokeWidth={2}
                  className="transition-transform"
                  style={{ transform: settledOpen ? 'rotate(90deg)' : 'rotate(0deg)' }}
                />
                Saldati
              </span>
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-muted)',
                }}
              >
                {settledItems.length}
              </span>
            </button>

            {settledOpen && (
              <div
                className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                {settledItems.map(renderRow)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modale Nuovo credito/debito (senza titolo, sola X, tap fuori chiude se vuoto) */}
      {newOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
          onClick={() => {
            if (!isNewDirty) closeNew();
          }}
        >
          <form
            ref={newDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Nuovo credito o debito"
            onSubmit={handleSubmitNew}
            onClick={(e) => e.stopPropagation()}
            className="m3-sheet-enter flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[26px] outline-none sm:rounded-[20px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <div className="flex shrink-0 items-center justify-end px-3 pt-2 pb-0">
              <button
                type="button"
                onClick={closeNew}
                aria-label="Chiudi"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={16} strokeWidth={1.9} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain px-5 pt-1 pb-5">
              {/* Segmented Credito | Debito */}
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'credit', label: 'Credito', color: 'var(--semantic-positive)', soft: 'var(--semantic-positive-soft)' },
                    { id: 'debit', label: 'Debito', color: 'var(--semantic-negative)', soft: 'var(--semantic-negative-soft)' },
                  ] as const
                ).map((opt) => {
                  const active = newDir === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-debt-new-dir={opt.id}
                      onClick={() => setNewDir(opt.id)}
                      className="min-h-11 cursor-pointer rounded-xl text-[13px] font-semibold transition-colors sm:min-h-10"
                      style={{
                        backgroundColor: active ? opt.soft : 'transparent',
                        border: `1px solid ${active ? opt.color : 'var(--border-hairline)'}`,
                        color: active ? opt.color : 'var(--text-muted)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* A / Con con autocomplete Beneficiari */}
              <div className="relative">
                <label
                  htmlFor="debt-new-person"
                  className="mb-1 block text-[12px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {newDir === 'credit' ? 'A' : 'Con'}
                </label>
                <input
                  id="debt-new-person"
                  type="text"
                  autoComplete="off"
                  value={newPerson}
                  onFocus={() => setPayeeDropdownOpen(true)}
                  onChange={(e) => {
                    setNewPerson(e.target.value);
                    setPayeeDropdownOpen(true);
                    if (newError) setNewError(null);
                  }}
                  onBlur={() => {
                    window.setTimeout(() => setPayeeDropdownOpen(false), 120);
                  }}
                  className="min-h-11 w-full rounded-xl px-3 text-[15px] outline-none focus:border-[var(--accent-primary)]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
                {payeeDropdownOpen && payeeMatches.length > 0 && (
                  <div
                    className="absolute inset-x-0 top-full z-20 mt-1 max-h-40 divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-xl shadow-lg"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    {payeeMatches.map((name) => (
                      <button
                        key={name}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setNewPerson(name);
                          setPayeeDropdownOpen(false);
                        }}
                        className="w-full cursor-pointer px-3 py-2.5 text-left text-[13px] font-medium hover:bg-[var(--bg-elevated)]"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Importo + Scadenza */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="debt-new-amount"
                    className="mb-1 block text-[12px] font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Importo (€)
                  </label>
                  <input
                    id="debt-new-amount"
                    type="text"
                    inputMode="numeric"
                    placeholder="0,00"
                    value={newAmountText}
                    onChange={(e) => {
                      setNewAmountText(formatPosDigits(e.target.value));
                      if (newError) setNewError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace') {
                        e.preventDefault();
                        handlePosBackspace(newAmountText, setNewAmountText);
                      }
                    }}
                    className="min-h-11 w-full rounded-xl px-3 text-[15px] font-medium tabular-nums outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)]"
                    style={{
                      backgroundColor: 'var(--bg-input)',
                      border: '1px solid var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <div>
                  <span
                    className="mb-1 block text-[12px] font-medium"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Scadenza (opz.)
                  </span>
                  <CustomDatePicker
                    value={newDueDate}
                    onChange={setNewDueDate}
                    open={newDuePickerOpen}
                    onOpenChange={setNewDuePickerOpen}
                    placeholder="Nessuna"
                    clearable
                  />
                </div>
              </div>

              {/* Conto (stesso selettore di QuickAddModal: icone banca, Pocket, saldi verdi/rossi) */}
              <div>
                <span
                  className="mb-1 block text-[12px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Conto
                </span>
                <AccountSelect
                  value={newAccountId}
                  accounts={activeAccounts}
                  balances={accountBalances}
                  collapsiblePockets
                  allowNone
                  noneLabel="Nessuno (solo storico)"
                  onChange={setNewAccountId}
                />
              </div>

              {/* Nota */}
              <div>
                <label
                  htmlFor="debt-new-note"
                  className="mb-1 block text-[12px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Nota
                </label>
                <input
                  id="debt-new-note"
                  type="text"
                  placeholder="Aggiungi nota"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  className="min-h-11 w-full rounded-xl px-3 text-[14px] outline-none focus:border-[var(--accent-primary)]"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {newError && (
                <div
                  role="alert"
                  className="text-[12px] font-medium"
                  style={{ color: 'var(--semantic-negative)' }}
                >
                  {newError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeNew}
                  className="min-h-11 cursor-pointer rounded-xl px-4 text-[13px] font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9"
                  style={{
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  data-debt-new-submit
                  className="min-h-11 cursor-pointer rounded-xl px-5 text-[13px] font-semibold sm:min-h-9"
                  style={{
                    backgroundColor: 'var(--accent-fill)',
                    color: 'var(--on-accent)',
                  }}
                >
                  Salva
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Bottom sheet dettaglio / rimborso / storico */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
          onClick={closeDetail}
        >
          <div
            ref={detailDialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={selectedItem.personName}
            data-debt-detail-modal
            className="m3-sheet-enter flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[26px] outline-none sm:rounded-[20px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-strong)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div
              className="shrink-0 px-5 pt-3.5 pb-3"
              style={{ borderBottom: '1px solid var(--border-hairline)' }}
            >
              <div className="mb-2.5 flex justify-center sm:hidden">
                <span
                  className="h-1 w-9 rounded-full"
                  style={{ backgroundColor: 'var(--border-strong)' }}
                />
              </div>
              <div className="flex items-start justify-between gap-3">
                <div
                  className="min-w-0 pl-2.5"
                  style={{ borderLeft: `3px solid ${selectedColor}` }}
                >
                  <h3
                    className="truncate text-[16px] font-semibold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {selectedItem.personName}
                  </h3>
                  <p className="mt-0.5 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    {selectedIsCredit
                      ? `Tu → ${selectedItem.personName}`
                      : `${selectedItem.personName} → Tu`}
                    {selectedItem.note ? ` · ${selectedItem.note}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDetail}
                  aria-label="Chiudi"
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={16} strokeWidth={1.8} />
                </button>
              </div>
            </div>

            {/* Corpo scrollabile */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
              {/* Riepilogo progresso */}
              <div
                className="space-y-2.5 rounded-xl p-3.5"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Residuo
                  </span>
                  <span
                    className="text-xl font-semibold tabular-nums"
                    style={{ color: selectedColor }}
                  >
                    {selectedIsSettled ? 'Saldato' : formatEur(selectedRemaining)}
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--border-hairline)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${selectedPct}%`, backgroundColor: selectedColor }}
                  />
                </div>
                <div
                  className="flex items-center justify-between text-[12px] tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>
                    Saldato {formatEur(selectedItem.settledCents)} di{' '}
                    {formatEur(selectedItem.principalCents)}
                  </span>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {selectedPct}%
                  </span>
                </div>
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-[12px]"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <span>Registrato il {formatDateFull(selectedItem.date)}</span>
                  <DueBadge
                    dueDate={selectedItem.dueDate}
                    isSettled={selectedIsSettled}
                    todayIso={refToday}
                  />
                </div>
              </div>

              {/* Registra rimborso */}
              {!selectedIsSettled && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="debt-repay-input"
                      className="text-[12px] font-medium"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Registra rimborso
                    </label>
                    <button
                      type="button"
                      data-debt-settle-all
                      onClick={() => setConfirmSettleAllOpen(true)}
                      className="m3-pressable min-h-8 cursor-pointer rounded-lg px-2.5 text-[12px] font-semibold"
                      style={{
                        backgroundColor: 'var(--semantic-positive-soft)',
                        border: '1px solid color-mix(in srgb, var(--semantic-positive) 50%, transparent)',
                        color: 'var(--semantic-positive)',
                      }}
                    >
                      Salda tutto
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="relative">
                      <span
                        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[14px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        €
                      </span>
                      <input
                        id="debt-repay-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="0,00"
                        value={repayText}
                        onChange={(e) => {
                          setRepayText(formatPosDigits(e.target.value));
                          if (repayError) setRepayError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace') {
                            e.preventDefault();
                            handlePosBackspace(repayText, setRepayText);
                          }
                        }}
                        className="min-h-11 w-full rounded-xl py-2 pr-3 pl-7 text-[15px] font-medium tabular-nums outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)]"
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          border: '1px solid var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>
                    <CustomDatePicker
                      value={repayDate}
                      onChange={setRepayDate}
                      open={repayDatePickerOpen}
                      onOpenChange={setRepayDatePickerOpen}
                    />
                  </div>

                  <AccountSelect
                    value={repayAccountId}
                    accounts={activeAccounts}
                    balances={accountBalances}
                    collapsiblePockets
                    allowNone
                    noneLabel="Nessuno (solo storico)"
                    onChange={setRepayAccountId}
                  />

                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Nota opzionale"
                      value={repayNote}
                      onChange={(e) => setRepayNote(e.target.value)}
                      className="min-h-11 min-w-0 flex-1 rounded-xl px-3 text-[14px] outline-none focus:border-[var(--accent-primary)]"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        border: '1px solid var(--border-hairline)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <button
                      type="button"
                      data-debt-repay-submit
                      onClick={handleSubmitRepay}
                      className="m3-pressable min-h-11 shrink-0 cursor-pointer rounded-xl px-4 text-[13px] font-semibold"
                      style={{
                        backgroundColor: 'var(--accent-fill)',
                        color: 'var(--on-accent)',
                      }}
                    >
                      Registra
                    </button>
                  </div>

                  {repayError && (
                    <div
                      role="alert"
                      className="text-[12px] font-medium"
                      style={{ color: 'var(--semantic-negative)' }}
                    >
                      {repayError}
                    </div>
                  )}
                </div>
              )}

              {/* Storico rimborsi */}
              <div
                className="space-y-2 border-t pt-3"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center justify-between">
                  <span
                    className="text-[11px] font-semibold tracking-wider uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Storico rimborsi
                  </span>
                  <span
                    className="text-[12px] tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {selectedRepayments.length}{' '}
                    {selectedRepayments.length === 1 ? 'movimento' : 'movimenti'}
                  </span>
                </div>

                <div
                  className="max-h-48 divide-y divide-[var(--border-hairline)] overflow-y-auto rounded-xl"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-hairline)',
                  }}
                >
                  {selectedRepayments.length === 0 ? (
                    <div
                      className="px-3.5 py-4 text-center text-[12px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {selectedItem.settledCents > 0
                        ? `Saldo precedente già registrato (${formatEur(selectedItem.settledCents)})`
                        : 'Nessun rimborso registrato.'}
                    </div>
                  ) : (
                    selectedRepayments.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div
                            className="truncate text-[12px] font-medium tabular-nums"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {formatDateFull(r.date)}
                            {r.accountId && accountNameMap.get(r.accountId) && (
                              <span style={{ color: 'var(--accent-primary)' }}>
                                {' '}
                                · {accountNameMap.get(r.accountId)}
                              </span>
                            )}
                            {r.note && (
                              <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                                {' '}
                                · {r.note}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className="text-[12px] font-semibold tabular-nums"
                            style={{ color: 'var(--semantic-positive)' }}
                          >
                            {formatEur(r.amountCents)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteRepayment(selectedItem.id, r.id)}
                            aria-label="Elimina rimborso"
                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--semantic-negative-soft)]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Trash2 size={13} strokeWidth={1.9} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Footer fisso */}
            <div
              className="flex shrink-0 items-center justify-between gap-2 px-5 pt-3 pb-5"
              style={{ borderTop: '1px solid var(--border-hairline)' }}
            >
              <button
                type="button"
                data-debt-detail-delete
                onClick={() => setPendingDelete(selectedItem)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold hover:bg-[var(--semantic-negative-soft)] sm:min-h-9"
                style={{ color: 'var(--semantic-negative)' }}
              >
                <Trash2 size={15} strokeWidth={1.8} />
                Elimina
              </button>
              <button
                type="button"
                onClick={closeDetail}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 text-[13px] font-semibold hover:bg-[var(--bg-elevated)] sm:min-h-9"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                Chiudi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conferma Salda tutto */}
      <ConfirmDialog
        open={Boolean(selectedItem && confirmSettleAllOpen)}
        title="Conferma saldo totale"
        description={
          repayAccountId && accountNameMap.get(repayAccountId) ? (
            <>
              Verrà saldato l’intero importo di{' '}
              <strong className="tabular-nums">{formatEur(selectedRemaining)}</strong>{' '}
              {selectedIsCredit ? 'sul conto' : 'dal conto'}{' '}
              <strong>{accountNameMap.get(repayAccountId)}</strong>.
            </>
          ) : (
            <>
              Verrà saldato l’intero importo di{' '}
              <strong className="tabular-nums">{formatEur(selectedRemaining)}</strong> (solo
              storico, nessun movimento sui conti).
            </>
          )
        }
        confirmLabel="Conferma"
        cancelLabel="Annulla"
        onCancel={() => setConfirmSettleAllOpen(false)}
        onConfirm={handleConfirmSettleAll}
      />

      {/* Conferma eliminazione */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Spostare la voce nel Cestino?"
        description={
          <>
            {pendingDelete
              ? `${pendingDelete.direction === 'credit' ? 'Il credito' : 'Il debito'} di «${pendingDelete.personName}»`
              : 'La voce'}{' '}
            verrà spostato nel Cestino e potrà essere ripristinato entro {TRASH_RETENTION_DAYS} giorni.
          </>
        }
        confirmLabel="Sposta nel Cestino"
        tone="danger"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteDebt(pendingDelete.id);
            if (selectedId === pendingDelete.id) closeDetail();
          }
          setPendingDelete(null);
        }}
      >
        {pendingDelete && (
          <div
            className="flex items-center justify-between gap-3 rounded-xl p-3 text-xs"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <span style={{ color: 'var(--text-muted)' }}>
              {pendingDelete.direction === 'credit' ? 'Credito' : 'Debito'} ·{' '}
              {formatDateFull(pendingDelete.date)}
            </span>
            <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatEur(Math.max(0, pendingDelete.principalCents - pendingDelete.settledCents))}
            </span>
          </div>
        )}
      </ConfirmDialog>
    </>
  );
};
