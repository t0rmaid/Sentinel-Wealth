/**
 * ADR-088: ritardo di animazione delle voci FAB (in apertura parte dall'ultima voce
 * in basso; in chiusura l'ordine si inverte) senza indici hardcoded.
 */
export function getFabDelayIndex(isOpen: boolean, index: number, count: number): number {
  if (count <= 0) return 0;
  return isOpen ? Math.max(0, count - 1 - index) : index;
}
