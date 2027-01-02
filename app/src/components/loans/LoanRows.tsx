/** The plans, one line each: by who takes the money, soonest to end first, or dearest first. Each opens under itself. */
import { useState, type ReactNode } from 'react'
import { restOf } from '../../../../domains/money/loans-words.ts'
import { byCost, type LenderGroup, type Loan } from '../../../../domains/money/loans.ts'
import { quiet, showDue, toggleOff, toggleOn } from '../../form.ts'
import { rm } from '../../format.ts'
import type { Row } from '../../useSetupForm.ts'
import { link } from '../planning/words.ts'
import { Card } from '../ui.tsx'

type Order = 'ends' | 'cost'
const KEY = 'mq_loans_order'
/** Plans up to this many payments are drawn one block each. */
const BLOCKS = 12
/** A lender with more plans than this shows one fewer, and a line for the rest. */
const ROWS = 6

function remembered(): Order {
  try {
    return window.localStorage.getItem(KEY) === 'cost' ? 'cost' : 'ends'
  } catch {
    return 'ends'
  }
}

/** The one thing to say about a plan beside its name: the first that applies. */
function noteOf(loan: Loan, row: Row, payee: string | null): string | null {
  if (loan.status === 'paused') return 'paused'
  if (loan.starts) return `${loan.once ? 'once' : 'starts'} ${showDue(loan.starts, row.dueDay)}`
  if (loan.once) return `once ${showDue(loan.ends!, row.dueDay)}`
  if (!loan.ends) return 'no last month'
  if (loan.for_someone) return `for ${loan.for_someone.who}`
  return payee
}

/** A short plan is one block a payment, so each one paid shows; a long one is a bar. */
function Progress({ loan }: { loan: Loan }) {
  if (!loan.progress) {
    return <span className="hidden w-28 shrink-0 text-xs text-zinc-600 sm:block">{loan.status === 'current' && !loan.once && loan.ends ? 'add first payment' : ''}</span>
  }
  const { paid, of, percent } = loan.progress
  return (
    <span role="img" aria-label={`${paid} of ${of} paid`} title={`${paid} of ${of} paid`} className="hidden w-28 shrink-0 items-center gap-[2px] sm:flex">
      {of <= BLOCKS
        ? Array.from({ length: of }, (_, i) => <i key={i} className={`h-1.5 flex-1 rounded-[1px] ${i < paid ? 'bg-zinc-300' : 'bg-zinc-800'}`} />)
        : <span className="h-1.5 flex-1 overflow-hidden rounded-sm bg-zinc-800"><i className="block h-full bg-zinc-300" style={{ width: `${percent}%` }} /></span>}
    </span>
  )
}

