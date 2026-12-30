import { describe, expect, it } from 'vitest';
import { computeTaxInCents, taxRateForDish } from './tax';

const line = (totalInCents: number, taxRatePercent: number, discountInCents = 0) => ({
  totalInCents,
  taxRatePercent,
  discountInCents,
});

describe('computeTaxInCents', () => {
  it('taxes each rate once, after discounts', () => {
    expect(computeTaxInCents([line(10, 5), line(10, 5), line(10, 5)], 0)).toBe(2);
    expect(computeTaxInCents([line(2600, 5), line(1300, 15)], 300)).toBe(120 + 180);
    expect(computeTaxInCents([line(1000, 15, 500), line(1000, 5)], 0)).toBe(75 + 50);
    expect(computeTaxInCents([], 0)).toBe(0);
  });
});

describe('taxRateForDish', () => {
  it("uses the dish's rate only for a POS menu", () => {
    const pos = { posEnabled: true, taxRatePercent: 5 };
    expect(taxRateForDish(pos, { externalId: 'xp-1', taxRatePercent: 12 })).toBe(12);
    expect(taxRateForDish(pos, { externalId: null, taxRatePercent: 0 })).toBe(5);
    expect(taxRateForDish({ ...pos, posEnabled: false }, { externalId: 'xp-1', taxRatePercent: 12 })).toBe(5);
  });
});
