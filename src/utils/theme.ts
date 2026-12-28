import type { PaletteId } from '../types';

export const DEFAULT_PALETTE: PaletteId = 'yellow';

/**
 * Normalizza una palette salvata, incluse le migrazioni delle palette rimosse:
 * - slate (Ardesia) -> yellow (Giallo)
 * - malva -> turquoise (Turchese)
 * - sage -> berry (Ciclamino, migrazione storica)
 */
export function normalizePaletteId(raw?: string | null): PaletteId | null {
  if (!raw) return null;
  switch (raw) {
    case 'yellow':
    case 'slate':
      return 'yellow';
    case 'turquoise':
    case 'malva':
      return 'turquoise';
    case 'berry':
    case 'sage':
      return 'berry';
    case 'indigo':
    case 'terracotta':
    case 'sand':
      return raw;
    default:
      return null;
  }
}

export function resolvePaletteId(raw?: string | null): PaletteId {
  return normalizePaletteId(raw) ?? DEFAULT_PALETTE;
}
