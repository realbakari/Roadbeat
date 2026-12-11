// Orbit elements for the Sentinel-2 satellites from CelesTrak, which republishes
// the US Space Force's public catalogue. CelesTrak answers browsers directly
// (CORS, no key) and refreshes elements every couple of hours, asking readers
// not to fetch the same data more often than that, so one read is kept in the
// browser for two hours.

export const CELESTRAK_SENTINEL2 = 'https://celestrak.org/NORAD/elements/gp.php?NAME=SENTINEL-2&FORMAT=TLE'
export const CELESTRAK_CREDIT = 'Orbit elements: CelesTrak'

/** One satellite's two-line element set, as published. */
export interface OrbitElements {
  /** "Sentinel-2C", from the set's name line. */
  name: string
  line1: string
  line2: string
}

const titleCase = (name: string) => name.replace(/^SENTINEL-2([A-Z])$/i, (_, l: string) => `Sentinel-2${l.toUpperCase()}`)

/** The element sets in a three-line (name, line 1, line 2) answer; sets with malformed lines are dropped. */
export function parseElements(text: unknown): OrbitElements[] {
  if (typeof text !== 'string') return []
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean)
  const out: OrbitElements[] = []
  for (let i = 0; i + 2 < lines.length; i++) {
    const [name, l1, l2] = [lines[i], lines[i + 1], lines[i + 2]]
    if (!/^1 \d{5}/.test(l1) || !/^2 \d{5}/.test(l2) || l1.length !== 69 || l2.length !== 69 || l1.slice(2, 7) !== l2.slice(2, 7)) continue
    out.push({ name: titleCase(name.trim()), line1: l1, line2: l2 })
    i += 2
  }
  return out
}

/** CelesTrak refreshes elements about every two hours and asks that the same data not be fetched more often. */
const KEEP_MS = 2 * 60 * 60_000
const KEY = 'roadbeat:sentinel2-elements'
/** A read that hasn't answered by now is treated as failed, so nothing waits on it. */
const TIMEOUT_MS = 4000

/** The kept answer if it's under two hours old and still parses, else null. */
export function keptElements(raw: string | null, now: number): OrbitElements[] | null {
  if (!raw) return null
  try {
    const v: unknown = JSON.parse(raw)
    if (typeof v !== 'object' || v === null || !('at' in v) || !('text' in v) || typeof v.at !== 'number' || now - v.at > KEEP_MS || now < v.at) return null
    const els = parseElements(v.text)
    return els.length ? els : null
  } catch {
    return null
  }
}

let read: Promise<OrbitElements[]> | null = null

/**
 * The Sentinel-2 satellites' current elements: the copy kept in this browser
 * if it's under two hours old, else one read from CelesTrak, kept for next
 * time. A failed read is forgotten, so the next call tries again.
 */
export function fetchSentinelElements(): Promise<OrbitElements[]> {
  const kept = keptElements(localStorage.getItem(KEY), Date.now())
  if (kept) return Promise.resolve(kept)
  read ??= fetch(CELESTRAK_SENTINEL2, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    .then((res) => {
      if (!res.ok) throw new Error(`CelesTrak answered ${res.status}`)
      return res.text()
    })
    .then((text) => {
      const els = parseElements(text)
      if (!els.length) throw new Error('CelesTrak sent no element sets')
      localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), text }))
      return els
    })
    .catch((err: unknown) => {
      read = null
      throw err
    })
  return read
}
