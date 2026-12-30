/** ADR-088: logica pura dello swipe-to-delete delle Transazioni recenti in Home. */

export type SwipeAxisLock = 'none' | 'horizontal' | 'vertical';

export const SWIPE_START_SLOP = 8;
export const SWIPE_THRESHOLD = 104;

/** Blocca il gesto sull'asse dominante: solo uno swipe verso destra è orizzontale. */
export function classifySwipeAxis(dx: number, dy: number): SwipeAxisLock {
  if (Math.abs(dx) < SWIPE_START_SLOP && Math.abs(dy) < SWIPE_START_SLOP) return 'none';
  if (Math.abs(dy) > Math.abs(dx)) return 'vertical';
  return dx > 0 ? 'horizontal' : 'vertical';
}

/** Resistenza elastica oltre la soglia di cancellazione. */
export function dampSwipeOffset(dx: number, threshold = SWIPE_THRESHOLD): number {
  if (dx <= 0) return 0;
  return dx <= threshold ? dx : threshold + (dx - threshold) * 0.35;
}

/** Alla fine del gesto: cancella solo se lo swipe orizzontale ha superato la soglia. */
export function resolveSwipeEnd(
  locked: SwipeAxisLock,
  offsetX: number,
  threshold = SWIPE_THRESHOLD
): 'delete' | 'reset' | 'ignore' {
  if (locked !== 'horizontal') return 'ignore';
  return offsetX >= threshold ? 'delete' : 'reset';
}

/** True se il click successivo al touchend va soppresso per evitare di aprire la modale. */
export function shouldSuppressClickAfterSwipe(locked: SwipeAxisLock): boolean {
  return locked === 'horizontal';
}
