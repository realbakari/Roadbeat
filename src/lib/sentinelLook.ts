import type { DeaS2Collection, SentinelScene } from '../api/deaSentinel'
import { brisbaneDayKey } from './aest'

/** Scenes with more cloud than this are passed over: the point is likely under cloud. */
export const CLEAR_ENOUGH = 40

/** One satellite's pass on one day: the tiles over the point that it captured then. */
export interface SentinelPass {
  collection: DeaS2Collection
  satellite: string
  /** The latest capture time among the pass's tiles, epoch ms. */
  at: number
  /** The highest published cloud cover among the pass's tiles, per cent: a pass is only as clear as its cloudiest tile over the point. */
  cloud: number
  orbit: SentinelScene['orbit']
  /** The published outlines of the pass's tiles over the point. */
  footprints: [number, number][][]
}

/** The scenes grouped into passes (satellite and Queensland date), newest first. */
export function sentinelPasses(scenes: SentinelScene[]): SentinelPass[] {
  const byPass = new Map<string, SentinelPass>()
  for (const s of scenes) {
    const key = `${s.collection}/${brisbaneDayKey.format(s.at)}`
    const p = byPass.get(key)
    const fp = s.footprint ? [s.footprint] : []
    byPass.set(key, p ? { ...p, at: Math.max(p.at, s.at), cloud: Math.max(p.cloud, s.cloud), footprints: [...p.footprints, ...fp] } : { collection: s.collection, satellite: s.satellite, at: s.at, cloud: s.cloud, orbit: s.orbit, footprints: fp })
  }
  return [...byPass.values()].sort((a, b) => b.at - a.at)
}

/**
 * The pass to show: the newest whose cloud cover is at most CLEAR_ENOUGH, and
 * how many newer passes were passed over for cloud, so the page can say so.
 * Null when every pass in the window was cloudy, or there were none.
 */
export function latestClearPass(scenes: SentinelScene[]): { pass: SentinelPass; newerCloudy: number } | null {
  return clearPasses(scenes)[0] ?? null
}

/** Every pass clear enough to show, newest first, each with how many newer passes were too cloudy. */
export function clearPasses(scenes: SentinelScene[]): { pass: SentinelPass; newerCloudy: number }[] {
  const passes = sentinelPasses(scenes)
  let cloudy = 0
  const clear: { pass: SentinelPass; newerCloudy: number }[] = []
  for (const pass of passes) {
    if (pass.cloud <= CLEAR_ENOUGH) clear.push({ pass, newerCloudy: cloudy })
    else cloudy++
  }
  return clear
}
