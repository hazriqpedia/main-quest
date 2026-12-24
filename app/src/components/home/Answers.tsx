/** The top of the Dashboard: how this month is going, when pay comes, and whether next month fits. */
import type { ReactNode } from 'react'
import type { HomeData } from '../../../shared.ts'
import { dayLabel, monthLabel, rm } from '../../format.ts'
import { OverTag } from '../ui.tsx'

const nameOf = (month: string) => monthLabel(month).split(' ')[0]!

function Tile({ title, note, href, figure, over, children }: { title: string; note?: string; href: string; figure: string; over?: boolean; children: ReactNode }) {
  return (
    <a href={href} aria-label={title} className="block rounded-xl border border-zinc-800/50 bg-zinc-900/50 p-4 hover:bg-zinc-900">
      <span className="flex items-baseline justify-between gap-3 text-xs text-zinc-500">
        <span className="uppercase tracking-wider">{title}</span>
        {note && <span>{note}</span>}
      </span>
      <span className="mt-2 flex flex-wrap items-center gap-x-2 text-2xl font-semibold tabular-nums text-zinc-100">
        {figure}
        {over && <OverTag>Over</OverTag>}
      </span>
      <span className="mt-1 block text-xs leading-relaxed text-zinc-400">{children}</span>
    </a>
  )
}

/** A month by its plan: the plain fact, by the same forecast Planning and This month use. */
function PlannedTile({ month, fit }: { month: string; fit: HomeData['next_month']['fit'] }) {
  if (!fit) return <Tile title={nameOf(month)} note="as planned" href="#/planning" figure="—">Add your pay and payments to see if it fits.</Tile>
  const over = fit.over_sen
  return (
    <Tile title={nameOf(month)} note="as planned" href={`#/month/${month}`} figure={rm(over ?? fit.pay_sen - fit.out_sen)} over={over !== null}>
      {over !== null ? 'more than your pay' : 'to spare'}
    </Tile>
  )
}

export function Answers({ data }: { data: HomeData }) {
  const { month: { month, story, planned }, payday, next_month: next } = data
  const left = story?.left_sen ?? null
  const spending = story?.left_of === 'spending'
  return (
    <section aria-label="At a glance" className="mb-8 grid gap-4 lg:grid-cols-3">
      {story ? (
        <Tile title={nameOf(month)} {...(story.so_far ? { note: 'so far' } : {})} href={`#/review/${month}`} figure={left === null ? '—' : rm(Math.abs(left))} over={story.over_sen !== null}>
          {left === null ? 'Add your pay to see what is left.' : left < 0 ? (spending ? 'more than your spending money' : 'short') : spending ? 'left to spend' : 'left'}
        </Tile>
      ) : (
        <PlannedTile month={month} fit={planned} />
      )}
      {payday ? (
        <Tile title="Next payday" href={`#/month/${payday.date.slice(0, 7)}`} figure={payday.days === 0 ? 'Today' : dayLabel(payday.date)}>
          {payday.days === 0 ? dayLabel(payday.date) : payday.days === 1 ? 'tomorrow' : `in ${payday.days} days`}
        </Tile>
      ) : (
        <Tile title="Next payday" href="#/setup" figure="—">Set your payday in Setup.</Tile>
      )}
      <PlannedTile month={next.month} fit={next.fit} />
    </section>
  )
}
