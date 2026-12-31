import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calculator,
  FileText,
  Percent,
  RotateCcw,
  Sparkles,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Account, Category, DebtCreditDirection, Payee, Transaction, TransactionKind } from '../types';
import { formatDateFull, formatEur, getLocalIsoDate, parseItalianAmountToCents } from '../utils/format';
import { TRASH_RETENTION_DAYS } from '../utils/trash';
import { getSelectableAccounts } from '../utils/accounts';
import { ConfirmDialog } from './ConfirmDialog';
import { useModalA11y } from '../hooks/useModalA11y';
import {
  buildPayeeCategoryIndex,
  EMPTY_PAYEE_SUGGESTIONS,
  getSuggestionConfidenceTier,
  suggestCategoriesForPayee,
  type PayeeCategorySuggestion,
  type SuggestionConfidenceTier,
} from '../utils/payeeCategorySuggestions';
import { CategoryIcon } from './CategoryIcon';
import { AccountSelect, CategorySelect, CustomDatePicker } from './CustomPickers';
import { TransferAccountCards } from './AccountBalanceUI';
import { CalculatorModal } from './CalculatorModal';
import { PercentModal } from './PercentModal';
import { LedAmountDisplay, type AmountDisplayMode } from './LedAmountDisplay';

export type EntryTab = TransactionKind | 'debt_credit';

interface QuickAddModalProps {
  open: boolean;
  initialTab?: EntryTab;
  editingTransaction?: Transaction | null;
  defaultExpenseAccountId?: string;
  defaultIncomeAccountId?: string;
  /** ADR-032: OFF disattiva suggerimenti categoria e auto-preselezione dal beneficiario. */
  enablePayeeSuggestions?: boolean;
  onClose: () => void;
  accounts: Account[];
  categories: Category[];
  payees: Payee[];
  /** Storico completo, usato per suggerire la categoria dal beneficiario (ADR-029). */
  transactions: Transaction[];
  /** ADR-042: saldi correnti per mostrare saldo e proiezione "Dopo" durante l'inserimento. */
  accountBalances?: ReadonlyMap<string, number>;
  /** ADR-042: maschera i saldi quando la modalità privacy è attiva. */
  privacyMode?: boolean;
  /** ADR-042: data di default per un nuovo movimento (demo: DEMO_TODAY; reale: oggi). */
  todayIso?: string;
  onAddTransaction: (payload: {
    date: string;
    amountCents: number;
    kind: TransactionKind;
    accountId: string;
    toAccountId?: string;
    categoryId?: string;
    category: string;
    payee?: string;
    isReimbursement?: boolean;
    note: string;
  }) => void;
  onUpdateTransaction?: (
    id: string,
    payload: {
      date: string;
      amountCents: number;
      kind: TransactionKind;
      accountId: string;
      toAccountId?: string;
      categoryId?: string;
      category: string;
      payee?: string;
      isReimbursement?: boolean;
      note: string;
    }
  ) => void;
  onDeleteTransaction?: (id: string) => void;
  onAddDebtCredit: (payload: {
    personName: string;
    direction: DebtCreditDirection;
    principalCents: number;
    date: string;
    note: string;
  }) => void;
  /** Stile display importo sperimentale (Standard | Retro LED). */
  amountDisplayMode?: AmountDisplayMode;
}

const NEW_TITLE: Record<EntryTab, string> = {
  expense: 'Nuova spesa',
  income: 'Nuovo guadagno',
  transfer: 'Trasferisci fondi',
  debt_credit: 'Nuovo credito / debito',
};

const EDIT_TITLE: Record<TransactionKind, string> = {
  expense: 'Modifica spesa',
  income: 'Modifica guadagno',
  transfer: 'Modifica trasferimento',
};

const QUICKADD_FIELD_ICON_CLASS =
  'flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px]';
const QUICKADD_FIELD_LABEL_CLASS =
  'text-[11px] leading-tight font-semibold tracking-[0.065em] uppercase';
const QUICKADD_OPTIONAL_CLASS =
  'ml-1.5 text-[10px] font-medium tracking-normal normal-case opacity-85';

const EMPTY_BALANCES: ReadonlyMap<string, number> = new Map<string, number>();

/** ADR-042: colore, icona e overline coerenti con la lista movimenti della Home. */
interface EntryTheme {
  color: string;
  soft: string;
  overline: string;
  sign: string;
  Icon: LucideIcon;
}

