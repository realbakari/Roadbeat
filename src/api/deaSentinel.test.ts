import { afterEach, describe, expect, it, vi } from 'vitest'
import { deaImageUrl, fetchDeaPicture, parseScenes, scenesUrl } from './deaSentinel'

afterEach(() => {
  vi.unstubAllGlobals()
})

const feature = (collection: string, datetime: string, cloud: unknown, platform = 'sentinel-2c') => ({
  collection,
  properties: { datetime, 'eo:cloud_cover': cloud, platform, 'sat:orbit_state': 'descending' },
})

describe('parseScenes', () => {
  it('reads each scene and names its satellite', () => {
    expect(parseScenes({ features: [feature('ga_s2cm_ard_3', '2026-12-04T00:04:22.5Z', 8.67)] })).toEqual([
      { collection: 'ga_s2cm_ard_3', satellite: 'Sentinel-2C', at: Date.parse('2026-12-04T00:04:22.5Z'), cloud: 8.67, orbit: 'descending', footprint: null },
    ])
  })

  it('drops scenes from other collections or without a time or cloud cover', () => {
    const json = {
      features: [feature('ga_ls9c_ard_3', '2026-12-04T00:04:22Z', 5), feature('ga_s2am_ard_3', 'soon', 5), feature('ga_s2am_ard_3', '2026-12-04T00:04:22Z', null), null],
    }
    expect(parseScenes(json)).toEqual([])
    expect(parseScenes('nope')).toEqual([])
  })
})

describe('scenesUrl', () => {
  it('searches all three satellites over a small box round the point', () => {
    const url = new URL(scenesUrl([153.0243, -27.4512], Date.parse('2026-12-11T00:00:00Z'), 30))
    expect(url.searchParams.get('collections')).toBe('ga_s2am_ard_3,ga_s2bm_ard_3,ga_s2cm_ard_3')
    expect(url.searchParams.get('bbox')).toBe('153.02330,-27.45220,153.02530,-27.45020')
    expect(url.searchParams.get('datetime')).toBe('2026-11-11T00:00:00.000Z/2026-12-11T00:00:00.000Z')
  })
})

describe('deaImageUrl', () => {
  it("asks for the capture's Queensland date, not its UTC date", () => {
    // 23:54 UTC on 5 December is 9:54 am AEST on 6 December.
    const url = new URL(deaImageUrl('ga_s2bm_ard_3', Date.parse('2026-12-05T23:54:26Z'), [153.0243, -27.4512], 480, 220, 5000))
    expect(url.searchParams.get('time')).toBe('2026-12-06')
    expect(url.searchParams.get('layers')).toBe('ga_s2bm_ard_3')
    expect(url.searchParams.get('styles')).toBe('simple_rgb')
  })

  it('keeps within the service size limit without changing the shape', () => {
    const url = new URL(deaImageUrl('ga_s2am_ard_3', 0, [153, -27], 960, 440, 5000))
    expect(url.searchParams.get('width')).toBe('512')
    expect(url.searchParams.get('height')).toBe('235')
  })
})

describe('fetchDeaPicture', () => {
  const answer = (status: number, type: string, body: string) => vi.fn(async () => new Response(body, { status, headers: { 'content-type': type } }))

  it('gives the image', async () => {
    vi.stubGlobal('fetch', answer(200, 'image/png', 'png'))
    expect((await fetchDeaPicture('u')).kind).toBe('image')
  })

  it("calls a day the map service doesn't have yet unpublished, not a failure", async () => {
    vi.stubGlobal('fetch', answer(400, 'application/xml', '<ServiceException code="InvalidDimensionValue" locator="Time parameter">'))
    expect(await fetchDeaPicture('u')).toEqual({ kind: 'unpublished' })
  })

  it('throws for any other answer', async () => {
    vi.stubGlobal('fetch', answer(500, 'text/html', 'oops'))
    await expect(fetchDeaPicture('u')).rejects.toThrow('500')
  })
})

describe('parseScenes footprints', () => {
  it("keeps a Polygon's outer ring and drops a malformed one", () => {
    const ring = [[152, -27.1], [153.1, -27.1], [153.1, -28.1], [152, -28.1], [152, -27.1]]
    const base = { collection: 'ga_s2am_ard_3', properties: { datetime: '2026-12-06T00:04:00Z', 'eo:cloud_cover': 31, platform: 'sentinel-2a' } }
    expect(parseScenes({ features: [{ ...base, geometry: { type: 'Polygon', coordinates: [ring] } }] })[0].footprint).toEqual(ring)
    expect(parseScenes({ features: [{ ...base, geometry: { type: 'Polygon', coordinates: [[[152, 'x']]] } }] })[0].footprint).toBeNull()
  })
})
