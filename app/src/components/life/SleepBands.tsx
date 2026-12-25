/** Four weeks of nights: a band from falling asleep to waking, so a steady or a changing rhythm shows by eye. */
import { sinceSix, type LastNight } from '../../../../domains/life/activity.ts'
import { fullDay } from '../DayGrid.tsx'
import { bedtime, hours } from '../life-year/words.ts'
import { Columns } from './Columns.tsx'

/** Lines every three hours, counted from six in the evening. */
const EVERY = 180
const named = (minutes: number) => {
  const hour = (minutes / 60 + 18) % 24
  return hour === 12 ? 'noon' : `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`
}

export function SleepBands({ nights }: { nights: LastNight[] }) {
  const timed = nights.flatMap((n) => (n.bed && n.wake ? [{ from: sinceSix(n.bed), to: sinceSix(n.wake) }] : []))
  if (!timed.length) return null
  const top = Math.floor(Math.min(...timed.map((n) => n.from)) / EVERY) * EVERY
  const bottom = Math.ceil(Math.max(...timed.map((n) => n.to)) / EVERY) * EVERY
  const place = (minutes: number) => ((minutes - top) / (bottom - top)) * 100
  const lines = Array.from({ length: (bottom - top) / EVERY + 1 }, (_, i) => top + i * EVERY)

  return (
    <Columns
      title="Asleep to awake"
      items={nights.map((n) => ({ ...n, key: n.date }))}
      read={(n) => ({
        when: fullDay(n.date),
        what: n.hours === null ? 'not recorded' : n.bed && n.wake ? `${bedtime(n.bed)} to ${bedtime(n.wake)} · ${hours(n.hours)}` : `${hours(n.hours)} · times unclear`,
      })}
      behind={lines.map((at) => (
        <i key={at} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-zinc-800/60 not-italic" style={{ top: `${place(at)}%` }}>
          <span className="absolute -top-2 right-full pr-2 text-[10px] whitespace-nowrap text-zinc-500">{named(at)}</span>
        </i>
      ))}
      below={<p className="mt-3 flex items-center gap-1.5 text-[10px] text-zinc-500"><i aria-hidden className="size-1.5 border border-zinc-600" /> not recorded, or times unclear</p>}
    >
      {(n, picked) =>
        n.bed && n.wake ? (
          <i className={`absolute inset-x-0 rounded-sm ${picked ? 'bg-zinc-100' : 'bg-zinc-500'}`} style={{ top: `${place(sinceSix(n.bed))}%`, height: `${place(sinceSix(n.wake)) - place(sinceSix(n.bed))}%` }} />
        ) : (
          <i className={`absolute bottom-0 left-1/2 size-1.5 -translate-x-1/2 border ${picked ? 'border-zinc-100' : 'border-zinc-600'}`} />
        )
      }
    </Columns>
  )
}
