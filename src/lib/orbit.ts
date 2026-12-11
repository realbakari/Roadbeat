import { degreesLat, degreesLong, eciToGeodetic, gstime, propagate, twoline2satrec } from 'satellite.js'
import type { OrbitElements } from '../api/celestrak'
import { distanceKm } from './distance'

// Where a satellite is over the ground, calculated by Roadbeat from published
// orbit elements with the standard SGP4 model. This is a calculation, not a
// published position: everything drawn from it is labelled as calculated.

/** The point on the ground under the satellite at a time, and its height. */
export interface GroundPoint {
  t: number
  lng: number
  lat: number
  km: number
}

/** A function giving the satellite's ground point at a time (epoch ms), or null where the model fails. */
export function orbit(el: OrbitElements): (t: number) => GroundPoint | null {
  const rec = twoline2satrec(el.line1, el.line2)
  return (t) => {
    const date = new Date(t)
    const state = propagate(rec, date)
    const pos = state?.position
    if (!pos || typeof pos === 'boolean' || !Number.isFinite(pos.x)) return null
    const geo = eciToGeodetic(pos, gstime(date))
    return { t, lng: degreesLong(geo.longitude), lat: degreesLat(geo.latitude), km: geo.height }
  }
}

/** Ground points from `from` to `to` every `stepMs`. */
export function groundSamples(el: OrbitElements, from: number, to: number, stepMs: number): GroundPoint[] {
  const at = orbit(el)
  const out: GroundPoint[] = []
  for (let t = from; t <= to; t += stepMs) {
    const p = at(t)
    if (p) out.push(p)
  }
  return out
}

/** The samples as lines for a map, cut where the track crosses the 180° meridian. */
export function trackLines(samples: GroundPoint[]): [number, number][][] {
  const lines: [number, number][][] = []
  let line: [number, number][] = []
  for (let i = 0; i < samples.length; i++) {
    if (i > 0 && Math.abs(samples[i].lng - samples[i - 1].lng) > 180) {
      lines.push(line)
      line = []
    }
    line.push([samples[i].lng, samples[i].lat])
  }
  if (line.length) lines.push(line)
  return lines.filter((l) => l.length > 1)
}

/** The sample whose latitude is nearest `lat`: where the satellite was as its scan line crossed that latitude. */
export function sampleAtLat(samples: GroundPoint[], lat: number): GroundPoint | null {
  let best: GroundPoint | null = null
  for (const s of samples) if (!best || Math.abs(s.lat - lat) < Math.abs(best.lat - lat)) best = s
  return best
}

/** The element set for a satellite by name ("Sentinel-2C"), or null. */
export function elementsFor(all: OrbitElements[], satellite: string): OrbitElements | null {
  return all.find((e) => e.name === satellite) ?? null
}

const EARTH_KM = 6371
const rad = (d: number) => (d * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI

/** Sentinel-2's imaging strip is 290 km wide (ESA's published swath for the MSI sensor): 145 km either side of the track. */
export const SENTINEL2_HALF_SWATH_KM = 145

/** The point `km` from a start along a compass bearing, on a sphere. */
export function destination([lng, lat]: [number, number], bearing: number, km: number): [number, number] {
  const d = km / EARTH_KM
  const [p, l, b] = [rad(lat), rad(lng), rad(bearing)]
  const p2 = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b))
  const l2 = l + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(p2))
  return [((deg(l2) + 540) % 360) - 180, deg(p2)]
}

/** The compass bearing from one point to another. */
export function bearing(a: [number, number], b: [number, number]): number {
  const [p1, p2, dl] = [rad(a[1]), rad(b[1]), rad(b[0] - a[0])]
  return (deg(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl))) + 360) % 360
}

/** The two ends of the imaging strip under the satellite at sample `i`: `halfKm` to the left and right of its direction of travel. */
export function swathEnds(samples: GroundPoint[], i: number, halfKm = SENTINEL2_HALF_SWATH_KM): [[number, number], [number, number]] | null {
  const a = samples[Math.max(0, i - 1)]
  const b = samples[Math.min(samples.length - 1, i + 1)]
  const at = samples[i]
  if (!at || !a || !b || a === b) return null
  const heading = bearing([a.lng, a.lat], [b.lng, b.lat])
  return [destination([at.lng, at.lat], heading - 90, halfKm), destination([at.lng, at.lat], heading + 90, halfKm)]
}

/** The strip imaged between samples `from` and `to` as one ring: down the left edge and back up the right. Empty if too short. */
export function swathRibbon(samples: GroundPoint[], from: number, to: number, halfKm = SENTINEL2_HALF_SWATH_KM): [number, number][] {
  const left: [number, number][] = []
  const right: [number, number][] = []
  for (let i = from; i <= to; i++) {
    const ends = swathEnds(samples, i, halfKm)
    if (!ends) continue
    left.push(ends[0])
    right.push(ends[1])
  }
  return left.length > 1 ? [...left, ...right.reverse()] : []
}

/** A calculated daytime pass over a point: when the track comes closest, and how far off the track the point is. */
export interface PassOver {
  t: number
  offTrackKm: number
}

/**
 * When the satellite's imaging strip next covers a point: each north-to-south
 * (daytime) crossing in the window whose track comes within `halfKm` of it.
 * Calculated from today's elements, so later passes are less certain, and a
 * pass is no promise of a picture: cloud and the mission's plan decide that.
 */
export function passesOver(el: OrbitElements, point: [number, number], from: number, days: number, halfKm = SENTINEL2_HALF_SWATH_KM): PassOver[] {
  const at = orbit(el)
  const out: PassOver[] = []
  let best: PassOver | null = null
  let prevLat: number | null = null
  for (let t = from; t <= from + days * 86_400_000; t += 10_000) {
    const p = at(t)
    if (!p) continue
    const km = distanceKm([p.lng, p.lat], point)
    const descending = prevLat != null && p.lat < prevLat
    prevLat = p.lat
    if (descending && km <= halfKm) {
      if (!best || km < best.offTrackKm) best = { t, offTrackKm: km }
    } else if (best) {
      out.push(best)
      best = null
    }
  }
  if (best) out.push(best)
  return out
}

/** The satellite's compass heading at sample `i`, from its neighbours. 180 (south) if there are too few samples. */
export function headingAt(samples: GroundPoint[], i: number): number {
  const a = samples[Math.max(0, i - 1)]
  const b = samples[Math.min(samples.length - 1, i + 1)]
  return a && b && a !== b ? bearing([a.lng, a.lat], [b.lng, b.lat]) : 180
}
