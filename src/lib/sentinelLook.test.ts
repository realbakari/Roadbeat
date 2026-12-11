import { describe, expect, it } from 'vitest'
import type { SentinelScene } from '../api/deaSentinel'
import { clearPasses, latestClearPass, sentinelPasses } from './sentinelLook'

const scene = (collection: SentinelScene['collection'], iso: string, cloud: number): SentinelScene => ({ collection, satellite: 'Sentinel-2X', at: Date.parse(iso), cloud, orbit: 'descending', footprint: null })

// Herston's search on 11 December 2026: two tiles per pass.
const HERSTON = [
  scene('ga_s2bm_ard_3', '2026-12-09T00:04:25Z', 98.7),
  scene('ga_s2bm_ard_3', '2026-12-09T00:04:22Z', 95.4),
  scene('ga_s2am_ard_3', '2026-12-06T00:04:26Z', 31.1),
  scene('ga_s2am_ard_3', '2026-12-06T00:04:22Z', 25.4),
  scene('ga_s2bm_ard_3', '2026-12-05T23:54:31Z', 23.0),
  scene('ga_s2bm_ard_3', '2026-12-05T23:54:26Z', 7.7),
  scene('ga_s2cm_ard_3', '2026-12-04T00:04:22Z', 8.7),
  scene('ga_s2cm_ard_3', '2026-12-04T00:04:19Z', 18.4),
]

describe('sentinelPasses', () => {
  it("groups tiles by satellite and Queensland date, keeping the cloudiest tile's cover", () => {
    const passes = sentinelPasses(HERSTON)
    expect(passes.map((p) => [p.collection, p.cloud])).toEqual([
      ['ga_s2bm_ard_3', 98.7],
      ['ga_s2am_ard_3', 31.1],
      ['ga_s2bm_ard_3', 23.0],
      ['ga_s2cm_ard_3', 18.4],
    ])
  })
})

describe('latestClearPass', () => {
  it('passes over a cloudy pass and says how many it skipped', () => {
    const r = latestClearPass(HERSTON)!
    expect(r.pass.collection).toBe('ga_s2am_ard_3')
    expect(r.pass.at).toBe(Date.parse('2026-12-06T00:04:26Z'))
    expect(r.newerCloudy).toBe(1)
  })

  it('gives nothing when every pass is cloudy, or there are none', () => {
    expect(latestClearPass([scene('ga_s2am_ard_3', '2026-12-06T00:04:26Z', 90)])).toBeNull()
    expect(latestClearPass([])).toBeNull()
  })
})

describe('clearPasses', () => {
  it('lists every clear pass, newest first, with the cloudy passes newer than each', () => {
    expect(clearPasses(HERSTON).map((c) => [c.pass.collection, c.newerCloudy])).toEqual([
      ['ga_s2am_ard_3', 1],
      ['ga_s2bm_ard_3', 1],
      ['ga_s2cm_ard_3', 1],
    ])
  })
})
