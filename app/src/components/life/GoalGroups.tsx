/** A year's goals by part of life, each area once in the margin, all on one calendar. */
import type { ReactNode } from 'react'
import type { Area, GoalView, LifeData } from '../../../shared.ts'
import { startYear } from '../../../../core/month.ts'
import { MAX_OPEN_GOALS } from '../../../../domains/life/goals.ts'
import { NewGoal } from './GoalForm.tsx'
import { GoalRow } from './GoalRow.tsx'
import { habitStanding, habitTitle, weightStanding, weightTitle } from './goalWords.ts'
import { HabitLane, MonthHead, WeightLane, beside, hasMarks } from './Track.tsx'
import type { Write } from './useLife.ts'
import { AREA, AREA_ORDER } from './words.ts'

const PAGE: Partial<Record<Area, string>> = { career: '#/life/career', health: '#/life/health', money: '#/savings' }

/** Weight and habits stand beside the goals but live on Health, and take none of the five places. */
function BodyRow({ title, line, lane, grid }: { title: string; line: string; lane: ReactNode; /** How the words and the line share the row. */ grid: string }) {
  return (
    <li className={`border-b border-zinc-800/50 last:border-0 ${lane ? grid : ''}`}>
      <a href="#/life/health" className="group block py-3 pl-7">
        <span className="text-sm font-medium text-zinc-100 group-hover:text-white">{title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed tabular-nums text-zinc-400">{line}</span>
      </a>
      {lane && <div className="hidden pr-9 sm:block">{lane}</div>}
    </li>
  )
}

export function GoalGroups({ goals, data, write, year, checks, advice, ask, body }: {
  goals: GoalView[]
  data: LifeData
  write: Write
  year: number
  checks: NonNullable<LifeData['view']>['goals']['checks']
  advice: NonNullable<LifeData['year_views'][string]['view']>['advice']
  /** The one goal to ask about, quiet the longest. */
  ask: string | null
  /** Show weight and habits: with their year drawn, or only in words. */
  body: 'year' | 'words' | null
}) {
  const { weight, habits } = data.body_track
  const extra = body && (weight || habits.length > 0)
  const drawn = body === 'year' && Boolean(extra)
  const grid = beside(year, data.today)
  const plan = year > Number(data.today.slice(0, 4))
  const lanes = drawn || goals.some((g) => data.tracks[g.id] && hasMarks(g, data.tracks[g.id]!))
  const areas = AREA_ORDER.filter((a) => goals.some((g) => g.area === a) || (a === 'health' && extra))
  if (!areas.length) return <p className="border-y border-zinc-800 py-4 text-sm text-zinc-500">No goals yet.</p>
  return (
    <div>
      {lanes && plan && (
        <div className="hidden pb-1.5 sm:grid sm:grid-cols-[5.5rem_minmax(0,1fr)]">
          <span />
          <div className={grid}><span /><div className="pr-9"><MonthHead /></div></div>
        </div>
      )}
      <div className="border-b border-zinc-800">
        {areas.map((a) => (
          <section key={a} aria-label={AREA[a]} className="border-t border-zinc-800 sm:grid sm:grid-cols-[5.5rem_minmax(0,1fr)]">
            <h3 className="pt-3 text-xs leading-5 text-zinc-400">
              {PAGE[a] ? <a href={PAGE[a]} className="hover:text-zinc-100">{AREA[a]} <span aria-hidden className="text-zinc-600">›</span></a> : AREA[a]}
            </h3>
            <ul>
              {goals.filter((g) => g.area === a).map((g) => (
                <GoalRow key={g.id} goal={g} data={data} write={write} lanes={lanes} check={checks.find((c) => c.ref === g.id)} advice={advice.find((c) => c.ref === g.id)} ask={ask === g.id} />
              ))}
              {a === 'health' && extra && (
                <>
                  {weight && <BodyRow title={weightTitle(weight)} line={weightStanding(weight)} lane={lanes && drawn && <WeightLane weight={weight} year={year} />} grid={grid} />}
                  {habits.map((h) => (
                    <BodyRow key={h.id} title={habitTitle(h)} line={drawn ? habitStanding(h) : 'Goes on from this year'} lane={lanes && drawn && <HabitLane habit={h} year={year} />} grid={grid} />
                  ))}
                </>
              )}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

/** The year to open when none is asked for: next year once December has come and nothing is left of this one. */
export function yearToOpen(data: LifeData): number {
  const now = Number(data.today.slice(0, 4))
  const left = data.years.find((y) => y.year === now)?.goals.some((g) => !g.done && !g.let_go) ?? false
  return startYear(data.today) === now + 1 && !left ? now + 1 : now
}

/** The same rows on the page of one part of life: ticking one here ticks it on Goals. */
export function AreaGoals({ area, data, write }: { area: Area; data: LifeData; write: Write }) {
  const now = Number(data.today.slice(0, 4))
  const year = yearToOpen(data)
  const all = data.years.find((y) => y.year === year)?.goals ?? []
  const goals = all.filter((g) => g.area === area)
  const lanes = goals.some((g) => data.tracks[g.id] && hasMarks(g, data.tracks[g.id]!))
  const checks = year === now ? (data.view?.goals.checks ?? []) : []
  const advice = (data.year_views[year]?.view?.advice ?? []).filter((a) => year > now || data.tracks[a.ref]?.next === null)
  return (
    <div>
      {lanes && year > now && <div className="hidden pb-1.5 sm:block"><div className={beside(year, data.today)}><span /><div className="pr-9"><MonthHead /></div></div></div>}
      {goals.length > 0 && (
        <ul className={`border-zinc-800 ${lanes ? 'border-y' : 'border-b'}`}>
          {goals.map((g) => <GoalRow key={g.id} goal={g} data={data} write={write} lanes={lanes} check={checks.find((c) => c.ref === g.id)} advice={advice.find((c) => c.ref === g.id)} />)}
        </ul>
      )}
      <div className="mt-3"><NewGoal year={year} accounts={data.accounts} write={write} area={area} full={all.filter((g) => !g.done && !g.let_go).length >= MAX_OPEN_GOALS} /></div>
    </div>
  )
}
