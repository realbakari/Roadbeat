import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource, StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { TrafficEvent } from '../api/types'
import { brisbaneClock, brisbaneClockSeconds } from '../lib/aest'
import { typeMeta } from '../lib/eventMeta'
import { isClosure } from '../lib/eventStatus'
import { graticule, QLD_BOUNDS, wallPoints } from '../lib/wallMap'

maplibregl.setWorkerUrl(workerUrl)

const TILES = 'https://tiles.openfreemap.org/planet'

/** Room for the panels over the map's corners on a wide screen (xl, 1280px), so they don't cover Queensland. */
const padding = () => (matchMedia('(min-width: 1280px)').matches ? { top: 24, bottom: 24, left: 320, right: 350 } : 24)
const FONT = ['Noto Sans Regular']

/**
 * A plain, dark map of Queensland for the dashboard's wall look: land and sea as
 * two near-blacks, state borders, highways and towns as hairlines and small
 * labels, and a degree grid. No basemap colour competes with the events.
 */
function wallStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: { type: 'vector', url: TILES, attribution: 'OpenFreeMap © OpenStreetMap contributors' },
      grid: { type: 'geojson', data: graticule(QLD_BOUNDS, 2) },
      events: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': '#17191d' } },
      { id: 'sea', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': '#050506', 'fill-antialias': false } },
      { id: 'grid', type: 'line', source: 'grid', paint: { 'line-color': '#ffffff', 'line-opacity': 0.07, 'line-width': 1 } },
      {
        id: 'state-border',
        type: 'line',
        source: 'omt',
        'source-layer': 'boundary',
        filter: ['all', ['<=', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        paint: { 'line-color': '#ffffff', 'line-opacity': 0.35, 'line-width': 0.8, 'line-dasharray': [3, 2] },
      },
      {
        id: 'highways',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary']]],
        paint: { 'line-color': '#ffffff', 'line-opacity': 0.12, 'line-width': 0.6 },
      },
      {
        id: 'towns',
        type: 'symbol',
        source: 'omt',
        'source-layer': 'place',
        filter: ['in', ['get', 'class'], ['literal', ['city', 'town']]],
        layout: { 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 10, 'text-transform': 'uppercase', 'text-letter-spacing': 0.1 },
        paint: { 'text-color': '#8a8f98', 'text-opacity': 0.7 },
      },
      // A ring round each event QLDTraffic changed in the last 15 minutes; it grows and fades unless the viewer asks for less motion.
      {
        id: 'event-pulse',
        type: 'circle',
        source: 'events',
        filter: ['==', ['get', 'recent'], true],
        paint: { 'circle-radius': 10, 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 1.2, 'circle-stroke-opacity': 0.8 },
      },
      // A road event is a cross; a closure is an x, so it reads by shape as well as colour.
      {
        id: 'event-marks',
        type: 'symbol',
        source: 'events',
        layout: {
          'text-field': ['case', ['get', 'closure'], '×', '+'],
          'text-font': FONT,
          'text-size': ['case', ['get', 'closure'], 18, 14],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': ['get', 'color'], 'text-opacity': ['case', ['get', 'closure'], 1, 0.75] },
      },
      {
        id: 'event-labels',
        type: 'symbol',
        source: 'events',
        filter: ['!=', ['get', 'label'], null],
        layout: {
          'text-field': ['upcase', ['get', 'label']],
          'text-font': FONT,
          'text-size': 10,
          'text-letter-spacing': 0.06,
          'text-anchor': 'left',
          'text-offset': [0.9, 0],
          'text-optional': true,
        },
        paint: { 'text-color': '#d4d6db', 'text-halo-color': '#050506', 'text-halo-width': 1.5 },
      },
    ],
  }
}

/**
 * The wall look's main view: every current QLDTraffic event on a dark map of
 * Queensland at its published position, with the chosen counts, the latest
 * events and the headlines laid over its corners.
 */
export function WallMap({
  events,
  latest,
  stats,
  headlines,
  now,
  readAt,
  failed,
}: {
  events: TrafficEvent[]
  latest: TrafficEvent[]
  stats: ReactNode
  headlines: ReactNode
  now: number
  /** When the road events feed was last read, or null before the first read. */
  readAt: number | null
  /** The feed's first read failed, so there is nothing to draw. */
  failed: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const points = useMemo(() => wallPoints(events, now), [events, now])
  const recent = points.features.filter((f) => f.properties.recent).length
  const clock = useClock()

  useEffect(() => {
    if (!container.current) return
    const m = new maplibregl.Map({
      container: container.current,
      style: wallStyle(),
      bounds: QLD_BOUNDS,
      fitBoundsOptions: { padding: padding() },
      interactive: false,
      attributionControl: false,
    })
    map.current = m
    const fit = () => m.fitBounds(QLD_BOUNDS, { padding: padding(), animate: false })
    const observer = new ResizeObserver(() => {
      m.resize()
      fit()
    })
    observer.observe(container.current)
    // The rings grow and fade every 2 seconds, about 30 times a second; with reduced motion they stay still.
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let last = 0
    const pulse = (t: number) => {
      frame = requestAnimationFrame(pulse)
      if (t - last < 33 || !m.getLayer('event-pulse')) return
      last = t
      const phase = (t % 2000) / 2000
      m.setPaintProperty('event-pulse', 'circle-radius', 6 + phase * 16)
      m.setPaintProperty('event-pulse', 'circle-stroke-opacity', 0.9 * (1 - phase))
    }
    if (!still) frame = requestAnimationFrame(pulse)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      m.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    const set = () => (m.getSource('events') as GeoJSONSource | undefined)?.setData(points)
    if (m.isStyleLoaded()) set()
    else m.once('load', set)
  }, [points])

  return (
    // On a wide screen (xl) the panels sit over the map's corners; narrower, they follow the map, so nothing covers it or runs off the page.
    <div className="grid min-w-0 flex-1 gap-3 md:grid-cols-2 xl:relative xl:block xl:min-h-[34rem]">
      {/* MapLibre makes its container position: relative, so the container sits inside the placed box. */}
      <div className="relative h-[60vh] min-h-80 overflow-hidden rounded-[2px] ring ring-kumo-line md:col-span-2 xl:absolute xl:inset-0 xl:h-auto">
        <div ref={container} className="size-full" role="img" aria-label={`Map of Queensland with ${events.length} current road events at the positions QLDTraffic publishes`} />
      </div>

      <div className="wall-hud pointer-events-none min-w-0 md:col-span-2 xl:absolute xl:top-3 xl:left-1/2 xl:-translate-x-1/2 xl:text-center">
        <p className="text-[11px] tracking-[0.3em] text-kumo-subtle uppercase">Queensland road network · live</p>
        <p className="text-3xl font-light whitespace-nowrap tabular-nums text-kumo-strong xl:text-4xl">{clock} <span className="text-sm text-kumo-subtle">AEST</span></p>
        <p className="text-[11px] tracking-[0.15em] text-kumo-subtle uppercase" role="status">
          {failed ? (
            <span className="text-kumo-strong">QLDTraffic feed failed · no events to draw</span>
          ) : readAt == null ? (
            'Reading QLDTraffic…'
          ) : (
            <>
              QLDTraffic read {brisbaneClock.format(readAt)} · {recent} changed in the last 15 min
            </>
          )}
        </p>
      </div>

      <div className="wall-overlay relative min-w-0 xl:absolute xl:top-3 xl:left-3 xl:w-72">
        <div className="wall-stats">{stats}</div>
        <p className="mt-3 border-t border-kumo-line pt-2 text-[11px] text-kumo-subtle">
          <span className="block">+ road event · × closure · colour shows the event type</span>
          <span className="block">{events.length} current events, at the positions QLDTraffic publishes</span>
          <span className="block">Map: OpenFreeMap © OpenStreetMap contributors</span>
        </p>
      </div>

      <section aria-label="Latest road events" className="wall-overlay relative min-w-0 xl:absolute xl:top-3 xl:right-3 xl:w-80">
        <h2 className="dash-title mb-2">Latest road events</h2>
        <ol className="grid gap-2">
          {latest.map((e) => {
            const p = e.properties
            const updated = Date.parse(p.last_updated ?? p.published ?? '')
            return (
              <li key={p.id} className="grid gap-0.5 text-xs xl:text-right">
                <span className="text-kumo-subtle tabular-nums">{Number.isNaN(updated) ? 'Time not published' : `${brisbaneClock.format(updated)} AEST`}</span>
                <a href={`/#event/${p.id}`} className="text-kumo-strong hover:underline">
                  <span style={{ color: typeMeta(p.event_type).color }} aria-hidden>
                    {isClosure(e) ? '× ' : '+ '}
                  </span>
                  {p.event_subtype ?? p.event_type} · {p.road_summary?.road_name ?? 'Road not named'}
                  {p.road_summary?.locality && <span className="text-kumo-subtle"> · {p.road_summary.locality}</span>}
                </a>
              </li>
            )
          })}
        </ol>
      </section>

      {headlines && <div className="wall-overlay relative wall-news min-w-0 md:col-span-2 xl:absolute xl:bottom-3 xl:left-3 xl:w-[min(40rem,48%)]">{headlines}</div>}

    </div>
  )
}

/** The Brisbane time to the second, for the wall's clock. */
function useClock() {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return brisbaneClockSeconds.format(t)
}
