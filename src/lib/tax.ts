/** One cart line, with the discount that is on this dish only. */
export interface TaxLine {
  totalInCents: number;
  discountInCents: number;
  taxRatePercent: number;
}

/** Dishes from a POS menu have the POS's own rate. Everything else has the restaurant's rate. */
export function taxRateForDish(
  restaurant: { posEnabled?: boolean; taxRatePercent?: number },
  dish: { externalId?: string | null; taxRatePercent?: number },
): number {
  const rate = restaurant.posEnabled && dish.externalId ? dish.taxRatePercent : restaurant.taxRatePercent;
  return rate ?? 0;
}

/**
 * Tax on the cart: once for each rate, after discounts. A discount on the whole
 * order is shared over the rates in proportion, lowest rate first.
 *
 * Copy of computeOrderTaxes in courier-api/src/tax/order-tax.ts, which decides
 * what is charged. Keep them equal, or guests see another total than they pay.
 */
export function computeTaxInCents(lines: TaxLine[], orderDiscountInCents: number): number {
  const netByRate = new Map<number, number>();
  for (const line of lines) {
    const net = line.totalInCents - line.discountInCents;
    netByRate.set(line.taxRatePercent, (netByRate.get(line.taxRatePercent) ?? 0) + net);
  }
  const rates = [...netByRate].sort(([a], [b]) => a - b);
  const total = rates.reduce((sum, [, net]) => sum + net, 0);
  if (total === 0) return 0;

  let netSoFar = 0;
  let given = 0;
  let tax = 0;
  for (const [percent, net] of rates) {
    netSoFar += net;
    const discount = Math.floor((orderDiscountInCents * netSoFar) / total) - given;
    given += discount;
    tax += Math.round(((net - discount) * Math.round(percent * 1000)) / 100_000);
  }
  return tax;
}
