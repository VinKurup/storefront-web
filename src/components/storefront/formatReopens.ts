/**
 * Friendly "reopens X" label for the storefront's closed state. ISO timestamp
 * in, short relative-or-absolute string out, in the restaurant's timezone (not
 * the viewer's), so "today"/"tomorrow" and the time match the restaurant's clock. Returns null if the input is
 * missing so callers can omit the segment entirely.
 *
 * Examples:
 *   "today at 9:00 AM"
 *   "tomorrow at 11:00 AM"
 *   "Fri at 10:00 AM"
 *   "Jul 1 at 9:00 AM"
 */
export function formatReopens(
  opensAtIso: string | undefined,
  timeZone: string,
  now: Date = new Date(),
): string | null {
  if (!opensAtIso) return null
  const opens = new Date(opensAtIso)
  if (Number.isNaN(opens.getTime())) return null

  // Calendar day in the restaurant's timezone, as a UTC midnight timestamp, so
  // the day difference ignores the viewer's own timezone.
  const dayOf = (d: Date) => {
    const ymd = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
    return Date.parse(`${ymd}T00:00:00Z`)
  }
  const days = Math.round((dayOf(opens) - dayOf(now)) / (24 * 60 * 60 * 1000))

  const time = opens.toLocaleTimeString(undefined, { timeZone, hour: 'numeric', minute: '2-digit' })

  if (days <= 0) return `today at ${time}`
  if (days === 1) return `tomorrow at ${time}`
  if (days < 7) {
    const weekday = opens.toLocaleDateString(undefined, { timeZone, weekday: 'short' })
    return `${weekday} at ${time}`
  }
  const date = opens.toLocaleDateString(undefined, { timeZone, month: 'short', day: 'numeric' })
  return `${date} at ${time}`
}
