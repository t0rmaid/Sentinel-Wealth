import { describe, expect, it } from 'vitest';
import type { Payee } from '../../types';
import { findDuplicatePayeeGroups, normalizePayeeName, pickPreferredPayee } from '../payees';

const payee = (id: string, name: string, usageCount = 0): Payee => ({ id, name, usageCount });

describe('rilevamento beneficiari duplicati (v1.6.9)', () => {
  it('normalizza accenti, maiuscole, punteggiatura e spazi', () => {
    expect(normalizePayeeName('  Amazon.it ')).toBe('amazon it');
    expect(normalizePayeeName('CAFFÈ  DEL   CORSO')).toBe('caffe del corso');
    expect(normalizePayeeName('Enel-Energia')).toBe('enel energia');
  });

  it('raggruppa solo i duplicati senza unirli automaticamente', () => {
    const groups = findDuplicatePayeeGroups([
      payee('p1', 'Amazon', 3),
      payee('p2', 'amazon', 7),
      payee('p3', 'Amazon.it', 1),
      payee('p7', 'Amazon S.r.l.', 0),
      payee('p4', 'Enel', 2),
      payee('p5', 'Enel ', 1),
      payee('p6', 'Esselunga', 9),
    ]);
    expect(groups).toHaveLength(2);
    const amazon = groups.find((g) => g.key === 'amazon');
    expect(amazon?.payees.map((p) => p.id)).toEqual(['p2', 'p1', 'p3', 'p7']);
    const enel = groups.find((g) => g.key === 'enel');
    expect(enel?.payees.map((p) => p.id)).toEqual(['p4', 'p5']);
  });

  it('sceglie come destinazione il beneficiario più usato', () => {
    const preferred = pickPreferredPayee([payee('a', 'Amazon', 2), payee('b', 'amazon', 8)]);
    expect(preferred.id).toBe('b');
  });
});
