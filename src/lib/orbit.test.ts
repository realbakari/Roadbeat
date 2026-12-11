import { describe, expect, it } from 'vitest'
import { keptElements, parseElements } from '../api/celestrak'
import { bearing, destination, headingAt, elementsFor, groundSamples, orbit, passesOver, sampleAtLat, swathEnds, swathRibbon, trackLines } from './orbit'

// CelesTrak's answer on 11 Dec 2026.
const TEXT = `SENTINEL-2A             
1 40697U 15028A   26345.20752961  .00000003  00000+0  17838-4 0  9997
2 40697  98.5651  57.4596 0001234  94.1736 265.9588 14.30823456599044
SENTINEL-2C             
1 60989U 24157A   26344.95574833  .00000097  00000+0  53554-4 0  9995
2 60989  98.5702  57.2089 0001174 109.4393 250.6917 14.30820584118261
`

describe('parseElements', () => {
  it('reads each set and names it as the catalogue does', () => {
    const all = parseElements(TEXT)
    expect(all.map((e) => e.name)).toEqual(['Sentinel-2A', 'Sentinel-2C'])
    expect(elementsFor(all, 'Sentinel-2C')?.line1.slice(2, 7)).toBe('60989')
    expect(elementsFor(all, 'Sentinel-2B')).toBeNull()
  })
  it('drops malformed sets and non-text', () => {
    expect(parseElements('SENTINEL-2A\n1 40697U short\n2 40697 short')).toEqual([])
    expect(parseElements(null)).toEqual([])
  })
})

describe('orbit', () => {
  const c = parseElements(TEXT)[1]
  it("puts Sentinel-2C over Brisbane's tile when DEA says it imaged it", () => {
    // DEA's catalogue: Sentinel-2C imaged Herston, Brisbane on 10 Dec 2026 at 23:54 UTC (11 Dec, 9:54 am AEST).
    const at = Date.parse('2026-12-10T23:54:00Z')
    const samples = groundSamples(c, at - 5 * 60_000, at + 5 * 60_000, 2000)
    const over = sampleAtLat(samples, -27.45)
    expect(over).not.toBeNull()
    // The swath is 290 km wide, so the ground track passes within about 1.5° of longitude of anything it images.
    expect(Math.abs((over?.lng ?? 0) - 153.02)).toBeLessThan(1.6)
    expect(Math.abs((over?.t ?? 0) - at)).toBeLessThan(90_000)
    expect(over?.km).toBeGreaterThan(770)
    expect(over?.km).toBeLessThan(810)
    // A daytime pass runs north to south.
    expect(samples[0].lat).toBeGreaterThan(samples[samples.length - 1].lat)
  })
  it('cuts the track at the 180° meridian', () => {
    const now = Date.parse('2026-12-11T00:00:00Z')
    const lines = trackLines(groundSamples(c, now, now + 100 * 60_000, 30_000))
    expect(lines.length).toBeGreaterThan(1)
    for (const l of lines) for (let i = 1; i < l.length; i++) expect(Math.abs(l[i][0] - l[i - 1][0])).toBeLessThan(180)
  })
  it('gives a point for any time', () => expect(orbit(c)(Date.parse('2026-12-11T00:00:00Z'))?.lat).toBeTypeOf('number'))
})

describe('swath and passes', () => {
  const c = parseElements(TEXT)[1]
  const at = Date.parse('2026-12-10T23:54:00Z')
  const samples = groundSamples(c, at - 5 * 60_000, at + 5 * 60_000, 2000)
  it('measures bearings and distances on the sphere', () => {
    expect(bearing([0, 0], [0, 1])).toBeCloseTo(0, 6)
    expect(bearing([0, 0], [1, 0])).toBeCloseTo(90, 6)
    expect(destination([0, 0], 0, 111.195)[1]).toBeCloseTo(1, 3)
  })
  it('makes the strip 290 km wide, across the direction of travel', () => {
    const ends = swathEnds(samples, 100)
    expect(ends).not.toBeNull()
    if (!ends) return
    const [l, r] = ends
    // The track runs roughly south, so the strip runs roughly east to west.
    expect(Math.abs(l[0] - r[0])).toBeGreaterThan(2.5)
    expect(Math.abs(l[1] - r[1])).toBeLessThan(0.6)
    expect(swathRibbon(samples, 0, 50).length).toBe(102)
    expect(swathRibbon(samples, 5, 5)).toEqual([])
  })
  it("finds the pass DEA's catalogue records over Herston", () => {
    const passes = passesOver(c, [153.0243, -27.4512], Date.parse('2026-12-10T12:00:00Z'), 1)
    expect(passes.length).toBe(1)
    expect(Math.abs(passes[0].t - at)).toBeLessThan(90_000)
    expect(passes[0].offTrackKm).toBeLessThan(145)
  })
})

describe('keptElements', () => {
  const now = Date.parse('2026-12-11T10:00:00Z')
  it('reuses an answer under two hours old', () => expect(keptElements(JSON.stringify({ at: now - 60 * 60_000, text: TEXT }), now)?.length).toBe(2))
  it('drops an old, future, empty or broken one', () => {
    expect(keptElements(JSON.stringify({ at: now - 3 * 60 * 60_000, text: TEXT }), now)).toBeNull()
    expect(keptElements(JSON.stringify({ at: now + 1000, text: TEXT }), now)).toBeNull()
    expect(keptElements(JSON.stringify({ at: now, text: '' }), now)).toBeNull()
    expect(keptElements('{', now)).toBeNull()
    expect(keptElements(null, now)).toBeNull()
  })
})

describe('headingAt', () => {
  it('points a daytime Sentinel-2 pass roughly south-south-west', () => {
    const c = parseElements(TEXT)[1]
    const at = Date.parse('2026-12-10T23:54:00Z')
    const samples = groundSamples(c, at - 60_000, at + 60_000, 2000)
    const h = headingAt(samples, 30)
    expect(h).toBeGreaterThan(185)
    expect(h).toBeLessThan(205)
    expect(headingAt([], 0)).toBe(180)
  })
})
