import type {
  LegacyRecurringFrequency,
  RecurringPeriod,
  RecurringRule,
  Transaction,
} from '../types';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIso(dt: Date): string {
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}

function parseIso(iso: string): [number, number, number] {
  return iso.split('-').map(Number) as [number, number, number];
}

export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = parseIso(iso);
  return toIso(new Date(y, m - 1, d + days));
}

export function addMonthsClamped(iso: string, months: number, targetDay: number): string {
  const [y, m] = parseIso(iso);
  const next = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  const clamped = Math.min(targetDay || 1, lastDay);
  return `${next.getFullYear()}-${pad2(next.getMonth() + 1)}-${pad2(clamped)}`;
}

/** ADR-035: mappa le vecchie frequenze preset su interval + period. */
export function scheduleFromLegacyFrequency(frequency: LegacyRecurringFrequency | string | undefined): {
  interval: number;
  period: RecurringPeriod;
} {
  switch (frequency) {
    case 'weekly':
      return { interval: 1, period: 'week' };
    case 'bimonthly':
      return { interval: 2, period: 'month' };
    case 'quarterly':
      return { interval: 3, period: 'month' };
    case 'yearly':
      return { interval: 1, period: 'year' };
    case 'monthly':
    default:
      return { interval: 1, period: 'month' };
  }
}

/** ADR-035: colonna legacy `frequency` (NOT NULL in SQLite) derivata dallo schedule corrente. */
export function legacyFrequencyFromSchedule(interval: number, period: RecurringPeriod): LegacyRecurringFrequency {
  const n = Math.max(1, Math.round(interval || 1));
  if (period === 'week') return 'weekly';
  if (period === 'year') return 'yearly';
  if (period === 'month') {
    if (n === 2) return 'bimonthly';
    if (n === 3) return 'quarterly';
    return 'monthly';
  }
  return 'weekly';
}

const VALID_PERIODS: RecurringPeriod[] = ['day', 'week', 'month', 'year'];

/**
 * ADR-035: normalizza una regola proveniente da DB/backup/Cestino precedenti,
 * applicando i default ai nuovi campi.
 */
export function normalizeRecurringRule(
  raw: Partial<RecurringRule> & { frequency?: LegacyRecurringFrequency | string }
): RecurringRule {
  const hasSchedule = Boolean(raw.period) || raw.interval != null;
  const schedule = hasSchedule
    ? {
        interval: Math.max(1, Math.round(Number(raw.interval ?? 1) || 1)),
        period: (VALID_PERIODS.includes(raw.period as RecurringPeriod) ? raw.period : 'month') as RecurringPeriod,
      }
    : scheduleFromLegacyFrequency(raw.frequency);
  const total = Math.max(0, Math.round(Number(raw.totalOccurrences ?? 0) || 0));
  const done = Math.max(0, Math.round(Number(raw.occurrencesDone ?? 0) || 0));
  return {
    id: raw.id ?? '',
    title: raw.title ?? '',
    kind: raw.kind ?? 'expense',
    amountCents: Number(raw.amountCents ?? 0),
    accountId: raw.accountId ?? '',
    toAccountId: raw.toAccountId,
    categoryId: raw.categoryId,
    category: raw.category ?? 'Altro',
    payee: raw.payee,
    interval: schedule.interval,
    period: schedule.period,
    totalOccurrences: total,
    occurrencesDone: done,
    autoConfirm: raw.autoConfirm !== false,
    isSubscription: raw.isSubscription === true,
    dayOfMonth: Number(raw.dayOfMonth ?? Number((raw.nextRunDate ?? '').slice(8)) ?? 1) || 1,
    nextRunDate: raw.nextRunDate ?? '',
    lastGeneratedDate: raw.lastGeneratedDate,
    isActive: raw.isActive !== false,
  };
}

/** ADR-035: una regola è completata quando ha consumato tutte le occorrenze previste. */
export function isRecurringRuleCompleted(rule: Pick<RecurringRule, 'totalOccurrences' | 'occurrencesDone'>): boolean {
  return rule.totalOccurrences > 0 && rule.occurrencesDone >= rule.totalOccurrences;
}

/** ADR-035: occorrenze ancora disponibili (Infinity se illimitata). */
export function remainingOccurrences(rule: Pick<RecurringRule, 'totalOccurrences' | 'occurrencesDone'>): number {
  if (rule.totalOccurrences <= 0) return Number.POSITIVE_INFINITY;
  return Math.max(0, rule.totalOccurrences - rule.occurrencesDone);
}

/** ADR-035: avanza di una occorrenza secondo interval + period. */
export function advanceRunDate(
  iso: string,
  schedule: Pick<RecurringRule, 'interval' | 'period' | 'dayOfMonth'>
): string {
  const n = Math.max(1, Math.round(schedule.interval || 1));
  const day = schedule.dayOfMonth || Number(iso.slice(8)) || 1;
  if (schedule.period === 'day') return addDaysIso(iso, n);
  if (schedule.period === 'week') return addDaysIso(iso, 7 * n);
  if (schedule.period === 'year') return addMonthsClamped(iso, 12 * n, day);
  return addMonthsClamped(iso, n, day);
}

