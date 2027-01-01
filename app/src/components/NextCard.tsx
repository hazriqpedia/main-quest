/**
 * The one list of what is not done, at the top of This month: what can be done today, grouped by what
 * you do, with every name in view. Before a month begins it only says what is coming. Never a second list.
 */
import type { ReactNode } from 'react'
import { stepTitle, type Countdown, type NextUp, type Step, type StepItem } from '../../../domains/money/next.ts'
import { daysUntil } from '../../../core/month.ts'
import type { CardStatement } from '../../shared.ts'
import { quiet } from '../form.ts'
import { dayLabel, monthLabel, rm, wholeRm } from '../format.ts'
import { AllPaid } from './AllPaid.tsx'
import { ReadStatement } from './ReadStatement.tsx'
import { AttachButton } from './StatementAttach.tsx'
import { Card } from './ui.tsx'

const nameOf = (month: string) => monthLabel(month).split(' ')[0]!
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export const countdownText = ({ to, date, days }: Countdown) =>
  to === 'month'
    ? `${plural(days, 'day')} to ${monthLabel(date.slice(0, 7))}`
    : days === 0 ? 'Payday today' : days === 1 ? 'Payday tomorrow' : `Payday in ${days} days`

/** When it is due, in words: a date, today, or how late it is. */
export function dueText(due: string, today: string) {
  const days = daysUntil(due, today)
  if (days < 0) return `overdue ${plural(-days, 'day')}`
  return days === 0 ? 'due today' : `due ${dayLabel(due)}`
}

export interface NextCardProps {
  next: NextUp
  month: string
  today: string
  locked: boolean
  statements: CardStatement[]
  /** Take-home expected on payday, for a month that has not begun. */
  pay_sen: number | null
  /** What waits after payday, for a month that has not begun. */
  waiting: { bills: number; savings: number }
  /** Goes to a row; into its box when the amount is what is missing. */
  onGo: (id: string, needsAmount: boolean) => void
  onTick: (ids: string[]) => void
  /** How many were just ticked together, until something else changes. */
  ticked: number
  onUndo: () => void
  onStatements: (card: string, statements: CardStatement[]) => void
  onReread: (card: string) => void
}

