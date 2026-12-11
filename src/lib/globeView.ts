import type { TrafficEvent } from '../api/types'
import { eventAnchor } from './eventAnchor'
import { EVENT_TYPES, priorityRank, typeMeta } from './eventMeta'
import { isClosure } from './eventStatus'
import { eventTitle } from './eventText'

// The standalone globe's event points and counts, from QLDTraffic's events as published.

export interface GlobeEventProps {
  id: number
  title: string
  type: string
  color: string
  /** QLDTraffic's own "road closed" meaning (isClosure), drawn with a ring as well as said in words. */
  closed: boolean
  /** 0 for Red Alert down to 3 for Low, so serious events draw on top. */
  rank: number
}

/** One point per event at its published anchor; events without readable geometry are left out, and `hidden` types too. */
export function globeEventPoints(events: TrafficEvent[], hidden: ReadonlySet<string> = new Set()): GeoJSON.FeatureCollection<GeoJSON.Point, GlobeEventProps> {
  const features: GeoJSON.Feature<GeoJSON.Point, GlobeEventProps>[] = []
  for (const e of events) {
    const at = eventAnchor(e)
    const meta = typeMeta(e.properties.event_type)
    if (!at || hidden.has(meta.type)) continue
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: at },
      properties: { id: e.properties.id, title: eventTitle(e), type: meta.type, color: meta.color, closed: isClosure(e), rank: priorityRank(e.properties.event_priority) },
    })
  }
  return { type: 'FeatureCollection', features }
}

/** How many events of each type, in the app's own type order, with the type's label and colour. */
export function typeCounts(events: TrafficEvent[]): { type: string; label: string; color: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const e of events) {
    const t = typeMeta(e.properties.event_type).type
    counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  return EVENT_TYPES.map((m) => ({ type: m.type, label: m.label, color: m.color, count: counts.get(m.type) ?? 0 }))
}
