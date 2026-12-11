import type { Feature, FeatureCollection, LineString, Point } from 'geojson'
import type { TrafficEvent } from '../api/types.js'
import { eventMarkerPoints } from './eventAnchor.js'
import { typeMeta } from './eventMeta.js'
import { isClosure } from './eventStatus.js'

/** Queensland, west to east and south to north, with a little sea around it, for the wall map's view. */
export const QLD_BOUNDS: [[number, number], [number, number]] = [
  [137.6, -29.4],
  [154.0, -9.0],
]

export interface WallPointProps {
  id: number
  /** QLDTraffic's event type, coloured as on the main map. */
  type: string
  color: string
  closure: boolean
  /** The road QLDTraffic names, for closures and crashes, which are labelled on the map. */
  label: string | null
  /** QLDTraffic published or updated it within `RECENT_MS` of now, so the wall map rings it. */
  recent: boolean
}

/** How long after QLDTraffic publishes or updates an event the wall map rings it. */
export const RECENT_MS = 15 * 60_000

/**
 * One point per published marker position of each event, as the main map pins
 * them (`eventMarkerPoints()`): never a point Roadbeat works out itself.
 * Closures and crashes carry their road name as a label, and an event
 * QLDTraffic changed in the last 15 minutes is marked recent.
 */
export function wallPoints(events: TrafficEvent[], now: number): FeatureCollection<Point, WallPointProps> {
  return {
    type: 'FeatureCollection',
    features: events.flatMap((e) => {
      const p = e.properties
      const closure = isClosure(e)
      const labelled = closure || p.event_type === 'Crash'
      // The feed's own time; an event with neither time published is never rung.
      const changed = Date.parse(p.last_updated ?? p.published ?? '')
      const recent = !Number.isNaN(changed) && now - changed >= 0 && now - changed <= RECENT_MS
      return eventMarkerPoints(e).map(
        (at): Feature<Point, WallPointProps> => ({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: at },
          properties: { id: p.id, type: p.event_type, color: typeMeta(p.event_type).color, closure, label: labelled ? (p.road_summary?.road_name ?? null) : null, recent },
        }),
      )
    }),
  }
}

/** Lines of longitude and latitude every `step` degrees across the bounds, for the map's grid. */
export function graticule([[w, s], [e, n]]: [[number, number], [number, number]], step: number): FeatureCollection<LineString> {
  const from = (a: number) => Math.ceil(a / step) * step
  const lines: Feature<LineString>[] = []
  for (let x = from(w); x <= e; x += step) lines.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[x, s], [x, n]] } })
  for (let y = from(s); y <= n; y += step) lines.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[w, y], [e, y]] } })
  return { type: 'FeatureCollection', features: lines }
}
