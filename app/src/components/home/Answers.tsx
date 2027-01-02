/** The top of the Dashboard: how this month is going, and whether next month fits. Payday is on Your month. */
import type { ReactNode } from 'react'
import type { HomeData } from '../../../shared.ts'
import { monthLabel, rm } from '../../format.ts'
import { OverTag } from '../ui.tsx'

const nameOf = (month: string) => monthLabel(month).split(' ')[0]!

function Tile({ title, note, href, figure, over, children }: { title: string; note?: string; href: string; figure: string; over?: boolean; children: ReactNode }) {
  return (
    <a href={href} aria-label={title} className="block rounded-xl border border-zinc-800/50 bg-zinc-900/50 p-4 hover:bg-zinc-900">
      <span className="flex items-baseline justify-between gap-3 text-xs text-zinc-500">
        <span className="uppercase tracking-wider">{title}</span>
        {note && <span>{note}</span>}
      </span>
      <span className="mt-2 flex flex-wrap items-center gap-x-2 text-3xl font-semibold tabular-nums text-zinc-100 sm:text-4xl">
        {figure}
        {over && <OverTag>Over</OverTag>}
      </span>
      <span className="mt-1 block text-xs leading-relaxed text-zinc-400">{children}</span>
    </a>
  )
}

/** A month by its plan: the plain fact, by the same forecast Planning and This month use. */
function PlannedTile({ month, fit, limit, short }: { month: string; fit: HomeData['next_month']['fit']; limit?: HomeData['month']['limit']; short?: string | null | undefined }) {
  if (!fit) return <Tile title={nameOf(month)} note="as planned" href="#/planning" figure="—">Add your pay and payments to see if it fits.</Tile>
  const over = fit.over_sen
  return (
    <Tile title={nameOf(month)} note="as planned" href={`#/month/${month}`} figure={rm(over ?? fit.pay_sen - fit.out_sen)} over={over !== null}>
      {over !== null ? 'more than your pay' : 'to spare'}
      {short && <span className="block text-zinc-200">{short}</span>}
      {/* Purchases can pass the limit before the payments are started. */}
      {limit && <span className={`block ${limit.tone === 'red' && over === null ? 'text-red-400' : 'text-zinc-200'}`}>{limit.text}</span>}
    </Tile>
  )
}

export function Answers({ data }: { data: HomeData }) {
  const { month: { month, story, planned, limit, short }, next_month: next } = data
  const left = story?.left_sen ?? null
  const spending = story?.left_of === 'spending'
  return (
    <section aria-label="At a glance" className="mb-8 grid gap-4 sm:grid-cols-2">
      {story ? (
        <Tile title={nameOf(month)} {...(story.so_far ? { note: 'so far' } : {})} href={`#/review/${month}`} figure={left === null ? '—' : rm(Math.abs(left))} over={story.over_sen !== null}>
          {left === null ? 'Add your pay to see what is left.' : left < 0 ? (spending ? 'more than your spending money' : 'short') : spending ? 'not spent yet' : 'left'}
          {/* Said here as well as on Review: a warning only there would be missed. Red once at most on the tile. */}
          {limit && <span className={`block ${limit.tone === 'red' && story.over_sen === null ? 'text-red-400' : 'text-zinc-200'}`}>{limit.text}</span>}
          {short && <span className="block text-zinc-200">{short}</span>}
        </Tile>
      ) : (
        <PlannedTile month={month} fit={planned} limit={limit} short={short} />
      )}
      <PlannedTile month={next.month} fit={next.fit} short={next.short} />
    </section>
  )
}
