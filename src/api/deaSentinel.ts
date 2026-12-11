// Sentinel-2 images of Australia from Geoscience Australia's Digital Earth
// Australia (DEA), processed into surface reflectance ("Analysis Ready Data").
// Sentinel-2A, 2B and 2C each pass over Queensland every few days at about
// 10 am AEST, at 10 m a pixel. DEA's STAC catalogue lists each scene with its
// capture time and cloud cover, and its map service (OWS) draws a true-colour
// picture of any box for one day. Both answer CORS requests and need no key.
// DEA publishes the collections under CC BY 4.0, and the images are modified
// Copernicus Sentinel data, which asks to be credited as such.

import { brisbaneDayKey } from '../lib/aest'

export const DEA_STAC_SEARCH = 'https://explorer.dea.ga.gov.au/stac/search'
export const DEA_OWS = 'https://ows.dea.ga.gov.au/'

/** DEA's Sentinel-2 surface reflectance collections, one per satellite; each is also a layer of its map service. */
export const DEA_S2_COLLECTIONS = ['ga_s2am_ard_3', 'ga_s2bm_ard_3', 'ga_s2cm_ard_3'] as const
export type DeaS2Collection = (typeof DEA_S2_COLLECTIONS)[number]

/** The credit DEA's licence and Copernicus's terms ask for, given the capture year. */
export const deaCredit = (year: number) =>
  `Contains modified Copernicus Sentinel data ${year}, processed by Geoscience Australia (Digital Earth Australia), CC BY 4.0.`

/** One catalogue entry: a Sentinel-2 tile captured at one time. */
export interface SentinelScene {
  collection: DeaS2Collection
  /** "Sentinel-2C", from the scene's platform. */
  satellite: string
  /** Capture time, epoch ms. */
  at: number
  /** The tile's cloud cover, per cent, as DEA published it. */
  cloud: number
  /** Which way the satellite was moving: Sentinel-2 images Queensland on descending (north to south) passes. Null if not published. */
  orbit: 'ascending' | 'descending' | null
  /** The outline of the tile the satellite imaged, as DEA published it (longitude, latitude), or null if missing. */
  footprint: [number, number][] | null
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length >= 2 && typeof v[0] === 'number' && typeof v[1] === 'number' && Number.isFinite(v[0]) && Number.isFinite(v[1])

/** A Polygon's outer ring, or null for any other shape or a malformed one. */
function outerRing(g: unknown): [number, number][] | null {
  if (!isRecord(g) || g.type !== 'Polygon' || !Array.isArray(g.coordinates)) return null
  const ring: unknown = g.coordinates[0]
  if (!Array.isArray(ring) || ring.length < 4) return null
  const pts: [number, number][] = []
  for (const p of ring) {
    if (!isPair(p)) return null
    pts.push([p[0], p[1]])
  }
  return pts
}

const isCollection = (v: unknown): v is DeaS2Collection => typeof v === 'string' && (DEA_S2_COLLECTIONS as readonly string[]).includes(v)

/** "sentinel-2c" → "Sentinel-2C". */
const satelliteName = (platform: string) => platform.replace(/^sentinel-2([a-z])$/i, (_, l: string) => `Sentinel-2${l.toUpperCase()}`)

/** The scenes in a STAC search answer; entries without a collection, time, platform or cloud cover are dropped. */
export function parseScenes(json: unknown): SentinelScene[] {
  if (!isRecord(json) || !Array.isArray(json.features)) return []
  const scenes: SentinelScene[] = []
  for (const f of json.features) {
    if (!isRecord(f) || !isCollection(f.collection) || !isRecord(f.properties)) continue
    const p = f.properties
    const at = typeof p.datetime === 'string' ? Date.parse(p.datetime) : NaN
    const cloud = p['eo:cloud_cover']
    if (Number.isNaN(at) || typeof cloud !== 'number' || !Number.isFinite(cloud) || typeof p.platform !== 'string') continue
    const orbit = p['sat:orbit_state'] === 'ascending' || p['sat:orbit_state'] === 'descending' ? p['sat:orbit_state'] : null
    scenes.push({ collection: f.collection, satellite: satelliteName(p.platform), at, cloud, orbit, footprint: outerRing(f.geometry) })
  }
  return scenes
}

/** The catalogue search for scenes over a point in the `days` before `now`. */
export function scenesUrl([lng, lat]: [number, number], now: number, days = 30): string {
  const d = 0.001
  const from = new Date(now - days * 86_400_000).toISOString()
  const params = new URLSearchParams({
    collections: DEA_S2_COLLECTIONS.join(','),
    bbox: [lng - d, lat - d, lng + d, lat + d].map((n) => n.toFixed(5)).join(','),
    datetime: `${from}/${new Date(now).toISOString()}`,
    limit: '100',
  })
  return `${DEA_STAC_SEARCH}?${params}`
}

export async function fetchScenes(point: [number, number], now: number, signal?: AbortSignal): Promise<SentinelScene[]> {
  const res = await fetch(scenesUrl(point, now), { signal })
  if (!res.ok) throw new Error(`Digital Earth Australia responded with ${res.status}`)
  return parseScenes(await res.json())
}

/** The map service draws at most 512 pixels a side. */
export const DEA_MAX_PX = 512

/**
 * A true-colour picture of one satellite's image on one day, `metres` wide
 * (Web Mercator metres) and centred on the point. The service files each day
 * by Queensland's date, so a 9:54 am AEST capture (23:54 UTC the day before)
 * is asked for by its AEST date.
 */
export function deaImageUrl(collection: DeaS2Collection, at: number, [lng, lat]: [number, number], width: number, height: number, metres: number): string {
  const R = 6_378_137
  const x = R * ((lng * Math.PI) / 180)
  const y = R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
  const hw = metres / 2
  const hh = (hw * height) / width
  // Scaled down together, so the picture keeps its shape within the size limit.
  const scale = Math.min(1, DEA_MAX_PX / Math.max(width, height))
  const params = new URLSearchParams({
    service: 'WMS',
    version: '1.3.0',
    request: 'GetMap',
    layers: collection,
    styles: 'simple_rgb',
    crs: 'EPSG:3857',
    bbox: [x - hw, y - hh, x + hw, y + hh].map((n) => n.toFixed(1)).join(','),
    width: String(Math.round(width * scale)),
    height: String(Math.round(height * scale)),
    format: 'image/png',
    transparent: 'true',
    time: brisbaneDayKey.format(at),
  })
  return `${DEA_OWS}?${params}`
}

/** What the map service answered for one pass's picture. */
export type DeaPicture = { kind: 'image'; blob: Blob } | { kind: 'unpublished' }

/**
 * Fetches one pass's picture. The catalogue lists a pass before the map
 * service has its day (it answers 400, "Time dimension value … not valid"),
 * so that answer is 'unpublished' rather than a failure; anything else that
 * isn't an image throws.
 */
export async function fetchDeaPicture(url: string, signal?: AbortSignal): Promise<DeaPicture> {
  const res = await fetch(url, { signal })
  const type = res.headers.get('content-type') ?? ''
  if (res.ok && type.startsWith('image/')) return { kind: 'image', blob: await res.blob() }
  if (res.status === 400 && /InvalidDimensionValue/.test(await res.text())) return { kind: 'unpublished' }
  throw new Error(`Digital Earth Australia's map service responded with ${res.status}`)
}
