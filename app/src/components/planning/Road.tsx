/**
 * The coming months, a line each: what happens in it, and what would be spare by its end, so the money
 * is seen to pile up and drain. A dashed outline is a trial: not saved.
 */
import { useState, type ReactNode } from 'react'
import { SHOWN, type MonthAhead } from '../../../../domains/money/plan-months.ts'
import { firstTrouble, shortWithCosts } from '../../../../domains/money/plan-words.ts'
import type { Plan } from '../../../shared.ts'
import { rm, wholeRm } from '../../format.ts'
import { Card, Section } from '../ui.tsx'
import { link, listed, monthWord } from './words.ts'

/** What a screen reader is told beside the month and its figure. */
function reasons(m: MonthAhead): string {
  const first = [...m.costs.map((c) => c.name), ...m.lands.map((l) => l.name)]
  if (first.length) return first.join(', ')
  if (m.ends.length) return m.ends.map((e) => `${e.name} ends`).join(', ')
  return m.pay_from_sen !== null ? 'new pay' : ''
}

function Opened({ months, month, sheet, onJob }: { months: MonthAhead[]; month: MonthAhead; sheet: Plan['sheet']; onJob: ((name: string, sen: number, from: string) => void) | undefined }) {
  const index = months.indexOf(month)
  const after = months[index + 1]?.month
  const over = month.left_sen !== null && month.left_sen < 0
  return (
    <div className="mb-2 space-y-1.5 rounded-lg bg-zinc-900 p-3 text-sm text-zinc-300">
      <p className="tabular-nums text-zinc-100">
        {month.left_sen === null ? 'Pay not entered' : over ? `Over by ${rm(-month.left_sen!)}` : `${rm(month.left_sen)} left in ${monthWord(month.month)}`}
        {index === 0 && <span className="ml-2 text-xs text-zinc-500">as planned, not carried forward</span>}
      </p>
      {over && index > 0 && month.short_sen === 0 && <p className="text-zinc-400">Over, but earlier months cover it.</p>}
      {index > 0 && (month.short_sen ?? 0) > 0 && <p className="text-amber-400">{rm(month.short_sen)} short, even with what earlier months leave.</p>}
      {index === 0 && shortWithCosts(month) > 0
        ? <p className="text-amber-400">{rm(shortWithCosts(month))} short once {listed(month.costs.map((c) => c.name))} {month.costs.length === 1 ? 'is' : 'are'} counted.</p>
        : month.costs.length > 0 && <p className="text-xs text-zinc-500">{listed(month.costs.map((c) => c.name))} is not in that figure.</p>}
      {onJob && after && month.ends.map((e) => (
        <p key={e.name}><button type="button" className={link} onClick={() => onJob(e.name, e.sen, after)}>Give the {rm(e.sen)} from {e.name} a job</button></p>
      ))}
      {month.left_sen !== null && sheet.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-300">Line by line, in a usual month</summary>
          <dl className="mt-2 space-y-1">
            {sheet.map((row) => (
              <div key={row.key} className="flex justify-between gap-3">
                <dt className="text-zinc-400">{row.label}</dt>
                <dd className="tabular-nums">{rm(row.sen)}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  )
}

/** What happens in a month, in a few words. Quiet months say nothing. */
function Happens({ month, paidOff }: { month: MonthAhead; paidOff: string[] }) {
  const ended = [...paidOff, ...month.ends.map((e) => e.name)]
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 text-sm">
      {month.costs.map((c) => (
        <span key={c.name} className="font-medium text-zinc-100">{c.name} <span className="font-normal tabular-nums text-zinc-400">{c.to_find_sen === null ? 'no cost yet' : rm(c.to_find_sen)}</span></span>
      ))}
      {month.lands.map((l) => <span key={l.name} className="text-zinc-400">{l.name} <span className="tabular-nums">{rm(l.sen)}</span></span>)}
      {ended.length > 0 && <span className="text-zinc-300">★ {listed(ended)} paid off</span>}
      {month.pay_from_sen !== null && <span className="text-zinc-300">New pay</span>}
    </span>
  )
}

export function Road({ months, trial, sheet, freed, onJob, action, children }: {
  months: MonthAhead[]
  /** The same months with a change being tried. */
  trial?: MonthAhead[] | undefined
  sheet: Plan['sheet']
  /** What finished before this month and is free already. */
  freed?: string[] | undefined
  onJob?: ((name: string, sen: number, from: string) => void) | undefined
  action?: ReactNode
  /** Shown above the months: the change being tried. */
  children?: ReactNode
}) {
  const [chosen, setChosen] = useState<string>()
  const trouble = firstTrouble(months)
  // Six months, or as far as the trouble the page's sentence names.
  const shown = months.slice(0, Math.max(SHOWN, months.findIndex((m) => m.month === trouble?.month) + 1))
  const most = Math.max(1, ...[...shown, ...(trial?.slice(0, shown.length) ?? [])].map((m) => m.spare_sen ?? 0))
  const wide = (sen: number) => `${(sen / most) * 100}%`
  const shortOf = (m: MonthAhead) => m.short_with_costs_sen ?? m.short_sen ?? 0

  return (
    <Section title="Months ahead" icon="calendar" label="Months ahead" first aside={action}>
      {children}
      <Card className="px-4 py-2">
        <p className="flex justify-between py-1 text-xs text-zinc-500">
          <span>Month</span>
          <span>Spare by then</span>
        </p>
        <ol aria-label="What each month leaves" role="group" className="divide-y divide-zinc-800/40">
          {shown.map((m, i) => {
            const on = m.month === chosen
            const now = trial?.[i] ?? m
            const left = m.left_sen
            const tried = trial?.[i]?.left_sen
            const moved = tried !== undefined && tried !== left
            const short = shortOf(now)
            const words = [monthWord(m.month), left === null ? 'not known' : left < 0 ? `over by ${rm(-left)}` : `${rm(left)} left`, reasons(m), m.spare_sen === null ? '' : shortOf(m) > 0 ? `short ${rm(shortOf(m))}` : `${rm(m.spare_sen)} spare by then`, i === 0 ? 'as planned' : '', moved ? `trying: ${tried === null ? 'not known' : rm(tried)}` : '']
            return (
              <li key={m.month}>
                <button type="button" aria-pressed={on} aria-label={words.filter(Boolean).join(', ')} className="flex w-full cursor-pointer items-center gap-3 rounded py-2.5 text-left outline-none hover:bg-zinc-900 focus-visible:ring-1 focus-visible:ring-zinc-500" onClick={() => setChosen(on ? undefined : m.month)}>
                  <span className={`w-9 shrink-0 text-xs uppercase tracking-wider ${i === 0 || on ? 'text-zinc-100' : 'text-zinc-500'}`}>{monthWord(m.month).slice(0, 3)}</span>
                  <Happens month={m} paidOff={i === 0 ? freed ?? [] : []} />
                  <span aria-hidden className="relative h-2 w-24 shrink-0 sm:w-40">
                    {/* Solid is what is saved; dashed is what is being tried. This month's is not carried on, so it is hollow. */}
                    {m.spare_sen !== null && <span className={`absolute inset-y-0 left-0 rounded-sm transition-[width] duration-300 motion-reduce:transition-none ${i === 0 ? 'border border-zinc-500' : 'bg-zinc-400'}`} style={{ width: wide(m.spare_sen) }} />}
                    {moved && now.spare_sen !== null && <span className="absolute -inset-y-0.5 left-0 rounded-sm border border-dashed border-zinc-100" style={{ width: wide(now.spare_sen) }} />}
                  </span>
                  <span className={`w-28 shrink-0 text-right text-sm tabular-nums ${short > 0 ? 'text-amber-400' : i === 0 ? 'text-zinc-500' : 'text-zinc-100'}`}>
                    {short > 0 ? `${rm(short)} short` : now.spare_sen === null ? '—' : wholeRm(now.spare_sen)}
                  </span>
                </button>
                <div role="status">{on && <Opened months={months} month={m} sheet={sheet} onJob={onJob} />}</div>
              </li>
            )
          })}
        </ol>
      </Card>
      {shown[0] && <p className="mt-2 text-xs text-zinc-500">If nothing else is spent, after your dates. {monthWord(shown[0].month)} is not carried on.</p>}
    </Section>
  )
}
