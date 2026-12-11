// A drawn satellite for the map: a body with two solar wings, turned to its
// direction of travel, with a pulse on the ground below it and its name,
// calculated height and the word "calculated" beside it. Built as plain DOM
// for a MapLibre marker, which owns the element.

const SVG = `<svg class="sat-craft" viewBox="-32 -32 64 64" width="56" height="56" aria-hidden="true">
  <g class="sat-wing">
    <rect x="-30" y="-5" width="19" height="10" />
    <path d="M-25.3 -5v10M-20.5 -5v10M-15.8 -5v10M-30 0h19" />
  </g>
  <g class="sat-wing">
    <rect x="11" y="-5" width="19" height="10" />
    <path d="M15.8 -5v10M20.5 -5v10M25.3 -5v10M11 0h19" />
  </g>
  <path class="sat-strut" d="M-11 0h5M6 0h5" />
  <rect class="sat-body" x="-6" y="-9" width="12" height="18" rx="1.5" />
  <path class="sat-lens" d="M-3 9h6l-1.5 4h-3z" />
  <circle class="sat-light" cx="0" cy="-5" r="1.6" />
</svg>`

export function satelliteMarker(name: string): { el: HTMLElement; setHeight: (km: number) => void; setHeading: (deg: number) => void } {
  const el = document.createElement('div')
  el.className = 'look-sat'
  el.setAttribute('aria-hidden', 'true')
  const pulse = document.createElement('span')
  pulse.className = 'sat-pulse'
  const craft = document.createElement('span')
  craft.className = 'sat-turn'
  craft.innerHTML = SVG
  const tag = document.createElement('span')
  tag.className = 'look-chip look-sat-tag'
  el.append(pulse, craft, tag)
  return {
    el,
    setHeight: (km) => (tag.textContent = `${name} · ${Math.round(km)} km up · calculated`),
    // The body points along the track; the wings stand across it, the way Sentinel-2 flies.
    setHeading: (deg) => (craft.style.transform = `rotate(${Math.round(deg)}deg)`),
  }
}
