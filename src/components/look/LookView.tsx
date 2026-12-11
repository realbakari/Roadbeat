import { ArrowCounterClockwiseIcon, XIcon } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CELESTRAK_CREDIT, fetchSentinelElements, type OrbitElements } from '../../api/celestrak'
import { deaCredit } from '../../api/deaSentinel'
import { QLD_AERIAL_BOUNDS, QLD_AERIAL_CREDIT } from '../../api/qldImagery'
import { DAILY_PASSES } from '../../api/satelliteImagery'
import { brisbaneDayDateTime } from '../../lib/aest'
import { latLngText } from '../../lib/coords'
import { timeAgo } from '../../lib/format'
import { globeImageDate } from '../../lib/lookView'
import { elementsFor, groundSamples } from '../../lib/orbit'
import type { SentinelPass } from '../../lib/sentinelLook'
import { LookLog } from './LookLog'
import { LookStage, SCENE_METRES, SCENE_PX } from './LookStage'
import { PassTimeline } from './PassTimeline'
import { findPicture, passPicture, type LogStep, type Pick } from './sentinelSearch'

const SIZE = { width: SCENE_PX, height: SCENE_PX, metres: SCENE_METRES }

type Search = { state: 'loading' } | { state: 'failed' } | { state: 'done'; pick: Pick | null }
/** The pass on show: the search's pick, or one the reader chose on the timeline. */
type Shown = { pass: SentinelPass; src: string | null; loading: boolean }

/**
 * The full look: a full-screen view of one published point, coming down from
 * orbit onto the newest clear Sentinel-2 picture of it, with every pass of
 * the last 30 days on a timeline to choose from and the state's aerial photo
 * to compare with. Everything shown is as its publisher released it, and the
 * search's own steps are listed with how long each took.
 */
