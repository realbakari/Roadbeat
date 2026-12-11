import { describe, expect, it } from 'vitest'
import { latLngText } from './coords'

describe('latLngText', () => {
  it('writes south and east for Queensland', () => {
    expect(latLngText([153.02452, -27.45216])).toBe('27.4522°S 153.0245°E')
  })

  it('writes north and west, and pads to four places', () => {
    expect(latLngText([-73.966, 40.781])).toBe('40.7810°N 73.9660°W')
  })
})
