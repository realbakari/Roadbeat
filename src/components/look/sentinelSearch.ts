import { deaImageUrl, fetchDeaPicture, fetchScenes } from '../../api/deaSentinel'
import { clearPasses, sentinelPasses, type SentinelPass } from '../../lib/sentinelLook'

/** The pass shown, its picture, and newer clear passes the map service hadn't published yet. */
export interface Pick {
  pass: SentinelPass
  newerCloudy: number
  src: string
  unpublished: SentinelPass[]
  /** Every pass in the window, clear or not, newest first. */
  passes: SentinelPass[]
}
/** One step of the search as it ran: what it did, what it found, and how long it took (Roadbeat's own measurement). */
export interface LogStep {
  step: string
  detail: string
  ms: number | null
  status: 'running' | 'ok' | 'skipped' | 'failed'
}

/** How many clear passes to try before giving up on the map service. */
const MAX_TRIES = 4

const shortDay = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Brisbane', day: 'numeric', month: 'short' })

export interface PictureSize {
  width: number
  height: number
  /** Width of the box on the ground, in Web Mercator metres. */
  metres: number
}

/** Finds the newest clear pass the map service has a picture for, reporting each step as it goes. */
export async function findPicture(position: [number, number], size: PictureSize, signal: AbortSignal, log: (steps: LogStep[]) => void): Promise<Pick | null> {
  const steps: LogStep[] = []
  const push = (s: LogStep) => {
    steps.push(s)
    log([...steps])
  }
  const settle = (patch: Partial<LogStep>) => {
    steps[steps.length - 1] = { ...steps[steps.length - 1], ...patch }
    log([...steps])
  }
  try {
    let t = performance.now()
    push({ step: 'Catalogue', detail: 'Digital Earth Australia, Sentinel-2, last 30 days', ms: null, status: 'running' })
    const scenes = await fetchScenes(position, Date.now(), signal)
    const passes = sentinelPasses(scenes)
    const clear = clearPasses(scenes)
    settle({ detail: `Digital Earth Australia · ${scenes.length} ${scenes.length === 1 ? 'scene' : 'scenes'}, ${passes.length} ${passes.length === 1 ? 'pass' : 'passes'}`, ms: performance.now() - t, status: 'ok' })
    push({ step: 'Cloud', detail: `${clear.length} clear enough · ${passes.length - clear.length} too cloudy`, ms: null, status: clear.length ? 'ok' : 'skipped' })
    const unpublished: SentinelPass[] = []
    for (const { pass, newerCloudy } of clear.slice(0, MAX_TRIES)) {
      t = performance.now()
      push({ step: 'Picture', detail: `${pass.satellite} · ${shortDay.format(pass.at)}`, ms: null, status: 'running' })
      const picture = await fetchDeaPicture(deaImageUrl(pass.collection, pass.at, position, size.width, size.height, size.metres), signal)
      if (picture.kind === 'image') {
        settle({ ms: performance.now() - t, status: 'ok' })
        return { pass, newerCloudy, src: URL.createObjectURL(picture.blob), unpublished, passes }
      }
      settle({ detail: `${pass.satellite} · ${shortDay.format(pass.at)} · not published yet`, ms: performance.now() - t, status: 'skipped' })
      unpublished.push(pass)
    }
    return null
  } catch (err) {
    if (steps.length) settle({ status: 'failed' })
    throw err
  }
}


/** One chosen pass's picture, or null when the map service hasn't published it yet. */
export async function passPicture(pass: SentinelPass, position: [number, number], size: PictureSize, signal: AbortSignal): Promise<string | null> {
  const picture = await fetchDeaPicture(deaImageUrl(pass.collection, pass.at, position, size.width, size.height, size.metres), signal)
  return picture.kind === 'image' ? URL.createObjectURL(picture.blob) : null
}
