// A fixed view of web map tiles centred on one point, for showing a small
// picture of a place without a map: which 256 px tiles cover the box, where
// each sits, and a scale bar from the projection's ground resolution.

const TILE = 256
const EARTH_CIRCUMFERENCE_M = 40_075_016.686

export interface PlacedTile {
  z: number
  x: number
  y: number
  /** CSS pixels from the box's top-left corner. */
  left: number
  top: number
}

/** The point's position in tile units at zoom `z` (Web Mercator). */
export function tilePoint(lng: number, lat: number, z: number): { x: number; y: number } {
  const n = 2 ** z
  const rad = (lat * Math.PI) / 180
  return {
    x: ((lng + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n,
  }
}

/** The tiles that cover a `width` × `height` box with [lng, lat] at its centre. */
export function tileView([lng, lat]: [number, number], z: number, width: number, height: number): PlacedTile[] {
  const p = tilePoint(lng, lat, z)
  // The box's top-left corner in tile pixels.
  const x0 = p.x * TILE - width / 2
  const y0 = p.y * TILE - height / 2
  const tiles: PlacedTile[] = []
  for (let ty = Math.floor(y0 / TILE); ty * TILE < y0 + height; ty++) {
    for (let tx = Math.floor(x0 / TILE); tx * TILE < x0 + width; tx++) {
      tiles.push({ z, x: tx, y: ty, left: Math.round(tx * TILE - x0), top: Math.round(ty * TILE - y0) })
    }
  }
  return tiles
}

/** Metres on the ground per CSS pixel at this latitude and zoom. */
export function metresPerPixel(lat: number, z: number): number {
  return (EARTH_CIRCUMFERENCE_M * Math.cos((lat * Math.PI) / 180)) / (TILE * 2 ** z)
}

/** The longest round length (1, 2 or 5 × 10ⁿ metres) that fits in `maxPx` at this zoom, and its width in pixels. */
export function scaleBar(lat: number, z: number, maxPx: number): { metres: number; px: number; label: string } {
  return scaleBarAt(metresPerPixel(lat, z), maxPx)
}

/** The same, for a picture of `mpp` metres a pixel on the ground. */
export function scaleBarAt(mpp: number, maxPx: number): { metres: number; px: number; label: string } {
  const max = mpp * maxPx
  const pow = 10 ** Math.floor(Math.log10(max))
  const metres = [5, 2, 1].map((m) => m * pow).find((m) => m <= max) ?? pow
  return { metres, px: Math.round(metres / mpp), label: metres >= 1000 ? `${metres / 1000} km` : `${metres} m` }
}
