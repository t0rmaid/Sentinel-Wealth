import { describe, expect, it } from 'vitest';
import { normalizeHomeSectionLabel, normalizeHomeSections } from '../homeSections';

describe('normalizzazione etichette sezioni Home (v1.8.18)', () => {
  it('normalizza la vecchia etichetta Grafico patrimonio in Grafico', () => {
    expect(normalizeHomeSectionLabel('chart', 'Grafico patrimonio')).toBe('Grafico');
    expect(normalizeHomeSectionLabel('chart', 'Grafico')).toBe('Grafico');
  });

  it('lascia invariate le altre sezioni e non muta i record gia canonici', () => {
    const sections = [
      { id: 'netWorth' as const, label: 'Patrimonio netto', enabled: true },
      { id: 'chart' as const, label: 'Grafico patrimonio', enabled: true },
      { id: 'recentTx' as const, label: 'Transazioni recenti', enabled: false },
    ];
    const normalized = normalizeHomeSections(sections);
    expect(normalized.map((s) => s.label)).toEqual([
      'Patrimonio netto',
      'Grafico',
      'Heat Map 12M',
      'Transazioni recenti',
      'Flusso Mensile',
    ]);
    expect(normalized[0]).toBe(sections[0]);
    expect(normalized[3]).toBe(sections[2]);
    expect(sections[1].label).toBe('Grafico patrimonio');
  });

  it('non tocca le altre etichette anche se diverse dal default', () => {
    expect(normalizeHomeSectionLabel('netWorth', 'Patrimonio personalizzato')).toBe(
      'Patrimonio personalizzato'
    );
  });
});
