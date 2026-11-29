/** The one celebration: a text-sized firework beside "All paid". The tick is green; the firework is colourful only while it bursts. */
const COLOURS = ['#fbbf24', '#f472b6', '#38bdf8']
const SPARKS = [0, 1, 2, 3, 4, 5]

export function Firework() {
  return (
    <svg data-testid="firework" width="16" height="16" viewBox="-12 -12 24 24" aria-hidden className="shrink-0 overflow-visible">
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

export function AllPaid() {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-green-400">✓</span>
      All paid
      <Firework />
    </span>
  )
}
