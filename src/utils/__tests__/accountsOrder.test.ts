import { describe, expect, it } from 'vitest';
import type { Account } from '../../types';
import {
  moveAccountBlock,
  movePocketAccount,
  orderAccountsHierarchically,
} from '../accounts';

function acc(id: string, parentAccountId?: string, type: Account['type'] = 'checking'): Account {
  return {
    id,
    name: id,
    type,
    initialBalanceCents: 0,
    initialBalanceDate: '2026-01-01',
    parentAccountId,
  };
}

describe('riordino conti e Pocket (v1.6.9)', () => {
  it('sposta un conto principale insieme a tutti i suoi Pocket', () => {
    const accounts = [
      acc('revolut'),
      acc('revolut-pocket-1', 'revolut'),
      acc('revolut-pocket-2', 'revolut'),
      acc('bper'),
      acc('card', undefined, 'card'),
    ];
    const next = moveAccountBlock(accounts, 'bper', -1, ['revolut', 'revolut-pocket-1', 'revolut-pocket-2', 'bper']);
    expect(next.map((a) => a.id)).toEqual([
      'bper',
      'revolut',
      'revolut-pocket-1',
      'revolut-pocket-2',
      'card',
    ]);
    expect(orderAccountsHierarchically(next.filter((a) => a.id !== 'card')).map((r) => [r.account.id, r.depth])).toEqual([
      ['bper', 0],
      ['revolut', 0],
      ['revolut-pocket-1', 1],
      ['revolut-pocket-2', 1],
    ]);
  });

  it('non sposta oltre i limiti e preserva i conti fuori scope (carte/archiviati)', () => {
    const accounts = [acc('a'), acc('b'), acc('card', undefined, 'card'), acc('arch')];
    expect(moveAccountBlock(accounts, 'a', -1, ['a', 'b'])).toBe(accounts);
    const next = moveAccountBlock(accounts, 'a', 1, ['a', 'b']);
    expect(next.map((a) => a.id)).toEqual(['b', 'a', 'card', 'arch']);
  });

  it('sposta un Pocket tra i fratelli dello stesso genitore', () => {
    const accounts = [
      acc('revolut'),
      acc('p1', 'revolut'),
      acc('p2', 'revolut'),
      acc('p3', 'revolut'),
      acc('other'),
    ];
    const next = movePocketAccount(accounts, 'p3', -1);
    expect(next.map((a) => a.id)).toEqual(['revolut', 'p1', 'p3', 'p2', 'other']);
    const again = movePocketAccount(next, 'p1', 1);
    expect(again.map((a) => a.id)).toEqual(['revolut', 'p3', 'p1', 'p2', 'other']);
  });

  it('non muove un Pocket oltre i limiti', () => {
    const accounts = [acc('revolut'), acc('p1', 'revolut'), acc('p2', 'revolut')];
    expect(movePocketAccount(accounts, 'p1', -1)).toBe(accounts);
    expect(movePocketAccount(accounts, 'p2', 1)).toBe(accounts);
    expect(movePocketAccount(accounts, 'revolut', 1)).toBe(accounts);
  });
});
