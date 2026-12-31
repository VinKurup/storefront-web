import { describe, it, expect } from 'vitest';
import { buildPickupSlots } from './pickup-slots';

const TZ = 'America/Toronto';

describe('buildPickupSlots', () => {
  it('starts at now + 20 rounded up to 15 min and ends at close', () => {
    // 12:03 Toronto → earliest 12:23 → first slot 12:30; close 13:30.
    const slots = buildPickupSlots(new Date('2026-11-03T17:03:00Z'), '2026-11-03T18:30:00Z', TZ);
    expect(slots.map((s) => s.label)).toEqual(['12:30 PM', '12:45 PM', '1:00 PM', '1:15 PM', '1:30 PM']);
    expect(slots[0].value).toBe('2026-11-03T17:30:00.000Z');
  });

  it("starts later when the restaurant's POS needs more time", () => {
    const slots = buildPickupSlots(new Date('2026-11-03T17:03:00Z'), '2026-11-03T18:30:00Z', TZ, 45);
    expect(slots.map((s) => s.label)).toEqual(['1:00 PM', '1:15 PM', '1:30 PM']);
  });

  it('is empty when closed or closing within 20 min', () => {
    expect(buildPickupSlots(new Date('2026-11-03T17:00:00Z'), undefined, TZ)).toEqual([]);
    expect(buildPickupSlots(new Date('2026-11-03T17:00:00Z'), '2026-11-03T17:10:00Z', TZ)).toEqual([]);
  });
});
