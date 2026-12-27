import type { Account, Category, Transaction } from '../types';
import { getLocalIsoDate } from './format';
import { buildPayeeCategoryIndex, suggestCategoriesForPayee } from './payeeCategorySuggestions';

export interface PendingExpense {
  id: string;
  amountCents: number;
  payee: string;
  note: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WIDGET_TX_PREFIX = 'widget_';

export function makeWidgetTransactionId(pendingId: string): string {
  return `${WIDGET_TX_PREFIX}${pendingId}`;
}

export function parsePendingExpenses(raw: unknown): PendingExpense[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(list)) return [];

  const today = getLocalIsoDate();
  const out: PendingExpense[] = [];
  const seenIds = new Set<string>();

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const amountRaw = typeof obj.amountCents === 'number' ? Math.round(obj.amountCents) : 0;
    if (!id || seenIds.has(id) || !Number.isFinite(amountRaw) || amountRaw <= 0) continue;

    seenIds.add(id);
    const dateRaw = typeof obj.date === 'string' ? obj.date.trim() : '';
    const date = ISO_DATE_RE.test(dateRaw) ? dateRaw : today;
    const payee = typeof obj.payee === 'string' ? obj.payee.trim() : '';
    const note = typeof obj.note === 'string' ? obj.note.trim() : '';
    const createdAt = typeof obj.createdAt === 'string' ? obj.createdAt.trim() : new Date().toISOString();

    out.push({ id, amountCents: amountRaw, payee, note, date, createdAt });
  }

  return out;
}

export interface ImportPendingResult {
  imported: Transaction[];
  importedIds: string[];
  skippedIds: string[];
}

export function resolveWidgetExpenseAccountId(
  accounts: Account[],
  defaultExpenseAccountId?: string
): string | null {
  const active = accounts.filter((a) => !a.isArchived);
  if (defaultExpenseAccountId && active.some((a) => a.id === defaultExpenseAccountId)) {
    return defaultExpenseAccountId;
  }
  const nonCard = active.find((a) => a.type !== 'card');
  if (nonCard) return nonCard.id;
  if (active.length > 0) return active[0].id;
  return accounts[0]?.id ?? null;
}

function resolveFallbackExpenseCategory(categories: Category[]): Category | undefined {
  const expenseCats = categories.filter((c) => c.kind === 'expense');
  const preferred = expenseCats.find((c) =>
    /^(varie|altro|spese varie|non categorizzato|generale)$/i.test(c.name.trim())
  );
  if (preferred) return preferred;
  const root = expenseCats.find((c) => c.parentId === null);
  return root ?? expenseCats[0];
}

export function buildTransactionsFromPendingExpenses(params: {
  pending: PendingExpense[];
  existingTransactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  defaultExpenseAccountId?: string;
  payeeCategorySuggestionsEnabled?: boolean;
}): ImportPendingResult {
  const {
    pending,
    existingTransactions,
    accounts,
    categories,
    defaultExpenseAccountId,
    payeeCategorySuggestionsEnabled = true,
  } = params;

  if (pending.length === 0) {
    return { imported: [], importedIds: [], skippedIds: [] };
  }

  const targetAccountId = resolveWidgetExpenseAccountId(accounts, defaultExpenseAccountId);
  if (!targetAccountId) {
    return { imported: [], importedIds: [], skippedIds: [] };
  }

  const existingIds = new Set(existingTransactions.map((t) => t.id));
  const fallbackCategory = resolveFallbackExpenseCategory(categories);
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const payeeIndex = payeeCategorySuggestionsEnabled
    ? buildPayeeCategoryIndex(existingTransactions, categories)
    : null;

  const imported: Transaction[] = [];
  const importedIds: string[] = [];
  const skippedIds: string[] = [];

  for (const item of pending) {
    const txId = makeWidgetTransactionId(item.id);
    if (existingIds.has(txId)) {
      skippedIds.push(item.id);
      continue;
    }

    let chosenCategory: Category | undefined = fallbackCategory;
    if (payeeIndex && item.payee) {
      const result = suggestCategoriesForPayee(payeeIndex, item.payee);
      if (result.highConfidenceCategoryId) {
        const matched = categoriesById.get(result.highConfidenceCategoryId);
        if (matched && matched.kind === 'expense') {
          chosenCategory = matched;
        }
      }
    }

    const categoryName = chosenCategory?.name ?? 'Varie';
    const note = item.note ? `${item.note} · Widget` : 'Da widget';

    imported.push({
      id: txId,
      date: item.date,
      amountCents: item.amountCents,
      kind: 'expense',
      accountId: targetAccountId,
      categoryId: chosenCategory?.id,
      category: categoryName,
      payee: item.payee || undefined,
      note,
    });
    existingIds.add(txId);
    importedIds.push(item.id);
  }

  return { imported, importedIds, skippedIds };
}

interface SentinelPendingBridge {
  getPendingExpenses?: () => string;
  ackPendingExpenses?: (idsJson: string) => void;
}

function getPendingBridge(): SentinelPendingBridge | null {
  const win =
    typeof window !== 'undefined'
      ? (window as unknown as { SentinelNative?: SentinelPendingBridge })
      : null;
  return win?.SentinelNative ?? null;
}

export function readPendingExpensesFromNative(): PendingExpense[] {
  const bridge = getPendingBridge();
  if (!bridge || typeof bridge.getPendingExpenses !== 'function') return [];
  try {
    return parsePendingExpenses(bridge.getPendingExpenses());
  } catch {
    return [];
  }
}

export function ackPendingExpensesInNative(ids: string[]): void {
  if (ids.length === 0) return;
  const bridge = getPendingBridge();
  if (!bridge || typeof bridge.ackPendingExpenses !== 'function') return;
  try {
    bridge.ackPendingExpenses(JSON.stringify(ids));
  } catch {
    // Non-fatal: deterministic tx IDs guarantee idempotency on next boot.
  }
}
