// OpenFreeMap's dark style draws street and place names in greys meant to stay
// quiet (street names rgb(80,78,78) on rgb(12,12,12), about 2.3:1), and minor
// streets in #181818, so at street level the names can't be read and the streets
// that events run along disappear. These overrides lift them to readable
// contrast without changing the style's look at state zoom.

export interface PaintChange {
  layer: string
  property: 'text-color' | 'text-halo-color' | 'text-halo-width' | 'line-color'
  value: string | number
}

/** Text colours, by the dark style's layer ids, with their contrast on its rgb(12,12,12) land. */
const TEXT: Record<string, string> = {
  // About 8.3:1.
  place_city: '#a8a8a8',
  place_city_large: '#a8a8a8',
  place_town: '#a8a8a8',
  place_state: '#a8a8a8',
  // About 6:1.
  place_village: '#8f8f8f',
  place_suburb: '#8f8f8f',
  place_other: '#8f8f8f',
  highway_name_other: '#8f8f8f',
  highway_name_motorway: '#8f8f8f',
}

/** Street fills, lighter than the land so a street reads as a street. */
const LINES: Record<string, string> = {
  highway_minor: '#2b2b2d',
  highway_path: '#262628',
}

/**
 * The paint changes that make the dark base map readable, for the layers the
 * loaded style has. Names get a solid dark halo so they stay readable where
 * they cross a road.
 */
export function darkBasemapPaint(layerIds: string[]): PaintChange[] {
  const has = new Set(layerIds)
  return [
    ...Object.entries(TEXT).flatMap(([layer, color]) =>
      has.has(layer)
        ? [
            { layer, property: 'text-color' as const, value: color },
            { layer, property: 'text-halo-color' as const, value: 'rgba(0, 0, 0, 0.9)' },
            { layer, property: 'text-halo-width' as const, value: 1.2 },
          ]
        : [],
    ),
    ...Object.entries(LINES).flatMap(([layer, color]) => (has.has(layer) ? [{ layer, property: 'line-color' as const, value: color }] : [])),
  ]
}
