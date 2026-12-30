/** Used unless the restaurant's POS sets its own time. Must match ASAP_PICKUP_MINUTES in courier-api (payments/pickup-time.ts). */
export const ASAP_PICKUP_MINUTES = 20;
const SLOT_MINUTES = 15;

export interface PickupSlot {
  /** ISO instant sent to the API as scheduledFor. */
  value: string;
  /** "6:15 PM" in the restaurant's timezone. */
  label: string;
}

/**
 * Pickup slots for later today: every 15 min from (now + minMinutes, rounded up)
 * through closing time. Empty when closed or closing sooner than that.
 */
export function buildPickupSlots(
  now: Date,
  closesAt: string | undefined,
  timezone: string,
  minMinutes = ASAP_PICKUP_MINUTES,
): PickupSlot[] {
  if (!closesAt) return [];
  const close = new Date(closesAt).getTime();
  const step = SLOT_MINUTES * 60_000;
  const earliest = now.getTime() + minMinutes * 60_000;
  const fmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: timezone });
  const slots: PickupSlot[] = [];
  for (let t = Math.ceil(earliest / step) * step; t <= close; t += step) {
    const d = new Date(t);
    slots.push({ value: d.toISOString(), label: fmt.format(d) });
  }
  return slots;
}
