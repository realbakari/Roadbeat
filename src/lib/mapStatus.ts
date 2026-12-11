import { brisbaneClockSeconds } from './aest'
import { isStale } from './feedAge'
import { timeAgo } from './format'

export interface MapStatus {
  /** How many events the map shows (after the reader's filters) and who published them: "514 events shown · QLDTraffic". */
  source: string
  /** When Roadbeat last read the feed, in AEST, with its age; or why there's nothing. */
  read: string
  /** The last good read is overdue or the latest read failed: said in words as well as shown. */
  stale: boolean
}

/**
 * The status line in the map's corner for the road events feed. No count is
 * given before the first good read, so an unread feed never reads as zero
 * events. After a failed read the last good count stays, marked stale.
 */
export function mapStatus(count: number, fetchedAt: number | null, error: string | null, now: number): MapStatus {
  if (fetchedAt == null) {
    return { source: 'QLDTraffic', read: error ? "Couldn't read the feed" : 'Reading the feed…', stale: false }
  }
  const stale = isStale(fetchedAt, !!error, now)
  const at = `${brisbaneClockSeconds.format(fetchedAt)} AEST`
  return {
    source: `${count.toLocaleString('en-AU')} ${count === 1 ? 'event' : 'events'} shown · QLDTraffic`,
    read: `${stale ? 'Stale · last read' : 'Read'} ${at} · ${timeAgo(fetchedAt, now)}`,
    stale,
  }
}
