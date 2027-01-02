/**
 * From today to nothing owed: a line for each month a plan starts or ends, with a bar of what is still
 * paid each month after it. A dashed outline is a trial: not saved.
 */
import { useState, type ReactNode } from 'react'
import { addMonths } from '../../../../core/month.ts'
import { spanWords, type WayRow } from '../../../../domains/money/loans-words.ts'
import { monthlyAfter, type Loan, type Loans, type Step } from '../../../../domains/money/loans.ts'
import { monthLabel, rm, wholeRm } from '../../format.ts'
import { link, listed } from '../planning/words.ts'
import { Card, Section } from '../ui.tsx'

/** More lines than this and the middle is folded away. */
const LINES = 8
const SHOWN_FIRST = 6

/** "Mar", or "Mar 2031" beyond this year: a two-figure year reads like a day of the month. */
const short = (month: string, now: string) => {
  const word = monthLabel(month, 'short').split(' ')[0]!
  return month.slice(0, 4) === now.slice(0, 4) ? word : `${word} ${month.slice(0, 4)}`
}
const names = (found: string[]) => (found.length > 3 ? `${found.slice(0, 2).join(', ')} and ${found.length - 2} more` : listed(found))

function Bar({ sen, most, trial, hollow }: { sen: number; most: number; trial?: number | undefined; hollow?: boolean }) {
  const wide = (value: number) => `${(value / most) * 100}%`
  return (
    <span aria-hidden className="relative h-2 w-24 shrink-0 rounded-sm bg-zinc-800 sm:w-40">
      <span className={`absolute inset-y-0 left-0 rounded-sm transition-[width] duration-300 motion-reduce:transition-none ${hollow ? 'border border-zinc-500' : 'bg-zinc-200'}`} style={{ width: wide(sen) }} />
      {trial !== undefined && trial !== sen && <span className="absolute -inset-y-0.5 left-0 rounded-sm border border-dashed border-zinc-100" style={{ width: wide(trial) }} />}
    </span>
  )
}

function Opened({ step, loans, now }: { step: Step; loans: Loan[]; now: string }) {
  const after = monthLabel(addMonths(step.month, 1))
  const monthly = (name: string) => loans.find((l) => l.name === name)?.usual_sen ?? 0
  return (
    <div className="mb-2 space-y-1.5 rounded-lg bg-zinc-900 p-3 text-sm text-zinc-300">
      {step.ends.map((name) => <p key={name}>{name}: {rm(monthly(name))} a month back from {after}</p>)}
      {step.starts.map((name) => <p key={name}>{name} starts: {rm(monthly(name))} a month more from {monthLabel(step.month)}</p>)}
      {step.once && <p>{listed(step.once.names)}: {rm(step.once.sen)} once, in {monthLabel(step.month)}</p>}
      {step.ends.length > 0 && step.month >= now && <p className="text-xs"><a href="#/planning" className={link}>Give it a job on Planning</a></p>}
    </div>
  )
}