export function LookView({ position, place, now, onClose }: { position: [number, number]; place: string; now: number; onClose: () => void }) {
  const [search, setSearch] = useState<Search>({ state: 'loading' })
  const [log, setLog] = useState<LogStep[]>([])
  const [chosen, setChosen] = useState<Shown | null>(null)
  const [blend, setBlend] = useState(0)
  const [replay, setReplay] = useState(0)
  // Orbit elements for the satellite's calculated track: null while reading, 'failed' if CelesTrak didn't answer.
  const [elements, setElements] = useState<OrbitElements[] | 'failed' | null>(null)
  useEffect(() => {
    let live = true
    fetchSentinelElements()
      .then((e) => live && setElements(e))
      .catch(() => live && setElements('failed'))
    return () => {
      live = false
    }
  }, [])
  const close = useRef<HTMLButtonElement>(null)
  // Held in a ref so the page clock re-rendering the parent doesn't re-run the focus effect.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])
  const [lng, lat] = position

  useEffect(() => {
    const ctl = new AbortController()
    let src: string | null = null
    findPicture([lng, lat], SIZE, ctl.signal, (steps) => !ctl.signal.aborted && setLog(steps))
      .then((pick) => {
        src = pick?.src ?? null
        setSearch({ state: 'done', pick })
      })
      .catch(() => !ctl.signal.aborted && setSearch({ state: 'failed' }))
    return () => {
      ctl.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [lng, lat])

  // A pass chosen on the timeline: its own picture, fetched on demand.
  const chosenPass = chosen?.pass
  useEffect(() => {
    if (!chosenPass) return
    const ctl = new AbortController()
    let src: string | null = null
    passPicture(chosenPass, [lng, lat], SIZE, ctl.signal)
      .then((s) => {
        src = s
        setChosen({ pass: chosenPass, src: s, loading: false })
      })
      .catch(() => !ctl.signal.aborted && setChosen({ pass: chosenPass, src: null, loading: false }))
    return () => {
      ctl.abort()
      if (src) URL.revokeObjectURL(src)
    }
  }, [chosenPass, lng, lat])

  // Escape closes; the page behind doesn't scroll; focus starts on Close and returns afterwards.
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    close.current?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      before?.focus()
    }
  }, [])

  const pick = search.state === 'done' ? search.pick : null
  const pickPass = pick?.pass
  // Six minutes either side of the capture: long enough to cross the tiles and their surrounds.
  const track = useMemo(() => {
    if (!pickPass || !Array.isArray(elements)) return null
    const el = elementsFor(elements, pickPass.satellite)
    return el ? { samples: groundSamples(el, pickPass.at - 360_000, pickPass.at + 360_000, 2000), satellite: pickPass.satellite } : null
  }, [pickPass, elements])
  const pass = chosen?.pass ?? pick?.pass ?? null
  const src = chosen ? chosen.src : (pick?.src ?? null)
  const [w, s, e, n] = QLD_AERIAL_BOUNDS
  const aerial = lng >= w && lng <= e && lat >= s && lat <= n
  const globeDate = globeImageDate(pass?.at ?? now, now)
  const groundKm = ((SCENE_METRES * Math.cos((lat * Math.PI) / 180)) / 1000).toFixed(1)
  const when = pass ? `${brisbaneDayDateTime.format(pass.at)} AEST` : null

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Closest look at ${place}`} className="look-view fixed inset-0 z-50 bg-black text-white">
      <div className="absolute inset-0 max-md:bottom-[46vh]">
      <LookStage
        position={position}
        picture={pass && src ? { key: `${pass.collection}/${pass.at}`, src, direction: pass.orbit === 'ascending' ? 'up' : 'down' } : null}
        settled={search.state !== 'loading' && elements !== null}
        track={track}
        blend={blend}
        aerial={aerial}
        globeDate={globeDate}
        replay={replay}
        swath={pick ? { footprints: pick.pass.footprints, label: `${pick.pass.satellite} imaged ${pick.pass.footprints.length === 1 ? 'this tile' : 'these tiles'} · ${brisbaneDayDateTime.format(pick.pass.at)} AEST` } : null}
      />
      </div>
      <aside className="look-panel hud-panel absolute grid content-start gap-5 overflow-y-auto p-5 max-md:inset-x-0 max-md:bottom-0 max-md:h-[46vh] md:top-4 md:right-4 md:bottom-4 md:w-[392px]">
        <header className="flex items-start gap-3">
          <div className="grid min-w-0 flex-1 gap-1">
            <p className="sheet-label m-0">Closest look</p>
            <h2 className="hud-title">{place}</h2>
            <p className="sheet-meta m-0">QLDTraffic's published point · {latLngText(position)}</p>
          </div>
          <button ref={close} type="button" className="hud-btn" aria-label="Close the closest look" onClick={onClose}>
            <XIcon aria-hidden /> Esc
          </button>
        </header>

        {search.state === 'loading' && (
          <section className="grid gap-2" role="status" aria-label="Searching Digital Earth Australia">
            <p className="sheet-label m-0">01 · Searching</p>
            <LookLog steps={log} live />
          </section>
        )}
        {search.state === 'failed' && (
          <section className="grid gap-2">
            <LookLog steps={log} />
            <p className="m-0 text-sm font-semibold">Digital Earth Australia didn't answer, so there's no satellite picture.</p>
          </section>
        )}
        {search.state === 'done' && !pass && <p className="m-0 text-sm font-semibold">Digital Earth Australia has no Sentinel-2 picture of this point from the last 30 days clear enough to show.</p>}

        {pass && (
          <section className="grid gap-3">
            <p className="sheet-label m-0">01 · Capture</p>
            <div className="grid gap-1">
              <p className="m-0 font-mono text-3xl tracking-tight text-(--hud-signal)">{pass.satellite}</p>
              <p className="sheet-meta m-0">
                {when} · {timeAgo(pass.at, now)}
              </p>
            </div>
            <dl className="look-stats m-0 grid grid-cols-2 gap-px overflow-hidden">
              <Stat label="Pixel" value="10 m" />
              <Stat label="Cloud over the scene" value={`${Math.round(pass.cloud)}%`} />
              {pass.orbit ? <Stat label="Pass" value={pass.orbit === 'descending' ? 'North to south' : 'South to north'} /> : <Stat label="Sensor" value="MSI" />}
              <Stat label="Scene" value={`${groundKm} km across`} />
            </dl>
            {chosen?.loading && <p className="sheet-meta m-0" role="status">Fetching this pass's picture…</p>}
            {chosen && !chosen.loading && !chosen.src && <p className="m-0 text-sm font-semibold">Digital Earth Australia has listed this pass but hasn't published its picture yet.</p>}
            {!chosen && pick && pick.unpublished.length > 0 && (
              <p className="m-0 text-xs text-white/60">
                Newer: {pick.unpublished.map((u) => `${u.satellite}, ${brisbaneDayDateTime.format(u.at)} AEST`).join('; ')}. Listed but not yet published.
              </p>
            )}
            <button type="button" className="hud-btn w-fit" onClick={() => setReplay((r) => r + 1)}>
              <ArrowCounterClockwiseIcon aria-hidden /> Replay from orbit
            </button>
          </section>
        )}

        {pick && (
          <section className="grid gap-2">
            <p className="sheet-label m-0">02 · Every pass, last 30 days</p>
            <PassTimeline passes={pick.passes} now={now} shown={pass} onChoose={(p) => setChosen(p === pick.pass ? null : { pass: p, src: null, loading: true })} />
          </section>
        )}

        {pass && aerial && (
          <section className="grid gap-2">
            <p className="sheet-label m-0">03 · Compare</p>
            <label className="grid gap-1.5 text-sm">
              <span className="sheet-meta flex justify-between">
                <span>Satellite, {brisbaneDayDateTime.format(pass.at)}</span>
                <span>Aerial, 2022 or older</span>
              </span>
              <input type="range" min={0} max={100} value={Math.round(blend * 100)} onChange={(ev) => setBlend(Number(ev.target.value) / 100)} className="look-range w-full" aria-valuetext={`${Math.round(blend * 100)}% aerial photo`} />
            </label>
          </section>
        )}

        {search.state === 'done' && (
          <details className="grid gap-2">
            <summary className="sheet-label cursor-pointer">How Roadbeat found it</summary>
            <LookLog steps={log} />
          </details>
        )}

        <footer className="grid gap-1.5 text-xs text-white/60">
          <p className="m-0">Neither picture shows today's traffic.</p>
          {pass && <p className="m-0">{deaCredit(new Date(pass.at).getUTCFullYear())}</p>}
          <p className="m-0">
            Globe: {DAILY_PASSES.noaa20.credit}, {globeDate} (UTC).
          </p>
          {track && <p className="m-0">Satellite track: calculated by Roadbeat from today's published orbit elements (SGP4), not a published position. {CELESTRAK_CREDIT}.</p>}
          {pass && !track && elements !== null && <p className="m-0 text-white">No satellite track: {elements === 'failed' ? "CelesTrak didn't answer" : "CelesTrak lists no elements for this satellite"}.</p>}
          {aerial && <p className="m-0">Aerial photo: {QLD_AERIAL_CREDIT}</p>}
        </footer>
      </aside>
    </div>,
    document.body,
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5 bg-white/5 px-3 py-2">
      <dt className="sheet-meta">{label}</dt>
      <dd className="m-0 font-mono text-sm">{value}</dd>
    </div>
  )
}
