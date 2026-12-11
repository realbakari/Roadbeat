import { describe, expect, it } from 'vitest'
import type { SentinelPass } from './sentinelLook'
import { globeImageDate, northOf, passTicks, ringsBounds, sceneCorners } from './lookView'

const pass = (iso: string, cloud: number): SentinelPass => ({ collection: 'ga_s2cm_ard_3', satellite: 'Sentinel-2C', at: Date.parse(iso), cloud, orbit: 'descending', footprints: [] })

describe('sceneCorners', () => {
  it('centres the box on the point, north up', () => {
    const [tl, tr, br, bl] = sceneCorners([153.0243, -27.4512], 5120, 5120)
    expect((tl[0] + tr[0]) / 2).toBeCloseTo(153.0243, 6)
    expect(tl[1]).toBeGreaterThan(bl[1])
    expect(tl[0]).toBeLessThan(tr[0])
    expect(br).toEqual([tr[0], bl[1]])
    // 5120 Mercator metres at 27.45°S is about 4.54 km on the ground, about 0.046° of longitude.
    expect(tr[0] - tl[0]).toBeCloseTo(0.046, 3)
  })
  it('keeps the latitude centre in Mercator, not degrees', () => {
    const [tl, , , bl] = sceneCorners([0, 0], 1000, 1000)
    expect(tl[1]).toBeCloseTo(-bl[1], 9)
  })
})

describe('passTicks', () => {
  const now = Date.parse('2026-12-11T00:00:00Z')
  it('places passes oldest first along the window and marks clear ones', () => {
    const ticks = passTicks([pass('2026-12-10T00:00:00Z', 80), pass('2026-11-26T00:00:00Z', 10)], now, 30)
    expect(ticks.map((t) => t.x)).toEqual([0.5, 29 / 30])
    expect(ticks.map((t) => t.clear)).toEqual([true, false])
  })
  it('leaves out passes outside the window', () => {
    expect(passTicks([pass('2026-10-01T00:00:00Z', 0)], now, 30)).toEqual([])
  })
})

describe('globeImageDate', () => {
  const now = Date.parse('2026-12-11T03:00:00Z')
  it("uses the pass's own UTC day", () => expect(globeImageDate(Date.parse('2026-12-06T00:04:00Z'), now)).toBe('2026-12-06'))
  it('falls back to yesterday for a pass from today', () => expect(globeImageDate(Date.parse('2026-12-10T23:54:00Z'), now)).toBe('2026-12-10'))
})

describe('ringsBounds and northOf', () => {
  const tile: [number, number][] = [[152, -27], [153, -27], [153, -28], [152, -28], [152, -27]]
  it('boxes the rings', () => {
    expect(ringsBounds([tile])).toEqual([152, -28, 153, -27])
    expect(ringsBounds([])).toBeNull()
  })
  it('keeps the part north of the line', () => {
    const half = northOf(tile, -27.5)
    expect(ringsBounds([half])).toEqual([152, -27.5, 153, -27])
  })
  it('is everything above the tile and nothing below it', () => {
    expect(ringsBounds([northOf(tile, -29)])).toEqual([152, -28, 153, -27])
    expect(northOf(tile, -26)).toEqual([])
  })
})
