import { Badge } from '@cloudflare/kumo'
import type { ReactNode } from 'react'
import { typeMeta } from '../lib/eventMeta'

/**
 * An event's type in words, in a neutral badge, with the type's map colour on a
 * dot beside the words: colour sits on a shape, as on the map, and the words
 * stay readable in the ink colour.
 */
export function TypeBadge({ type, children }: { type: string; children: ReactNode }) {
  return (
    <Badge variant="secondary">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: typeMeta(type).color }} aria-hidden />
        {children}
      </span>
    </Badge>
  )
}
