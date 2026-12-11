import * as maplibregl from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { QLD_AERIAL_TILES } from '../../api/qldImagery'
import { DAILY_PASSES, GIBS_MAX_ZOOM, gibsTiles } from '../../api/satelliteImagery'
import { latLngText } from '../../lib/coords'
import { northOf, ringsBounds, sceneCorners } from '../../lib/lookView'
import { brisbaneClockSeconds } from '../../lib/aest'
import { headingAt, sampleAtLat, swathEnds, swathRibbon, trackLines, type GroundPoint } from '../../lib/orbit'
import { Crosshair } from '../ui/Crosshair'
import { graticule } from './graticule'
import { satelliteMarker } from './satelliteMarker'

/** The scene is 512 pixels square at Sentinel-2's own 10 m a pixel (5,120 Web Mercator metres). */
export const SCENE_PX = 512
export const SCENE_METRES = 5120

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const FLY_MS = 4200

type Rect = { left: number; top: number; width: number; height: number }

/** The picture to lay on the ground, and which way the satellite was moving when it took it. */
export interface StagePicture {
  key: string
  src: string
  direction: 'down' | 'up'
}

interface Props {
  position: [number, number]
  /** Null while searching, or when there's no picture to show. */
  picture: StagePicture | null
  /** True once the search has settled, so the camera can come down. */
  settled: boolean
  /** 0 shows the satellite picture, 1 the aerial photo underneath it. */
  blend: number
  aerial: boolean
  globeDate: string
  /** Bumped to fly in from orbit again. */
  replay: number
  /** The tiles the satellite imaged on the pass, as DEA published their outlines, and what to call them. */
  swath: { footprints: [number, number][][]; label: string } | null
  /** The satellite's ground track around the capture, calculated from orbit elements, and its name. Null when unavailable. */
  track: { samples: GroundPoint[]; satellite: string } | null
}

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
const polygons = (rings: [number, number][][]): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: rings.filter((r) => r.length >= 3).map((r) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...r, r[0]]] } })),
})
const SWATH_MS = 2200
const ORBIT_MS = 5200
type Phase = 'search' | 'approach' | 'orbit' | 'tile' | 'scan' | 'descend' | 'down'
const PHASE_TEXT: Record<Phase, string> = { search: 'Searching the catalogue', approach: 'In orbit', orbit: 'Satellite on its pass', tile: 'Over the imaged tile', scan: 'Scanning the tile', descend: 'Descending', down: 'On the point' }

/**
 * The full look's map: the Earth as a globe wrapped in NASA's daily image,
 * the camera coming down onto QLDTraffic's published point, and the
 * Sentinel-2 picture laid on the ground exactly where it was taken. On the
 * way down the camera stops over the pass's tiles (DEA's published outlines):
 * a scan line crosses them north to south with the satellite on its
 * calculated track above. The picture is then revealed line by line, the way
 * the satellite's pushbroom sensor built it, with the line count running.
 */

