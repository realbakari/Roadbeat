import { describe, expect, it } from 'vitest'
import { roadEvent } from '../test/fixtures'
import { graticule, wallPoints } from './wallMap'

const at = (e: ReturnType<typeof roadEvent>, coordinates: [number, number]) => ({ ...e, geometry: { type: 'Point' as const, coordinates } })

describe('wallPoints', () => {
  it('puts each event at its published point, and labels only crashes and closures', () => {
    const crash = at(roadEvent(1, 'Bruce Highway', 'Gympie'), [152.66, -26.19])
    const works = at(roadEvent(2, 'Ipswich Road', 'Annerley', { event_type: 'Roadworks' }), [153.03, -27.51])
    const points = wallPoints([crash, works], 0).features
    expect(points.map((f) => f.geometry.coordinates)).toEqual([
      [152.66, -26.19],
      [153.03, -27.51],
    ])
    expect(points.map((f) => f.properties.label)).toEqual(['Bruce Highway', null])
  })

  it('leaves out an event with no published position', () => {
    expect(wallPoints([roadEvent(3, 'X', null)], 0).features).toEqual([])
  })
})

describe('wallPoints recent', () => {
  const NOW = Date.parse('2026-12-11T18:00:00+10:00')
  const updated = (iso: string | null) => {
    const e = at(roadEvent(4, 'Bruce Highway', 'Gympie'), [152.66, -26.19])
    return { ...e, properties: { ...e.properties, last_updated: iso } }
  }
  const recent = (iso: string | null) => wallPoints([updated(iso)], NOW).features[0].properties.recent

  it('marks an event QLDTraffic changed in the last 15 minutes, by its own time only', () => {
    expect(recent('2026-12-11T17:50:00+10:00')).toBe(true)
    expect(recent('2026-12-11T17:40:00+10:00')).toBe(false)
    expect(recent(null)).toBe(false)
    expect(recent('2026-12-11T18:30:00+10:00')).toBe(false)
  })
})

describe('graticule', () => {
  it('draws whole-step lines inside the bounds', () => {
    const lines = graticule([[137.6, -29.4], [142.1, -25.0]], 2).features.map((f) => f.geometry.coordinates[0])
    expect(lines).toEqual([
      [138, -29.4],
      [140, -29.4],
      [142, -29.4],
      [137.6, -28],
      [137.6, -26],
    ])
  })
})
