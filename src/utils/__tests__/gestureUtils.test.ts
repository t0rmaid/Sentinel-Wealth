import { describe, expect, it } from 'vitest';
import {
  SWIPE_START_SLOP,
  SWIPE_THRESHOLD,
  classifySwipeAxis,
  dampSwipeOffset,
  resolveSwipeEnd,
  shouldSuppressClickAfterSwipe,
} from '../swipeGesture';
import { getFabDelayIndex } from '../fabOrder';

describe('swipe-to-delete Transazioni recenti (v1.8.18)', () => {
  it('blocca il gesto sull asse dominante e ignora i movimenti minimi', () => {
    expect(classifySwipeAxis(2, 3)).toBe('none');
    expect(classifySwipeAxis(SWIPE_START_SLOP + 2, 1)).toBe('horizontal');
    expect(classifySwipeAxis(1, SWIPE_START_SLOP + 2)).toBe('vertical');
    expect(classifySwipeAxis(-12, 2)).toBe('vertical');
    expect(classifySwipeAxis(10, 10)).toBe('horizontal');
    expect(classifySwipeAxis(8, 9)).toBe('vertical');
  });

  it('applica resistenza elastica oltre la soglia e ignora offset negativi', () => {
    expect(dampSwipeOffset(-5)).toBe(0);
    expect(dampSwipeOffset(50)).toBe(50);
    expect(dampSwipeOffset(SWIPE_THRESHOLD)).toBe(SWIPE_THRESHOLD);
    expect(dampSwipeOffset(SWIPE_THRESHOLD + 100)).toBeCloseTo(SWIPE_THRESHOLD + 35);
  });

  it('cancella solo se lo swipe orizzontale supera la soglia', () => {
    expect(resolveSwipeEnd('horizontal', SWIPE_THRESHOLD)).toBe('delete');
    expect(resolveSwipeEnd('horizontal', SWIPE_THRESHOLD - 1)).toBe('reset');
    expect(resolveSwipeEnd('vertical', SWIPE_THRESHOLD + 100)).toBe('ignore');
    expect(resolveSwipeEnd('none', 200)).toBe('ignore');
  });

  it('sopprime il click successivo solo dopo uno swipe orizzontale', () => {
    expect(shouldSuppressClickAfterSwipe('horizontal')).toBe(true);
    expect(shouldSuppressClickAfterSwipe('vertical')).toBe(false);
    expect(shouldSuppressClickAfterSwipe('none')).toBe(false);
  });
});

describe('ordine ritardi FAB (v1.8.18)', () => {
  it('in apertura parte dall ultima voce e in chiusura dall indice originale', () => {
    expect([0, 1, 2].map((idx) => getFabDelayIndex(true, idx, 3))).toEqual([2, 1, 0]);
    expect([0, 1, 2].map((idx) => getFabDelayIndex(false, idx, 3))).toEqual([0, 1, 2]);
    expect(getFabDelayIndex(true, 0, 0)).toBe(0);
  });
});
