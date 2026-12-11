import { Button, Tabs } from '@cloudflare/kumo'
import { GlobeHemisphereEastIcon, MapTrifoldIcon } from '@phosphor-icons/react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { deaCredit } from '../api/deaSentinel'
import { QLD_AERIAL_ACKNOWLEDGEMENT, QLD_AERIAL_BOUNDS, QLD_AERIAL_CREDIT, QLD_AERIAL_TILES } from '../api/qldImagery'
import { brisbaneDayDateTime } from '../lib/aest'
import { timeAgo } from '../lib/format'
import { scaleBar, scaleBarAt, tileView } from '../lib/tileView'
import { LOOK_HEIGHT, LOOK_WIDTH, LookFrame } from './LookFrame'
import { LookLog } from './look/LookLog'
import { findPicture, type LogStep, type Pick } from './look/sentinelSearch'
import { Section } from './ui/Section'

// The full look loads its globe only when opened.
const LookView = lazy(() => import('./look/LookView').then((m) => ({ default: m.LookView })))

/** The aerial photo at zoom 17: about 1 m a pixel in south-east Queensland. */
const AERIAL_ZOOM = 17
/** The satellite picture is 5 km wide in Web Mercator metres: Sentinel-2's own 10 m a pixel across the frame. */
const SATELLITE_METRES = 5000

type View = 'satellite' | 'aerial'
const VIEWS: { value: View; label: string }[] = [
  { value: 'satellite', label: 'Latest satellite' },
  { value: 'aerial', label: 'Aerial photo' },
]
const isView = (v: unknown): v is View => v === 'satellite' || v === 'aerial'

type Search = { state: 'loading' } | { state: 'failed' } | { state: 'done'; pick: Pick | null }

const tileUrl = (z: number, x: number, y: number) => QLD_AERIAL_TILES.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))

/**
 * The published point from above, two ways: the newest Sentinel-2 image with
 * little cloud (Geoscience Australia, every few days, 10 m a pixel) and the
 * state's sharper aerial photo (2022 or older). Each is labelled with what it
 * is and when it was taken, and neither shows today's traffic. The satellite
 * picture is shown from the fetched answer in memory, never stored.
 */
