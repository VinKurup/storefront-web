import { describe, expect, it } from 'vitest';
import type { MenuCategory } from './api';
import { applyStock } from './stock';

const option = (externalId: string) => ({ id: externalId, externalId });
const menu = [
  {
    id: 'c1',
    items: [
      {
        item: {
          externalId: 'pho',
          status: 'ACTIVE',
          modifierGroups: [
            { group: { minSelections: 1, modifiers: [option('regular'), option('large')] } },
            { group: { minSelections: 0, modifiers: [option('beef')] } },
          ],
        },
      },
      { item: { externalId: 'rolls', status: 'ACTIVE', modifierGroups: [] } },
    ],
  },
] as unknown as MenuCategory[];
const statuses = (dishIds: string[], optionIds: string[]) =>
  applyStock(menu, { dishIds, optionIds })[0].items.map((i) => i.item.status);

describe('applyStock', () => {
  it('marks dishes that are out', () => {
    expect(statuses(['rolls', 'not-on-menu'], [])).toEqual(['ACTIVE', 'OUT_OF_STOCK']);
    expect(applyStock(menu, undefined)).toBe(menu);
  });

  it('hides options that are out, and the dish once a required choice is impossible', () => {
    const [pho] = applyStock(menu, { dishIds: [], optionIds: ['large', 'beef'] })[0].items;
    expect(pho.item.modifierGroups.map((g) => g.group.modifiers.map((m) => m.id))).toEqual([['regular'], []]);
    expect(pho.item.status).toBe('ACTIVE');
    expect(statuses([], ['large', 'regular'])).toEqual(['OUT_OF_STOCK', 'ACTIVE']);
  });
});
