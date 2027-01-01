/** The one celebration: a text-sized firework beside "All paid". The tick is green; the firework is colourful only while it bursts. */
import { useEffect, useState } from 'react'
import { demo } from '../api.ts'
import { today } from '../form.ts'

const COLOURS = ['#fbbf24', '#f472b6', '#38bdf8']
const SPARKS = [0, 1, 2, 3, 4, 5]

export function Firework({ size = 16 }: { size?: number }) {
  return (
    <svg data-testid="firework" width={size} height={size} viewBox="-12 -12 24 24" aria-hidden className="shrink-0 overflow-visible">
      <g className="firework">
        {SPARKS.map((i) => (
          <g key={i} transform={`rotate(${i * 60})`} className="spark" style={{ '--spark': COLOURS[i % COLOURS.length] } as React.CSSProperties} strokeWidth="2" strokeLinecap="round">
            <path d="M0 -5V-10" />
            <path d="M0 -8h.01" transform="rotate(30)" />
          </g>
        ))}
      </g>
    </svg>
  )
}

/** For what is celebrated once on this Mac, never again on a later visit. */
function Once({ id, size }: { id: string; size?: number }) {
  const key = `main-quest-${id}`
  const [fresh] = useState(() => {
    try {
      return !demo && localStorage.getItem(key) === null
    } catch {
      return false
    }
  })
  useEffect(() => {
    if (!fresh) return
    try {
      localStorage.setItem(key, today())
    } catch {
      // Private windows may refuse; it is only shown again.
    }
  }, [fresh, key])
  return fresh ? <Firework size={size} /> : null
}
/** Its own piece for each thing celebrated, so a second one on the same visit is fresh too. */
export const OnceFirework = (props: { id: string; size?: number }) => <Once key={props.id} {...props} />

export function AllPaid() {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-green-400">✓</span>
      All paid
      <Firework />
    </span>
  )
}
