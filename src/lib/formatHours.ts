import type { OperatingHour, DayOfWeek } from './api'

// Sunday-first week. Restaurant schedules that differ on weekends (the common
// case) group cleanly this way — "Sun–Thu / Fri–Sat" — instead of having
// Sunday stranded off the end of a Monday-first week.
const WEEK: { day: DayOfWeek; short: string }[] = [
  { day: 'SUNDAY', short: 'Sun' },
  { day: 'MONDAY', short: 'Mon' },
  { day: 'TUESDAY', short: 'Tue' },
  { day: 'WEDNESDAY', short: 'Wed' },
  { day: 'THURSDAY', short: 'Thu' },
  { day: 'FRIDAY', short: 'Fri' },
  { day: 'SATURDAY', short: 'Sat' },
]

/** "22:00" → "10PM", "00:00" → "12AM" (midnight), "12:00" → "12PM" (noon),
 *  "09:30" → "9:30AM". Minutes are dropped when zero. */
function formatTime(hhmm: string): string {
  const [hStr, mStr = '00'] = hhmm.split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm
  const period = h < 12 ? 'AM' : 'PM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  const mins = m ? `:${mStr.padStart(2, '0')}` : ''
  return `${hour12}${mins}${period}`
}

export interface HoursRow {
  label: string
  value: string
}

/**
 * Collapse weekly OperatingHour rows into a compact, human display, merging
 * consecutive days (Sunday-first) with identical hours into ranges:
 *   Sun–Thu: 11AM–10PM
 *   Fri–Sat: 11AM–12AM
 * Days with no row render as "Closed". When every day is open with the same
 * hours, returns a single "Every day" row. Returns [] when no day is open, so a
 * restaurant with hours unset shows nothing rather than a misleading block —
 * the caller falls back to location-only.
 */
export function formatOperatingHours(hours: OperatingHour[]): HoursRow[] {
  const byDay = new Map<DayOfWeek, OperatingHour>()
  for (const h of hours) {
    // First row per day wins — mirrors the availability service's findFirst.
    if (!byDay.has(h.dayOfWeek)) byDay.set(h.dayOfWeek, h)
  }
  if (byDay.size === 0) return []

  const cells = WEEK.map(({ day, short }) => {
    const h = byDay.get(day)
    const value = h ? `${formatTime(h.openTime)}–${formatTime(h.closeTime)}` : 'Closed'
    return { short, value }
  })

  if (cells.every((c) => c.value === 'Closed')) return []

  // Merge runs of consecutive days that share the same value.
  const rows: HoursRow[] = []
  let start = 0
  for (let i = 1; i <= cells.length; i++) {
    if (i < cells.length && cells[i].value === cells[start].value) continue
    const from = cells[start].short
    const to = cells[i - 1].short
    rows.push({ label: from === to ? from : `${from}–${to}`, value: cells[start].value })
    start = i
  }

  // Whole week open with identical hours → a single tidy "Every day" row.
  if (rows.length === 1 && rows[0].value !== 'Closed') {
    return [{ label: 'Every day', value: rows[0].value }]
  }
  return rows
}
