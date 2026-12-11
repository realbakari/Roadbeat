import { describe, expect, it } from 'vitest'
import { lineUnderlay, mapInk, selectedRing } from './mapInk'

describe('mapInk', () => {
  it('gives light labels on the dark map and dark labels on the light map', () => {
    expect(mapInk('dark').label['text-color']).toBe('#e5e7eb')
    expect(mapInk('light').label['text-color']).toBe('#0f172a')
  })

  it('rings a selection in the strongest neutral of the mode, filled faintly in the item colour', () => {
    const ring = selectedRing('dark', '#f59e0b', 20)
    expect(ring['circle-stroke-color']).toBe('#ffffff')
    expect(ring['circle-color']).toBe('#f59e0b')
    expect(ring['circle-radius']).toBe(20)
    expect(selectedRing('light', 'red', 1)['circle-stroke-color']).toBe('#0f172a')
  })

  it('glows event lines in their own colour on the dark map and cases them in white on the light one', () => {
    expect(lineUnderlay('dark', '#dc2626')).toEqual({ 'line-color': '#dc2626', 'line-opacity': 0.35, 'line-blur': 6 })
    expect(lineUnderlay('light', '#dc2626')['line-color']).toBe('#ffffff')
  })
})
