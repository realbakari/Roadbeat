import { describe, expect, it } from 'vitest'
import { mapStatus } from './mapStatus'

// 2026-12-11 19:14:33 AEST
const read = Date.parse('2026-12-11T09:14:33Z')

describe('mapStatus', () => {
  it('gives the count, publisher and read time in AEST', () => {
    expect(mapStatus(514, read, null, read + 20_000)).toEqual({
      source: '514 events shown · QLDTraffic',
      read: 'Read 19:14:33 AEST · just now',
      stale: false,
    })
  })

  it('says stale in words once the last read is overdue', () => {
    const s = mapStatus(1, read, null, read + 5 * 60_000)
    expect(s.source).toBe('1 event shown · QLDTraffic')
    expect(s.read).toBe('Stale · last read 19:14:33 AEST · 5 minutes ago')
    expect(s.stale).toBe(true)
  })

  it('keeps the last count but marks it stale after a failed read', () => {
    const s = mapStatus(1200, read, 'HTTP 502', read + 30_000)
    expect(s.source).toBe('1,200 events shown · QLDTraffic')
    expect(s.stale).toBe(true)
  })

  it('never shows a count before the first good read', () => {
    expect(mapStatus(0, null, null, read)).toEqual({ source: 'QLDTraffic', read: 'Reading the feed…', stale: false })
    expect(mapStatus(0, null, 'HTTP 502', read).read).toBe("Couldn't read the feed")
  })
})
