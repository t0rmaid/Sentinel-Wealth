import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { makeTrashEntryId } from '../trash';

describe('newId (ADR-047)', () => {
  it('genera identificativi univoci con il prefisso richiesto', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId('tx')));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id.startsWith('tx-')).toBe(true);
  });

  it('makeTrashEntryId usa il generatore condiviso', () => {
    expect(makeTrashEntryId().startsWith('trash-')).toBe(true);
  });
});
