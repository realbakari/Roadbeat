import { brisbaneDayDateTime, brisbaneDateOnly } from '../../lib/aest'
import { passTicks } from '../../lib/lookView'
import type { SentinelPass } from '../../lib/sentinelLook'

const DAYS = 30

/**
 * Every Sentinel-2 pass over the point in the last 30 days, placed by when it
 * was taken. A filled square is clear enough to show, a hollow one was too
 * cloudy; each says its satellite, time and cloud cover in words too. Any pass
 * can be chosen, cloudy ones included, to see the cloud for yourself.
 */
export function PassTimeline({ passes, now, shown, onChoose }: { passes: SentinelPass[]; now: number; shown: SentinelPass | null; onChoose: (p: SentinelPass) => void }) {
  const ticks = passTicks(passes, now, DAYS)
  return (
    <div className="grid gap-2">
      <div className="look-timeline relative h-12">
        {ticks.map(({ pass, x, clear }) => {
          const on = pass === shown
          const label = `${pass.satellite}, ${brisbaneDayDateTime.format(pass.at)} AEST, cloud ${Math.round(pass.cloud)}%${clear ? '' : ', too cloudy'}`
          return (
            <button
              key={`${pass.collection}/${pass.at}`}
              type="button"
              className={`look-tick absolute top-1/2 ${clear ? 'look-tick-clear' : ''} ${on ? 'look-tick-on' : ''}`}
              style={{ left: `${x * 100}%` }}
              aria-label={label}
              aria-pressed={on}
              title={label}
              onClick={() => onChoose(pass)}
            />
          )
        })}
      </div>
      <div className="sheet-meta flex justify-between">
        <span>{brisbaneDateOnly.format(now - DAYS * 86_400_000)}</span>
        <span>Now</span>
      </div>
      <p className="sheet-meta m-0 flex flex-wrap gap-x-4 gap-y-1">
        <span>
          <span className="look-tick look-tick-clear look-tick-key" aria-hidden /> Clear enough
        </span>
        <span>
          <span className="look-tick look-tick-key" aria-hidden /> Too cloudy
        </span>
        <span>
          {ticks.length} {ticks.length === 1 ? 'pass' : 'passes'}
        </span>
      </p>
    </div>
  )
}
