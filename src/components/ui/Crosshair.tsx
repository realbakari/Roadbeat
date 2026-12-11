/**
 * The crosshair that marks a published point, on the map and over photos: a
 * dark knock-out stroke under a thin white ring, four ticks and a centre dot,
 * so it reads over pale roads and dark bush alike. It locks in from 1.6× when
 * it appears (a fade only, under reduced motion).
 */
export function Crosshair({ size, className = '' }: { size: number; className?: string }) {
  const ticks = 'M0 -30V-19M0 19V30M-30 0H-19M19 0H30'
  return (
    <svg className={`crosshair ${className}`} width={size} height={size} viewBox="-32 -32 64 64" aria-hidden>
      <g className="crosshair-knock">
        <circle r="14" />
        <path d={ticks} />
      </g>
      <circle r="14" className="crosshair-ring" />
      <path d={ticks} className="crosshair-ring" />
      <circle r="1.6" className="crosshair-dot" />
    </svg>
  )
}