export function WayOut({ rows, loans, trial, action, children }: {
  rows: WayRow[]
  loans: Loans
  /** The same loans with the ones being tried paid off. */
  trial?: { loans: Loan[] } | undefined
  action?: ReactNode
  /** Shown above the lines: what is being tried. */
  children?: ReactNode
}) {
  const [chosen, setChosen] = useState<string>()
  const [all, setAll] = useState(false)
  const now = loans.month
  const owing = loans.lenders.flatMap((g) => g.loans)
  const most = Math.max(1, ...rows.map((r) => (r.kind === 'now' || r.kind === 'open' ? r.monthly_sen : r.kind === 'step' ? r.step.monthly_after_sen : 0)))
  // The long quiet stretch before the end is kept with it: it is what says the last loan runs on alone.
  const tail = rows.at(-2)?.kind === 'quiet' ? 2 : 1
  // Folding a single line would save nothing.
  const folded = !all && rows.length > LINES && rows.length - SHOWN_FIRST - tail > 1
  const shown = folded ? [...rows.slice(0, SHOWN_FIRST), ...rows.slice(-tail)] : rows
  const line = 'flex w-full items-center gap-3 py-2.5 text-left'
  const figure = 'w-24 shrink-0 text-right text-sm tabular-nums'

  return (
    <Section title="The way out" icon="calendar" label="The way out" first aside={action}>
      {children}
      {rows.length > 0 && (
        <Card className="px-4 py-2">
          <p aria-hidden className="flex gap-3 py-1 text-xs text-zinc-500">
            <span className="w-20 shrink-0">Month</span>
            <span className="flex-1">Paid off</span>
            <span>Left a month</span>
          </p>
          <ol aria-label="What is left to pay each month" className="divide-y divide-zinc-800/40">
            {shown.map((row, i) => {
              const gap = folded && i === SHOWN_FIRST && (
                <li key="more" className="py-2 text-center">
                  <button type="button" className={`${link} text-xs`} onClick={() => setAll(true)}>Show all {rows.length}</button>
                </li>
              )
              if (row.kind === 'quiet') {
                const running = row.names.length === 0 ? 'nothing changes' : row.names.length <= 2 ? `only ${listed(row.names)}` : `${row.names.length} plans running`
                return [gap, <li key={`quiet-${i}`} className="py-1.5 pl-[5.75rem] text-xs text-zinc-500">{running}, {spanWords(row.months)}</li>]
              }
              if (row.kind === 'now') {
                return [gap, (
                  <li key="now" className={line}>
                    <span className="w-20 shrink-0 text-xs uppercase tracking-wider text-zinc-100">Now</span>
                    <span className="min-w-0 flex-1" />
                    <Bar sen={row.monthly_sen} most={most} />
                    <span className={`${figure} text-zinc-100`}>{wholeRm(row.monthly_sen)}</span>
                  </li>
                )]
              }
              if (row.kind === 'open') {
                return [gap, (
                  <li key="open" className={line}>
                    <span className="w-20 shrink-0 text-xs uppercase tracking-wider text-zinc-500">?</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-zinc-400">{names(row.names)}: no last month</span>
                    <Bar sen={row.monthly_sen} most={most} hollow />
                    <span className={`${figure} text-zinc-400`}>{wholeRm(row.monthly_sen)}</span>
                  </li>
                )]
              }
              const { step } = row
              const on = chosen === step.month
              const happens = [
                step.ends.length ? `★ ${names(step.ends)}` : '',
                step.starts.length ? `${names(step.starts)} ${step.starts.length === 1 ? 'starts' : 'start'}` : '',
                step.once ? `${rm(step.once.sen)} once` : '',
                row.last && step.monthly_after_sen === 0 ? 'nothing left' : '',
              ].filter(Boolean).join(' · ')
              const trialled = trial ? monthlyAfter(trial.loans, step.month) : undefined
              return [gap, (
                <li key={step.month}>
                  <button type="button" aria-expanded={on} aria-label={`${monthLabel(step.month)}: ${step.ends.length ? `${names(step.ends)} paid off. ` : ''}${happens}, ${rm(step.monthly_after_sen)} a month after${trialled !== undefined && trialled !== step.monthly_after_sen ? `, trying: ${rm(trialled)}` : ''}`} className={`${line} cursor-pointer rounded outline-none hover:bg-zinc-900 focus-visible:ring-1 focus-visible:ring-zinc-500`} onClick={() => setChosen(on ? undefined : step.month)}>
                    <span className={`w-20 shrink-0 text-xs uppercase tracking-wider ${on ? 'text-zinc-100' : 'text-zinc-500'}`}>{short(step.month, now)}</span>
                    <span className="min-w-0 flex-1 truncate text-sm text-zinc-300">{happens}</span>
                    <Bar sen={step.monthly_after_sen} most={most} trial={trialled} />
                    <span className={`${figure} text-zinc-100`}>{wholeRm(step.monthly_after_sen)}</span>
                  </button>
                  <div role="status">{on && <Opened step={step} loans={owing} now={now} />}</div>
                </li>
              )]
            })}
          </ol>
        </Card>
      )}
    </Section>
  )
}
