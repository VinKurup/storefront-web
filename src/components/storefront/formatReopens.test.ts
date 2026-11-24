import { describe, expect, it } from 'vitest'
import { formatReopens } from './formatReopens'

// UTC-6 year-round in every tzdata version. Edmonton is too since 2026, but
// only in tzdata >= 2026c, so using it would make this test depend on the
// Node version running it.
const TZ = 'America/Regina'

describe('formatReopens', () => {
  it('returns null for missing or invalid input', () => {
    expect(formatReopens(undefined, TZ)).toBeNull()
    expect(formatReopens('not-a-date', TZ)).toBeNull()
  })

  it("uses the restaurant's clock, not the viewer's", () => {
    // 11:00 restaurant time (UTC-6) on Wed Nov 25, 2026.
    const opens = '2026-11-25T17:00:00Z'
    // 23:00 Tue Nov 24 restaurant time, but already Wed in UTC/Toronto.
    const now = new Date('2026-11-25T05:00:00Z')
    expect(formatReopens(opens, TZ, now)).toMatch(/^tomorrow at 11:00/)
  })

  it('says today when it reopens later the same restaurant day', () => {
    const now = new Date('2026-11-25T15:00:00Z') // 09:00 restaurant time
    expect(formatReopens('2026-11-25T17:00:00Z', TZ, now)).toMatch(/^today at 11:00/)
  })

  it('uses a weekday within the week and a date beyond it', () => {
    const now = new Date('2026-11-25T15:00:00Z') // Wed
    expect(formatReopens('2026-11-27T17:00:00Z', TZ, now)).toMatch(/^Fri at 11:00/)
    expect(formatReopens('2026-12-10T17:00:00Z', TZ, now)).toMatch(/^Dec 10 at 11:00/)
  })
})
