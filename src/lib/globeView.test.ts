import { describe, expect, it } from 'vitest'
import type { TrafficEvent } from '../api/types'
import { parseEvents } from '../api/qldtrafficFeed'
import { globeEventPoints, typeCounts } from './globeView'

const feature = (id: number, type: string, geometry: unknown) => ({
  type: 'Feature',
  geometry,
  properties: { id, status: 'Published', published: null, source: null, url: '', event_type: type, event_subtype: null, event_due_to: null, impact: null, duration: null, event_priority: 'High', description: null, advice: null, information: null, road_summary: { road_name: `Road ${id}`, locality: 'Herston', postcode: '4006', local_government_area: 'Brisbane', district: 'Metropolitan' }, last_updated: null, next_inspection: null, web_link: null },
})
const events: TrafficEvent[] = parseEvents({
  type: 'FeatureCollection',
  features: [feature(1, 'Crash', { type: 'Point', coordinates: [153, -27] }), feature(2, 'Flooding', { type: 'Point', coordinates: [146, -20] }), feature(3, 'Flooding', null)],
}).events

describe('globeEventPoints', () => {
  it('puts each event at its published point and leaves out ones without geometry', () => {
    const fc = globeEventPoints(events)
    expect(fc.features.map((f) => [f.properties.id, f.geometry.coordinates])).toEqual([[1, [153, -27]], [2, [146, -20]]])
    expect(fc.features[0].properties).toMatchObject({ title: 'Road 1', type: 'Crash', rank: 1 })
  })
  it('leaves out hidden types', () => expect(globeEventPoints(events, new Set(['Flooding'])).features.map((f) => f.properties.id)).toEqual([1]))
})

describe('typeCounts', () => {
  it('counts every published event by type, including ones with no point', () => {
    const c = typeCounts(events)
    expect(c.find((x) => x.type === 'Flooding')?.count).toBe(events.filter((e) => e.properties.event_type === 'Flooding').length)
    expect(c.find((x) => x.type === 'Congestion')?.count).toBe(0)
  })
})
