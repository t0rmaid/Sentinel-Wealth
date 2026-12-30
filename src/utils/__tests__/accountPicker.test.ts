import { describe, expect, it } from 'vitest';
import type { Account } from '../../types';
import {
  buildAccountPickerTree,
  flattenAccountPickerTree,
  getAutoExpandedPocketParents,
  toggleExpandedPocketParent,
} from '../accountPicker';
import { orderAccountsHierarchically } from '../accounts';

function acc(id: string, parentAccountId?: string): Account {
  return {
    id,
    name: id,
    type: 'checking',
    initialBalanceCents: 0,
    initialBalanceDate: '2026-01-01',
    parentAccountId,
  };
}

describe('albero selettore conti con Pocket collassabili (v1.8.18)', () => {
  const accounts = [
    acc('revolut'),
    acc('pocket-1', 'revolut'),
    acc('pocket-2', 'revolut'),
    acc('bper'),
    acc('orphan', 'missing-parent'),
  ];

  it('raggruppa i Pocket sotto il genitore preservando l ordine gerarchico', () => {
    const tree = buildAccountPickerTree(accounts);
    expect(tree.map((n) => n.account.id)).toEqual(['revolut', 'bper', 'orphan']);
    expect(tree[0].children.map((n) => n.account.id)).toEqual(['pocket-1', 'pocket-2']);
    expect(tree[0].children.map((n) => n.depth)).toEqual([1, 1]);
    expect(tree[2].depth).toBe(0);
  });

  it('la versione piatta coincide con orderAccountsHierarchically', () => {
    const flat = flattenAccountPickerTree(buildAccountPickerTree(accounts)).map((n) => [
      n.account.id,
      n.depth,
    ]);
    const expected = orderAccountsHierarchically(accounts).map((n) => [n.account.id, n.depth]);
    expect(flat).toEqual(expected);
  });

  it('non perde conti in caso di genitore mancante o dati vuoti', () => {
    expect(buildAccountPickerTree([])).toEqual([]);
    const orphanChild = acc('child', 'orphan');
    const tree = buildAccountPickerTree([...accounts, orphanChild]);
    expect(tree.find((n) => n.account.id === 'orphan')?.children.map((n) => n.account.id)).toEqual([
      'child',
    ]);
  });

  it('auto-espande solo il genitore del Pocket selezionato', () => {
    expect([...getAutoExpandedPocketParents(accounts, 'pocket-2')]).toEqual(['revolut']);
    expect([...getAutoExpandedPocketParents(accounts, 'revolut')]).toEqual([]);
    expect([...getAutoExpandedPocketParents(accounts, 'bper')]).toEqual([]);
    expect([...getAutoExpandedPocketParents(accounts, 'missing')]).toEqual([]);
    expect([...getAutoExpandedPocketParents(accounts, 'orphan')]).toEqual([]);
  });

  it('toggle apre e richiude un gruppo senza mutare il set precedente', () => {
    const initial = getAutoExpandedPocketParents(accounts, 'pocket-1');
    const closed = toggleExpandedPocketParent(initial, 'revolut');
    expect([...initial]).toEqual(['revolut']);
    expect([...closed]).toEqual([]);
    const opened = toggleExpandedPocketParent(closed, 'revolut');
    expect([...opened]).toEqual(['revolut']);
  });
});
