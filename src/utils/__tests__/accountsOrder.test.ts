import { describe, expect, it } from 'vitest';
import type { Account } from '../../types';
import {
  accountNameMentionsInstitution,
  getAccountSubtitle,
  getRevolutPrimaryAccounts,
  moveAccountBlock,
  movePocketAccount,
  orderAccountsHierarchically,
  sameAccountLabel,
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

describe('alias istituti e Pocket buddy UniCredit (v1.8.18)', () => {
  it('considera equivalenti i vecchi nomi e i nuovi nomi ufficiali', () => {
    expect(sameAccountLabel('Buddybank', 'buddy UniCredit')).toBe(true);
    expect(sameAccountLabel('Buddy Bank', 'buddy UniCredit')).toBe(true);
    expect(sameAccountLabel('Directa', 'Directa SIM')).toBe(true);
    expect(sameAccountLabel('Directa Investimenti', 'Directa SIM')).toBe(false);
  });

  it('mostra il nome istituto normalizzato nel sottotitolo', () => {
    const a: Account = {
      ...acc('a'),
      name: 'Conto principale',
      institution: 'Buddybank',
    };
    expect(getAccountSubtitle(a, 'Conto corrente')).toBe('Conto corrente · buddy UniCredit');
    const same: Account = { ...acc('b'), name: 'Buddybank', institution: 'Buddybank' };
    expect(getAccountSubtitle(same, 'Conto corrente')).toBe('Conto corrente');
  });

  it('riconosce buddy UniCredit come banca con supporto Pocket', () => {
    const accounts: Account[] = [
      { ...acc('buddy'), institution: 'buddy UniCredit' },
      { ...acc('old'), institution: 'Buddybank' },
      { ...acc('bper'), institution: 'BPER' },
    ];
    expect(getRevolutPrimaryAccounts(accounts).map((a) => a.id)).toEqual(['buddy', 'old']);
  });
});

describe('istituto già menzionato nel nome conto (v1.8.19)', () => {
  it('riconosce l\'istituto dentro il nome a livello di parole intere', () => {
    expect(accountNameMentionsInstitution('BPER Conto', 'BPER')).toBe(true);
    expect(accountNameMentionsInstitution('Conto BPER', 'BPER')).toBe(true);
    expect(accountNameMentionsInstitution('BPER Business', 'BPER')).toBe(true);
    expect(accountNameMentionsInstitution('bper-conto', 'BPER')).toBe(true);
    expect(accountNameMentionsInstitution('Conto principale', 'BPER')).toBe(false);
    expect(accountNameMentionsInstitution('SuperBPER', 'BPER')).toBe(false);
  });

  it('ignora maiuscole, accenti e punteggiatura e gestisce gli alias', () => {
    expect(accountNameMentionsInstitution('Caffè BPER', 'bper')).toBe(true);
    expect(accountNameMentionsInstitution('Buddybank Conto', 'buddy UniCredit')).toBe(true);
    expect(accountNameMentionsInstitution('Conto Buddybank', 'buddy UniCredit')).toBe(true);
    expect(accountNameMentionsInstitution('Conto buddy UniCredit', 'Buddybank')).toBe(true);
    expect(accountNameMentionsInstitution('Directa Conto', 'Directa SIM')).toBe(true);
    expect(accountNameMentionsInstitution('Conto Directa', 'Directa SIM')).toBe(true);
    expect(accountNameMentionsInstitution('Conto CA Auto Bank', 'CA Auto Bank')).toBe(true);
  });

  it('non mostra il sottotitolo quando il nome contiene già l\'istituto', () => {
    const bper: Account = {
      ...acc('bper'),
      name: 'BPER Conto',
      institution: 'BPER',
    };
    expect(getAccountSubtitle(bper, 'Conto corrente')).toBe('Conto corrente');
    const contoBper: Account = {
      ...acc('bper-2'),
      name: 'Conto BPER',
      institution: 'BPER',
    };
    expect(getAccountSubtitle(contoBper, 'Conto corrente')).toBe('Conto corrente');
    const superBper: Account = {
      ...acc('super'),
      name: 'SuperBPER',
      institution: 'BPER',
    };
    expect(getAccountSubtitle(superBper, 'Conto corrente')).toBe('Conto corrente · BPER');
    const principale: Account = {
      ...acc('principale'),
      name: 'Conto principale',
      institution: 'BPER',
    };
    expect(getAccountSubtitle(principale, 'Conto corrente')).toBe('Conto corrente · BPER');
    const buddy: Account = {
      ...acc('buddy-conto'),
      name: 'Buddybank Conto',
      institution: 'buddy UniCredit',
    };
    expect(getAccountSubtitle(buddy, 'Conto corrente')).toBe('Conto corrente');
  });
});
