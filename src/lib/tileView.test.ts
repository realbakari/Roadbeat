import { describe, expect, it } from 'vitest'
import { metresPerPixel, scaleBar, tilePoint, tileView } from './tileView'

describe('tilePoint', () => {
  it('puts 0,0 at the middle of the world', () => {
    expect(tilePoint(0, 0, 1)).toEqual({ x: 1, y: 1 })
  })
})

describe('tileView', () => {
  it('covers the box and centres the point in it', () => {
    const at: [number, number] = [153.0243, -27.4512]
    const tiles = tileView(at, 17, 400, 220)
    const p = tilePoint(at[0], at[1], 17)
    // The tile holding the point sits so the point lands at the box's centre.
    const home = tiles.find((t) => t.x === Math.floor(p.x) && t.y === Math.floor(p.y))!
    expect(home.left + (p.x % 1) * 256).toBeCloseTo(200, 0)
    expect(home.top + (p.y % 1) * 256).toBeCloseTo(110, 0)
    // Every pixel of the box is under a tile.
    expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0)
    expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(0)
    expect(Math.max(...tiles.map((t) => t.left + 256))).toBeGreaterThanOrEqual(400)
    expect(Math.max(...tiles.map((t) => t.top + 256))).toBeGreaterThanOrEqual(220)
  })
})

describe('scale', () => {
  it('gives about 1 m a pixel at zoom 17 in Brisbane', () => {
    expect(metresPerPixel(-27.45, 17)).toBeCloseTo(1.06, 2)
  })

  it('picks a round length that fits', () => {
    expect(scaleBar(-27.45, 17, 120)).toEqual({ metres: 100, px: 94, label: '100 m' })
    expect(scaleBar(-27.45, 12, 120).label).toBe('2 km')
  })
})
