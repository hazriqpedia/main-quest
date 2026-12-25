/** How the year felt: eight parts of life, a tap from 1 to 5 each. Never added into a score. */
import { FELT_PARTS, type Felt as FeltYear } from '../../../../domains/life/schemas.ts'
import type { YearData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { today } from '../../form.ts'
import { useLife } from '../life/useLife.ts'
import { Card } from '../ui.tsx'

type Parts = FeltYear['parts']
type Part = (typeof FELT_PARTS)[number]
const NAMES: Record<Part, string> = { work: 'Work', money: 'Money', health: 'Health', people: 'Family and friends', faith: 'Faith', growth: 'Growth', rest: 'Rest and fun', home: 'Home' }
const STEPS = [1, 2, 3, 4, 5]

function Rows({ parts, before, year, onTap }: { parts: Parts; before: Parts | null; year: number; onTap?: ((part: Part, value: number) => void) | undefined }) {
  return (
    <Card className="p-5">
      <ul className="space-y-2.5">
        {FELT_PARTS.map((part) => {
          const value = parts[part] ?? 0
          const was = before?.[part]
          return (
            <li key={part} className="flex items-center justify-between gap-4 text-sm">
              <span className="text-zinc-300">{NAMES[part]}</span>
              <span className="flex items-center gap-3">
                {was !== undefined && <span className="text-xs tabular-nums text-zinc-500">{was} in {year - 1}</span>}
                <span role="group" aria-label={`How ${NAMES[part].toLowerCase()} felt`} className="flex gap-1">
                  {STEPS.map((step) => (
                    <button
                      key={step}
                      type="button"
                      disabled={!onTap}
                      aria-pressed={value === step}
                      aria-label={`${step} of 5`}
                      className={`h-6 w-7 rounded text-xs tabular-nums outline-none focus-visible:ring-1 focus-visible:ring-zinc-400 ${onTap ? 'cursor-pointer' : ''} ${step <= value ? 'bg-zinc-300 text-zinc-900' : 'bg-zinc-800 text-zinc-500'} ${onTap && step > value ? 'hover:bg-zinc-700' : ''}`}
                      onClick={() => onTap?.(part, step)}
                    >
                      {step}
                    </button>
                  ))}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
      <p className="mt-4 text-xs text-zinc-500">{onTap ? '1 is hard, 5 is good. Leave any out, and tap a number again to clear it. Open until the end of January.' : '1 is hard, 5 is good.'}</p>
    </Card>
  )
}

function Asking({ year, before }: { year: number; before: Parts | null }) {
  const { data, error, problem, write } = useLife()
  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  const parts = data?.life.felt?.find((f) => f.year === year)?.parts ?? {}
  const tap = (part: Part, value: number) => {
    void write((life) => {
      const held = life.felt?.find((f) => f.year === year)?.parts ?? {}
      const next = { ...held }
      if (held[part] === value) delete next[part]
      else next[part] = value
      const others = (life.felt ?? []).filter((f) => f.year !== year)
      return { ...life, felt: Object.keys(next).length ? [...others, { year, on: today(), parts: next }] : others }
    }).catch(() => undefined)
  }
  return (
    <>
      <Rows parts={parts} before={before} year={year} onTap={data ? tap : undefined} />
      {problem && <p role="alert" className="mt-2 text-sm text-zinc-300">Not saved: {problem}</p>}
    </>
  )
}

export const hasFelt = ({ felt }: YearData) => (felt.can_answer && !demo) || felt.this_year !== null

export function Felt({ data }: { data: YearData }) {
  const { felt, year } = data
  if (felt.can_answer && !demo) return <Asking year={year} before={felt.last_year} />
  return felt.this_year ? <Rows parts={felt.this_year} before={felt.last_year} year={year} /> : null
}
