import { Button } from '@cloudflare/kumo'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Crosshair } from './ui/Crosshair'

export interface LookImage {
  src: string
  left: number
  top: number
  width: number
  height: number
}

/** Pictures already revealed this session: each scans in once, then simply shows. */
const scanned = new Set<string>()

/** The frame's size in CSS pixels; wider panels crop the sides, so the point stays at the centre. */
export const LOOK_WIDTH = 480
export const LOOK_HEIGHT = 220

/**
 * A photo of a place with the published point at its centre, as both views of
 * Closest look show it: one or more images placed in a fixed frame, a crosshair,
 * a label plate, north and a scale bar. The frame keeps its size while loading
 * and says so in words; if any image fails it says so, with a retry, rather
 * than showing part of a picture. With `scan`, a new satellite picture is
 * revealed the way a pushbroom sensor builds it: a scan line moves across it
 * in the pass's direction (1.6 s, linear), and the crosshair locks on as the
 * line crosses the centre. Reduced motion: a fade.
 */
export function LookFrame({
  images,
  label,
  scale,
  description,
  failText,
  scan,
}: {
  images: LookImage[]
  label: ReactNode
  scale: { px: number; label: string }
  description: string
  failText: string
  /** Reveal the picture line by line in the satellite's direction of travel, once per session per `key`. */
  scan?: { key: string; direction: 'down' | 'up' }
}) {
  const [scanning] = useState(() => !!scan && !scanned.has(scan.key))
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(0)
  const [failed, setFailed] = useState(false)
  const ready = loaded >= images.length
  // The scan waits until most of the frame is on screen, so it isn't spent where no one sees it.
  const frame = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = frame.current
    if (!scanning || !el) return
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setInView(true), { threshold: 0.6 })
    io.observe(el)
    return () => io.disconnect()
  }, [scanning])
  const scanKey = scan?.key
  useEffect(() => {
    if (ready && inView && scanKey) scanned.add(scanKey)
  }, [ready, inView, scanKey])

  const retry = () => {
    setLoaded(0)
    setFailed(false)
    setAttempt((a) => a + 1)
  }

  return (
    <div ref={frame} role="img" aria-label={description} className="relative overflow-hidden rounded-md bg-kumo-recessed ring ring-kumo-line" style={{ height: LOOK_HEIGHT }}>
      <div
        key={attempt}
        className={`absolute top-1/2 left-1/2 ${ready ? (scanning ? '' : 'look-fade') : 'opacity-0'}`}
        style={{ width: LOOK_WIDTH, height: LOOK_HEIGHT, transform: 'translate(-50%, -50%)' }}
      >
        {images.map((im) => (
          <img
            key={im.src}
            src={im.src}
            alt=""
            width={im.width}
            height={im.height}
            draggable={false}
            onLoad={() => setLoaded((c) => c + 1)}
            onError={() => setFailed(true)}
            className="absolute max-w-none select-none"
            style={{ left: im.left, top: im.top, width: im.width, height: im.height }}
          />
        ))}
      </div>
      {!ready && (
        <div className="look-waiting sheet-meta uppercase" role="status">
          {failed ? (
            <span className="grid justify-items-center gap-2 px-4 text-center text-kumo-strong">
              {failText}
              <Button size="sm" variant="secondary" onClick={retry}>
                Retry
              </Button>
            </span>
          ) : (
            <span>
              Loading photo
              <span className="look-caret" aria-hidden />
            </span>
          )}
        </div>
      )}
      {ready && scanning && scan && (
        <div className={`look-sweep look-sweep-${scan.direction} ${inView ? '' : 'look-paused'}`} aria-hidden>
          <span className="look-scanline" />
        </div>
      )}
      {ready && (
        <div aria-hidden>
          <Crosshair size={64} className={`look-crosshair ${scanning ? `look-crosshair-late ${inView ? '' : 'look-paused'}` : ''}`} />
          <span className="look-chip sheet-meta absolute top-2 left-2">{label}</span>
          <span className="look-chip sheet-meta absolute top-2 right-2 flex items-center gap-1">
            <svg width="8" height="10" viewBox="0 0 8 10">
              <path d="M4 0.5 7.5 9.5 4 7.2 0.5 9.5Z" fill="currentColor" />
            </svg>
            N
          </span>
          <span className="absolute bottom-2 left-2 grid gap-1">
            <span className="block h-1.5 border-x border-b border-white" style={{ width: scale.px, filter: 'drop-shadow(0 0 1px rgb(0 0 0 / 0.9))' }} />
            <span className="look-chip sheet-meta w-fit">{scale.label}</span>
          </span>
        </div>
      )}
    </div>
  )
}
