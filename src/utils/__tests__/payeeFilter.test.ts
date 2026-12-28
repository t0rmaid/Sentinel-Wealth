import { describe, expect, it } from 'vitest';
import { collectPayeeFilterOptions, matchesPayeeFilter, suggestPayeeFilterOptions } from '../payeeFilter';

describe('filtro beneficiario Transazioni (v1.7.0)', () => {
  const payees = [
    { id: 'p1', name: 'Amazon', usageCount: 4 },
    { id: 'p2', name: 'Esselunga', usageCount: 9 },
    { id: 'p3', name: 'Enel Energia', usageCount: 2 },
  ];
  const transactions = [
    { payee: 'Amazon.it' },
    { payee: 'Spotify' },
    { payee: 'Spotify' },
    { payee: 'Enel' },
    { payee: '' },
  ];

  it('raccoglie beneficiari da tabella e transazioni senza duplicati normalizzati', () => {
    const options = collectPayeeFilterOptions(payees, transactions);
    const keys = options.map((o) => o.key).sort();
    expect(keys).toEqual(['amazon', 'amazon it', 'enel', 'enel energia', 'esselunga', 'spotify']);
    expect(options.find((o) => o.key === 'spotify')?.usage).toBe(2);
  });

  it('suggerisce per prefisso e poi per uso', () => {
    const options = collectPayeeFilterOptions(payees, transactions);
    const res = suggestPayeeFilterOptions(options, 'am');
    expect(res[0].name).toBe('Amazon');
    expect(res.some((o) => o.name === 'Amazon.it')).toBe(true);
    const all = suggestPayeeFilterOptions(options, '');
    expect(all[0].name).toBe('Esselunga');
  });

  it('confronta il beneficiario ignorando maiuscole, accenti e punteggiatura', () => {
    expect(matchesPayeeFilter('Amazon.it', 'Amazon.it')).toBe(true);
    expect(matchesPayeeFilter('AMAZON.IT', 'Amazon.it')).toBe(true);
    expect(matchesPayeeFilter('Amazon', 'Amazon.it')).toBe(false);
    expect(matchesPayeeFilter(undefined, 'Amazon')).toBe(false);
    expect(matchesPayeeFilter(undefined, '')).toBe(true);
  });
});