function LoanLine({ loan, row, payee, costly, open, onToggle, children }: {
  loan: Loan
  row: Row
  /** Who takes the money, when no heading says it. */
  payee: string | null
  /** In the dearest-first order, what it adds is said in the row. */
  costly: boolean
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const note = noteOf(loan, row, payee)
  const cost = !costly ? null : loan.extra ? (loan.extra.sen > 0 ? `${rm(loan.extra.sen)} over` : 'nothing over') : 'cost not known'
  return (
    <div className={open ? 'bg-zinc-900' : ''}>
      <button type="button" aria-expanded={open} className="flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left hover:bg-zinc-900" onClick={onToggle}>
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className={`truncate text-sm ${loan.status === 'paused' ? 'text-zinc-500' : 'text-zinc-200'}`}>{loan.name}</span>
          {[note, cost].filter(Boolean).map((text) => <span key={text} className="shrink-0 text-xs text-zinc-500">{text}</span>)}
        </span>
        <Progress loan={loan} />
        <span className="w-16 shrink-0 text-right text-xs tabular-nums text-zinc-400">{loan.left && !loan.once ? `${loan.left.months} left` : ''}</span>
        <span className="w-28 shrink-0 text-right text-sm tabular-nums text-zinc-100">
          {rm(loan.monthly_sen)}
          {loan.monthly_sen !== loan.usual_sen && <span className="block text-xs text-zinc-500">usually {rm(loan.usual_sen)}</span>}
        </span>
      </button>
      {open && children}
    </div>
  )
}

export function LoanRows({ groups, byId, openKey, onOpen, panel, onAddTo, action }: {
  groups: LenderGroup[]
  byId: Map<string, Row>
  openKey: string | undefined
  onOpen: (key: string | undefined) => void
  panel: (row: Row, loan: Loan) => ReactNode
  onAddTo: (group: LenderGroup) => void
  action: ReactNode
}) {
  const [order, setOrder] = useState<Order>(remembered)
  const [all, setAll] = useState<Record<string, boolean>>({})
  const loans = groups.flatMap((g) => g.loans)
  const sortable = loans.length > 1 && loans.some((l) => l.extra !== null)
  const by = sortable ? order : 'ends'
  const pick = (next: Order) => {
    setOrder(next)
    try {
      window.localStorage.setItem(KEY, next)
    } catch {
      // The choice still holds until the page is left.
    }
  }
  const line = (loan: Loan, payee: string | null) => {
    const row = byId.get(loan.id)
    if (!row) return null
    const open = openKey === row.key
    return (
      <LoanLine key={row.key} loan={loan} row={row} payee={payee} costly={by === 'cost'} open={open} onToggle={() => onOpen(open ? undefined : row.key)}>
        {panel(row, loan)}
      </LoanLine>
    )
  }

  return (
    <section aria-label="Your loans" className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/50 pb-2.5">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-medium text-zinc-300">Your loans</h2>
          {sortable && (
            <div role="group" aria-label="Order" className="flex gap-1.5">
              {([['ends', 'Ends first'], ['cost', 'Dearest first']] as const).map(([id, words]) => (
                <button key={id} type="button" aria-pressed={by === id} className={by === id ? toggleOn : toggleOff} onClick={() => pick(id)}>{words}</button>
              ))}
            </div>
          )}
        </div>
        {action}
      </div>

      {by === 'cost' && loans.length > 0 && <Card className="divide-y divide-zinc-800/40 px-0 py-0">{loans.toSorted(byCost).map((loan) => line(loan, groups.find((g) => g.loans.includes(loan))!.label || null))}</Card>}

      {by === 'ends' && groups.map((group) => {
        const counted = group.loans.filter((l) => l.status !== 'paused').length
        // Without a heading, loans paid from the bank would look like the lender's above.
        const label = group.label || (groups.length > 1 ? 'Straight from the bank' : '')
        const headed = Boolean(label) && group.loans.length > 1
        const folded = group.loans.length > ROWS && !all[group.key]
        const rest = restOf(group.loans, ROWS - 1)
        // The open one is never folded away.
        const shown = folded ? group.loans.filter((l, i) => i < ROWS - 1 || byId.get(l.id)?.key === openKey) : group.loans
        return (
          <section key={group.key || 'other'} aria-label={group.label || 'Other loans'} className="mb-3">
            {headed && (
              <div className="mb-1 flex items-baseline justify-between gap-3 px-1 text-xs tabular-nums text-zinc-500">
                <h3 className="uppercase tracking-wider">{label}</h3>
                <span className="flex items-baseline gap-3">
                  <span>{counted} {counted === 1 ? 'plan' : 'plans'} · {rm(group.owed_sen)} to pay</span>
                  <button type="button" aria-label={`Add a ${label} plan`} className={`${quiet} text-sm`} onClick={() => onAddTo(group)}>+</button>
                </span>
              </div>
            )}
            <Card className="divide-y divide-zinc-800/40 px-0 py-0">
              {shown.map((loan) => line(loan, headed ? null : group.label || null))}
              {folded && (
                <button type="button" className={`${link} block w-full px-4 py-2 text-left text-xs`} onClick={() => setAll({ ...all, [group.key]: true })}>
                  {rest.count} more · {rm(rest.monthly_sen)} a month
                </button>
              )}
            </Card>
          </section>
        )
      })}
    </section>
  )
}
