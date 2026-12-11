import { WarningIcon } from '@phosphor-icons/react'
import type { MapStatus } from '../../lib/mapStatus'

/**
 * The road events feed's status in the map's corner: what's shown, who
 * published it, and when Roadbeat last read it. Stale is said in words, with a
 * warning shape, not only a colour.
 */
export function MapStatusLine({ status, className = '' }: { status: MapStatus; className?: string }) {
  return (
    <div className={`map-glass sheet-meta pointer-events-none px-2 py-1 leading-snug uppercase ${className}`}>
      <p className="m-0 font-medium text-kumo-strong">{status.source}</p>
      <p className={`m-0 flex items-center gap-1 ${status.stale ? 'text-kumo-strong' : ''}`}>
        {status.stale && <WarningIcon size={12} weight="fill" className="shrink-0 text-kumo-warning" aria-hidden />}
        {status.read}
      </p>
    </div>
  )
}
