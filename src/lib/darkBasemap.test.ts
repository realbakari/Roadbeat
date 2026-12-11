import { describe, expect, it } from 'vitest'
import { darkBasemapPaint } from './darkBasemap'

describe('darkBasemapPaint', () => {
  it('lifts street names and minor streets for the layers the style has, and nothing else', () => {
    const changes = darkBasemapPaint(['background', 'highway_name_other', 'highway_minor'])
    expect(changes).toEqual([
      { layer: 'highway_name_other', property: 'text-color', value: '#8f8f8f' },
      { layer: 'highway_name_other', property: 'text-halo-color', value: 'rgba(0, 0, 0, 0.9)' },
      { layer: 'highway_name_other', property: 'text-halo-width', value: 1.2 },
      { layer: 'highway_minor', property: 'line-color', value: '#2b2b2d' },
    ])
  })

  it('changes nothing in a style without those layers', () => {
    expect(darkBasemapPaint(['background', 'water'])).toEqual([])
  })
})
