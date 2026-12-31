/** `id` is the POS's own, or null for the restaurant's rate. */
export interface DishTax {
  id: string | null;
  name: string;
  percent: number;
}

/** One cart line, with the discount that is on this dish only. */
export interface TaxLine {
  totalInCents: number;
  discountInCents: number;
  taxes: DishTax[];
}

/** Dishes from a POS menu have the POS's own taxes. Everything else has the restaurant's rate. */
export function taxesForDish(
  restaurant: { posEnabled?: boolean; taxRatePercent?: number },
  dish: { externalId?: string | null; taxes?: DishTax[] },
): DishTax[] {
  if (restaurant.posEnabled && dish.externalId) return dish.taxes ?? [];
  return restaurant.taxRatePercent ? [{ id: null, name: 'Tax', percent: restaurant.taxRatePercent }] : [];
}

function splitInProportion(amount: number, weights: number[]): number[] {
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total === 0) return weights.map(() => 0);
  const parts = weights.map((w) => Math.floor((amount * w) / total));
  const lost = weights.map((w) => (amount * w) % total);
  const left = amount - parts.reduce((sum, p) => sum + p, 0);
  const byLoss = weights.map((_, i) => i).sort((a, b) => lost[b] - lost[a]);
  for (const i of byLoss.slice(0, left)) parts[i]++;
  return parts;
}

/**
 * Tax on the cart: once for each tax, after discounts. A discount on the whole
 * order is shared between the groups of dishes that have exactly the same taxes.
 *
 * Copy of computeOrderTaxes in courier-api/src/tax/order-tax.ts, which decides
 * what is charged. Keep them equal, or guests see another total than they pay.
 */
export function computeTaxInCents(lines: TaxLine[], orderDiscountInCents: number): number {
  const groups = new Map<string, { taxes: DishTax[]; net: number }>();
  for (const { taxes, totalInCents, discountInCents } of lines) {
    const key = JSON.stringify(taxes.map((t) => t.id).sort());
    const group = groups.get(key) ?? { taxes, net: 0 };
    group.net += totalInCents - discountInCents;
    groups.set(key, group);
  }
  const discounts = splitInProportion(
    orderDiscountInCents,
    [...groups.values()].map((g) => g.net),
  );

  const byTax = new Map<string | null, { percent: number; taxable: number }>();
  [...groups.values()].forEach(({ taxes, net }, i) => {
    for (const { id, percent } of taxes) {
      const entry = byTax.get(id) ?? { percent, taxable: 0 };
      entry.taxable += net - discounts[i];
      byTax.set(id, entry);
    }
  });
  return [...byTax.values()].reduce(
    (sum, { percent, taxable }) => sum + Math.round((taxable * Math.round(percent * 1000)) / 100_000),
    0,
  );
}