/** ADR-035: occorrenza precedente (per la barra del ciclo di fatturazione). */
export function previousRunDate(
  iso: string,
  schedule: Pick<RecurringRule, 'interval' | 'period' | 'dayOfMonth'>
): string {
  const n = Math.max(1, Math.round(schedule.interval || 1));
  const day = schedule.dayOfMonth || Number(iso.slice(8)) || 1;
  if (schedule.period === 'day') return addDaysIso(iso, -n);
  if (schedule.period === 'week') return addDaysIso(iso, -7 * n);
  if (schedule.period === 'year') return addMonthsClamped(iso, -12 * n, day);
  return addMonthsClamped(iso, -n, day);
}

/** ADR-035: movimento generato da una regola per una specifica occorrenza. */
export function makeOccurrenceTransaction(rule: RecurringRule, date: string): Transaction {
  return {
    id: `auto-${rule.id}-${date}`,
    date,
    amountCents: rule.amountCents,
    kind: rule.kind,
    accountId: rule.accountId,
    toAccountId: rule.toAccountId,
    categoryId: rule.categoryId,
    category: rule.category,
    payee: rule.payee,
    note: rule.title,
    recurringRuleId: rule.id,
  };
}

/**
 * Idempotent recurring transaction generator (ADR-011 + ADR-035):
 * - solo regole attive, non completate e con conferma automatica;
 * - rispetta "Numero di volte" (totalOccurrences, 0 = illimitato);
 * - le regole con conferma manuale restano in attesa (vedi getPendingManualRules).
 */
export function runDueRecurringRules(
  rules: RecurringRule[],
  existingTxs: Transaction[],
  todayIso: string
): {
  generated: Transaction[];
  updatedRules: RecurringRule[];
} {
  const generated: Transaction[] = [];
  const existingKeys = new Set(
    existingTxs.filter((t) => t.recurringRuleId).map((t) => `${t.recurringRuleId}:${t.date}`)
  );

  const updatedRules = rules.map((rawRule) => {
    const rule = normalizeRecurringRule(rawRule);
    if (!rule.isActive) return rule;
    if (!rule.autoConfirm) return rule;
    if (isRecurringRuleCompleted(rule)) return rule;

    let nextDate = rule.nextRunDate;
    let lastGen = rule.lastGeneratedDate;
    let done = rule.occurrencesDone;
    let guard = 0;
    let changed = false;

    while (nextDate <= todayIso && guard < 480 && !(rule.totalOccurrences > 0 && done >= rule.totalOccurrences)) {
      guard += 1;
      const key = `${rule.id}:${nextDate}`;
      if (!existingKeys.has(key) && lastGen !== nextDate) {
        generated.push(makeOccurrenceTransaction(rule, nextDate));
        existingKeys.add(key);
        lastGen = nextDate;
        done += 1;
        changed = true;
      } else {
        // Occorrenza già presente: non rigenerare; se esiste il movimento conta come consumata
        // (recupero da eventuale salvataggio parziale tra movimento e regola).
        if (existingKeys.has(key)) done += 1;
        changed = true;
      }
      nextDate = advanceRunDate(nextDate, rule);
    }

    if (changed || nextDate !== rule.nextRunDate || lastGen !== rule.lastGeneratedDate || done !== rule.occurrencesDone) {
      return { ...rule, nextRunDate: nextDate, lastGeneratedDate: lastGen, occurrencesDone: done };
    }
    return rule;
  });

  return { generated, updatedRules };
}

/** ADR-035: regole con conferma manuale e scadenza raggiunta (da confermare/saltare). */
export function getPendingManualRules(rules: RecurringRule[], todayIso: string): RecurringRule[] {
  return rules
    .map((r) => normalizeRecurringRule(r))
    .filter(
      (r) => r.isActive && !r.autoConfirm && !isRecurringRuleCompleted(r) && r.nextRunDate <= todayIso
    )
    .sort((a, b) => a.nextRunDate.localeCompare(b.nextRunDate) || a.title.localeCompare(b.title, 'it'));
}

/** ADR-035: avanza la regola dopo Conferma o Salta di una occorrenza manuale. */
export function advanceAfterManualOccurrence(rule: RecurringRule, consumedDate: string): RecurringRule {
  const normalized = normalizeRecurringRule(rule);
  return {
    ...normalized,
    occurrencesDone: normalized.occurrencesDone + 1,
    lastGeneratedDate: consumedDate,
    nextRunDate: advanceRunDate(consumedDate, normalized),
  };
}

// ---------------------------------------------------------------------------
// ADR-035: etichette, equivalenti mensili e proiezioni (Calendario/Abbonamenti)
// ---------------------------------------------------------------------------

const PERIOD_SINGULAR: Record<RecurringPeriod, string> = {
  day: 'giorno',
  week: 'settimana',
  month: 'mese',
  year: 'anno',
};

const PERIOD_PLURAL: Record<RecurringPeriod, string> = {
  day: 'giorni',
  week: 'settimane',
  month: 'mesi',
  year: 'anni',
};