export function LookStage({ position, picture, settled, blend, aerial, globeDate, replay, swath, track }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [arrived, setArrived] = useState(false)
  const [phase, setPhase] = useState<Phase>('search')
  // Read when the descent starts, so choosing another pass later doesn't fly again.
  const swathRef = useRef(swath)
  const trackRef = useRef(track)
  const skipRef = useRef<(() => void) | null>(null)
  const clock = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    swathRef.current = swath
    trackRef.current = track
  }, [swath, track])
  const [scan, setScan] = useState<Rect | null>(null)
  const counter = useRef<HTMLSpanElement>(null)
  const sweep = useRef<HTMLDivElement>(null)
  const [lng, lat] = position
  // The day the globe opens on; later days are swapped in by setTiles below.
  const firstDate = useRef(globeDate)

  // One map per point: the globe, the day's Earth image and (inside the state's extent) the aerial photo.
  useEffect(() => {
    if (!box.current) return
    const [tl, , br] = sceneCorners([lng, lat], SCENE_METRES, SCENE_METRES)
    const map = new maplibregl.Map({
      container: box.current,
      attributionControl: false,
      center: [lng - 35, lat + 12],
      zoom: 1.15,
      maxPitch: 0,
      style: {
        version: 8,
        projection: { type: 'globe' },
        sky: { 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] },
        sources: {
          earth: { type: 'raster', tiles: [gibsTiles(firstDate.current)], tileSize: 256, maxzoom: GIBS_MAX_ZOOM, attribution: DAILY_PASSES.noaa20.credit },
          ...(aerial ? { aerial: { type: 'raster' as const, tiles: [QLD_AERIAL_TILES], tileSize: 256, minzoom: 10, maxzoom: 19, bounds: [tl[0], br[1], br[0], tl[1]] as [number, number, number, number] } } : {}),
        },
        layers: [
          { id: 'space', type: 'background', paint: { 'background-color': '#000000' } },
          // NASA's image is 250 m a pixel: dimmed as the camera comes down, so the 10 m scene is what you look at.
          { id: 'earth', type: 'raster', source: 'earth', paint: { 'raster-brightness-max': ['interpolate', ['linear'], ['zoom'], 6, 1, 10, 0.35] } },
          ...(aerial ? [{ id: 'aerial', type: 'raster' as const, source: 'aerial', paint: { 'raster-opacity': 0, 'raster-fade-duration': 0 } }] : []),
        ],
      },
    })
    // The scene's edge, so it reads as one picture laid on the ground.
    const ring = sceneCorners([lng, lat], SCENE_METRES, SCENE_METRES)
    map.on('load', () => {
      // The pass's imaged tiles, and the share of them the scan line has crossed.
      map.addSource('graticule', { type: 'geojson', data: graticule() })
      map.addLayer({ id: 'graticule', type: 'line', source: 'graticule', maxzoom: 7, paint: { 'line-color': '#7dd3fc', 'line-opacity': 0.2, 'line-width': 0.6 } })
      map.addSource('orbit', { type: 'geojson', data: EMPTY })
      map.addLayer({ id: 'orbit', type: 'line', source: 'orbit', paint: { 'line-color': '#7dd3fc', 'line-opacity': 0.85, 'line-width': 1.25, 'line-dasharray': [1, 2] } })
      // The strip the satellite images as it goes, calculated from its track.
      map.addSource('ribbon', { type: 'geojson', data: EMPTY })
      map.addLayer({ id: 'ribbon', type: 'fill', source: 'ribbon', paint: { 'fill-color': '#7dd3fc', 'fill-opacity': 0.16 } })
      map.addLayer({ id: 'ribbon-edge', type: 'line', source: 'ribbon', paint: { 'line-color': '#7dd3fc', 'line-opacity': 0.6, 'line-width': 1 } })
      map.addSource('swath', { type: 'geojson', data: EMPTY })
      map.addSource('swath-done', { type: 'geojson', data: EMPTY })
      map.addSource('swath-line', { type: 'geojson', data: EMPTY })
      map.addLayer({ id: 'swath-fill', type: 'fill', source: 'swath', paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.04 } })
      map.addLayer({ id: 'swath-done', type: 'fill', source: 'swath-done', paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.14 } })
      map.addLayer({ id: 'swath-edge', type: 'line', source: 'swath', paint: { 'line-color': '#ffffff', 'line-opacity': 0.7, 'line-width': 1, 'line-dasharray': [4, 3] } })
      map.addLayer({ id: 'swath-glow', type: 'line', source: 'swath-line', paint: { 'line-color': '#ffffff', 'line-opacity': 0.35, 'line-width': 10, 'line-blur': 8 } })
      map.addLayer({ id: 'swath-line', type: 'line', source: 'swath-line', paint: { 'line-color': '#ffffff', 'line-width': 1.5 } })
      map.addSource('scene-edge', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [...ring, ring[0]] } } })
      map.addLayer({ id: 'scene-edge', type: 'line', source: 'scene-edge', minzoom: 9, paint: { 'line-color': '#ffffff', 'line-opacity': 0.55, 'line-width': 1 } })
    })
    if (matchMedia('(min-width: 768px)').matches) map.setPadding({ top: 0, bottom: 0, left: 0, right: 408 })
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
    map.on('load', () => {
      setLoaded(true)
      if (!reducedMotion()) map.easeTo({ center: [lng, lat], zoom: 2.4, duration: 2600 })
    })
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      setLoaded(false)
      setArrived(false)
    }
  }, [lng, lat, aerial])

  // A new pass changes the globe's day: swap its tiles in place rather than rebuild the map.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    map.getSource<maplibregl.RasterTileSource>('earth')?.setTiles([gibsTiles(globeDate)])
  }, [loaded, globeDate])

  // The crosshair on the published point, once the camera is down.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !arrived) return
    const el = document.createElement('div')
    el.className = 'reticle'
    el.setAttribute('aria-hidden', 'true')
    const root = createRoot(el)
    root.render(<Crosshair size={88} />)
    const marker = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(map)
    return () => {
      marker.remove()
      queueMicrotask(() => root.unmount())
    }
  }, [arrived, lng, lat])

  // Come down from orbit once the search has settled (and again on Replay).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded || !settled) return
    setArrived(false)
    setScan(null)
    if (replay > 0) map.jumpTo({ center: [lng, lat], zoom: 2.4 })
    const setData = (id: string, d: GeoJSON.FeatureCollection) => map.getSource<maplibregl.GeoJSONSource>(id)?.setData(d)
    setData('swath-done', EMPTY)
    setData('swath-line', EMPTY)
    setData('ribbon', EMPTY)
    if (map.getLayer('ribbon')) {
      map.setPaintProperty('ribbon', 'fill-opacity', 0.16)
      map.setPaintProperty('ribbon-edge', 'line-opacity', 0.6)
    }
    const [tl, , br] = sceneCorners([lng, lat], SCENE_METRES, SCENE_METRES)
    const cam = map.cameraForBounds([tl[0], br[1], br[0], tl[1]], { padding: 40 })
    const target = { center: [lng, lat] as [number, number], zoom: cam?.zoom ?? 13 }
    const sw = swathRef.current
    const fb = sw ? ringsBounds(sw.footprints) : null
    if (sw) setData('swath', polygons(sw.footprints))
    const tr = trackRef.current
    setData('orbit', tr ? { type: 'FeatureCollection', features: trackLines(tr.samples).map((l) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l } })) } : EMPTY)
    const sat = tr ? satelliteMarker(tr.satellite) : null
    const satMarker = sat ? new maplibregl.Marker({ element: sat.el, anchor: 'top', offset: [0, -28], opacityWhenCovered: '0' }) : null
    const placeSat = (lat: number) => {
      const p = tr ? sampleAtLat(tr.samples, lat) : null
      if (!p || !sat || !satMarker || !tr) return
      sat.setHeight(p.km)
      sat.setHeading(headingAt(tr.samples, tr.samples.indexOf(p)))
      satMarker.setLngLat([p.lng, p.lat]).addTo(map)
    }
    const done = () => {
      setArrived(true)
      setPhase('down')
    }
    if (reducedMotion()) {
      map.jumpTo(target)
      done()
      return
    }
    let frame = 0
    const descend = () => {
      setPhase('descend')
      setData('swath-line', EMPTY)
      setData('swath-done', EMPTY)
      satMarker?.remove()
      map.flyTo({ ...target, duration: FLY_MS, curve: 1.6, essential: true })
      map.once('moveend', done)
    }
    // The scan line crosses the published tiles north to south, the way the pass imaged them.
    const sweep = () => {
      if (!sw || !fb) return descend()
      setPhase('scan')
      const [w, south, e, north] = fb
      const start = performance.now()
      const step = () => {
        const t = Math.min(1, (performance.now() - start) / SWATH_MS)
        const at = north - (north - south) * t
        setData('swath-done', polygons(sw.footprints.map((r) => northOf(r, at))))
        placeSat(at)
        setData('swath-line', { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[w, at], [e, at]] } }] })
        if (t < 1) frame = requestAnimationFrame(step)
        else frame = window.setTimeout(descend, 300)
      }
      frame = requestAnimationFrame(step)
    }
    const toTile = () => {
      if (!fb) return descend()
      setPhase('tile')
      // The replayed strip steps back so the published tiles and their scan read clearly.
      map.setPaintProperty('ribbon', 'fill-opacity', 0.05)
      map.setPaintProperty('ribbon-edge', 'line-opacity', 0.25)
      placeSat(fb[3])
      const cam2 = map.cameraForBounds(fb, { padding: 60 })
      map.flyTo({ center: cam2?.center ?? [lng, lat], zoom: cam2?.zoom ?? 7, duration: 2400, curve: 1.4, essential: true })
      map.once('moveend', sweep)
    }
    // The pass replayed from six minutes out: the satellite comes down its track, its 290 km strip painting the ground behind it.
    const fly = () => {
      if (!tr || !sat || !satMarker) return toTile()
      setPhase('orbit')
      const until = sampleAtLat(tr.samples, fb ? fb[3] : lat)
      const last = Math.max(2, until ? tr.samples.indexOf(until) : tr.samples.length - 1)
      const start = performance.now()
      const step = () => {
        const t = Math.min(1, (performance.now() - start) / ORBIT_MS)
        const i = Math.round(last * t)
        const p = tr.samples[i]
        sat.setHeight(p.km)
        sat.setHeading(headingAt(tr.samples, i))
        satMarker.setLngLat([p.lng, p.lat]).addTo(map)
        const ring = swathRibbon(tr.samples, 0, i)
        setData('ribbon', polygons(ring.length ? [ring] : []))
        const ends = swathEnds(tr.samples, i)
        setData('swath-line', ends ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ends } }] } : EMPTY)
        if (clock.current) clock.current.textContent = `Pass replay · ${brisbaneClockSeconds.format(p.t)} AEST`
        if (t < 1) frame = requestAnimationFrame(step)
        else frame = window.setTimeout(toTile, 250)
      }
      frame = requestAnimationFrame(step)
    }
    map.stop()
    if (tr) {
      setPhase('approach')
      map.flyTo({ center: [lng, lat + 8], zoom: 3.3, duration: 2000, curve: 1.3, essential: true })
      map.once('moveend', fly)
    } else toTile()
    skipRef.current = () => {
      cancelAnimationFrame(frame)
      clearTimeout(frame)
      map.off('moveend', fly)
      map.off('moveend', sweep)
      map.off('moveend', done)
      map.stop()
      satMarker?.remove()
      setData('swath-line', EMPTY)
      setData('swath-done', EMPTY)
      map.jumpTo(target)
      done()
    }
    return () => {
      skipRef.current = null
      cancelAnimationFrame(frame)
      clearTimeout(frame)
      satMarker?.remove()
      map.off('moveend', fly)
      map.off('moveend', sweep)
      map.off('moveend', done)
    }
  }, [loaded, settled, replay, lng, lat])

  // The Sentinel-2 picture on the ground, hidden until the camera is down.
  const pictureKey = picture?.key
  const pictureSrc = picture?.src
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    const src = map.getSource<maplibregl.ImageSource>('scene')
    if (!pictureSrc) {
      if (map.getLayer('scene')) map.setPaintProperty('scene', 'raster-opacity', 0)
      return
    }
    const corners = sceneCorners([lng, lat], SCENE_METRES, SCENE_METRES)
    if (src) src.updateImage({ url: pictureSrc, coordinates: corners })
    else {
      map.addSource('scene', { type: 'image', url: pictureSrc, coordinates: corners })
      map.addLayer({ id: 'scene', type: 'raster', source: 'scene', paint: { 'raster-opacity': 0, 'raster-fade-duration': 0, 'raster-resampling': 'nearest' } }, map.getLayer('scene-edge') ? 'scene-edge' : undefined)
    }
  }, [loaded, pictureSrc, lng, lat])

  // On arrival, or when another pass is chosen, scan the picture in.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded || !arrived || !pictureKey) return
    if (reducedMotion()) return
    const corners = sceneCorners([lng, lat], SCENE_METRES, SCENE_METRES)
    const place = () => {
      const pts = corners.map((c) => map.project(c))
      const xs = pts.map((p) => p.x)
      const ys = pts.map((p) => p.y)
      setScan({ left: Math.min(...xs), top: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) })
    }
    place()
    map.on('move', place)
    return () => {
      map.off('move', place)
    }
  }, [loaded, arrived, pictureKey, lng, lat])

  // The picture and the aerial photo, blended by the compare slider.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    if (map.getLayer('scene')) map.setPaintProperty('scene', 'raster-opacity', arrived && pictureSrc ? 1 - blend : 0)
    if (map.getLayer('aerial')) map.setPaintProperty('aerial', 'raster-opacity', arrived ? blend : 0)
  }, [loaded, arrived, blend, pictureSrc])

  // The line counter follows the sweep's own animation clock, so the two can't drift.
  const scanning = scan !== null
  useEffect(() => {
    if (!scanning) return
    let frame = 0
    const tick = () => {
      const a = sweep.current?.getAnimations()[0]
      const t = typeof a?.currentTime === 'number' ? a.currentTime : 0
      const line = Math.min(SCENE_PX, Math.round((t / 1600) * SCENE_PX))
      if (counter.current) counter.current.textContent = `Line ${String(line).padStart(4, '0')} / ${SCENE_PX}`
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [scanning])

  return (
    <div className="look-stage relative h-full min-h-0 overflow-hidden">
      <div ref={box} className="h-full w-full" />
      {scan && picture && (
        <div className="pointer-events-none absolute overflow-hidden" style={scan}>
          <div ref={sweep} key={picture.key} className={`look-sweep look-sweep-${picture.direction}`} onAnimationEnd={() => setScan(null)}>
            <span className="look-scanline" />
          </div>
          <span ref={counter} className="look-chip absolute top-2 left-2 tabular-nums" />
        </div>
      )}
      {settled && !arrived && (
        <button type="button" className="hud-btn hud-btn-solid absolute bottom-4 left-1/2 -translate-x-1/2 md:left-[calc(50%-204px)]" onClick={() => skipRef.current?.()}>
          Skip to the picture
        </button>
      )}
      <div className="look-hud pointer-events-none absolute top-3 left-3 grid gap-1">
        <span className="look-chip">{latLngText([lng, lat])}</span>
        <span className="look-chip">{PHASE_TEXT[settled ? phase : 'search']}</span>
        {swath && (phase === 'tile' || phase === 'scan') && <span className="look-chip">{swath.label}</span>}
        {phase === 'orbit' && <span ref={clock} className="look-chip tabular-nums" />}
        {phase === 'orbit' && <span className="look-chip">Strip 290 km wide · track calculated</span>}
      </div>
    </div>
  )
}
