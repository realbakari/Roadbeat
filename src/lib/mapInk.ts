// One visual language for Roadbeat's own map layers, so each new layer picks
// from a few shared parts instead of its own greys: label text, the outline
// that separates a marker from the map, and how a selected item is marked.
// Colour stays the publisher's category colour; these parts are neutral ink.

export type InkMode = 'light' | 'dark'

export interface Ink {
  /** Label text and its halo, readable on the base map of this mode. */
  label: { 'text-color': string; 'text-halo-color': string; 'text-halo-width': number }
  /** The outline drawn round a dot or under a line, in the map's own background tone. */
  outline: string
  /** The ring round a selected item: the strongest neutral of the mode. */
  ring: string
}

const INK: Record<InkMode, Ink> = {
  light: {
    label: { 'text-color': '#0f172a', 'text-halo-color': '#ffffff', 'text-halo-width': 1.5 },
    outline: '#ffffff',
    ring: '#0f172a',
  },
  dark: {
    // About 12:1 on the dark base map's rgb(12,12,12) land.
    label: { 'text-color': '#e5e7eb', 'text-halo-color': 'rgba(0, 0, 0, 0.9)', 'text-halo-width': 1.4 },
    outline: '#0c0c0c',
    ring: '#ffffff',
  },
}

export function mapInk(mode: InkMode): Ink {
  return INK[mode]
}

/**
 * A selected point's mark: a faint fill in the item's own colour inside a thin
 * neutral ring, the same for every layer. `color` is the item's colour or an
 * expression for it.
 */
export function selectedRing(mode: InkMode, color: unknown, radius: unknown) {
  return {
    'circle-color': color,
    'circle-opacity': 0.18,
    'circle-radius': radius,
    'circle-stroke-color': INK[mode].ring,
    'circle-stroke-width': 1.5,
    'circle-stroke-opacity': 0.9,
  }
}

/**
 * What sits under an event line. On the light map, a white casing lifts the
 * line off the roads. On the dark map, a soft glow in the line's own colour
 * does that, so a closure reads as lit against the night map rather than
 * outlined in white.
 */
export function lineUnderlay(mode: InkMode, color: string) {
  return mode === 'dark'
    ? { 'line-color': color, 'line-opacity': 0.35, 'line-blur': 6 }
    : { 'line-color': INK.light.outline, 'line-opacity': 0.9, 'line-blur': 0 }
}
