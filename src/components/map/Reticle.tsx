import * as maplibregl from 'maplibre-gl'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { latLngText } from '../../lib/coords'
import { Crosshair } from '../ui/Crosshair'

/**
 * A crosshair round the selected event's published point, with that point's
 * position and `note` (the publisher's update time) beside it. `photo` is set
 * while a satellite or aerial image is the base, where it's drawn white. It's an HTML marker rather than another map layer, so
 * it stays crisp and costs no style changes. Decorative for screen readers:
 * the event's page says where it is in words.
 */
export function Reticle({ map, position, note, photo }: { map: maplibregl.Map; position: [number, number]; note?: string; photo?: boolean }) {
  const [node] = useState(() => {
    const el = document.createElement('div')
    el.setAttribute('aria-hidden', 'true')
    return el
  })
  const [lng, lat] = position

  useEffect(() => {
    const marker = new maplibregl.Marker({ element: node, anchor: 'center' }).setLngLat([lng, lat]).addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, node, lng, lat])

  return createPortal(
    <div className="reticle" aria-hidden>
      <Crosshair size={88} className={photo ? '' : 'crosshair-map'} />
      <span className="reticle-tag">
        {latLngText([lng, lat])}
        {note && <span className="block text-kumo-subtle">{note}</span>}
      </span>
    </div>,
    node,
  )
}