const ENTRY_THEMES: Record<EntryTab, EntryTheme> = {
  expense: {
    color: 'var(--semantic-negative)',
    soft: 'var(--semantic-negative-soft)',
    overline: 'Uscita',
    sign: '−',
    Icon: ArrowUpRight,
  },
  income: {
    color: 'var(--semantic-positive)',
    soft: 'var(--semantic-positive-soft)',
    overline: 'Entrata',
    sign: '+',
    Icon: ArrowDownLeft,
  },
  transfer: {
    color: 'var(--semantic-transfer)',
    soft: 'var(--semantic-transfer-soft)',
    overline: 'Trasferimento',
    sign: '',
    Icon: ArrowLeftRight,
  },
  debt_credit: {
    color: 'var(--semantic-credit)',
    soft: 'var(--semantic-credit-soft)',
    overline: 'Credito / Debito',
    sign: '',
    Icon: Users,
  },
};

const REIMBURSEMENT_THEME: EntryTheme = {
  color: 'var(--semantic-positive)',
  soft: 'var(--semantic-positive-soft)',
  overline: 'Rimborso',
  sign: '+',
  Icon: RotateCcw,
};

/** ADR-031: colori semaforo degli sparkle di confidenza. */
const SUGGESTION_TIER_COLOR: Record<SuggestionConfidenceTier, string> = {
  high: 'var(--semantic-positive)',
  medium: 'var(--semantic-warning)',
  low: 'var(--semantic-negative)',
};

