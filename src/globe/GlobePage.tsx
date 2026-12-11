import { ArrowLeftIcon, GlobeHemisphereEastIcon } from '@phosphor-icons/react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { CELESTRAK_CREDIT, fetchSentinelElements, type OrbitElements } from '../api/celestrak'
import { fetchEvents } from '../api/client'
import { DAILY_PASSES, GIBS_MAX_ZOOM, gibsTiles, latestImageryDate } from '../api/satelliteImagery'
import type { TrafficEvent } from '../api/types'
import { graticule } from '../components/look/graticule'
import { satelliteMarker } from '../components/look/satelliteMarker'
import { useNow } from '../hooks/useNow'
import { aestTime, brisbaneClockSeconds, brisbaneDayDateTime, brisbaneDayKey } from '../lib/aest'
import { latLngText } from '../lib/coords'
import { eventAnchor } from '../lib/eventAnchor'
import { eventPlace, eventTitle } from '../lib/eventText'
import { globeEventPoints, typeCounts, type GlobeEventProps } from '../lib/globeView'
import { mapStatus } from '../lib/mapStatus'
import { bearing, groundSamples, orbit, passesOver, swathEnds, trackLines, type GroundPoint } from '../lib/orbit'

const LookView = lazy(() => import('../components/look/LookView').then((m) => ({ default: m.LookView })))

const QUEENSLAND: [number, number] = [146.5, -21.5]
const EVENTS_EVERY = 120_000
/** Half an orbit ahead: where each satellite goes next. */
const TRACK_AHEAD = 50 * 60_000
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

type Feed = { events: TrafficEvent[]; fetchedAt: number | null; error: string | null }
/** null while reading; a date, or 'none' when NASA has no recent day; 'failed' when it didn't answer. */
type GlobeDay = string | 'none' | 'failed' | null

/**
 * The standalone globe (/globe): the Earth in NASA's latest daily image, every
 * road event QLDTraffic publishes at its published point, and the three
 * Sentinel-2 satellites where Roadbeat calculates them to be right now, with
 * where each goes next. An event opens a card with its details, a link to its
 * page and the full look at it.
 */
