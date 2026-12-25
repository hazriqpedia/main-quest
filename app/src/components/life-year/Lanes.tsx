/**
 * The year month by month: one row a subject, all on the same twelve months, each with a scale of its own.
 * Bars start at zero; sleep and weight are points on a named range. Point at a month to read every row.
 */
import { useState, type ReactNode } from 'react'
import type { YearData } from '../../../shared.ts'
import { monthLabel, rm, wholeRm } from '../../format.ts'
import { Card } from '../ui.tsx'
import { hours } from './words.ts'

type Month = YearData['months'][number]
const TALL = 52
const HOLLOW = 'border border-b-0 border-dashed border-zinc-600 bg-zinc-800/40'

function Bars({ months, at, value, whole }: { months: Month[]; at: number | undefined; value: (m: Month) => number | null; whole: (m: Month) => boolean }) {
  const top = Math.max(1, ...months.map((m) => value(m) ?? 0))
  return (
    <div className="grid h-full grid-cols-12 items-end">
      {months.map((m, i) => {
        const v = value(m)
        return (
          <span key={m.month} className="flex h-full items-end justify-center px-1">
            {v === null
              ? <i className={`w-full max-w-9 border-b ${m.ahead ? 'border-transparent' : 'border-dashed border-zinc-700'}`} />
              : v === 0
              ? <i className="w-full max-w-9 border-b border-zinc-500" />
              : <i className={`w-full max-w-9 rounded-t ${whole(m) ? (i === at ? 'bg-white' : 'bg-zinc-300') : HOLLOW}`} style={{ height: Math.max(2, (v / top) * TALL) }} />}
          </span>
        )
      })}
    </div>
  )
}

function Points({ months, at, value, whole, range, line }: {
  months: Month[]
  at: number | undefined
  value: (m: Month) => number | null
  whole: (m: Month) => boolean
  range: [low: number, high: number]
  /** A level worth seeing the points against. */
  line?: number
}) {
  const y = (v: number) => 100 - ((v - range[0]) / (range[1] - range[0])) * 100
  const known = months.flatMap((m, i) => (value(m) === null ? [] : [{ i, v: value(m)!, whole: whole(m) }]))
  return (
    <div className="relative h-full">
      {line !== undefined && <i aria-hidden className="absolute inset-x-0 border-t border-dashed border-zinc-600" style={{ top: `${y(line)}%` }} />}
      <svg aria-hidden viewBox="0 0 12 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <polyline fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" className="text-zinc-600" points={known.map((p) => `${p.i + 0.5},${y(p.v)}`).join(' ')} />
      </svg>
      {known.map((p) => (
        <i key={p.i} aria-hidden className={`absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-zinc-900 ${p.whole ? (p.i === at ? 'bg-white' : 'bg-zinc-300') : 'border border-zinc-500 bg-zinc-900'}`} style={{ left: `${((p.i + 0.5) / 12) * 100}%`, top: `${y(p.v)}%` }} />
      ))}
    </div>
  )
}

/** Pay holds until it changes, so it is drawn as steps, from zero. */
function Steps({ months }: { months: Month[] }) {
  const top = Math.max(1, ...months.map((m) => m.pay_sen ?? 0))
  const y = (v: number) => 100 - (v / top) * 88
  const known = months.flatMap((m, i) => (m.pay_sen === null ? [] : [{ i, v: m.pay_sen }]))
  return (
    <div className="relative h-full">
      <svg aria-hidden viewBox="0 0 12 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <polyline fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" className="text-zinc-300" points={known.flatMap((p) => [`${p.i},${y(p.v)}`, `${p.i + 1},${y(p.v)}`]).join(' ')} />
      </svg>
      {known.filter((p, n) => n === 0 || known[n - 1]!.v !== p.v).map((p) => (
        <span key={p.i} aria-hidden className="absolute pl-1 pt-1 text-[10px] tabular-nums text-zinc-400" style={{ left: `${(p.i / 12) * 100}%`, top: `${y(p.v)}%` }}>{wholeRm(p.v)}</span>
      ))}
    </div>
  )
}

/** Only the subjects this year has at all. */
const said = (m: Month, has: Set<string>): string[] => [
  ...(!has.has('bought') ? [] : [m.bought_sen === null ? 'nothing recorded as bought' : `bought ${rm(m.bought_sen)}${m.cover === 'full' ? '' : m.cover === 'cards' ? ', cards only' : ', part of the month'}`]),
  ...(!has.has('sleep') ? [] : [m.sleep_hours === null ? 'sleep not recorded' : `slept ${hours(m.sleep_hours)} a night${m.nights_enough ? '' : `, only ${m.nights} ${m.nights === 1 ? 'night' : 'nights'}`}`]),
  ...(!has.has('walking') ? [] : [m.walk_min === null ? 'walking not recorded' : m.walk_min === 0 ? 'no walk started on a device' : `${m.walk_min.toLocaleString('en-MY')} min of walks`]),
  ...(m.weight_kg === null ? [] : [`${m.weight_kg} kg`]),
  ...(m.pay_sen === null ? [] : [`pay ${rm(m.pay_sen)}`]),
]

