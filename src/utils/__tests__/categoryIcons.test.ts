import { describe, expect, it } from 'vitest';
import {
  CATEGORY_ICONS,
  CATEGORY_ICON_GROUPS,
  CATEGORY_ICON_KEYS,
} from '../../components/CategoryIcon';

describe('icone categorie raggruppate (v1.6.7)', () => {
  it('mantiene tutte le chiavi storiche usate dai vault esistenti', () => {
    const legacy = [
      'shopping-cart',
      'utensils',
      'pizza',
      'coffee',
      'wine',
      'home',
      'zap',
      'flame',
      'droplets',
      'wifi',
      'sofa',
      'wrench',
      'shield',
      'car',
      'fuel',
      'parking-square',
      'train',
      'bus',
      'bike',
      'plane',
      'bed',
      'heart-pulse',
      'pill',
      'stethoscope',
      'dumbbell',
      'scissors',
      'shopping-bag',
      'shirt',
      'package',
      'laptop',
      'smartphone',
      'ticket',
      'film',
      'music',
      'gamepad-2',
      'book',
      'graduation-cap',
      'gift',
      'users',
      'heart',
      'baby',
      'paw-print',
      'briefcase',
      'wallet',
      'coins',
      'piggy-bank',
      'credit-card',
      'landmark',
      'trending-up',
      'percent',
      'receipt',
      'scale',
      'sparkles',
      'tag',
    ];
    for (const key of legacy) {
      expect(CATEGORY_ICONS[key], key).toBeDefined();
    }
  });

  it('assegna ogni icona a un gruppo valido con etichetta non vuota', () => {
    const groupIds = new Set(CATEGORY_ICON_GROUPS.map((g) => g.id));
    expect(groupIds.size).toBe(CATEGORY_ICON_GROUPS.length);
    for (const key of CATEGORY_ICON_KEYS) {
      const entry = CATEGORY_ICONS[key];
      expect(entry.group, key).toBeTruthy();
      expect(groupIds.has(entry.group), key).toBe(true);
      expect(entry.label.trim().length, key).toBeGreaterThan(0);
    }
  });

  it('ha tutti i gruppi popolati e almeno 100 icone con nuove aggiunte', () => {
    expect(CATEGORY_ICON_KEYS.length).toBeGreaterThanOrEqual(100);
    const used = new Set(Object.values(CATEGORY_ICONS).map((e) => e.group));
    expect(used.size).toBe(CATEGORY_ICON_GROUPS.length);
    expect(Object.keys(CATEGORY_ICONS).filter((k) => CATEGORY_ICONS[k].group === 'food').length).toBeGreaterThanOrEqual(8);
    expect(CATEGORY_ICON_KEYS).toEqual(expect.arrayContaining(['salad', 'bath', 'trophy', 'dog', 'banknote', 'folder']));
  });
});
