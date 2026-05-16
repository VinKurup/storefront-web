/**
 * Friendly "reopens X" label for the storefront's closed state. ISO timestamp
 * in, short relative-or-absolute string out. Returns null if the input is
 * missing so callers can omit the segment entirely.
 *
 * Examples:
 *   "today at 9:00 AM"
 *   "tomorrow at 11:00 AM"
 *   "Fri at 10:00 AM"
 *   "Jul 1 at 9:00 AM"
 */
export function formatReopens(opensAtIso: string | undefined): string | null {
  if (!opensAtIso) return null
  const now = new Date()
  const opens = new Date(opensAtIso)
  if (Number.isNaN(opens.getTime())) return null

  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const days = Math.round(
    (startOfDay(opens).getTime() - startOfDay(now).getTime()) / (24 * 60 * 60 * 1000),
  )

  const time = opens.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

  if (days <= 0) return `today at ${time}`
  if (days === 1) return `tomorrow at ${time}`
  if (days < 7) {
    const weekday = opens.toLocaleDateString(undefined, { weekday: 'short' })
    return `${weekday} at ${time}`
  }
  const date = opens.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return `${date} at ${time}`
}
