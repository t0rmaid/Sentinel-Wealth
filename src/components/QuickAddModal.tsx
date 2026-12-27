import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Calculator,
  Calendar,
  Check,
  FileText,
  Landmark,
  RotateCcw,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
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
import { BankLogo } from './BankLogo';
import { resolveBankLogoId } from '../utils/bankLogos';
import {
  AccountSelect,
  CategorySelect,
  CustomDatePicker,
  resolveCategoryIcon,
} from './CustomPickers';
import { TransferAccountCards } from './AccountBalanceUI';

export type EntryTab = TransactionKind | 'debt_credit';

interface QuickAddModalProps {
  open: boolean;
  initialTab?: EntryTab;
  editingTransaction?: Transaction | null;
  defaultExpenseAccountId?: string;
  defaultIncomeAccountId?: string;
  /** ADR-032: OFF disattiva suggerimenti categoria e auto-preselezione dal beneficiario. */
  enablePayeeSuggestions?: boolean;
  /** ADR-032: mostra i loghi istituto riconosciuti accanto ai conti. */
  showBankLogos?: boolean;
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

const ICON_COL_CLASS = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg';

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

/** Safe lightweight arithmetic evaluator for quick amount calculations (+ - * / %) */
function evaluateSimpleExpr(expr: string): number | null {
  const normalized = expr
    .trim()
    .replace(/,/g, '.')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');
  if (!normalized || !/^[0-9+\-*/().\s]+$/.test(normalized)) return null;
  try {
    // eslint-disable-next-line no-new-func
    const val = Function(`"use strict"; return (${normalized});`)();
    if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
    return val;
  } catch {
    return null;
  }
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({
  open,
  initialTab = 'expense',
  editingTransaction = null,
  defaultExpenseAccountId,
  defaultIncomeAccountId,
  enablePayeeSuggestions = true,
  showBankLogos = true,
  accountBalances,
  privacyMode = false,
  todayIso = getLocalIsoDate(),
  onClose,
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
  const [calcExpr, setCalcExpr] = useState('');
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
  // ADR-052: con la tastiera aperta la sheet si compatta (footer nascosto, Salva nell'header)
  // così non viene spinta fino in cima e resta spazio utile per i campi.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const viewportBaselineRef = useRef(0);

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
    setCalcExpr('');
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
      setIsReimbursement(false);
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

  // ADR-052: rileva la tastiera dal restringimento della viewport (adjustResize) solo su mobile.
  // Il baseline viene aggiornato al rialzo (chiusura tastiera / rotazione) e non scende con l'IME.
  useEffect(() => {
    if (!open) {
      setKeyboardOpen(false);
      viewportBaselineRef.current = 0;
      return;
    }
    const mobileQuery = window.matchMedia('(max-width: 639px)');
    if (!mobileQuery.matches) {
      setKeyboardOpen(false);
      return;
    }
    viewportBaselineRef.current = window.innerHeight;
    const evaluate = () => {
      const height = window.innerHeight;
      if (height > viewportBaselineRef.current) viewportBaselineRef.current = height;
      setKeyboardOpen(viewportBaselineRef.current - height > 120);
    };
    evaluate();
    window.addEventListener('resize', evaluate);
    window.visualViewport?.addEventListener('resize', evaluate);
    const onChange = () => {
      if (!mobileQuery.matches) {
        viewportBaselineRef.current = window.innerHeight;
        setKeyboardOpen(false);
      }
    };
    mobileQuery.addEventListener('change', onChange);
    return () => {
      window.removeEventListener('resize', evaluate);
      window.visualViewport?.removeEventListener('resize', evaluate);
      mobileQuery.removeEventListener('change', onChange);
    };
  }, [open]);

  const effectiveCatKind: 'income' | 'expense' =
    tab === 'income' && !isReimbursement ? 'income' : 'expense';

  const selectedCategoryIcon = useMemo(
    () => resolveCategoryIcon(categoryId, categories),
    [categoryId, categories]
  );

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

  const handleToggleReimbursement = () => {
    const next = !isReimbursement;
    setIsReimbursement(next);
    setCategoryId('');
    setCategoryTouched(false);
    setAutoCategoryId(null);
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
  const selectedAccount = accounts.find((a) => a.id === accountId);
  const selectedAccountLogoId =
    showBankLogos && selectedAccount ? resolveBankLogoId(selectedAccount.institution) : null;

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
    // Se il beneficiario ha storico, la tendina si aggiorna subito con i suggerimenti categoria.
    setShowPayeeMenu(true);
  };

  const applyCalcResult = () => {
    const result = evaluateSimpleExpr(calcExpr);
    if (result !== null) {
      setAmountText(result.toFixed(2).replace('.', ','));
      setCalcOpen(false);
      setCalcExpr('');
    }
  };

  const dialogRef = useModalA11y<HTMLDivElement>(open, onClose, { closeOnEscape: !confirmDeleteOpen });

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseItalianAmountToCents(amountText);
    if (!cents) {
      setError('Inserisci un importo valido maggiore di zero.');
      return;
    }

    if (tab === 'debt_credit') {
      if (!personName.trim()) {
        setError('Inserisci il nome della persona.');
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
        setError('Scegli due conti diversi per il trasferimento.');
        return;
      }
      const chosenCat = categories.find((c) => c.id === categoryId);
      if (tab !== 'transfer' && (!chosenCat || chosenCat.kind !== effectiveCatKind)) {
        setError('Scegli una categoria.');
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

  const fieldStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-input)',
    border: '1px solid var(--border-hairline)',
    borderRadius: 'var(--radius-sm)',
    color: 'var(--text-primary)',
  };

  const calcPreview = calcExpr.trim() ? evaluateSimpleExpr(calcExpr) : null;

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end p-0 sm:items-center sm:justify-center sm:p-4"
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
        className="m3-sheet-enter flex max-h-[calc(100dvh-24px)] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[24px] px-4 pt-2 pb-3 outline-none sm:max-h-[92dvh] sm:rounded-[20px] sm:p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Material 3 Expressive drag handle on mobile */}
        <div className="mx-auto mb-1.5 h-1 w-10 shrink-0 rounded-full sm:mb-2 sm:hidden" style={{ backgroundColor: 'var(--border-strong)' }} />

        {/* Compact single-row semantic header (never scrolls off-screen) */}
        <div
          data-entry-kind={tab}
          className="hairline-b mb-2 flex shrink-0 items-center justify-between gap-2 pb-2 sm:mb-3 sm:pb-2.5"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: entryTheme.soft, color: entryTheme.color }}
              aria-hidden="true"
            >
              <EntryIcon size={16} strokeWidth={1.85} />
            </span>
            <h2
              className="truncate text-base leading-tight font-semibold tracking-tight sm:text-[17px]"
              style={{ color: 'var(--text-primary)' }}
            >
              {title}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {/* ADR-052: con la tastiera aperta il footer sparisce e Salva resta nell'header. */}
            {keyboardOpen && (
              <button
                type="submit"
                form="quick-add-form"
                aria-label="Salva"
                title="Salva"
                className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full"
                style={{ backgroundColor: 'var(--accent-fill)', color: 'var(--on-accent)' }}
              >
                <Check size={18} strokeWidth={2.2} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Chiudi"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>
        </div>

        <form id="quick-add-form" onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-0.5 pb-3 sm:space-y-3 sm:pb-0">
          {/* 1. IMPORTO — riga unica compatta con stile POS/banca (6B: cifre da destra / centesimi) */}
          <div className="space-y-2 pb-0.5">
            <div
              data-amount-hero
              className="rounded-xl px-3 py-1.5 transition-colors"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                border: `1px solid ${amountFocused ? entryTheme.color : 'var(--border-hairline)'}`,
              }}
            >
              <div className="flex min-h-11 items-center gap-2">
                <div className="flex shrink-0 items-center gap-1 select-none" aria-hidden="true">
                  {entryTheme.sign && (
                    <span
                      className="text-[22px] leading-none font-semibold"
                      style={{ color: entryTheme.color }}
                    >
                      {entryTheme.sign}
                    </span>
                  )}
                  <span className="text-[19px] leading-none font-semibold" style={{ color: 'var(--text-muted)' }}>
                    €
                  </span>
                </div>
                {/* ADR-051: focus automatico su Importo per le nuove voci (Spesa, Guadagno/Rimborso,
                    Trasferisci fondi); non in modifica e non per Credito/Debito.
                    6B (stile POS/banca): ogni cifra entra nei centesimi e scala a sinistra. */}
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0,00"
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
                  className="min-w-0 flex-1 bg-transparent px-1 py-0.5 text-left text-[25px] leading-tight font-semibold tracking-tight tabular-nums placeholder:text-[var(--text-muted)] focus:outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setCalcOpen((o) => {
                      const next = !o;
                      if (next && amountText.trim()) setCalcExpr(amountText.trim());
                      return next;
                    });
                  }}
                  title="Calcolatrice rapida (+ - × ÷ %)"
                  aria-label="Apri calcolatrice rapida"
                  aria-expanded={calcOpen}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] sm:h-9 sm:w-9"
                  style={{
                    backgroundColor: calcOpen ? 'var(--accent-soft)' : 'transparent',
                    border: `1px solid ${calcOpen ? 'var(--accent-primary)' : 'var(--border-hairline)'}`,
                    color: calcOpen ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <Calculator size={17} strokeWidth={1.6} />
                </button>
              </div>

              {/* Inline Quick Calculator strip */}
              {calcOpen && (
                <div
                  className="fade-in mt-2 flex items-center gap-2 p-1.5"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    border: '1px solid var(--border-hairline)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <input
                    type="text"
                    autoFocus
                    placeholder="es. 45,50/2  o  120-20%"
                    value={calcExpr}
                    onChange={(e) => setCalcExpr(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        applyCalcResult();
                      }
                    }}
                    className="min-w-0 flex-1 bg-transparent px-2 py-1 text-xs tabular-nums focus:outline-none"
                    style={{ color: 'var(--text-primary)' }}
                  />
                  {calcPreview !== null && (
                    <span className="shrink-0 text-xs font-medium tabular-nums" style={{ color: 'var(--semantic-positive)' }}>
                      = € {calcPreview.toFixed(2).replace('.', ',')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={applyCalcResult}
                    disabled={calcPreview === null}
                    className="inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded px-3 py-2 text-[11px] font-medium disabled:opacity-35 sm:min-h-8 sm:px-2.5 sm:py-1"
                    style={{ backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)' }}
                  >
                    Applica
                  </button>
                </div>
              )}
            </div>

            {/* ADR-042: Rimborso come riga dedicata (non ruba spazio all'importo) */}
            {tab === 'income' && (
              <button
                type="button"
                role="switch"
                aria-checked={isReimbursement}
                aria-label="Rimborso?"
                onClick={handleToggleReimbursement}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left"
                style={{
                  backgroundColor: isReimbursement ? 'var(--semantic-positive-soft)' : 'var(--bg-canvas)',
                  border: `1px solid ${isReimbursement ? 'var(--semantic-positive)' : 'var(--border-hairline)'}`,
                }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <RotateCcw
                    size={14}
                    strokeWidth={1.5}
                    className="shrink-0"
                    style={{ color: isReimbursement ? 'var(--semantic-positive)' : 'var(--text-muted)' }}
                  />
                  <span
                    className="truncate text-xs font-medium"
                    style={{ color: isReimbursement ? 'var(--semantic-positive)' : 'var(--text-secondary)' }}
                  >
                    Rimborso?
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span
                    className="text-[11px] font-semibold"
                    style={{ color: isReimbursement ? 'var(--semantic-positive)' : 'var(--text-muted)' }}
                  >
                    {isReimbursement ? 'Sì' : 'No'}
                  </span>
                  <span
                    className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors"
                    style={{
                      backgroundColor: isReimbursement ? 'var(--semantic-positive)' : 'var(--bg-elevated)',
                      border: `1px solid ${isReimbursement ? 'var(--semantic-positive)' : 'var(--border-strong)'}`,
                    }}
                  >
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full transition-transform"
                      style={{
                        backgroundColor: isReimbursement ? '#F8FAFC' : 'var(--text-secondary)',
                        transform: isReimbursement ? 'translateX(17px)' : 'translateX(2px)',
                      }}
                    />
                  </span>
                </span>
              </button>
            )}
          </div>

          <div className="hairline-t space-y-2 pt-2 sm:space-y-2.5 sm:pt-3">
            {/* 2. BENEFICIARIO (OPZIONALE) — suggestions ONLY after typing 1st character */}
            {(tab === 'expense' || tab === 'income') && (
              <div className="relative flex items-center gap-2.5">
                <span className={ICON_COL_CLASS} style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
                  <User size={15} strokeWidth={1.5} />
                </span>
                <div className="relative min-w-0 flex-1">
                  <input
                    type="text"
                    placeholder={tab === 'income' ? 'Da (opzionale)' : 'Beneficiario (opzionale)'}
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
                    className="w-full px-3 py-2 text-sm"
                    style={fieldStyle}
                  />
                  {showBeneficiaryDropdown && (
                    <div
                      className="fade-in absolute right-0 left-0 z-40 mt-1 overflow-hidden py-1"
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
                </div>
              </div>
            )}

            {/* 3. CATEGORIA (custom icon-rich dropdown) */}
            {(tab === 'expense' || tab === 'income') && (
              <div className="flex items-center gap-2.5">
                <span
                  className={ICON_COL_CLASS}
                  style={{
                    backgroundColor: selectedCategoryIcon ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    color: selectedCategoryIcon ? 'var(--accent-primary)' : 'var(--text-muted)',
                  }}
                >
                  <CategoryIcon name={selectedCategoryIcon} size={15} />
                </span>
                <CategorySelect
                  value={categoryId}
                  categories={categories}
                  kind={effectiveCatKind}
                  onChange={handleCategoryChange}
                />
              </div>
            )}

            {/* 4. CONTO / TRASFERIMENTO — ADR-042: saldi, proiezione Dopo e inversione direzione */}
            {tab !== 'debt_credit' &&
              (tab === 'transfer' ? (
                <TransferAccountCards
                  accounts={selectableAccounts}
                  accountId={accountId}
                  toAccountId={toAccountId}
                  onChangeFrom={setAccountId}
                  onChangeTo={setToAccountId}
                  onSwap={handleSwapTransfer}
                  showLogo={showBankLogos}
                  balances={balances}
                  privacyMode={privacyMode}
                  amountCents={amountCents}
                  editingTransaction={editingTransaction}
                />
              ) : (
                <div>
                  <div className="flex items-center gap-2.5">
                    <span
                      className={ICON_COL_CLASS}
                      style={{
                        backgroundColor: selectedAccountLogoId ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                        color: selectedAccountLogoId ? 'var(--text-primary)' : 'var(--text-muted)',
                      }}
                    >
                      {selectedAccountLogoId ? (
                        <BankLogo id={selectedAccountLogoId} size={16} />
                      ) : (
                        <Landmark size={15} strokeWidth={1.5} />
                      )}
                    </span>
                    <AccountSelect
                      value={accountId}
                      accounts={selectableAccounts}
                      showLogo={showBankLogos}
                      onChange={setAccountId}
                      balances={balances}
                      privacyMode={privacyMode}
                    />
                  </div>
                </div>
              ))}

            {/* 5. DEBT / CREDIT PERSON */}
            {tab === 'debt_credit' && (
              <div className="flex items-center gap-2.5">
                <span className={ICON_COL_CLASS} style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
                  <User size={15} strokeWidth={1.5} />
                </span>
                <input
                  type="text"
                  placeholder="Persona (es. Marco R.)"
                  aria-label="Persona"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  className="min-w-0 flex-1 px-3 py-2 text-sm"
                  style={fieldStyle}
                />
                <div
                  role="group"
                  aria-label="Tipo"
                  className="grid w-[126px] shrink-0 grid-cols-2 gap-0.5 rounded-xl p-0.5"
                  style={fieldStyle}
                >
                  {(
                    [
                      { id: 'credit', label: 'Credito' },
                      { id: 'debit', label: 'Debito' },
                    ] as const
                  ).map((opt) => {
                    const active = direction === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDirection(opt.id)}
                        className="min-h-11 cursor-pointer rounded-lg px-1.5 text-xs font-medium transition-colors sm:min-h-9"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                          color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 6. DATA (custom styled mini-calendar, DD-MM-YYYY) */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDatePickerOpen((o) => !o)}
                aria-label="Apri calendario"
                className={`${ICON_COL_CLASS} cursor-pointer hover:bg-[var(--bg-elevated)]`}
                style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}
              >
                <Calendar size={15} strokeWidth={1.5} />
              </button>
              <CustomDatePicker
                value={date}
                onChange={setDate}
                open={datePickerOpen}
                onOpenChange={setDatePickerOpen}
              />
            </div>

            {/* 7. NOTE (OPZIONALE) — always 2 rows, exact placeholder */}
            <div className="flex items-start gap-2.5">
              <span className={ICON_COL_CLASS} style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
                <FileText size={15} strokeWidth={1.5} />
              </span>
              <textarea
                rows={2}
                placeholder="Note (opzionale)"
                aria-label="Note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="min-w-0 flex-1 resize-none px-3 py-2 text-sm leading-snug"
                style={fieldStyle}
              />
            </div>
          </div>
          </div>

          {error && (
            <div className="shrink-0 pt-2 text-xs font-medium" style={{ color: 'var(--semantic-negative)' }}>
              {error}
            </div>
          )}

          {/* Footer actions (pinned at bottom quando la tastiera è chiusa; con IME aperto Salva è nell'header) */}
          {!keyboardOpen && (
          <div className="hairline-t mt-3 flex shrink-0 items-center justify-between gap-2 pt-3">
            {isEditing && editingTransaction && onDeleteTransaction ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9 sm:px-2.5"
                style={{ color: 'var(--semantic-negative)' }}
              >
                <Trash2 size={13} strokeWidth={1.5} />
                Elimina
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-3.5 py-2 text-xs font-medium hover:bg-[var(--bg-elevated)] sm:min-h-9"
                style={{ color: 'var(--text-secondary)' }}
              >
                Annulla
              </button>
              <button
                type="submit"
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-4 py-2 text-xs font-medium sm:min-h-9"
                style={{
                  backgroundColor: 'var(--accent-fill)',
              color: 'var(--on-accent)',
                }}
              >
                Salva
              </button>
            </div>
          </div>
          )}
        </form>
      </div>
    </div>

    {isEditing && editingTransaction && onDeleteTransaction && (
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