export function ClosestLook({ position, place, now, onShowOnMap }: { position: [number, number]; place: string; now: number; onShowOnMap?: () => void }) {
  const [view, setView] = useState<View>('satellite')
  const [search, setSearch] = useState<Search>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [log, setLog] = useState<LogStep[]>([])
  const [full, setFull] = useState(false)
  const [lng, lat] = position

  // One catalogue search per point; the picture comes from the map service once a pass is chosen.
  useEffect(() => {
    const ctl = new AbortController()
    let src: string | null = null
    findPicture([lng, lat], { width: LOOK_WIDTH, height: LOOK_HEIGHT, metres: SATELLITE_METRES }, ctl.signal, (steps) => !ctl.signal.aborted && setLog(steps))
      .then((pick) => {
        src = pick?.src ?? null
        setSearch({ state: 'done', pick })
      })
      .catch(() => !ctl.signal.aborted && setSearch({ state: 'failed' }))
    return () => {
      ctl.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [lng, lat, attempt])

  const [w, s, e, n] = QLD_AERIAL_BOUNDS
  const aerialCovered = lng >= w && lng <= e && lat >= s && lat <= n

  return (
    <Section title="Closest look" hint="The published point from above. Neither picture shows today's traffic.">
      <div className="grid gap-2">
        <Tabs size="sm" value={view} onValueChange={(v) => isView(v) && setView(v)} tabs={VIEWS} />
        {view === 'satellite' ? (
          <SatelliteView search={search} log={log} position={position} place={place} now={now} onRetry={() => {
              setSearch({ state: 'loading' })
              setAttempt((a) => a + 1)
            }} onAerial={() => setView('aerial')} />
        ) : aerialCovered ? (
          <AerialView position={position} place={place} />
        ) : (
          <p className="m-0 text-sm text-kumo-subtle">The state's aerial photos don't cover this point.</p>
        )}
        <Button size="sm" variant="primary" className="w-fit" icon={<GlobeHemisphereEastIcon />} onClick={() => setFull(true)}>
          Open the full look
        </Button>
        {full && (
          <Suspense fallback={null}>
            <LookView position={position} place={place} now={now} onClose={() => setFull(false)} />
          </Suspense>
        )}
        {onShowOnMap && (
          <Button size="sm" variant="secondary" className="w-fit" icon={<MapTrifoldIcon />} onClick={onShowOnMap}>
            Show the aerial photo on the map
          </Button>
        )}
      </div>
    </Section>
  )
}

function SatelliteView({ search, log, position, place, now, onRetry, onAerial }: { search: Search; log: LogStep[]; position: [number, number]; place: string; now: number; onRetry: () => void; onAerial: () => void }) {
  if (search.state === 'loading') {
    return (
      <div className="look-log relative grid content-center rounded-md ring ring-kumo-line" style={{ height: LOOK_HEIGHT }} role="status" aria-label="Searching Digital Earth Australia">
        <LookLog steps={log} live />
      </div>
    )
  }
  if (search.state === 'failed') {
    return (
      <div className="grid justify-items-start gap-2 text-sm">
        {log.length > 0 && <LookLog steps={log} />}
        <p className="m-0 text-kumo-strong">Digital Earth Australia didn't answer, so there's no satellite picture.</p>
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      </div>
    )
  }
  if (!search.pick) {
    return (
      <p className="m-0 text-sm text-kumo-strong">
        Digital Earth Australia has no Sentinel-2 picture of this point from the last 30 days clear enough to show.{' '}
        <button type="button" className="underline" onClick={onAerial}>
          See the aerial photo
        </button>
        .
      </p>
    )
  }
  const { pass, newerCloudy, src, unpublished } = search.pick
  const [, lat] = position
  const mpp = (SATELLITE_METRES * Math.cos((lat * Math.PI) / 180)) / LOOK_WIDTH
  const when = `${brisbaneDayDateTime.format(pass.at)} AEST`
  return (
    <figure className="m-0 grid gap-1.5">
      <LookFrame
        key={`${pass.collection}/${pass.at}`}
        images={[{ src, left: 0, top: 0, width: LOOK_WIDTH, height: LOOK_HEIGHT }]}
        label={`${pass.satellite} · MSI`}
        scale={scaleBarAt(mpp, 110)}
        description={`${pass.satellite} satellite image of ${place}, taken ${when}. QLDTraffic's published point is at the centre.`}
        failText="Digital Earth Australia didn't return the picture"
        scan={{ key: `${pass.collection}/${pass.at}`, direction: pass.orbit === 'ascending' ? 'up' : 'down' }}
      />
      <figcaption className="grid gap-1">
        <p className="sheet-meta m-0 uppercase">
          {pass.satellite} · {when} · {timeAgo(pass.at, now)}
        </p>
        <p className="sheet-meta m-0 uppercase">
          10 m a pixel · cloud over the scene {Math.round(pass.cloud)}%{newerCloudy ? ` · ${newerCloudy} newer ${newerCloudy === 1 ? 'pass was' : 'passes were'} too cloudy` : ''}
        </p>
        <details className="sheet-meta uppercase">
          <summary className="cursor-pointer">How Roadbeat found it</summary>
          <LookLog steps={log} />
        </details>
        {unpublished.length > 0 && (
          <p className="m-0 text-xs text-kumo-subtle">
            Newer: {unpublished.map((u) => `${u.satellite}, ${brisbaneDayDateTime.format(u.at)} AEST`).join('; ')}. Digital Earth Australia has listed {unpublished.length === 1 ? 'it' : 'them'} but not yet published the picture.
          </p>
        )}
        <p className="m-0 text-xs text-kumo-subtle">
          {deaCredit(new Date(pass.at).getUTCFullYear())}
        </p>
      </figcaption>
    </figure>
  )
}

function AerialView({ position, place }: { position: [number, number]; place: string }) {
  const tiles = tileView(position, AERIAL_ZOOM, LOOK_WIDTH, LOOK_HEIGHT)
  return (
    <figure className="m-0 grid gap-1.5">
      <LookFrame
        images={tiles.map((t) => ({ src: tileUrl(t.z, t.x, t.y), left: t.left, top: t.top, width: 256, height: 256 }))}
        label="QLD aerial · 2022 or older"
        scale={scaleBar(position[1], AERIAL_ZOOM, 110)}
        description={`Queensland Government aerial photo of ${place}, 2022 or older. QLDTraffic's published point is at the centre.`}
        failText="The state's server didn't return the photo"
      />
      <figcaption className="grid gap-1">
        <p className="sheet-meta m-0 uppercase">Queensland Government aerial photo · 2022 or older · about 1 m a pixel</p>
        <details className="text-xs text-kumo-subtle">
          <summary className="cursor-pointer">Credit and terms</summary>
          <p className="mt-1">{QLD_AERIAL_CREDIT}</p>
          <p className="mt-1">{QLD_AERIAL_ACKNOWLEDGEMENT}</p>
        </details>
      </figcaption>
    </figure>
  )
}