export function NextCard(props: NextCardProps) {
  const { next, month, today, locked, statements, pay_sen, waiting, onGo, onTick, ticked, onUndo, onStatements, onReread } = props
  const name = nameOf(month)

  const item = (i: StepItem) => (
    <button
      type="button"
      className={`cursor-pointer text-left hover:text-zinc-100 ${i.soon ? 'text-red-400' : 'text-zinc-400'}`}
      aria-label={i.amount_sen === null ? `${i.name}: enter the amount` : `${i.name}: ${rm(i.amount_sen)}`}
      onClick={() => onGo(i.id, i.amount_sen === null)}
    >
      {i.name.replace(/^Transfer to /, '')}
      {i.due && <span className={i.soon ? '' : 'text-zinc-500'}> {dueText(i.due, today)}</span>}
    </button>
  )
  const names = (items: StepItem[]) => (
    <ul className="flex flex-wrap gap-x-1.5 text-xs leading-relaxed">
      {items.map((i, at) => (
        <li key={i.id}>
          {item(i)}
          {at < items.length - 1 && <span aria-hidden className="text-zinc-600"> ·</span>}
        </li>
      ))}
    </ul>
  )

  const statementLine = (i: StepItem, alone: boolean) => {
    const found = statements.find((s) => s.card_id === i.id)
    return (
      <li key={i.id} className="flex flex-wrap items-baseline justify-between gap-x-3 text-xs">
        <button type="button" className="cursor-pointer text-left text-zinc-400 hover:text-zinc-100" aria-label={`${i.name}: enter the amount`} onClick={() => onGo(i.id, true)}>
          {!alone && <span className="block">{i.name}</span>}
          <span className={i.soon ? 'text-red-400' : 'text-zinc-500'}>
            {[i.out && `came out ${dayLabel(i.out)}`, i.due && dueText(i.due, today)].filter(Boolean).join(' · ') || 'or type the amount'}
          </span>
        </button>
        {found && !locked && (i.to_read
          ? <ReadStatement month={month} card={i.id} onDone={() => onReread(i.id)} />
          : <AttachButton found={found} month={month} label="Choose PDF" name={`Choose the ${i.name} PDF`} onChange={(list) => onStatements(i.id, list)} />)}
      </li>
    )
  }

  const action = (step: Step): ReactNode => {
    if (locked || (step.kind !== 'pay' && step.kind !== 'save')) return null
    const n = step.items.length
    const all = n === 1 ? '' : n === 2 ? ' both' : ` all ${n}`
    return (
      <button type="button" className={`${quiet} shrink-0 underline decoration-zinc-700 underline-offset-4`} onClick={() => onTick(step.items.map((i) => i.id))}>
        {step.kind === 'pay' ? 'Paid' : 'Moved'}{all}
      </button>
    )
  }

  const stepView = (step: Step) => {
    if (step.kind === 'close') {
      return <a href={`#/review/${month}`} className="text-sm text-zinc-100 hover:underline">Close {name} <span aria-hidden>→</span></a>
    }
    if (step.kind === 'sync') {
      return (
        <button type="button" className="cursor-pointer text-left text-sm text-zinc-100 hover:underline" onClick={() => document.getElementById('transactions')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
          Sync your purchases <span aria-hidden>→</span>
        </button>
      )
    }
    return (
      <>
        <p className="flex items-baseline justify-between gap-3 text-sm text-zinc-100">
          <span>{stepTitle(step)}</span>
          {step.total_sen > 0 && <span className="shrink-0 tabular-nums">{rm(step.total_sen)}</span>}
        </p>
        {step.kind === 'statement' ? (
          <ul className="space-y-1">{step.items.map((i) => statementLine(i, step.items.length === 1))}</ul>
        ) : (
          <div className="flex items-end justify-between gap-3">
            {names(step.items)}
            {action(step)}
          </div>
        )}
      </>
    )
  }

  const before = next.phase === 'before'
  const line = 'flex items-baseline gap-3 text-sm'
  const day = 'w-12 shrink-0 text-xs tabular-nums text-zinc-500'
  const about = (sen: number | null) => sen !== null && <span className="ml-auto shrink-0 text-xs tabular-nums text-zinc-500">about RM {wholeRm(sen)}</span>
  const paydayHere = next.countdown?.to === 'payday' ? next.countdown : null

  return (
    <section aria-label="Next">
      <Card className="space-y-3 p-5">
        <div className="flex items-baseline justify-between gap-3 text-xs">
          {next.all_paid ? (
            <span className="text-sm text-zinc-200"><AllPaid /></span>
          ) : (
            <h2 className="font-medium uppercase tracking-wider text-zinc-500">
              Next
              {next.left > 0 && <span className={`ml-2 normal-case tracking-normal ${next.pressing ? 'text-red-400' : ''}`}>{next.left} to do</span>}
            </h2>
          )}
          {next.countdown && <span className="text-zinc-400" title={dayLabel(next.countdown.date)}>{countdownText(next.countdown)}</span>}
        </div>

        {before && (
          <>
            <p className="text-sm text-zinc-300">Nothing to do yet. {name} starts {next.starts_in === 1 ? 'tomorrow' : `in ${next.starts_in} days`}.</p>
            <ol className="space-y-1.5 text-zinc-300">
              {[
                ...next.later.map((l) => ({ date: l.date, id: l.id, node: <><span>{l.name}</span>{about(l.about_sen)}</> })),
                ...(paydayHere
                  ? [{ date: paydayHere.date, id: 'payday', node: <><span>Payday</span>{pay_sen !== null && <span className="ml-auto shrink-0 text-xs tabular-nums text-zinc-500">{rm(pay_sen)}</span>}</> }]
                  : []),
              ]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((row) => (
                  <li key={row.id} className={line}>
                    <span className={day}>{dayLabel(row.date)}</span>
                    {row.node}
                  </li>
                ))}
            </ol>
            {waiting.bills + waiting.savings > 0 && (
              <p className="text-xs text-zinc-500">
                Then {[waiting.bills && plural(waiting.bills, 'bill'), waiting.savings && plural(waiting.savings, 'saving')].filter(Boolean).join(' and ')}, listed here once {name} begins.
              </p>
            )}
          </>
        )}

        {!before && next.steps.length === 0 && !next.all_paid && <p className="text-sm text-zinc-300">Nothing to do today.</p>}
        {!before && next.steps.length > 0 && (
          <ul className="space-y-3">
            {next.steps.map((step) => <li key={step.kind} className="space-y-0.5">{stepView(step)}</li>)}
          </ul>
        )}
        {ticked > 0 && !locked && (
          <p role="status" className="text-xs text-zinc-400">
            {ticked} ticked. <button type="button" className={`${quiet} underline underline-offset-4`} onClick={onUndo}>Undo</button>
          </p>
        )}
        {!before && next.later.length > 0 && (
          <p className="text-xs text-zinc-500">Later: {next.later.map((l) => `${l.name}, ${dayLabel(l.date)}`).join(' · ')}</p>
        )}
      </Card>
    </section>
  )
}
