/** Cups at cafés: as many as were written down, and never said to be all of them. */
import { useState } from 'react'
import { ANSWERS, MOST_COFFEE, type Answer, type Cafes, type Cup } from '../../../../domains/life/coffee-schemas.ts'
import { judged, newestCups } from '../../../../domains/life/coffee.ts'
import { demo } from '../../api.ts'
import { quiet, show } from '../../form.ts'
import { dayLabel, rm, shortDate } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { Section } from '../ui.tsx'
import { Day, Line, Named } from '../fields.tsx'
import { answerWords, cupPrice, Judge, Tastes } from './parts.tsx'

/** The rest wait behind Show all: this is the foot of a page about what is at home. */
const SHOW = 10
/** Fewer cups than this are seen at a glance. */
const FILTER_FROM = 6
type Change = (change: (cafes: Cafes) => Cafes) => void
const without = <K extends keyof Cup>(cup: Cup, key: K): Cup => {
  const next = { ...cup }
  delete next[key]
  return next
}

function Details({ cup, today, change, onDelete }: { cup: Cup; today: string; change: (change: (cup: Cup) => Cup) => void; onDelete: () => void }) {
  const [paid, setPaid] = useState(show(cup.price_rm))
  const [problem, setProblem] = useState<string>()
  const keep = () => {
    try {
      const value = cupPrice(paid)
      setProblem(undefined)
      if (value !== cup.price_rm) change((c) => (value === undefined ? without(c, 'price_rm') : { ...c, price_rm: value }))
    } catch (error) {
      setProblem((error as Error).message)
    }
  }
  return (
    <div className="space-y-4 pb-5">
      <div className="grid gap-3 sm:grid-cols-4">
        <Line label="Drink" value={cup.drink} onSave={(v) => { if (v) change((c) => ({ ...c, drink: v })) }} />
        <Line label="Café" value={cup.cafe} onSave={(v) => change((c) => (v ? { ...c, cafe: v } : without(c, 'cafe')))} />
        <Named label="Price"><span onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') keep() }}><MoneyInput label="Price of this cup" value={paid} onChange={setPaid} className="w-full" placeholder="0.00" /></span>{problem && <span role="alert" className="mt-1 block text-xs text-amber-400">{problem}</span>}</Named>
        <Day label="Day" value={cup.on} most={today} onSave={(d) => { if (d) change((c) => ({ ...c, on: d })) }} />
      </div>
      <Judge kind="cup" name={cup.drink} answer={cup.verdict?.answer} onTap={(a) => change((c) => judged(c, a, today))} />
      <Tastes tastes={cup.tastes ?? []} onChange={(tastes) => change((c) => (tastes.length ? { ...c, tastes } : without(c, 'tastes')))} />
      <Line label="Anything to remember?" hideLabel placeholder="Anything to remember?" most={MOST_COFFEE.note} value={cup.note} onSave={(v) => change((c) => (v ? { ...c, note: v } : without(c, 'note')))} />
      {!demo && <button type="button" className={quiet} onClick={onDelete}>Delete this cup</button>}
    </div>
  )
}

export function CafeCups({ cafes, today, onChange }: { cafes: Cafes; today: string; onChange: Change }) {
  const [open, setOpen] = useState<string>()
  const [all, setAll] = useState(false)
  const [only, setOnly] = useState<Answer | 'all'>('all')
  const year = today.slice(0, 4)
  const cups = newestCups(cafes.cups)
  const now = cups.filter((c) => c.on.startsWith(year)).length
  // On the first days of a year, none is from it yet.
  const count = now || cups.length
  if (!cups.length) return null
  const many = cups.length >= FILTER_FROM
  const fitting = many && only !== 'all' ? cups.filter((c) => c.verdict?.answer === only) : cups
  const shown = all ? fitting : fitting.slice(0, SHOW)
  const change = (id: string, edit: (cup: Cup) => Cup) => onChange((c) => ({ ...c, cups: c.cups.map((cup) => (cup.id === id ? edit(cup) : cup)) }))
  return (
    <Section title="Cafés" icon="coffee" label="Cafés" aside={
      <span className="flex flex-wrap justify-end gap-x-6 gap-y-1">
        {many && (
          <span role="group" aria-label="Show cups" className="flex gap-3">
            {(['all', ...ANSWERS] as const).map((a) => <button key={a} type="button" aria-pressed={only === a} className={`cursor-pointer ${only === a ? 'text-zinc-100' : 'text-zinc-500 hover:text-zinc-200'}`} onClick={() => setOnly(a)}>{a === 'all' ? 'All' : answerWords('cup', a)}</button>)}
          </span>
        )}
        <span>{count} written down {now ? `in ${year}` : 'so far'}</span>
      </span>
    }>
      <ul className="divide-y divide-zinc-800">
        {shown.map((cup) => {
          const isOpen = open === cup.id
          return (
            <li key={cup.id}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                <button type="button" aria-expanded={isOpen} className="min-w-0 flex-1 cursor-pointer text-left hover:text-white" onClick={() => setOpen(isOpen ? undefined : cup.id)}>
                  <span className="mr-3 text-zinc-100">{cup.drink}</span>
                  <span className="text-xs text-zinc-400">{[cup.cafe, cup.tastes?.join(', '), cup.note].filter(Boolean).join(' · ')}</span>
                </button>
                <span className="w-24 text-right text-xs text-zinc-400">{cup.on.startsWith(year) ? dayLabel(cup.on) : shortDate(cup.on)}</span>
                <span className="w-24 text-right tabular-nums text-zinc-300">{cup.price_rm === undefined ? '—' : rm(Math.round(cup.price_rm * 100))}</span>
                {!isOpen && <span className="w-64 text-zinc-300">{cup.verdict ? answerWords('cup', cup.verdict.answer) : <Judge kind="cup" name={`${cup.drink}, ${dayLabel(cup.on)}`} answer={undefined} onTap={(a) => change(cup.id, (c) => judged(c, a, today))} />}</span>}
              </div>
              {isOpen && <Details cup={cup} today={today} change={(edit) => change(cup.id, edit)} onDelete={() => { if (window.confirm(`Delete ${cup.drink}?`)) onChange((c) => ({ ...c, cups: c.cups.filter((x) => x.id !== cup.id) })) }} />}
            </li>
          )
        })}
      </ul>
      {shown.length === 0 && <p className="py-2 text-sm text-zinc-500">None of these.</p>}
      {fitting.length > shown.length && <button type="button" className={`${quiet} mt-3`} onClick={() => setAll(true)}>Show all {fitting.length}</button>}
    </Section>
  )
}
