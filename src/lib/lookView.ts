import type { SentinelPass } from './sentinelLook'
import { CLEAR_ENOUGH } from './sentinelLook'

// The full Look view's geometry and pass timeline, kept free of the map so they can be tested.

const R = 6_378_137
const DAY = 86_400_000

/**
 * The four corners (top left, top right, bottom right, bottom left) of a box
 * `width` by `height` Web Mercator metres centred on the point, as longitude
 * and latitude: the same box deaImageUrl asks Digital Earth Australia for, so
 * the picture can be laid on the map exactly where it was taken.
 */
export function sceneCorners([lng, lat]: [number, number], width: number, height: number): [[number, number], [number, number], [number, number], [number, number]] {
  const x = R * ((lng * Math.PI) / 180)
  const y = R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
  const toLngLat = (mx: number, my: number): [number, number] => [(mx / R) * (180 / Math.PI), (2 * Math.atan(Math.exp(my / R)) - Math.PI / 2) * (180 / Math.PI)]
  const [w, e, s, n] = [x - width / 2, x + width / 2, y - height / 2, y + height / 2]
  return [toLngLat(w, n), toLngLat(e, n), toLngLat(e, s), toLngLat(w, s)]
}

/** One pass on the timeline: where it sits across the window (0 oldest, 1 now) and whether it's clear enough to show. */
export interface PassTick {
  pass: SentinelPass
  x: number
  clear: boolean
}

/** The passes in the last `days` days placed along a timeline ending now, oldest first. */
export function passTicks(passes: SentinelPass[], now: number, days = 30): PassTick[] {
  const start = now - days * DAY
  return passes
    .filter((p) => p.at >= start && p.at <= now)
    .sort((a, b) => a.at - b.at)
    .map((pass) => ({ pass, x: (pass.at - start) / (now - start), clear: pass.cloud <= CLEAR_ENOUGH }))
}

/**
 * The UTC date (YYYY-MM-DD) of NASA's daily image to wrap the globe in: the
 * day of the pass, or yesterday if the pass is from today, since NASA
 * publishes a day's image over the following hours.
 */
export function globeImageDate(passAt: number, now: number): string {
  return new Date(Math.min(passAt, now - DAY)).toISOString().slice(0, 10)
}

type Ring = [number, number][]

/** The box (west, south, east, north) around a set of rings, or null for none. */
export function ringsBounds(rings: Ring[]): [number, number, number, number] | null {
  const pts = rings.flat()
  if (!pts.length) return null
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/**
 * The part of a ring north of a latitude (Sutherland–Hodgman against one
 * edge): the share of a published tile a north-to-south scan has covered when
 * its line is at `lat`. An empty array when none of it is.
 */
export function northOf(ring: Ring, lat: number): Ring {
  const out: Ring = []
  const inside = (p: [number, number]) => p[1] >= lat
  const cross = (a: [number, number], b: [number, number]): [number, number] => [a[0] + ((lat - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), lat]
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]
    const b = ring[(i + 1) % ring.length]
    if (inside(a)) {
      out.push(a)
      if (!inside(b)) out.push(cross(a, b))
    } else if (inside(b)) out.push(cross(a, b))
  }
  return out
}
