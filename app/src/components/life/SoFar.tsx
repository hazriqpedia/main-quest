/** The year as it happened: steps done, goals reached and the lines the user writes. What a year is remembered by. */
import { useState } from 'react'
import type { GoalView, LifeData } from '../../../shared.ts'
import { monthLabel, dayLabel } from '../../format.ts'
import { quiet } from '../../form.ts'
import { TextList } from './TextList.tsx'
import type { Write } from './useLife.ts'

const SHOWN = 8

export function soFar(goals: GoalView[], data: LifeData, year: number) {
  const inYear = (date: string | undefined) => date?.startsWith(`${year}-`)
  return goals
    .flatMap((g) => [
      ...(g.steps ?? []).flatMap((s) => (inYear(s.done_on) ? [{ id: s.id, on: s.done_on!, when: dayLabel(s.done_on!), text: s.text, of: g.title }] : [])),
      ...(!g.done || data.tracks[g.id]?.met_before_year ? [] : g.reached ? [{ id: g.id, on: `${g.reached}-31`, when: monthLabel(g.reached).slice(0, 3), text: `Reached: ${g.title}`, of: '' }] : inYear(g.done_on) ? [{ id: g.id, on: g.done_on!, when: dayLabel(g.done_on!), text: `Finished: ${g.title}`, of: '' }] : []),
    ])
    .toSorted((a, b) => b.on.localeCompare(a.on))
}

export function SoFar({ goals, happened, data, write, year }: { goals: GoalView[]; happened: LifeData['life']['happened']; data: LifeData; write: Write; year: number }) {
  const [all, setAll] = useState(false)
  const line = (when: string, text: string, of = '') => (
    <span className="flex gap-3 py-0.5"><span className="w-14 shrink-0 tabular-nums text-zinc-500">{when}</span><span className="min-w-0">{text}{of && <span className="text-zinc-500"> · {of}</span>}</span></span>
  )
  const items = [
    ...soFar(goals, data, year).map((e) => ({ id: e.id, plain: e.text, text: line(e.when, e.text, e.of), fixed: true })),
    ...happened.map((h) => ({ id: h.id, plain: h.text, text: line('', h.text) })),
  ]
  const shown = all ? items : items.slice(0, SHOWN)
  return (
    <>
      <TextList
        items={shown}
        label={`What happened in ${year}`}
        addText="+ Add"
        onAdd={(text) => write((life) => ({ ...life, happened: [...life.happened, { id: crypto.randomUUID(), year, text }] }))}
        onRemove={(id) => void write((life) => ({ ...life, happened: life.happened.filter((h) => h.id !== id) })).catch(() => undefined)}
      />
      {items.length > shown.length && <button type="button" className={`${quiet} mt-2 underline underline-offset-4`} onClick={() => setAll(true)}>Show all {items.length}</button>}
    </>
  )
}
