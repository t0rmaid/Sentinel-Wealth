import type { Account } from '../types';

/**
 * ADR-088: albero dei conti per il selettore, con i Pocket raggruppati sotto il
 * genitore. Rispecchia l'ordine di `orderAccountsHierarchically`: i Pocket orfani
 * (genitore assente) restano in cima come conti normali.
 */
export interface AccountPickerTreeNode {
  account: Account;
  depth: number;
  children: AccountPickerTreeNode[];
}

export function buildAccountPickerTree(accounts: Account[]): AccountPickerTreeNode[] {
  const idSet = new Set(accounts.map((a) => a.id));
  const childrenByParent = new Map<string, Account[]>();
  for (const acc of accounts) {
    if (!acc.parentAccountId || !idSet.has(acc.parentAccountId)) continue;
    const list = childrenByParent.get(acc.parentAccountId);
    if (list) list.push(acc);
    else childrenByParent.set(acc.parentAccountId, [acc]);
  }

  const visited = new Set<string>();
  const buildNode = (acc: Account, depth: number): AccountPickerTreeNode => {
    visited.add(acc.id);
    const children = (childrenByParent.get(acc.id) ?? [])
      .filter((child) => !visited.has(child.id))
      .map((child) => buildNode(child, depth + 1));
    return { account: acc, depth, children };
  };

  const roots = accounts.filter((a) => !a.parentAccountId || !idSet.has(a.parentAccountId));
  const tree: AccountPickerTreeNode[] = [];
  for (const root of roots) {
    if (visited.has(root.id)) continue;
    tree.push(buildNode(root, 0));
  }
  // Protezione anti-ciclo: eventuali nodi non raggiunti diventano radici.
  for (const acc of accounts) {
    if (!visited.has(acc.id)) tree.push(buildNode(acc, 0));
  }
  return tree;
}

/**
 * ADR-088: all'apertura del selettore i gruppi Pocket sono sempre chiusi, tranne
 * il genitore del conto attualmente selezionato (se è un Pocket).
 */
export function getAutoExpandedPocketParents(
  accounts: Account[],
  selectedAccountId?: string | null
): Set<string> {
  const selected = accounts.find((a) => a.id === selectedAccountId);
  if (!selected?.parentAccountId) return new Set();
  if (!accounts.some((a) => a.id === selected.parentAccountId)) return new Set();
  return new Set([selected.parentAccountId]);
}

export function toggleExpandedPocketParent(
  current: ReadonlySet<string>,
  parentId: string
): Set<string> {
  const next = new Set(current);
  if (next.has(parentId)) next.delete(parentId);
  else next.add(parentId);
  return next;
}

/** Ritorna l'elenco piatto dei nodi con profondità (utile per test e casi non collassabili). */
export function flattenAccountPickerTree(
  tree: AccountPickerTreeNode[]
): Array<{ account: Account; depth: number }> {
  const out: Array<{ account: Account; depth: number }> = [];
  const visit = (node: AccountPickerTreeNode) => {
    out.push({ account: node.account, depth: node.depth });
    node.children.forEach(visit);
  };
  tree.forEach(visit);
  return out;
}
