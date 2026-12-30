import type { IsOpenResult, MenuCategory } from './api';

/**
 * Marks what the restaurant's POS says is out of stock on the (cached) menu.
 * Options that are out disappear. A dish with too few options left for a
 * required choice is out of stock too.
 */
export function applyStock(categories: MenuCategory[], outOfStock: IsOpenResult['outOfStock']): MenuCategory[] {
  if (!outOfStock || (outOfStock.dishIds.length === 0 && outOfStock.optionIds.length === 0)) return categories;
  const dishesOut = new Set(outOfStock.dishIds);
  const optionsOut = new Set(outOfStock.optionIds);
  return categories.map((category) => ({
    ...category,
    items: category.items.map((entry) => {
      const { item } = entry;
      const modifierGroups = item.modifierGroups.map((g) => ({
        ...g,
        group: {
          ...g.group,
          modifiers: g.group.modifiers.filter((m) => !m.externalId || !optionsOut.has(m.externalId)),
        },
      }));
      const isOut =
        (!!item.externalId && dishesOut.has(item.externalId)) ||
        modifierGroups.some(({ group }) => group.modifiers.length < group.minSelections);
      return { ...entry, item: { ...item, modifierGroups, status: isOut ? 'OUT_OF_STOCK' : item.status } };
    }),
  }));
}
