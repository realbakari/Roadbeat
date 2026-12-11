/** Latitude and longitude lines every `step` degrees, as map lines: the grid drawn faintly over the globe. */
export function graticule(step = 15): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  const features: GeoJSON.Feature<GeoJSON.LineString>[] = []
  const line = (coordinates: [number, number][]): GeoJSON.Feature<GeoJSON.LineString> => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } })
  for (let lng = -180; lng < 180; lng += step) {
    const pts: [number, number][] = []
    for (let lat = -85; lat <= 85; lat += 5) pts.push([lng, lat])
    features.push(line(pts))
  }
  for (let lat = -75; lat <= 75; lat += step) {
    const pts: [number, number][] = []
    for (let lng = -180; lng <= 180; lng += 5) pts.push([lng, lat])
    features.push(line(pts))
  }
  return { type: 'FeatureCollection', features }
}
