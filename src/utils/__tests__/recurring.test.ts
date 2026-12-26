import { describe, expect, it } from 'vitest';
import type { RecurringRule, Transaction } from '../../types';
import {
  addDaysIso,
  addMonthsClamped,
  advanceRunDate,
  getPendingManualRules,
  normalizeRecurringRule,
  projectRuleOccurrencesInMonth,
  runDueRecurringRules,
} from '../recurring';

function makeRule(overrides: Partial<RecurringRule> = {}): RecurringRule {
  return {
    id: 'rec-1',
    title: 'Affitto',
    kind: 'expense',
    amountCents: 50000,
    accountId: 'acc-1',
    categoryId: 'cat-1',
    category: 'Casa',
    interval: 1,
    period: 'month',
    totalOccurrences: 0,
    occurrencesDone: 0,
    autoConfirm: true,
    dayOfMonth: 15,
    nextRunDate: '2026-01-15',
    isActive: true,
    ...overrides,
  };
}

describe('date ricorrenti', () => {
  it('addDaysIso attraversa mesi e anni senza drift di fuso', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('addMonthsClamped rispetta il giorno target e fine mese', () => {
    expect(addMonthsClamped('2026-01-31', 1, 31)).toBe('2026-02-28');
    expect(addMonthsClamped('2028-01-31', 1, 31)).toBe('2028-02-29');
    expect(addMonthsClamped('2026-12-15', 1, 15)).toBe('2027-01-15');
  });

  it('advanceRunDate gestisce giorno, settimana, mese e anno', () => {
    expect(advanceRunDate('2026-01-31', { interval: 1, period: 'month', dayOfMonth: 31 })).toBe(
      '2026-02-28'
    );
    expect(advanceRunDate('2026-02-28', { interval: 1, period: 'month', dayOfMonth: 31 })).toBe(
      '2026-03-31'
    );
    expect(advanceRunDate('2026-01-01', { interval: 2, period: 'week', dayOfMonth: 1 })).toBe(
      '2026-01-15'
    );
    expect(advanceRunDate('2026-01-01', { interval: 3, period: 'day', dayOfMonth: 1 })).toBe(
      '2026-01-04'
    );
    expect(advanceRunDate('2028-02-29', { interval: 1, period: 'year', dayOfMonth: 29 })).toBe(
      '2029-02-28'
    );
  });
});

describe('normalizeRecurringRule', () => {
  it('mappa le vecchie frequenze legacy', () => {
    const legacy = normalizeRecurringRule({
      id: 'r',
      title: 'Vecchia',
      kind: 'expense',
      amountCents: 1000,
      accountId: 'a',
      category: 'Altro',
      frequency: 'quarterly',
      nextRunDate: '2026-03-10',
    } as Partial<RecurringRule> & { frequency: string });
    expect(legacy.interval).toBe(3);
    expect(legacy.period).toBe('month');
    expect(legacy.dayOfMonth).toBe(10);
    expect(legacy.autoConfirm).toBe(true);
    expect(legacy.isActive).toBe(true);
  });
});

describe('runDueRecurringRules', () => {
  it('genera tutte le occorrenze scadute e avanza la data', () => {
    const rule = makeRule({ totalOccurrences: 4 });
    const { generated, updatedRules } = runDueRecurringRules([rule], [], '2026-04-20');

    expect(generated.map((t) => t.date)).toEqual(['2026-01-15', '2026-02-15', '2026-03-15', '2026-04-15']);
    expect(generated.every((t) => t.amountCents === 50000 && t.recurringRuleId === 'rec-1')).toBe(true);
    expect(updatedRules[0].occurrencesDone).toBe(4);
    expect(updatedRules[0].nextRunDate).toBe('2026-05-15');

    // Regola completata: non genera più nulla.
    const second = runDueRecurringRules(updatedRules, generated, '2026-12-31');
    expect(second.generated).toHaveLength(0);
  });

  it('è idempotente se il movimento esiste già', () => {
    const rule = makeRule();
    const existing: Transaction[] = [
      {
        id: 'auto-rec-1-2026-01-15',
        date: '2026-01-15',
        amountCents: 50000,
        kind: 'expense',
        accountId: 'acc-1',
        categoryId: 'cat-1',
        category: 'Casa',
        note: 'Affitto',
        recurringRuleId: 'rec-1',
      },
    ];
    const { generated, updatedRules } = runDueRecurringRules([rule], existing, '2026-01-20');
    expect(generated).toHaveLength(0);
    expect(updatedRules[0].occurrencesDone).toBe(1);
    expect(updatedRules[0].nextRunDate).toBe('2026-02-15');
  });

  it('non auto-genera regole con conferma manuale, ma le espone come in attesa', () => {
    const manual = makeRule({ autoConfirm: false, nextRunDate: '2026-01-10' });
    const { generated } = runDueRecurringRules([manual], [], '2026-01-31');
    expect(generated).toHaveLength(0);
    expect(getPendingManualRules([manual], '2026-01-31').map((r) => r.id)).toEqual(['rec-1']);
    expect(getPendingManualRules([manual], '2026-01-09')).toHaveLength(0);
  });

  it('salta regole inattive', () => {
    const paused = makeRule({ isActive: false });
    const { generated, updatedRules } = runDueRecurringRules([paused], [], '2026-12-31');
    expect(generated).toHaveLength(0);
    expect(updatedRules[0].nextRunDate).toBe('2026-01-15');
  });
});

describe('projectRuleOccurrencesInMonth', () => {
  it('proietta le occorrenze del mese con fine mese clampato', () => {
    const rule = makeRule({
      nextRunDate: '2026-03-31',
      dayOfMonth: 31,
      totalOccurrences: 0,
      occurrencesDone: 0,
    });
    expect(projectRuleOccurrencesInMonth(rule, '2026-02')).toEqual([]);
    expect(projectRuleOccurrencesInMonth(rule, '2026-03')).toEqual(['2026-03-31']);
    expect(projectRuleOccurrencesInMonth(rule, '2026-04')).toEqual(['2026-04-30']);
    expect(projectRuleOccurrencesInMonth(rule, '2026-05')).toEqual(['2026-05-31']);
  });

  it('proietta le occorrenze del mese rispettando il limite totale', () => {
    const rule = makeRule({
      period: 'day',
      interval: 1,
      dayOfMonth: 30,
      nextRunDate: '2026-01-30',
      totalOccurrences: 2,
      occurrencesDone: 0,
    });
    // Limite di 2 occorrenze: giorni 30 e 31 gennaio, poi stop.
    expect(projectRuleOccurrencesInMonth(rule, '2026-01')).toEqual(['2026-01-30', '2026-01-31']);
    // Completata (2/2): nessuna proiezione.
    expect(
      projectRuleOccurrencesInMonth({ ...rule, occurrencesDone: 2 }, '2026-01')
    ).toEqual([]);
  });
});
