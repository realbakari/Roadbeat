import type * as maplibregl from 'maplibre-gl'
import { useEffect, useState } from 'react'
import { latLngText } from '../../lib/coords'

/** The map's own centre and zoom, read as the reader moves it: where the view is pointing, not data about a place. */
export function MapCentreReadout({ map, className = '' }: { map: maplibregl.Map | null; className?: string }) {
  const [view, setView] = useState<{ centre: [number, number]; zoom: number } | null>(null)
  useEffect(() => {
    if (!map) return
    let frame = 0
    const read = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const c = map.getCenter()
        setView({ centre: [c.lng, c.lat], zoom: map.getZoom() })
      })
    }
    read()
    map.on('move', read)
    return () => {
      cancelAnimationFrame(frame)
      map.off('move', read)
    }
  }, [map])
  if (!view) return null
  return (
    <div className={`map-glass sheet-meta pointer-events-none px-2 py-1 uppercase tabular-nums ${className}`} aria-hidden>
      <span className="text-(--hud-signal)">⌖</span> {latLngText(view.centre)} · Z {view.zoom.toFixed(1)}
    </div>
  )
}
