/**
 * Time-of-day availability check for a MenuCategory. Mirrors the helper in
 * courier-api/src/menu/menu-availability.ts so the customer storefront can
 * filter out-of-window categories without an extra round-trip. Pure.
 *
 * Window semantics: both null = always available. If from > to, the window
 * crosses midnight (e.g. "23:00"–"03:00" = late-night).
 */
export interface CategoryAvailability {
  availableFrom: string | null;
  availableTo: string | null;
  isActive: boolean;
}

export function isCategoryAvailableNow(
  category: CategoryAvailability,
  restaurantTimezone: string,
  now: Date = new Date(),
): boolean {
  if (!category.isActive) return false;
  if (!category.availableFrom || !category.availableTo) return true;
  const hhmm = currentHhmmInTimezone(now, restaurantTimezone);
  const { availableFrom: from, availableTo: to } = category;
  return from <= to ? hhmm >= from && hhmm < to : hhmm >= from || hhmm < to;
}

function currentHhmmInTimezone(now: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour === '24' ? '00' : hour}:${minute}`;
}