const SUGGESTION_TIER_LABEL: Record<SuggestionConfidenceTier, string> = {
  high: 'alta',
  medium: 'media',
  low: 'bassa',
};

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  open,
  initialTab = 'expense',
  editingTransaction = null,
  defaultExpenseAccountId,
  defaultIncomeAccountId,
  enablePayeeSuggestions = true,
  accountBalances,
  privacyMode = false,
  todayIso = getLocalIsoDate(),
  onClose,
  amountDisplayMode = 'standard',
  accounts,
  categories,
  payees,
  transactions,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onAddDebtCredit,
}) => {
  const isEditing = Boolean(editingTransaction);
  const [tab, setTab] = useState<EntryTab>(initialTab);
  const [isReimbursement, setIsReimbursement] = useState(false);
  const [amountText, setAmountText] = useState('');
  const [amountFocused, setAmountFocused] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [percentOpen, setPercentOpen] = useState(false);
  const [date, setDate] = useState(todayIso);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [payeeText, setPayeeText] = useState('');
  const [showPayeeMenu, setShowPayeeMenu] = useState(false);
  const [note, setNote] = useState('');
  const [personName, setPersonName] = useState('');
  const [direction, setDirection] = useState<DebtCreditDirection>('credit');
  const [error, setError] = useState<string | null>(null);
  // ADR-029: la categoria scelta a mano non viene mai sovrascritta dai suggerimenti.
  const [categoryTouched, setCategoryTouched] = useState(false);
  // Categoria applicata automaticamente dal beneficiario (per poter tornare vuota).
  const [autoCategoryId, setAutoCategoryId] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const pickDefaultAccountId = (targetTab: EntryTab) => {
    // ADR-042: i nuovi movimenti non propongono conti archiviati.
    const available = getSelectableAccounts(accounts, [
      editingTransaction?.accountId,
      editingTransaction?.toAccountId,
    ]);
    const canUse = (id?: string) => (id && available.some((a) => a.id === id) ? id : null);
    if (targetTab === 'income') {
      const incomeDefault = canUse(defaultIncomeAccountId);
      if (incomeDefault) return incomeDefault;
    }
    const expenseDefault = canUse(defaultExpenseAccountId);
    if (expenseDefault) return expenseDefault;
    return available.find((a) => a.isDefault)?.id ?? available[0]?.id ?? accounts[0]?.id ?? '';
  };

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDeleteOpen(false);
    setCalcOpen(false);
    setPercentOpen(false);
    setDatePickerOpen(false);
    setShowPayeeMenu(false);
    setAutoCategoryId(null);
    setCategoryTouched(Boolean(editingTransaction));

    if (editingTransaction) {
      setTab(editingTransaction.kind);
      setIsReimbursement(Boolean(editingTransaction.isReimbursement));
      setAmountText((editingTransaction.amountCents / 100).toFixed(2).replace('.', ','));
      setDate(editingTransaction.date);
      setAccountId(editingTransaction.accountId);
      const available = getSelectableAccounts(accounts, [
        editingTransaction.accountId,
        editingTransaction.toAccountId,
      ]);
      const fallbackTo =
        available.find((a) => a.id !== editingTransaction.accountId)?.id ??
        accounts.find((a) => a.id !== editingTransaction.accountId)?.id ??
        editingTransaction.accountId;
      setToAccountId(editingTransaction.toAccountId ?? fallbackTo);
      setCategoryId(editingTransaction.categoryId ?? '');
      setPayeeText(editingTransaction.payee ?? '');
      setNote(editingTransaction.note ?? '');
    } else {
      const available = getSelectableAccounts(accounts);
      const defAccId = pickDefaultAccountId(initialTab);
      const secondAccId =
        available.find((a) => a.id !== defAccId)?.id ??
        accounts.find((a) => a.id !== defAccId)?.id ??
        defAccId;
      setTab(initialTab);
      // ADR-090: le nuove entrate partono da Rimborso; Guadagno resta a destra nel selettore.
      setIsReimbursement(initialTab === 'income');
      setAmountText('');
      setDate(todayIso);
      setAccountId(defAccId);
      setToAccountId(secondAccId);
      setCategoryId('');
      setPayeeText('');
      setNote('');
      setPersonName('');
      setDirection('credit');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab, editingTransaction]);

  const effectiveCatKind: 'income' | 'expense' =
    tab === 'income' && !isReimbursement ? 'income' : 'expense';

  // ADR-029: indice storico beneficiario → categorie (solo spese), ricostruito
  // solo quando cambiano transazioni o categorie.
  const payeeCategoryIndex = useMemo(
    () =>
      open
        ? buildPayeeCategoryIndex(transactions, categories)
        : ({ byPayee: new Map(), expenseCategoriesById: new Map() } as ReturnType<typeof buildPayeeCategoryIndex>),
    [open, transactions, categories]
  );

  const payeeCategorySuggestions = useMemo(
    () =>
      tab === 'expense' && enablePayeeSuggestions && payeeText.trim()
        ? suggestCategoriesForPayee(payeeCategoryIndex, payeeText)
        : EMPTY_PAYEE_SUGGESTIONS,
    [tab, payeeText, payeeCategoryIndex, enablePayeeSuggestions]
  );

  const autoSuggestedCategoryId = enablePayeeSuggestions
    ? payeeCategorySuggestions.highConfidenceCategoryId
    : null;

  // Pre-selezione automatica solo su nuova Spesa, ad alta confidenza (>=85% e >=2
  // occorrenze) e solo se l'utente non ha ancora scelto la categoria a mano.
  // Se il beneficiario cambia e non soddisfa più i criteri, la categoria torna vuota.
  // ADR-032: con il toggle OFF nessun suggerimento e nessuna pre-selezione automatica.
  useEffect(() => {
    if (!enablePayeeSuggestions) {
      if (autoCategoryId) {
        setCategoryId('');
        setAutoCategoryId(null);
      }
      return;
    }
    if (!open || tab !== 'expense' || isEditing || categoryTouched) return;

    if (autoSuggestedCategoryId) {
      if (autoCategoryId !== autoSuggestedCategoryId) {
        setCategoryId(autoSuggestedCategoryId);
        setAutoCategoryId(autoSuggestedCategoryId);
      }
    } else if (autoCategoryId) {
      setCategoryId('');
      setAutoCategoryId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab, isEditing, categoryTouched, autoSuggestedCategoryId, autoCategoryId, enablePayeeSuggestions]);

  const handleCategoryChange = (nextCategoryId: string) => {
    setCategoryId(nextCategoryId);
    setCategoryTouched(true);
    setAutoCategoryId(null);
  };

  const handleSetReimbursement = (next: boolean) => {
    if (next === isReimbursement) return;
    setIsReimbursement(next);
    setCategoryId('');
    setCategoryTouched(false);
    setAutoCategoryId(null);
    setError(null);
  };

  // ADR-031: tendina Beneficiario unificata.
  // - Testo parziale: beneficiari corrispondenti (senza etichetta categoria, niente più defaultCategoryId forzato).
  // - Match esatto: suggerimenti categoria dallo storico (max 3, ≥15%) con sparkle semaforo.
  // - Tap nel campo con testo già presente: riapre la tendina (focus/click), anche dopo averla chiusa.
  // Il beneficiario con nome esatto è escluso dai match parziali (resta visibile solo se ce ne sono altri).
  const payeeQuery = payeeText.trim().toLowerCase();
  const exactPayee = useMemo(
    () => (payeeQuery ? payees.find((p) => p.name.trim().toLowerCase() === payeeQuery) : undefined),
    [payees, payeeQuery]
  );
  const payeeMatches = useMemo(() => {
    if (!payeeQuery) return [];
    return payees
      .filter(
        (p) =>
          p.name.toLowerCase().includes(payeeQuery) &&
          p.name.trim().toLowerCase() !== payeeQuery
      )
      .sort((a, b) => b.usageCount - a.usageCount)
      .slice(0, 5);
  }, [payees, payeeQuery]);
  const suggestionRows =
    tab === 'expense' && enablePayeeSuggestions ? payeeCategorySuggestions.suggestions : [];
  const suggestionLabel = exactPayee?.name ?? payeeText.trim();
  const showBeneficiaryDropdown =
    showPayeeMenu && (payeeMatches.length > 0 || suggestionRows.length > 0);

  // ADR-042: saldi e proiezione "Dopo" (rispettando privacy e modifica movimento).
  const balances = accountBalances ?? EMPTY_BALANCES;
  const amountCents = useMemo(() => parseItalianAmountToCents(amountText), [amountText]);
  const selectableAccounts = useMemo(
    () =>
      getSelectableAccounts(accounts, [
        editingTransaction?.accountId,
        editingTransaction?.toAccountId,
        accountId,
        toAccountId,
      ]),
    [accounts, editingTransaction, accountId, toAccountId]
  );
  const entryTheme =
    tab === 'income' && isReimbursement ? REIMBURSEMENT_THEME : ENTRY_THEMES[tab];
  const EntryIcon = entryTheme.Icon;

  const handleSwapTransfer = () => {
    setAccountId(toAccountId);
    setToAccountId(accountId);
    setError(null);
  };

  const applyCategorySuggestion = (s: PayeeCategorySuggestion) => {
    setPayeeText(suggestionLabel);
    setCategoryId(s.categoryId);
    setCategoryTouched(true);
    setAutoCategoryId(null);
    setShowPayeeMenu(false);
  };

  const selectPayee = (p: Payee) => {
    setPayeeText(p.name);
    if (tab === 'expense' && enablePayeeSuggestions && !isEditing && !categoryTouched) {
      const sug = suggestCategoriesForPayee(payeeCategoryIndex, p.name);
      if (sug.highConfidenceCategoryId) {
        setCategoryId(sug.highConfidenceCategoryId);
        setAutoCategoryId(sug.highConfidenceCategoryId);
        setShowPayeeMenu(false);
        return;
      }
    }
    // Se il beneficiario non raggiunge l'alta confidenza, lascia aperta la tendina con i suggerimenti.
    setShowPayeeMenu(true);
  };

  const applyNumericResult = (val: number) => {
    if (Number.isFinite(val) && val > 0) {
      setAmountText(val.toFixed(2).replace('.', ','));
    }
  };

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose, { closeOnEscape: !confirmDeleteOpen });

  if (!open) return null;

  const showFormError = (message: string) => {
    setError(message);
    window.requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (editingTransaction?.isInvestmentMove) {
      showFormError("Movimento generato automaticamente: modificalo dallo strumento in Investimenti.");
      return;
    }
    const cents = parseItalianAmountToCents(amountText);
    if (!cents) {
      showFormError('Inserisci un importo valido maggiore di zero.');
      return;
    }

    if (tab === 'debt_credit') {
      if (!personName.trim()) {
        showFormError('Inserisci il nome della persona.');
        return;
      }
      onAddDebtCredit({
        personName: personName.trim(),
        direction,
        principalCents: cents,
        date,
        note: note.trim() || (direction === 'credit' ? 'Prestito / anticipo' : 'Importo da restituire'),
      });
    } else {
      if (tab === 'transfer' && accountId === toAccountId) {
        showFormError('Scegli due conti diversi per il trasferimento.');
        return;
      }
      const chosenCat = categories.find((c) => c.id === categoryId);
      if (tab !== 'transfer' && (!chosenCat || chosenCat.kind !== effectiveCatKind)) {
        showFormError('Scegli una categoria.');
        return;
      }
      const payload = {
        date,
        amountCents: cents,
        kind: tab,
        accountId,
        toAccountId: tab === 'transfer' ? toAccountId : undefined,
        categoryId: tab === 'transfer' ? undefined : categoryId,
        category: tab === 'transfer' ? 'Trasferimento' : chosenCat?.name ?? 'Altro',
        payee: tab === 'transfer' ? undefined : payeeText.trim() || undefined,
        isReimbursement: tab === 'income' && isReimbursement ? true : undefined,
        note: note.trim(),
      };
      if (editingTransaction && onUpdateTransaction) {
        onUpdateTransaction(editingTransaction.id, payload);
      } else {
        onAddTransaction(payload);
      }
    }

    onClose();
  };

  const title = editingTransaction
    ? tab === 'income' && isReimbursement
      ? 'Modifica rimborso'
      : EDIT_TITLE[editingTransaction.kind]
    : tab === 'income' && isReimbursement
    ? 'Nuovo rimborso'
    : NEW_TITLE[tab];

  const currentAmountNumber = (() => {
    const cents = parseItalianAmountToCents(amountText);
    return cents !== null && cents > 0 ? cents / 100 : undefined;
  })();

  // ADR-089: riga Data condivisa (Spesa, Guadagno/Rimborso, Trasferimento, Credito/Debito).
  const dateField = (
    <CustomDatePicker
      variant="row"
      value={date}
      onChange={setDate}
      open={datePickerOpen}
      onOpenChange={setDatePickerOpen}
    />
  );

  // ADR-089: riga Note condivisa, etichettata e con area di testo comoda.
  const noteField = (
    <label
      data-field-row
      className="quickadd-row flex cursor-text items-start gap-3 rounded-b-2xl border-t px-3.5 pt-2.5 pb-3 sm:px-3 sm:pt-2 sm:pb-2.5"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <span
        className={`${QUICKADD_FIELD_ICON_CLASS} mt-0.5`}
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
        aria-hidden="true"
      >
        <FileText size={15} strokeWidth={1.5} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={QUICKADD_FIELD_LABEL_CLASS} style={{ color: 'var(--text-muted)' }}>
          Note
          <span className={QUICKADD_OPTIONAL_CLASS}>opzionale</span>
        </span>
        <textarea
          rows={2}
          placeholder="Aggiungi nota"
          aria-label="Note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="block min-h-10 w-full resize-none bg-transparent p-0 text-[15px] leading-snug font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
          style={{ color: 'var(--text-primary)' }}
        />
      </span>
    </label>
  );

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex flex-col sm:items-center sm:justify-center sm:p-4"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.55)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="m3-sheet-enter flex h-full w-full flex-col overflow-hidden border-0 outline-none sm:h-auto sm:max-h-[92dvh] sm:max-w-[440px] sm:rounded-[20px] sm:border"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <form id="quick-add-form" onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          {/* ADR-089: barra azioni fissa senza titolo — Annulla/Salva a destra, Elimina a sinistra in modifica. */}
          <div className="hairline-b flex h-[54px] shrink-0 items-center justify-between gap-2 px-2.5 sm:h-[52px] sm:px-3">
            <div className="flex min-w-0 items-center">
              {isEditing && editingTransaction && !editingTransaction.isInvestmentMove && onDeleteTransaction ? (
                <button
                  type="button"
                  data-quickadd-delete
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="m3-pressable inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-2 text-[13.5px] font-semibold hover:bg-[var(--semantic-negative-soft)] sm:min-h-9"
                  style={{ color: 'var(--semantic-negative)' }}
                >
                  <Trash2 size={16} strokeWidth={1.7} />
                  <span>Elimina</span>
                </button>
              ) : null}
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <button
                type="button"
                data-quickadd-cancel
                onClick={onClose}
                className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-2.5 py-2 text-[14.5px] font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9"
                style={{ color: 'var(--text-secondary)' }}
              >
                Annulla
              </button>
              <button
                type="submit"
                data-quickadd-save
                className="m3-pressable inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-3.5 py-2 text-sm font-semibold sm:min-h-9"
                style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                Salva
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            data-quickadd-scroll
            className="no-scrollbar min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain px-4 pt-3 pb-7 sm:pb-5"
          >
            {error && (
              <div
                role="alert"
                data-quickadd-error
                className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-xs leading-snug font-medium"
                style={{
                  backgroundColor: 'var(--semantic-negative-soft)',
                  border: '1px solid var(--semantic-negative)',
                  color: 'var(--semantic-negative)',
                }}
              >
                <AlertCircle size={16} strokeWidth={1.8} className="mt-0.5 shrink-0" />
                <span className="min-w-0">{error}</span>
              </div>
            )}

            {/* IMPORTO — hero con icona tipo, segno, €, input, calcolatrice e % */}
            <div
              data-entry-kind={tab}
              data-amount-hero
              data-field-row
              className={`flex items-center gap-2 rounded-2xl px-3 py-2.5 transition-[border-color,box-shadow] ${
                amountDisplayMode === 'led' ? 'led-oled-surface' : ''
              }`}
              style={{
                backgroundColor: amountDisplayMode === 'led' ? undefined : 'var(--bg-surface)',
                border: `1px solid ${amountFocused ? entryTheme.color : 'var(--border-hairline)'}`,
                boxShadow: amountFocused ? `0 0 0 3px ${entryTheme.soft}` : undefined,
              }}
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{ backgroundColor: entryTheme.soft, color: entryTheme.color }}
                aria-hidden="true"
              >
                <EntryIcon size={19} strokeWidth={1.85} />
              </span>
              <div className="flex shrink-0 items-baseline gap-1 select-none" aria-hidden="true">
                {entryTheme.sign && (
                  <span className="text-[22px] leading-none font-semibold" style={{ color: entryTheme.color }}>
                    {entryTheme.sign}
                  </span>
                )}
                <span className="text-[17px] leading-none font-semibold" style={{ color: 'var(--text-muted)' }}>
                  €
                </span>
              </div>
              {/* ADR-051: focus automatico su Importo per le nuove voci (Spesa, Guadagno/Rimborso,
                  Trasferisci fondi); non in modifica e non per Credito/Debito.
                  6B (stile POS/banca): ogni cifra entra nei centesimi e scala a sinistra. */}
              <div className="relative flex min-w-0 flex-1 items-center">
                {amountDisplayMode === 'led' && (
                  <div className="pointer-events-none absolute inset-0 flex items-center overflow-hidden">
                    <LedAmountDisplay value={amountText} color={entryTheme.color} />
                  </div>
                )}
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={amountDisplayMode === 'led' ? '' : '0,00'}
                  aria-label="Importo"
                  data-autofocus={!isEditing && tab !== 'debt_credit' ? '' : undefined}
                  value={amountText}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').replace(/^0+/, '');
                    if (!digits) {
                      setAmountText('');
                      return;
                    }
                    const cents = Number(digits.slice(0, 11));
                    setAmountText((cents / 100).toFixed(2).replace('.', ','));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace') {
                      e.preventDefault();
                      const digits = amountText.replace(/\D/g, '').replace(/^0+/, '').slice(0, -1);
                      if (!digits) {
                        setAmountText('');
                      } else {
                        const cents = Number(digits);
                        setAmountText((cents / 100).toFixed(2).replace('.', ','));
                      }
                    }
                  }}
                  onFocus={() => setAmountFocused(true)}
                  onBlur={() => setAmountFocused(false)}
                  className={`min-w-0 flex-1 bg-transparent px-0 py-0 text-left text-[30px] leading-none font-semibold tracking-tight tabular-nums placeholder:text-[var(--text-muted)] focus:outline-none ${
                    amountDisplayMode === 'led' ? 'text-transparent' : ''
                  }`}
                  style={{
                    color: amountDisplayMode === 'led' ? 'transparent' : 'var(--text-primary)',
                    caretColor: entryTheme.color,
                  }}
                />
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  data-open-calculator
                  onClick={() => setCalcOpen(true)}
                  title="Calcolatrice"
                  aria-label="Apri calcolatrice"
                  className="m3-pressable flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-10 sm:w-10"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Calculator size={17} strokeWidth={1.7} />
                </button>
                <button
                  type="button"
                  data-open-percent
                  onClick={() => setPercentOpen(true)}
                  title="Calcolo percentuale"
                  aria-label="Apri calcolo percentuale"
                  className="m3-pressable flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-[var(--bg-elevated)] sm:h-10 sm:w-10"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    border: '1px solid var(--border-hairline)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Percent size={17} strokeWidth={1.7} />
                </button>
              </div>
            </div>

            {/* ADR-089/090: Rimborso | Guadagno — Rimborso a sinistra e preselezionato di default */}
            {tab === 'income' && (
              <div
                role="group"
                aria-label="Tipo di entrata"
                className="quickadd-seg-group quickadd-seg-positive grid grid-cols-2 gap-1 rounded-2xl border p-1"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <button
                  type="button"
                  data-segment="reimb"
                  aria-pressed={isReimbursement}
                  onClick={() => handleSetReimbursement(true)}
                  className="quickadd-seg m3-pressable flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[11px] px-2.5 text-sm sm:min-h-9"
                >
                  <RotateCcw size={15} strokeWidth={1.75} />
                  <span>Rimborso</span>
                </button>
                <button
                  type="button"
                  data-segment="income"
                  aria-pressed={!isReimbursement}
                  onClick={() => handleSetReimbursement(false)}
                  className="quickadd-seg m3-pressable flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[11px] px-2.5 text-sm sm:min-h-9"
                >
                  <ArrowDownLeft size={15} strokeWidth={1.75} />
                  <span>Guadagno</span>
                </button>
              </div>
            )}

            {/* ADR-089: Credito | Debito segmentato (stessa grammatica di Guadagno | Rimborso) */}
            {tab === 'debt_credit' && (
              <div
                role="group"
                aria-label="Tipo"
                className="quickadd-seg-group quickadd-seg-credit grid grid-cols-2 gap-1 rounded-2xl border p-1"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {(
                  [
                    { id: 'credit', label: 'Credito' },
                    { id: 'debit', label: 'Debito' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={direction === opt.id}
                    onClick={() => setDirection(opt.id)}
                    className="quickadd-seg m3-pressable flex min-h-11 cursor-pointer items-center justify-center rounded-[11px] px-2.5 text-sm sm:min-h-9"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {(tab === 'expense' || tab === 'income') && (
              <div
                className="rounded-2xl border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {/* BENEFICIARIO / DA (OPZIONALE) — suggestions ONLY after typing 1st character */}
                <label
                  data-field-row
                  className="quickadd-row relative flex min-h-[58px] cursor-text items-center gap-3 rounded-t-2xl px-3.5 py-2.5 sm:min-h-[52px] sm:px-3 sm:py-2"
                >
                  <span
                    className={QUICKADD_FIELD_ICON_CLASS}
                    style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  >
                    <User size={15} strokeWidth={1.5} />
                  </span>
                  <span className="relative flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={QUICKADD_FIELD_LABEL_CLASS} style={{ color: 'var(--text-muted)' }}>
                      {tab === 'income' ? 'Da' : 'Beneficiario'}
                      <span className={QUICKADD_OPTIONAL_CLASS}>opzionale</span>
                    </span>
                    <input
                      type="text"
                      autoComplete="off"
                      aria-label={tab === 'income' ? 'Da' : 'Beneficiario'}
                      value={payeeText}
                      onBlur={() => window.setTimeout(() => setShowPayeeMenu(false), 140)}
                      onFocus={() => {
                        if (payeeText.trim().length >= 1) setShowPayeeMenu(true);
                      }}
                      onClick={() => {
                        if (payeeText.trim().length >= 1) setShowPayeeMenu(true);
                      }}
                      onChange={(e) => {
                        setPayeeText(e.target.value);
                        setShowPayeeMenu(e.target.value.trim().length >= 1);
                      }}
                      className="w-full bg-transparent p-0 text-[15px] leading-snug font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
                      style={{ color: 'var(--text-primary)' }}
                    />
                    {showBeneficiaryDropdown && (
                      <div
                        className="fade-in absolute top-full right-0 left-0 z-40 mt-2 overflow-hidden py-1"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          border: '1px solid var(--border-strong)',
                          borderRadius: 'var(--radius-sm)',
                        }}
                      >
                        {suggestionRows.length > 0 && (
                          <>
                            <div className="px-3 pt-1 pb-1">
                              <span
                                className="block truncate text-[10px] font-semibold"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                Categorie per {suggestionLabel}
                              </span>
                            </div>
                            {suggestionRows.map((s, idx) => {
                              const tier = getSuggestionConfidenceTier(s.share);
                              const isFirst = idx === 0;
                              const isSelected = categoryId === s.categoryId;
                              const highlight = isFirst || isSelected;
                              return (
                                <button
                                  key={`sug-${s.categoryId}`}
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    applyCategorySuggestion(s);
                                  }}
                                  className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-[var(--bg-surface)] sm:min-h-0 sm:py-1.5 sm:text-xs"
                                  style={{
                                    backgroundColor: highlight ? 'var(--accent-soft)' : 'transparent',
                                    color: highlight ? 'var(--accent-primary)' : 'var(--text-primary)',
                                    fontWeight: highlight ? 600 : 400,
                                  }}
                                  title={`Probabilità ${SUGGESTION_TIER_LABEL[tier]} · ${Math.round(s.share * 100)}%`}
                                  aria-label={`${s.parentName ? `${s.parentName} ${s.name}` : s.name}, probabilità ${SUGGESTION_TIER_LABEL[tier]} (${Math.round(s.share * 100)}%)`}
                                >
                                  <span className="flex min-w-0 items-center gap-2">
                                    <span
                                      style={{
                                        color: highlight ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                      }}
                                    >
                                      <CategoryIcon name={s.icon} size={13} />
                                    </span>
                                    <span className="flex min-w-0 items-center gap-1.5 truncate">
                                      {s.parentName ? (
                                        <>
                                          <span className="truncate" style={{ opacity: 0.85 }}>
                                            {s.parentName}
                                          </span>
                                          <span aria-hidden="true" style={{ opacity: 0.6 }}>
                                            ›
                                          </span>
                                          <span className="truncate">{s.name}</span>
                                        </>
                                      ) : (
                                        <span className="truncate">{s.name}</span>
                                      )}
                                    </span>
                                  </span>
                                  <Sparkles
                                    size={12}
                                    strokeWidth={1.75}
                                    className="shrink-0"
                                    data-confidence-tier={tier}
                                    style={{ color: SUGGESTION_TIER_COLOR[tier] }}
                                    aria-hidden="true"
                                  />
                                </button>
                              );
                            })}
                          </>
                        )}
                        {payeeMatches.length > 0 && (
                          <>
                            {suggestionRows.length > 0 && (
                              <div
                                role="separator"
                                className="my-1 h-px"
                                style={{ backgroundColor: 'var(--border-hairline)' }}
                              />
                            )}
                            {payeeMatches.map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  selectPayee(p);
                                }}
                                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-[var(--bg-surface)] sm:min-h-0 sm:py-1.5 sm:text-xs"
                              >
                                <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                                  {p.name}
                                </span>
                              </button>
                            ))}
                          </>
                        )}
                      </div>
                    )}
                  </span>
                </label>

                <div className="border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  <CategorySelect
                    variant="row"
                    value={categoryId}
                    categories={categories}
                    kind={effectiveCatKind}
                    onChange={handleCategoryChange}
                  />
                </div>

                <div className="border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  <AccountSelect
                    variant="row"
                    value={accountId}
                    accounts={selectableAccounts}
                    onChange={setAccountId}
                    balances={balances}
                    privacyMode={privacyMode}
                    collapsiblePockets
                  />
                </div>

                <div className="border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  {dateField}
                </div>

                {noteField}
              </div>
            )}

            {tab === 'transfer' && (
              <div
                className="rounded-2xl border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="p-2.5 sm:p-3">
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
                    editingTransaction={editingTransaction}
                    collapsiblePockets
                  />
                </div>
                <div className="border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  {dateField}
                </div>
                {noteField}
              </div>
            )}

            {tab === 'debt_credit' && (
              <div
                className="rounded-2xl border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <label
                  data-field-row
                  className="quickadd-row flex min-h-[58px] cursor-text items-center gap-3 rounded-t-2xl px-3.5 py-2.5 sm:min-h-[52px] sm:px-3 sm:py-2"
                >
                  <span
                    className={QUICKADD_FIELD_ICON_CLASS}
                    style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
                    aria-hidden="true"
                  >
                    <User size={15} strokeWidth={1.5} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className={QUICKADD_FIELD_LABEL_CLASS} style={{ color: 'var(--text-muted)' }}>
                      Persona
                    </span>
                    <input
                      type="text"
                      autoComplete="off"
                      placeholder="Es. Marco R."
                      aria-label="Persona"
                      value={personName}
                      onChange={(e) => setPersonName(e.target.value)}
                      className="w-full bg-transparent p-0 text-[15px] leading-snug font-medium placeholder:text-[var(--text-muted)] focus:outline-none"
                      style={{ color: 'var(--text-primary)' }}
                    />
                  </span>
                </label>
                <div className="border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                  {dateField}
                </div>
                {noteField}
              </div>
            )}
          </div>
        </form>
      </div>
    </div>

    <CalculatorModal
      open={calcOpen}
      initialValue={currentAmountNumber}
      onClose={() => setCalcOpen(false)}
      onApply={applyNumericResult}
    />

    <PercentModal
      open={percentOpen}
      initialAmount={currentAmountNumber}
      onClose={() => setPercentOpen(false)}
      onApply={applyNumericResult}
    />

    {isEditing && editingTransaction && !editingTransaction.isInvestmentMove && onDeleteTransaction && (
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Spostare il movimento nel Cestino?"
        description={
          <>
            Il movimento verrà spostato nel Cestino e potrà essere ripristinato entro {TRASH_RETENTION_DAYS} giorni.
          </>
        }
        confirmLabel="Sposta nel Cestino"
        tone="danger"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDeleteTransaction(editingTransaction.id);
          onClose();
        }}
      >
        <div
          className="space-y-1.5 rounded-xl p-3 text-xs"
          style={{ backgroundColor: 'var(--bg-canvas)', border: '1px solid var(--border-hairline)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <span style={{ color: 'var(--text-muted)' }}>
              {editingTransaction.kind === 'income'
                ? 'Entrata'
                : editingTransaction.kind === 'transfer'
                ? 'Trasferimento'
                : 'Spesa'}
              {editingTransaction.payee ? ` · ${editingTransaction.payee}` : ''}
            </span>
            <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {editingTransaction.kind === 'expense' ? '-' : editingTransaction.kind === 'income' ? '+' : ''}
              {formatEur(editingTransaction.amountCents)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span style={{ color: 'var(--text-muted)' }}>
              {editingTransaction.category || 'Movimento'}
            </span>
            <span style={{ color: 'var(--text-primary)' }}>{formatDateFull(editingTransaction.date)}</span>
          </div>
        </div>
      </ConfirmDialog>
    )}
    </>
  );
};
