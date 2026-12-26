import type { Database } from 'sql.js';
import type {
  Account,
  Category,
  DebtCredit,
  Payee,
  RecurringRule,
  Transaction,
} from '../types';
import { getSqlJs } from './database';
import { getLocalIsoDate } from '../utils/format';

export interface FastBudgetDryRunSummary {
  accountsActive: number;
  accountsHidden: number;
  accountsArchived: number;
  creditCards: number;
  categoriesTotal: number;
  subcategoriesTotal: number;
  transactionsTotal: number;
  transfersPaired: number;
  reimbursementsCount: number;
  excludedMovementsCount: number;
  payeesCount: number;
  scheduledCount: number;
  debtsCount: number;
  dateMin: string | null;
  dateMax: string | null;
}

export interface FastBudgetImportResult {
  summary: FastBudgetDryRunSummary;
  accounts: Account[];
  categories: Category[];
  payees: Payee[];
  transactions: Transaction[];
  recurringRules: RecurringRule[];
  debtsCredits: DebtCredit[];
}

function queryRows(db: Database, sql: string): Record<string, unknown>[] {
  const res = db.exec(sql);
  if (!res.length) return [];
  const { columns, values } = res[0];
  return values.map((row) => {
    const obj: Record<string, unknown> = {};
    columns.forEach((col, i) => {
      obj[col] = row[i];
    });
    return obj;
  });
}