export function GlobePage() {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [feed, setFeed] = useState<Feed>({ events: [], fetchedAt: null, error: null })
  const [day, setDay] = useState<GlobeDay>(null)
  const [elements, setElements] = useState<OrbitElements[] | 'failed' | null>(null)
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [look, setLook] = useState(false)
  const [sats, setSats] = useState<{ name: string; at: GroundPoint }[]>([])
  const now = useNow(1000)
  // Minutes ahead of now the satellites are shown at (0 is live), and the one the camera follows.
  const [ahead, setAhead] = useState(0)
  const [follow, setFollow] = useState<string | null>(null)
  const aheadRef = useRef(0)
  const followRef = useRef<string | null>(null)
  useEffect(() => {
    aheadRef.current = ahead
    followRef.current = follow
  }, [ahead, follow])

  useEffect(() => {
    document.title = 'Globe · Roadbeat'
  }, [])

  // QLDTraffic's events, re-read every two minutes; a failed read keeps the last good one.
  useEffect(() => {
    const ctl = new AbortController()
    const read = () =>
      fetchEvents(ctl.signal)
        .then((r) => setFeed({ events: r.events, fetchedAt: Date.now(), error: null }))
        .catch((err: unknown) => !ctl.signal.aborted && setFeed((f) => ({ ...f, error: err instanceof Error ? err.message : 'failed' })))
    void read()
    const timer = setInterval(read, EVENTS_EVERY)
    return () => {
      ctl.abort()
      clearInterval(timer)
    }
  }, [])

  // NASA's newest daily image, and the satellites' orbit elements.
  useEffect(() => {
    const ctl = new AbortController()
    latestImageryDate(brisbaneDayKey.format(Date.now()), ctl.signal)
      .then((d) => setDay(d ?? 'none'))
      .catch(() => !ctl.signal.aborted && setDay('failed'))
    fetchSentinelElements()
      .then((e) => !ctl.signal.aborted && setElements(e))
      .catch(() => !ctl.signal.aborted && setElements('failed'))
    return () => ctl.abort()
  }, [])

  useEffect(() => {
    if (!box.current) return
    const map = new maplibregl.Map({
      container: box.current,
      attributionControl: false,
      center: [QUEENSLAND[0] - 30, QUEENSLAND[1] + 10],
      zoom: 1.2,
      maxPitch: 0,
      style: {
        version: 8,
        projection: { type: 'globe' },
        sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] },
        sources: {},
        layers: [{ id: 'space', type: 'background', paint: { 'background-color': '#000000' } }],
      },
    })
    // On wide screens the panel floats over the right of the globe, so the view's centre moves left of it.
    if (matchMedia('(min-width: 768px)').matches) map.setPadding({ top: 0, bottom: 0, left: 0, right: 408 })
    map.on('load', () => {
      map.addSource('graticule', { type: 'geojson', data: graticule() })
      map.addLayer({ id: 'graticule', type: 'line', source: 'graticule', paint: { 'line-color': '#7dd3fc', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 1, 0.32, 6, 0.1], 'line-width': 0.6 } })
      map.addSource('tracks', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addLayer({ id: 'tracks', type: 'line', source: 'tracks', paint: { 'line-color': '#7dd3fc', 'line-opacity': 0.8, 'line-width': 1.25, 'line-dasharray': [1, 2] } })
      // The strip each satellite is imaging: 145 km either side of its track.
      map.addSource('strips', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addLayer({ id: 'strips-glow', type: 'line', source: 'strips', paint: { 'line-color': '#7dd3fc', 'line-opacity': 0.35, 'line-width': 8, 'line-blur': 6 } })
      map.addLayer({ id: 'strips', type: 'line', source: 'strips', paint: { 'line-color': '#ffffff', 'line-width': 1.5 } })
      map.addSource('events', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      // Zoom must be the top-level input, so each ring has its own scale: the point's radius plus a gap.
      const scale = (plus: number): maplibregl.ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 2, 2.5 + plus, 5, 4 + plus, 9, 7 + plus]
      const radius = scale(0)
      map.addLayer({ id: 'events', type: 'circle', source: 'events', layout: { 'circle-sort-key': ['-', 0, ['get', 'rank']] }, paint: { 'circle-radius': radius, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 0.75 } })
      // A closed road gets a ring as well as its colour.
      map.addLayer({ id: 'events-closed', type: 'circle', source: 'events', filter: ['==', ['get', 'closed'], true], paint: { 'circle-radius': scale(3.5), 'circle-color': 'transparent', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 } })
      map.addLayer({ id: 'events-on', type: 'circle', source: 'events', filter: ['==', ['get', 'id'], -1], paint: { 'circle-radius': scale(8), 'circle-color': 'transparent', 'circle-stroke-color': '#7dd3fc', 'circle-stroke-width': 2 } })
      map.on('click', 'events', (e) => {
        const id: unknown = e.features?.[0]?.properties?.id
        if (typeof id === 'number') setSelectedId(id)
      })
      map.on('mouseenter', 'events', () => (map.getCanvas().style.cursor = 'pointer'))
      map.on('mouseleave', 'events', () => (map.getCanvas().style.cursor = ''))
      // Dragging the globe lets go of a followed satellite.
      map.on('dragstart', () => setFollow(null))
      setLoaded(true)
      if (reducedMotion()) map.jumpTo({ center: QUEENSLAND, zoom: 3.6 })
      else map.easeTo({ center: QUEENSLAND, zoom: 3.6, duration: 3200 })
    })
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      setLoaded(false)
    }
  }, [])

  // The day's Earth image, once NASA has said which day it has.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded || !day || day === 'none' || day === 'failed' || map.getSource('earth')) return
    map.addSource('earth', { type: 'raster', tiles: [gibsTiles(day)], tileSize: 256, maxzoom: GIBS_MAX_ZOOM })
    map.addLayer({ id: 'earth', type: 'raster', source: 'earth' }, 'graticule')
  }, [loaded, day])

  const points = useMemo(() => globeEventPoints(feed.events, hidden), [feed.events, hidden])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    map.getSource<maplibregl.GeoJSONSource>('events')?.setData(points)
  }, [loaded, points])

  // The satellites: a marker each, moved every second along its calculated orbit, and its track ahead.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded || !Array.isArray(elements)) return
    const craft = elements.map((el) => {
      const mark = satelliteMarker(el.name)
      return { el, at: orbit(el), mark, marker: new maplibregl.Marker({ element: mark.el, anchor: 'top', offset: [0, -28], opacityWhenCovered: '0' }) }
    })
    let lastState = 0
    const move = () => {
      const t = Date.now() + aheadRef.current * 60_000
      const seen: { name: string; at: GroundPoint }[] = []
      const strips: GeoJSON.Feature[] = []
      for (const c of craft) {
        const p = c.at(t)
        if (!p) continue
        c.mark.setHeight(p.km)
        c.marker.setLngLat([p.lng, p.lat]).addTo(map)
        seen.push({ name: c.el.name, at: p })
        const around = [c.at(t - 5000), p, c.at(t + 5000)].filter((x): x is GroundPoint => x !== null)
        const ends = around.length === 3 ? swathEnds(around, 1) : null
        if (around.length === 3) c.mark.setHeading(bearing([around[0].lng, around[0].lat], [around[2].lng, around[2].lat]))
        if (ends) strips.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ends } })
        if (followRef.current === c.el.name) map.jumpTo({ center: [p.lng, p.lat] })
      }
      map.getSource<maplibregl.GeoJSONSource>('strips')?.setData({ type: 'FeatureCollection', features: strips })
      // The markers move ten times a second; the panel's numbers once a second.
      if (performance.now() - lastState > 950) {
        lastState = performance.now()
        setSats(seen)
      }
    }
    const tracks = () => {
      const t = Date.now() + aheadRef.current * 60_000
      const lines = craft.flatMap((c) => trackLines(groundSamples(c.el, t, t + TRACK_AHEAD, 30_000)))
      map.getSource<maplibregl.GeoJSONSource>('tracks')?.setData({ type: 'FeatureCollection', features: lines.map((l) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l } })) })
    }
    move()
    tracks()
    const a = setInterval(move, 100)
    const b = setInterval(tracks, 5000)
    return () => {
      clearInterval(a)
      clearInterval(b)
      for (const c of craft) c.marker.remove()
    }
  }, [loaded, elements])

  const selected = selectedId == null ? null : (feed.events.find((e) => e.properties.id === selectedId) ?? null)
  const anchor = selected ? eventAnchor(selected) : null
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    map.setFilter('events-on', ['==', ['get', 'id'], selectedId ?? -1])
  }, [loaded, selectedId])
  const [ax, ay] = anchor ?? [null, null]
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded || ax == null || ay == null) return
    const to = { center: [ax, ay] as [number, number], zoom: Math.max(map.getZoom(), 7.5) }
    if (reducedMotion()) map.jumpTo(to)
    else map.flyTo({ ...to, duration: 2200, essential: true })
  }, [loaded, ax, ay])

  const flyTo = (center: [number, number], zoom: number) => {
    const map = mapRef.current
    if (!map) return
    if (reducedMotion()) map.jumpTo({ center, zoom })
    else map.flyTo({ center, zoom, duration: 2200, essential: true })
  }
  // When each satellite's strip next covers the selected event's point, over five days, from the minute it was selected.
  const [nextPasses, setNextPasses] = useState<{ name: string; t: number; offTrackKm: number }[] | null>(null)
  useEffect(() => {
    // Worked out off the render path: five days of orbit for three satellites takes a few tens of milliseconds.
    const timer = setTimeout(() => {
      if (ax == null || ay == null || !Array.isArray(elements)) return setNextPasses(null)
      const from = Date.now()
      setNextPasses(
        elements
          .flatMap((el) => passesOver(el, [ax, ay], from, 5).map((p) => ({ ...p, name: el.name })))
          .sort((a, b) => a.t - b.t)
          .slice(0, 5),
      )
    }, 0)
    return () => clearTimeout(timer)
  }, [ax, ay, elements])
  const counts = typeCounts(feed.events)
  const closedCount = points.features.filter((f) => f.properties.closed).length
  const status = mapStatus(points.features.length, feed.fetchedAt, feed.error, now)
  const toggle = (type: string) =>
    setHidden((h) => {
      const next = new Set(h)
      if (!next.delete(type)) next.add(type)
      return next
    })
  const selectedProps = selected ? (points.features.find((f) => f.properties.id === selected.properties.id)?.properties as GlobeEventProps | undefined) : undefined
  const updated = selected ? (selected.properties.last_updated ?? selected.properties.published) : null

  return (
    <div className="look-view fixed inset-0 bg-black text-white">
      <div className="look-stage absolute inset-0 max-md:bottom-[46vh] overflow-hidden">
        <div ref={box} className="h-full w-full" role="region" aria-label="Globe of Queensland road events and Sentinel-2 satellites" />
        {(day === 'none' || day === 'failed') && (
          <div className="pointer-events-none absolute top-16 left-4">
            <span className="look-chip">{day === 'none' ? 'NASA has no daily image for the last four days' : "NASA's daily image didn't load"}</span>
          </div>
        )}
        <div className="hud-panel hud-bar hud-telemetry absolute bottom-4 left-4 max-md:right-4 max-md:bottom-3 ">
          <div className="hud-cell">
            <span className="sheet-meta">Events</span>
            <span className="hud-num">{feed.fetchedAt == null ? '—' : points.features.length}</span>
          </div>
          <div className="hud-cell">
            <span className="sheet-meta">Closed</span>
            <span className="hud-num">{feed.fetchedAt == null ? '—' : closedCount}</span>
          </div>
          <div className="hud-cell">
            <span className="sheet-meta">Satellites</span>
            <span className="hud-num">{Array.isArray(elements) ? sats.length : '—'}</span>
          </div>
        </div>
      </div>
      <header className="hud-panel hud-bar hud-top absolute top-4 right-4 left-4 h-11 whitespace-nowrap">
        <a href="/" className="hud-cell sheet-meta flex! items-center gap-1.5 hover:text-white">
          <ArrowLeftIcon aria-hidden />
          <span className="max-sm:sr-only">Roadbeat map</span>
        </a>
        <span className="hud-cell hud-title flex! min-w-0 flex-1 items-center">
          <span className="truncate">
            <span className="max-sm:hidden">
              Roadbeat <span className="text-(--hud-signal)">·</span>{' '}
            </span>
            Globe
          </span>
        </span>
        <span className="hud-cell sheet-meta flex! items-center tabular-nums">
          {brisbaneClockSeconds.format(now)}
          <span className="max-sm:hidden">&nbsp;AEST</span>
        </span>
        <span className="hud-cell sheet-meta flex! items-center max-lg:hidden!">QLDTraffic · {status.read}</span>
        <span className="hud-cell sheet-meta flex! items-center">{status.stale ? 'Feed delayed' : feed.fetchedAt == null ? 'Connecting' : <span className="hud-live">Live</span>}</span>
      </header>
      <aside className="look-panel hud-panel absolute grid content-start gap-5 overflow-y-auto p-5 max-md:inset-x-0 max-md:bottom-0 max-md:h-[46vh] max-md:border-x-0 max-md:border-b-0 md:top-[72px] md:right-4 md:bottom-4 md:w-[392px]">
        <header className="grid gap-2">
          <h1 className="hud-title">Queensland from orbit</h1>
          <p className="m-0 text-sm text-white/60">Every road event QLDTraffic publishes, and the satellites that photograph the state.</p>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" className="hud-btn justify-center" onClick={() => flyTo(QUEENSLAND, 4.2)}>
              Queensland
            </button>
            <button type="button" className="hud-btn justify-center" onClick={() => flyTo([153.02, -27.47], 8.5)}>
              South-east
            </button>
            <button type="button" className="hud-btn justify-center" onClick={() => flyTo(QUEENSLAND, 1.4)}>
              Earth
            </button>
          </div>
        </header>

        {selected && selectedProps && (
          <section className="grid gap-2 border border-(--hud-signal)/50 bg-(--hud-signal)/5 p-3">
            <p className="sheet-label m-0">Selected event</p>
            <h2 className="hud-title">{selectedProps.title}</h2>
            <p className="m-0 text-sm text-white/70">{[eventPlace(selected), selectedProps.type, `${selected.properties.event_priority} priority`, selectedProps.closed ? 'Road closed' : null].filter(Boolean).join(' · ')}</p>
            <p className="sheet-meta m-0">
              QLDTraffic{updated ? ` updated ${aestTime(Date.parse(updated), now)}` : ''} · event {selected.properties.id}
              {anchor && ` · ${latLngText(anchor)}`}
            </p>
            {nextPasses && (
              <div className="grid gap-1">
                <p className="sheet-meta m-0">Next Sentinel-2 passes over this point · calculated</p>
                {nextPasses.length === 0 ? (
                  <p className="m-0 text-sm">None in the next five days.</p>
                ) : (
                  <ul className="m-0 grid list-none gap-0.5 p-0 text-sm">
                    {nextPasses.map((p) => (
                      <li key={`${p.name}/${p.t}`} className="flex justify-between gap-2">
                        <span>
                          {p.name} · {brisbaneDayDateTime.format(p.t)} AEST
                        </span>
                        <span className="font-mono text-white/70 tabular-nums">{Math.round(p.offTrackKm)} km off track</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="m-0 text-xs text-white/60">A pass is no promise of a picture: cloud and the mission's plan decide that.</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="hud-btn hud-btn-primary" disabled={!anchor} onClick={() => setLook(true)}>
                <GlobeHemisphereEastIcon aria-hidden /> Full look
              </button>
              <a className="self-center text-sm underline" href={`/#event/${selected.properties.id}`}>
                Open the event's page
              </a>
            </div>
          </section>
        )}

        <section className="grid gap-2">
          <p className="sheet-label m-0">01 · Road events</p>
          {feed.fetchedAt == null ? (
            <p className="m-0 text-sm font-semibold" role="status">
              {feed.error ? "QLDTraffic's feed didn't answer, so no events are shown." : 'Reading QLDTraffic…'}
            </p>
          ) : (
            <ul className="m-0 grid list-none gap-1 p-0">
              {counts.map((c) => {
                const off = hidden.has(c.type)
                return (
                  <li key={c.type}>
                    <button type="button" aria-pressed={!off} onClick={() => toggle(c.type)} className="hud-row grid w-full grid-cols-[14px_10px_1fr_auto_3.5rem] items-center gap-2.5 px-2 py-1.5 text-left text-sm">
                      <span className="hud-check" aria-hidden />
                      <span className="size-2.5 rounded-full ring-1 ring-white/70" style={{ background: off ? 'transparent' : c.color }} aria-hidden />
                      <span className={off ? 'text-white/45 line-through' : ''}>{c.label}</span>
                      <span className={`text-right font-mono tabular-nums ${off ? 'text-white/45' : ''}`}>{c.count}</span>
                      <span className="sheet-meta text-right">{off ? 'Hidden' : ''}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          <p className="sheet-meta m-0">A white ring marks a closed road. Select a point for its details.</p>
        </section>

        <section className="grid gap-2">
          <p className="sheet-label m-0">02 · Sentinel-2 satellites, {ahead === 0 ? 'live' : `in ${ahead} min`}</p>
          <label className="grid gap-1.5">
            <span className="sheet-meta flex justify-between tabular-nums">
              <span>{ahead === 0 ? 'Now' : `${brisbaneClockSeconds.format(now + ahead * 60_000)} AEST`}</span>
              <span>+100 min (one orbit)</span>
            </span>
            <input type="range" min={0} max={100} value={ahead} onChange={(ev) => setAhead(Number(ev.target.value))} className="look-range w-full" aria-label="Minutes ahead of now" aria-valuetext={ahead === 0 ? 'Now' : `${ahead} minutes ahead`} />
          </label>
          {ahead > 0 && (
            <button type="button" className="hud-btn w-fit" onClick={() => setAhead(0)}>
              Back to live
            </button>
          )}
          {elements === null && <p className="sheet-meta m-0" role="status">Reading orbit elements…</p>}
          {elements === 'failed' && <p className="m-0 text-sm font-semibold">CelesTrak didn't answer, so no satellites are shown.</p>}
          {Array.isArray(elements) && (
            <ul className="m-0 grid list-none gap-1 p-0">
              {sats.map((s) => (
                <li key={s.name} className="flex items-center gap-1">
                  <button type="button" onClick={() => flyTo([s.at.lng, s.at.lat], 3)} className="grid min-w-0 flex-1 grid-cols-[1fr_auto] gap-x-2 rounded px-2 py-1.5 text-left text-sm hover:bg-white/5">
                    <span>{s.name}</span>
                    <span className="font-mono tabular-nums">{Math.round(s.at.km)} km up</span>
                    <span className="sheet-meta col-span-2 tabular-nums">Over {latLngText([s.at.lng, s.at.lat])}</span>
                  </button>
                  <button type="button" aria-pressed={follow === s.name} onClick={() => {
                      // Wide enough to see the strip and the ground it's crossing.
                      if (follow !== s.name) mapRef.current?.jumpTo({ center: [s.at.lng, s.at.lat], zoom: 4.2 })
                      setFollow(follow === s.name ? null : s.name)
                    }} className="hud-btn">
                    {follow === s.name ? 'Following' : 'Follow'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="sheet-meta m-0">Calculated by Roadbeat from published orbit elements, not a published position. The dotted lines are the next 50 minutes; the bright bar is the 290 km strip each is imaging.</p>
        </section>

        <footer className="grid gap-1.5 text-xs text-white/60">
          <p className="m-0">Road events: QLDTraffic (Department of Transport and Main Roads), at each event's published point.</p>
          {typeof day === 'string' && day !== 'none' && day !== 'failed' && (
            <p className="m-0">
              Globe: {DAILY_PASSES.noaa20.credit}, {day} (UTC).
            </p>
          )}
          <p className="m-0">{CELESTRAK_CREDIT}; positions by the SGP4 model.</p>
        </footer>
      </aside>
      {look && anchor && selected && (
        <Suspense fallback={null}>
          <LookView position={anchor} place={eventTitle(selected)} now={now} onClose={() => setLook(false)} />
        </Suspense>
      )}
    </div>
  )
}
