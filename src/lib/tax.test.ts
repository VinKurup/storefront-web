import { describe, expect, it } from 'vitest';
import { computeTaxInCents, type DishTax, taxesForDish } from './tax';

const gst = { id: 'gst', name: 'GST', percent: 5 };
const pst = { id: 'pst', name: 'PST', percent: 7 };
const line = (totalInCents: number, taxes: DishTax[], discountInCents = 0) => ({
  totalInCents,
  taxes,
  discountInCents,
});

describe('computeTaxInCents', () => {
  it('works out each tax once, after discounts', () => {
    expect(computeTaxInCents([line(10, [gst]), line(10, [gst]), line(10, [gst])], 0)).toBe(2);
    expect(computeTaxInCents([line(1500, [gst, pst]), line(600, [gst])], 0)).toBe(105 + 105);
    expect(computeTaxInCents([line(1000, [pst], 500), line(1000, [gst])], 0)).toBe(35 + 50);
    expect(computeTaxInCents([], 0)).toBe(0);
  });

  it('gives the leftover cent of an order discount to the group that lost the most', () => {
    // Shares of 166.67 and 333.33: the taxed dish gets 167 off. At 100% the tax shows the taxable amount.
    const all = [{ id: 'a', name: 'A', percent: 100 }];
    expect(computeTaxInCents([line(1000, all), line(2000, [])], 500)).toBe(1000 - 167);
  });
});

describe('taxesForDish', () => {
  it("uses the dish's taxes only for a POS menu", () => {
    const pos = { posEnabled: true, taxRatePercent: 5 };
    const own = [{ id: null, name: 'Tax', percent: 5 }];
    expect(taxesForDish(pos, { externalId: 'xp-1', taxes: [gst, pst] })).toEqual([gst, pst]);
    expect(taxesForDish(pos, { externalId: 'xp-1', taxes: [] })).toEqual([]);
    expect(taxesForDish(pos, { externalId: null, taxes: [] })).toEqual(own);
    expect(taxesForDish({ ...pos, posEnabled: false }, { externalId: 'xp-1', taxes: [pst] })).toEqual(own);
    expect(taxesForDish({ taxRatePercent: 0 }, {})).toEqual([]);
  });
});