function msToIsoDate(ms: unknown): string {
  const num = Number(ms);
  if (!Number.isFinite(num) || num <= 0) return getLocalIsoDate();
  const dt = new Date(num);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toCents(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function guessIcon(name: string, kind: 'income' | 'expense'): string {
  const n = name.toLowerCase();
  if (n.includes('super') || n.includes('spesa') || n.includes('market') || n.includes('aliment')) return 'shopping-cart';
  if (n.includes('ristor') || n.includes('pasti') || n.includes('cena') || n.includes('pranzo')) return 'utensils';
  if (n.includes('bar') || n.includes('caff') || n.includes('dolc')) return 'coffee';
  if (n.includes('lavor') || n.includes('uffici') || n.includes('pausa')) return 'briefcase';
  if (n.includes('abbig') || n.includes('vestit')) return 'shirt';
  if (n.includes('regal')) return 'gift';
  if (n.includes('amic') || n.includes('event') || n.includes('conviv')) return 'users';
  if (n.includes('tempo') || n.includes('svago') || n.includes('cinema')) return 'ticket';
  if (n.includes('casa') || n.includes('affitt') || n.includes('mutu')) return 'home';
  if (n.includes('luce') || n.includes('gas') || n.includes('bollett') || n.includes('utenz')) return 'zap';
  if (n.includes('internet') || n.includes('fibr') || n.includes('telef')) return 'wifi';
  if (n.includes('carbur') || n.includes('benzin') || n.includes('diesel')) return 'fuel';
  if (n.includes('auto') || n.includes('trasp') || n.includes('macch') || n.includes('treno')) return 'car';
  if (n.includes('abbon') || n.includes('music') || n.includes('spotif') || n.includes('stream')) return 'music';
  if (n.includes('salut') || n.includes('medic') || n.includes('farm')) return 'heart-pulse';
  if (n.includes('stipend') || n.includes('guadagn')) return 'wallet';
  if (n.includes('rimbors')) return 'receipt';
  if (n.includes('tech') || n.includes('inform') || n.includes('pc')) return 'laptop';
  return kind === 'income' ? 'wallet' : 'tag';
}

function guessAccountType(name: string): Account['type'] {
  const n = name.toLowerCase();
  if (n.includes('contant') || n.includes('portafogl') || n.includes('cash')) return 'cash';
  if (n.includes('deposit') || n.includes('risparm') || n.includes('salvadanaio')) return 'savings_deposit';
  return 'checking';
}

interface RawTransferLeg {
  rowId: string;
  date: string;
  creationMs: number;
  amountCents: number;
  accountId: string;
  isIncome: boolean;
  note: string;
  matched: boolean;
}

export async function parseFastBudgetBak(bytes: Uint8Array): Promise<FastBudgetImportResult> {
  const SQL = await getSqlJs();
  const db = new SQL.Database(bytes);

  try {
    // 1. Accounts
    const rawAccounts = queryRows(db, 'SELECT * FROM account ORDER BY position ASC, _id ASC');
    const rawCards = queryRows(db, 'SELECT * FROM credit_cards ORDER BY position ASC, _id ASC');

    const accountNameToId = new Map<string, string>();
    const accounts: Account[] = [];
    let accountsActive = 0;
    let accountsHidden = 0;
    let accountsArchived = 0;

    rawAccounts.forEach((r, idx) => {
      const name = String(r.name ?? `Conto ${idx + 1}`).trim();
      const useFlag = Number(r.use_account ?? 1);
      const isHidden = useFlag === 0;
      const isArchived = useFlag === 2;
      if (isHidden) accountsHidden += 1;
      else if (isArchived) accountsArchived += 1;
      else accountsActive += 1;

      const id = `fb-acc-${String(r._id ?? idx)}`;
      accountNameToId.set(name.toLowerCase(), id);

      accounts.push({
        id,
        name,
        type: guessAccountType(name),
        initialBalanceCents: toCents(r.initial_funds ?? 0),
        initialBalanceDate: msToIsoDate(r.creation_time_ms),
        notes: r.notes ? String(r.notes) : undefined,
        isHiddenFromTotals: isHidden,
        isArchived,
        isPinned: !isHidden && !isArchived && accountsActive <= 4,
        isDefault: !isHidden && !isArchived && accountsActive === 1,
      });
    });

    rawCards.forEach((r, idx) => {
      const name = String(r.name ?? `Carta ${idx + 1}`).trim();
      const id = `fb-card-${String(r._id ?? idx)}`;
      const linkedName = r.associated_account ? String(r.associated_account).trim().toLowerCase() : '';
      const linkedId = linkedName ? accountNameToId.get(linkedName) : undefined;
      const useFlag = Number(r.use_account ?? 1);
      const isHidden = useFlag === 0;
      const isArchived = useFlag === 2;

      accountNameToId.set(name.toLowerCase(), id);

      accounts.push({
        id,
        name,
        type: 'card',
        initialBalanceCents: 0,
        initialBalanceDate: msToIsoDate(r.creation_time_ms),
        notes: r.notes ? String(r.notes) : undefined,
        isHiddenFromTotals: isHidden,
        isArchived,
        isPinned: !isHidden && !isArchived,
        creditLimitCents: r.amount_limit != null ? Math.abs(toCents(r.amount_limit)) : undefined,
        statementCloseDay: r.starting_day != null ? Number(r.starting_day) : 31,
        debitDay: r.payment_day != null ? Number(r.payment_day) : 10,
        linkedCheckingAccountId: linkedId,
      });
    });

    // 2. Categories & Subcategories
    const rawCats = queryRows(db, 'SELECT * FROM categories_table ORDER BY parent_id ASC, position ASC, _id ASC');
    const fbCatIdToOurs = new Map<number, string>();
    const catNameToId = new Map<string, string>();
    const categories: Category[] = [];
    let subcategoriesTotal = 0;

    rawCats
      .filter((r) => Number(r.parent_id ?? 0) === 0)
      .forEach((r) => {
        const fbId = Number(r._id);
        const name = String(r.name ?? 'Categoria').trim();
        const kind: Category['kind'] = Number(r.ei ?? 0) === 1 ? 'income' : 'expense';
        const id = `fb-cat-${fbId}`;
        fbCatIdToOurs.set(fbId, id);
        catNameToId.set(`${kind}:${name.toLowerCase()}`, id);
        catNameToId.set(name.toLowerCase(), id);
        categories.push({ id, name, kind, parentId: null, icon: guessIcon(name, kind) });
      });

    rawCats
      .filter((r) => Number(r.parent_id ?? 0) > 0)
      .forEach((r) => {
        const fbId = Number(r._id);
        const fbParentId = Number(r.parent_id);
        const name = String(r.name ?? 'Sottocategoria').trim();
        const kind: Category['kind'] = Number(r.ei ?? 0) === 1 ? 'income' : 'expense';
        const id = `fb-cat-${fbId}`;
        const parentId = fbCatIdToOurs.get(fbParentId) ?? null;
        if (parentId) subcategoriesTotal += 1;
        fbCatIdToOurs.set(fbId, id);
        catNameToId.set(`${kind}:${name.toLowerCase()}`, id);
        catNameToId.set(name.toLowerCase(), id);
        categories.push({ id, name, kind, parentId, icon: guessIcon(name, kind) });
      });

    if (!catNameToId.has('rettifica saldo')) {
      categories.push({
        id: 'cat-reconcile',
        name: 'Rettifica saldo',
        kind: 'expense',
        parentId: null,
        icon: 'sparkles',
      });
      catNameToId.set('rettifica saldo', 'cat-reconcile');
    }

    // 3. Transactions (with EXACT pairing of Fast Budget transfer OUT + IN legs!)
    const rawTxs = queryRows(db, 'SELECT * FROM income_or_expense ORDER BY date DESC, _id DESC');
    const transactions: Transaction[] = [];
    const transferOuts: RawTransferLeg[] = [];
    const transferInsByKey = new Map<string, RawTransferLeg[]>();

    const payeeStats = new Map<string, { name: string; count: number; lastCatId?: string }>();
    let reimbursementsCount = 0;
    let excludedMovementsCount = 0;
    let dateMin: string | null = null;
    let dateMax: string | null = null;

    rawTxs.forEach((r, idx) => {
      const date = msToIsoDate(r.date);
      if (!dateMin || date < dateMin) dateMin = date;
      if (!dateMax || date > dateMax) dateMax = date;

      const rawValue = Math.abs(toCents(r.value ?? 0));
      if (rawValue === 0) return;

      const isIncome = Number(r.i_e ?? 0) === 1;
      const isRefund = Number(r.is_refund ?? 0) === 1;
      const isUsed = Number(r.used ?? 1) === 1;
      if (!isUsed) excludedMovementsCount += 1;

      const catName = String(r.category ?? '').trim();
      const catLower = catName.toLowerCase();
      const isTransferCat = catLower.includes('trasfer') || catLower.includes('transfer') || catLower.includes('giroconto');

      const accName = String(r.account ?? '').trim();
      const accId = accountNameToId.get(accName.toLowerCase()) ?? accounts[0]?.id ?? 'acc-default';

      if (isTransferCat) {
        const leg: RawTransferLeg = {
          rowId: String(r._id ?? idx),
          date,
          creationMs: Number(r.creation_time_ms ?? r.date ?? 0),
          amountCents: rawValue,
          accountId: accId,
          isIncome,
          note: r.notes ? String(r.notes).trim() : '',
          matched: false,
        };
        if (isIncome) {
          const key = `${date}:${rawValue}`;
          if (!transferInsByKey.has(key)) transferInsByKey.set(key, []);
          transferInsByKey.get(key)!.push(leg);
        } else {
          transferOuts.push(leg);
        }
        return;
      }

      const kind: Transaction['kind'] = isIncome ? 'income' : 'expense';
      if (isRefund && kind === 'income') reimbursementsCount += 1;

      let categoryId: string | undefined;
      if (catName) {
        const lookupKind: Category['kind'] = isRefund ? 'expense' : isIncome ? 'income' : 'expense';
        categoryId = catNameToId.get(`${lookupKind}:${catLower}`) ?? catNameToId.get(catLower);
        if (!categoryId) {
          categoryId = `fb-cat-auto-${catLower.replace(/[^a-z0-9]/g, '_')}`;
          if (!catNameToId.has(catLower)) {
            catNameToId.set(catLower, categoryId);
            categories.push({
              id: categoryId,
              name: catName,
              kind: lookupKind,
              parentId: null,
              icon: guessIcon(catName, lookupKind),
            });
          }
        }
      }

      const payeeRaw = r.from_or_to ? String(r.from_or_to).trim() : '';
      if (payeeRaw) {
        const pKey = payeeRaw.toLowerCase();
        const existing = payeeStats.get(pKey);
        if (existing) {
          existing.count += 1;
          if (!existing.lastCatId && categoryId) existing.lastCatId = categoryId;
        } else {
          payeeStats.set(pKey, { name: payeeRaw, count: 1, lastCatId: categoryId });
        }
      }

      transactions.push({
        id: `fb-tx-${String(r._id ?? idx)}`,
        date,
        amountCents: rawValue,
        kind,
        accountId: accId,
        categoryId,
        category: catName || 'Altro',
        payee: payeeRaw || undefined,
        isReimbursement: isRefund && kind === 'income' ? true : undefined,
        note: r.notes ? String(r.notes).trim() : '',
      });
    });

    // Pair OUT + IN transfer legs by exact date + amount (closest creationMs first!)
    let transfersPaired = 0;
    for (const outLeg of transferOuts) {
      const key = `${outLeg.date}:${outLeg.amountCents}`;
      const candidates = (transferInsByKey.get(key) ?? []).filter((c) => !c.matched);
      let best: RawTransferLeg | null = null;
      let bestDiff = Infinity;
      for (const c of candidates) {
        const diff = Math.abs(c.creationMs - outLeg.creationMs);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = c;
        }
      }

      if (best) {
        best.matched = true;
        outLeg.matched = true;
        transfersPaired += 1;
        transactions.push({
          id: `fb-tr-${outLeg.rowId}`,
          date: outLeg.date,
          amountCents: outLeg.amountCents,
          kind: 'transfer',
          accountId: outLeg.accountId,
          toAccountId: best.accountId,
          category: 'Trasferimento',
          note: outLeg.note || best.note || '',
        });
      } else {
        // Fallback: preserve balance accuracy even if an orphan leg exists
        transactions.push({
          id: `fb-tr-out-${outLeg.rowId}`,
          date: outLeg.date,
          amountCents: outLeg.amountCents,
          kind: 'expense',
          accountId: outLeg.accountId,
          category: 'Trasferimento',
          note: outLeg.note || 'Trasferimento in uscita',
        });
      }
    }

    // Preserve any unmatched IN legs for exact 25/25 balance match
    for (const list of transferInsByKey.values()) {
      for (const inLeg of list) {
        if (!inLeg.matched) {
          transactions.push({
            id: `fb-tr-in-${inLeg.rowId}`,
            date: inLeg.date,
            amountCents: inLeg.amountCents,
            kind: 'income',
            accountId: inLeg.accountId,
            category: 'Trasferimento',
            note: inLeg.note || 'Trasferimento in entrata',
          });
        }
      }
    }

    transactions.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id.localeCompare(a.id)));

    const payees: Payee[] = Array.from(payeeStats.values())
      .sort((a, b) => b.count - a.count)
      .map((p, i) => ({
        id: `fb-pay-${i}`,
        name: p.name,
        defaultCategoryId: p.lastCatId,
        usageCount: p.count,
      }));

    // 4. Scheduled / Recurring Transactions
    const rawSched = queryRows(db, 'SELECT * FROM scheduled_transaction ORDER BY next_date ASC');
    const recurringRules: RecurringRule[] = rawSched.map((r, idx) => {
      const isIncome = Number(r.i_e ?? 0) === 1;
      const catName = String(r.category ?? '').trim();
      const catLower = catName.toLowerCase();
      const isTransferCat = catLower.includes('trasfer') || catLower.includes('transfer') || catLower.includes('giroconto');
      const kind: RecurringRule['kind'] = isTransferCat ? 'transfer' : isIncome ? 'income' : 'expense';
      const accName = String(r.account ?? '').trim();
      const accId = accountNameToId.get(accName.toLowerCase()) ?? accounts[0]?.id ?? 'acc-default';
      const nextRunDate = msToIsoDate(r.next_date);
      const dayOfMonth = Number(r.recurring_day || nextRunDate.slice(8)) || 1;
      // ADR-035: mappatura 1:1 dei campi Fast Budget `scheduled_transaction`.
      // period: 0 = settimana, 1 = bimestre, 2 = mese, 3 = anno (come già interpretato dall'importer).
      const periodCode = Number(r.period ?? 2);
      const baseSchedule =
        periodCode === 0
          ? { interval: 1, period: 'week' as const }
          : periodCode === 1
          ? { interval: 2, period: 'month' as const }
          : periodCode === 3
          ? { interval: 1, period: 'year' as const }
          : { interval: 1, period: 'month' as const };
      const repeatEvery = Math.max(1, Math.round(Number(r.repeat_every ?? 1) || 1));
      const totalOccurrences = Math.max(0, Math.round(Number(r.number_of_repeat ?? 0) || 0));
      // creation_policy: 0 = creazione automatica, 1 = conferma manuale (pending_conf_trs).
      const autoConfirm = Number(r.creation_policy ?? 0) === 0;
      const isSubscription = Number(r.is_subs ?? 0) === 1 && kind === 'expense';

      return {
        id: `fb-rec-${String(r._id ?? idx)}`,
        title: String(r.from_or_to || r.notes || catName || 'Pianificata').trim(),
        kind,
        amountCents: Math.abs(toCents(r.value ?? 0)),
        accountId: accId,
        categoryId: kind !== 'transfer' ? catNameToId.get(catLower) : undefined,
        category: kind === 'transfer' ? 'Trasferimento' : catName || 'Altro',
        payee: r.from_or_to ? String(r.from_or_to).trim() : undefined,
        interval: baseSchedule.interval * repeatEvery,
        period: baseSchedule.period,
        totalOccurrences,
        occurrencesDone: 0,
        autoConfirm,
        isSubscription,
        dayOfMonth,
        nextRunDate,
        isActive: true,
      };
    });

    // 5. Debts & Credits
    const rawDebts = queryRows(db, 'SELECT * FROM debts ORDER BY date DESC');
    const debtsCredits: DebtCredit[] = rawDebts.map((r, idx) => ({
      id: `fb-dc-${String(r._id ?? idx)}`,
      personName: String(r.from_to || 'Sconosciuto').trim(),
      direction: Number(r.type ?? 1) === 1 ? 'credit' : 'debit',
      principalCents: Math.abs(toCents(r.value ?? 0)),
      settledCents: Math.abs(toCents(r.repaid_amount ?? 0)),
      date: msToIsoDate(r.date),
      dueDate: r.payback_date && Number(r.payback_date) > 0 ? msToIsoDate(r.payback_date) : undefined,
      note: r.notes ? String(r.notes).trim() : '',
    }));

    return {
      summary: {
        accountsActive,
        accountsHidden,
        accountsArchived,
        creditCards: rawCards.length,
        categoriesTotal: categories.length,
        subcategoriesTotal,
        transactionsTotal: transactions.length,
        transfersPaired,
        reimbursementsCount,
        excludedMovementsCount,
        payeesCount: payees.length,
        scheduledCount: recurringRules.length,
        debtsCount: debtsCredits.length,
        dateMin,
        dateMax,
      },
      accounts,
      categories,
      payees,
      transactions,
      recurringRules,
      debtsCredits,
    };
  } finally {
    db.close();
  }
}
