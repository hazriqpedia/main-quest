/**
 * Two small gauges for the Credit screen. Both only turn a figure the facts already hold into a position
 * on a bar; nothing is worked out here beyond that scaling. Greys only.
 */

/** The score on the 300 to 850 range, with a tick at the start of each band. */
export function BandScale({ score, min, max, bands }: { score: number; min: number; max: number; bands: readonly { name: string; from: number }[] }) {
  const at = (value: number) => ((value - min) / (max - min)) * 100
  return (
    <div>
      <div role="img" aria-label={`Score ${score} on a scale of ${min} to ${max}`} className="relative h-1.5 rounded-full bg-zinc-800">
        {bands.slice(1).map((band) => (
          <span key={band.name} aria-hidden className="absolute top-0 h-full w-px bg-zinc-950" style={{ left: `${at(band.from)}%` }} />
        ))}
        <span aria-hidden className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-zinc-100 ring-2 ring-zinc-950" style={{ left: `${at(score)}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] tabular-nums text-zinc-600" aria-hidden>
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  )
}

/** A share of a whole (0 to 100), with an optional marker such as the comfortable level. */
export function Meter({ pct, mark, label }: { pct: number; mark?: number; label: string }) {
  const clamp = (value: number) => Math.max(0, Math.min(100, value))
  return (
    <div role="img" aria-label={label} className="relative h-1.5 rounded-full bg-zinc-800">
      <span aria-hidden className="absolute left-0 top-0 h-full rounded-full bg-zinc-400" style={{ width: `${clamp(pct)}%` }} />
      {mark !== undefined && <span aria-hidden className="absolute -top-0.5 h-2.5 w-px bg-zinc-100" style={{ left: `${clamp(mark)}%` }} />}
    </div>
  )
}