/** "Mensile", "Ogni 2 settimane", "Ogni 10 giorni"... */
export function describeRecurrence(rule: Pick<RecurringRule, 'interval' | 'period'>): string {
  const n = Math.max(1, Math.round(rule.interval || 1));
  if (n === 1) {
    switch (rule.period) {
      case 'day':
        return 'Giornaliera';
      case 'week':
        return 'Settimanale';
      case 'year':
        return 'Annuale';
      default:
        return 'Mensile';
    }
  }
  return `Ogni ${n} ${n === 1 ? PERIOD_SINGULAR[rule.period] : PERIOD_PLURAL[rule.period]}`;
}

/** Unità di ricorrenza per il numero di volte ("volta/e", "giorno/i", "mese/i"...). */
export function recurrenceUnitLabel(rule: Pick<RecurringRule, 'period'>): string {
  switch (rule.period) {
    case 'day':
      return 'giorno';
    case 'week':
      return 'settimana';
    case 'year':
      return 'anno';
    default:
      return 'mese';
  }
}

/** ADR-035: equivalente mensile (arrotondato ai centesimi) di qualunque ricorrenza. */
export function monthlyEquivalentCents(
  amountCents: number,
  rule: Pick<RecurringRule, 'interval' | 'period'>
): number {
  const n = Math.max(1, Math.round(rule.interval || 1));
  let perMonth: number;
  switch (rule.period) {
    case 'day':
      perMonth = (amountCents * (365 / 12)) / n;
      break;
    case 'week':
      perMonth = (amountCents * (52 / 12)) / n;
      break;
    case 'year':
      perMonth = amountCents / (12 * n);
      break;
    default:
      perMonth = amountCents / n;
      break;
  }
  return Math.round(perMonth);
}

export function annualEquivalentCents(
  amountCents: number,
  rule: Pick<RecurringRule, 'interval' | 'period'>
): number {
  return Math.round(monthlyEquivalentCents(amountCents, rule) * 12);
}

/**
 * ADR-035: proietta le occorrenze di una regola attiva nell'intervallo [startIso, endIso],
 * rispettando nextRunDate e le occorrenze residue. Usata dal Calendario.
 */
export function projectRuleOccurrences(
  rawRule: RecurringRule,
  startIso: string,
  endIso: string
): string[] {
  const rule = normalizeRecurringRule(rawRule);
  if (!rule.isActive || isRecurringRuleCompleted(rule)) return [];
  let remaining = remainingOccurrences(rule);
  if (remaining <= 0) return [];
  const dates: string[] = [];
  let cursor = rule.nextRunDate;
  let guard = 0;
  while (cursor && cursor <= endIso && guard < 2000) {
    guard += 1;
    if (cursor >= startIso) {
      dates.push(cursor);
      remaining -= 1;
      if (remaining <= 0) break;
    }
    const next = advanceRunDate(cursor, rule);
    if (next <= cursor) break; // safety anti-loop
    cursor = next;
  }
  return dates;
}

/** ADR-035: occorrenze della regola nel mese `monthPrefix` (YYYY-MM). */
export function projectRuleOccurrencesInMonth(rawRule: RecurringRule, monthPrefix: string): string[] {
  const [y, m] = monthPrefix.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  return projectRuleOccurrences(rawRule, `${monthPrefix}-01`, `${monthPrefix}-${pad2(lastDay)}`);
}

/**
 * ADR-035: avanzamento (0..1) del ciclo di fatturazione corrente per la barra Abbonamenti.
 * 0 = ciclo appena iniziato, 1 = rinnovo imminente.
 */
export function subscriptionCycleProgress(
  rawRule: RecurringRule,
  todayIso: string
): number {
  const rule = normalizeRecurringRule(rawRule);
  const next = rule.nextRunDate;
  if (!next || todayIso >= next) return 1;
  const prev = previousRunDate(next, rule);
  const prevMs = new Date(`${prev}T00:00:00`).getTime();
  const nextMs = new Date(`${next}T00:00:00`).getTime();
  const todayMs = new Date(`${todayIso}T00:00:00`).getTime();
  if (!Number.isFinite(prevMs) || !Number.isFinite(nextMs) || nextMs <= prevMs) return 0;
  return Math.max(0, Math.min(1, (todayMs - prevMs) / (nextMs - prevMs)));
}

/** ADR-035: riepilogo costo abbonamenti (regole attive, non completate, flag isSubscription). */
export function summarizeSubscriptions(rules: RecurringRule[]): {
  active: RecurringRule[];
  monthlyTotalCents: number;
  annualTotalCents: number;
} {
  const active = rules
    .map((r) => normalizeRecurringRule(r))
    .filter(
      (r) =>
        r.isActive &&
        !isRecurringRuleCompleted(r) &&
        r.kind === 'expense' &&
        r.isSubscription === true
    )
    .sort((a, b) => a.nextRunDate.localeCompare(b.nextRunDate) || a.title.localeCompare(b.title, 'it'));
  let monthlyTotalCents = 0;
  for (const r of active) monthlyTotalCents += monthlyEquivalentCents(r.amountCents, r);
  return { active, monthlyTotalCents, annualTotalCents: monthlyTotalCents * 12 };
}
