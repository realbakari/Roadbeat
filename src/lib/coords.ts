/**
 * A position as degrees with hemispheres, to four decimal places (about 11 m),
 * for showing a published point: [153.0245, -27.4522] → "27.4522°S 153.0245°E".
 */
export function latLngText([lng, lat]: [number, number]): string {
  const ns = `${Math.abs(lat).toFixed(4)}°${lat < 0 ? 'S' : 'N'}`
  const ew = `${Math.abs(lng).toFixed(4)}°${lng < 0 ? 'W' : 'E'}`
  return `${ns} ${ew}`
}
