import { describe, expect, it } from 'vitest';
import { DEFAULT_PALETTE, normalizePaletteId, resolvePaletteId } from '../theme';

describe('palette colore (v1.7.0)', () => {
  it('migra le palette rimosse verso le nuove tinte', () => {
    expect(normalizePaletteId('slate')).toBe('yellow');
    expect(normalizePaletteId('malva')).toBe('turquoise');
    expect(normalizePaletteId('sage')).toBe('berry');
  });

  it('mantiene le palette valide e usa Giallo come default', () => {
    expect(normalizePaletteId('yellow')).toBe('yellow');
    expect(normalizePaletteId('turquoise')).toBe('turquoise');
    expect(normalizePaletteId('berry')).toBe('berry');
    expect(normalizePaletteId('indigo')).toBe('indigo');
    expect(normalizePaletteId('terracotta')).toBe('terracotta');
    expect(normalizePaletteId('sand')).toBe('sand');
    expect(normalizePaletteId('sconosciuta')).toBeNull();
    expect(resolvePaletteId(null)).toBe(DEFAULT_PALETTE);
    expect(resolvePaletteId('sconosciuta')).toBe('yellow');
  });
});