export function Lanes({ months, turns, year }: { months: Month[]; turns: { month: string; text: string }[]; year: number }) {
  const [over, setOver] = useState<number>()
  const [kept, setKept] = useState<number>()
  const at = over ?? kept
  const month = at === undefined ? undefined : months[at]

  const slept = months.flatMap((m) => (m.sleep_hours === null ? [] : [m.sleep_hours]))
  const weighed = months.flatMap((m) => (m.weight_kg === null ? [] : [m.weight_kg]))
  const sleepRange: [number, number] = [Math.min(5, Math.floor(Math.min(...slept))), Math.max(8, Math.ceil(Math.max(...slept)))]
  const weightRange: [number, number] = [Math.floor(Math.min(...weighed)) - 1, Math.ceil(Math.max(...weighed)) + 1]
  const lanes: { id: string; name: string; scale: string; draw: ReactNode }[] = []
  if (months.some((m) => m.bought_sen !== null)) lanes.push({ id: 'bought', name: 'Bought', scale: 'RM, from zero', draw: <Bars months={months} at={at} value={(m) => m.bought_sen} whole={(m) => m.cover === 'full'} /> })
  if (slept.length) lanes.push({ id: 'sleep', name: 'Sleep', scale: `${sleepRange[0]} to ${sleepRange[1]} h · line at 7`, draw: <Points months={months} at={at} value={(m) => m.sleep_hours} whole={(m) => m.nights_enough} range={sleepRange} line={7} /> })
  if (months.some((m) => (m.walk_min ?? 0) > 0)) lanes.push({ id: 'walking', name: 'Walks', scale: 'minutes, from zero', draw: <Bars months={months} at={at} value={(m) => m.walk_min} whole={() => true} /> })
  if (weighed.length) lanes.push({ id: 'weight', name: 'Weight', scale: `${weightRange[0]} to ${weightRange[1]} kg`, draw: <Points months={months} at={at} value={(m) => m.weight_kg} whole={() => true} range={weightRange} /> })
  if (months.some((m) => m.pay_sen !== null)) lanes.push({ id: 'pay', name: 'Pay', scale: 'RM, from zero', draw: <Steps months={months} /> })
  if (lanes.length === 0) return null
  const has = new Set(lanes.map((l) => l.id))
  const thin = months.some((m) => (m.bought_sen !== null && m.cover !== 'full') || (m.sleep_hours !== null && !m.nights_enough))

  return (
    <Card className="p-5">
      <div className="relative">
        <div className="space-y-5">
          {lanes.map((lane) => (
            <div key={lane.id} className="grid grid-cols-[8.5rem_1fr]">
              <div className="self-end pr-3">
                <p className="text-sm text-zinc-200">{lane.name}</p>
                <p className="text-[10px] text-zinc-500">{lane.scale}</p>
              </div>
              <div style={{ height: TALL }}>{lane.draw}</div>
            </div>
          ))}
        </div>
        {/* One button a month over every row, so a month is read across them all. */}
        <div role="group" aria-label={`Each month of ${year}`} className="absolute inset-y-0 left-[8.5rem] right-0 grid grid-cols-12" onPointerLeave={() => setOver(undefined)}>
          {months.map((m, i) => (
            <button
              key={m.month}
              type="button"
              disabled={m.ahead}
              aria-pressed={i === kept}
              aria-label={`${monthLabel(m.month)}: ${m.ahead ? 'still to come' : said(m, has).join(', ')}`}
              className={`-my-2 rounded outline-none focus-visible:ring-1 focus-visible:ring-zinc-500 ${m.ahead ? '' : 'cursor-pointer'} ${i === at ? 'bg-white/[0.06]' : ''}`}
              onPointerEnter={() => setOver(i)}
              onClick={() => setKept(i === kept ? undefined : i)}
            />
          ))}
        </div>
      </div>
      <div aria-hidden className="mt-3 grid grid-cols-[8.5rem_1fr]">
        <span />
        <div className="grid grid-cols-12 text-center text-xs">
          {months.map((m, i) => <span key={m.month} className={i === at ? 'text-zinc-100' : 'text-zinc-500'}>{monthLabel(m.month).slice(0, 3)}</span>)}
        </div>
      </div>
      <p role="status" className="mt-4 min-h-10 border-t border-zinc-800/50 pt-3 text-sm text-zinc-300">
        {month
          ? <><span className="font-medium text-zinc-100">{monthLabel(month.month)}</span>{`: ${said(month, has).join(' · ')}.`}</>
          : <span className="text-zinc-500">Point at a month to read all of it.{thin && ' Dashed and hollow marks are months not recorded in full.'}</span>}
      </p>
      {turns.length > 0 && (
        <ul className="mt-3 space-y-1.5 border-t border-zinc-800/50 pt-3 text-sm" aria-label="What stood out">
          {turns.map((t) => (
            <li key={`${t.month}${t.text}`} className="flex gap-3">
              <span className="w-9 shrink-0 text-zinc-500">{monthLabel(t.month).slice(0, 3)}</span>
              <span className="text-zinc-300">{t.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
