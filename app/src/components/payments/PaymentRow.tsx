/** One payment as a line: read first, tap to change it. Shared by Planning (bills, subscriptions) and Loans. */
import { useState, type ReactNode } from 'react'
import type { Loan, Plan } from '../../../shared.ts'
import { amount, field, quiet, showDue, toggleOff, toggleOn } from '../../form.ts'
import { formatRm, monthLabel, rm } from '../../format.ts'
import type { Kind, MoneyForm, Row } from '../../useSetupForm.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { TrashButton } from '../rows.tsx'
import { DayInput } from './DayInput.tsx'
import { LoanMonths } from './LoanMonths.tsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const KIND_LABEL: Record<Kind, string> = { bill: 'Bill', installment: 'Installment', subscription: 'Subscription', insurance: 'Insurance' }
const labelled = 'block text-xs text-zinc-500'
const monthsText = (months: number[]) => [...months].sort((a, b) => a - b).map((m) => MONTHS[m - 1]).join(', ')

/** A new, empty payment line. Subscriptions are usually linked to a card. */
export function newRow(kind: Kind, money: MoneyForm): Row {
  const card = kind === 'subscription' ? (money.cards[0]?.key ?? '') : ''
  return { key: crypto.randomUUID(), id: '', kind, name: '', amount: '', card, months: [], dueDay: '', ends: '', lender: '', started: '', price: '', variable: false, active: true, auto: undefined, forWho: '', back: '' }
}

/** Paid in one go, on one bill: its first payment is its last. */
const isOnce = (row: Row) => row.kind === 'installment' && Boolean(row.ends) && row.started === row.ends

function PaymentSummary({ row, plan, cardName, loan, inLenderGroup }: { row: Row; plan: Plan | null; cardName: string | undefined; loan?: Loan; inLenderGroup?: boolean }) {
  const info = plan?.commitments[row.id]
  const chips: ReactNode[] = []
  if (row.kind === 'installment' && row.lender.trim() && !inLenderGroup) chips.push(row.lender.trim())
  if (cardName && (row.auto ?? row.kind !== 'bill')) chips.push('charged automatically')
  if (row.variable) chips.push('varies')
  if (row.kind === 'bill' && row.utility === false) chips.push('not a utility')
  if (row.months.length) chips.push(monthsText(row.months))
  const upcoming = info?.status === 'upcoming'
  if (isOnce(row)) chips.push(`paid once, ${showDue(row.ends, row.dueDay)}`)
  else if (upcoming && row.started) chips.push(`starts ${showDue(row.started, row.dueDay)}`)
  else if (row.dueDay) chips.push(`due ${row.dueDay}`)
  if (row.kind === 'insurance') chips.push('insurance')
  if (row.kind === 'subscription' && info) chips.push(`${rm(info.yearly_sen)} a year`)
  if (row.forWho.trim()) {
    const back = amount(row.back.replaceAll(',', '') || '0', `${row.name} back`)
    chips.push(`for ${row.forWho.trim()}${back ? ` · RM ${formatRm(back)} back` : ''}`)
  }
  if (row.ends && !isOnce(row)) {
    chips.push(info?.left ? `${info.left.months} left · ${rm(info.left.sen)} to go` : `ends ${monthLabel(row.ends)}`)
  }
  if (loan?.progress && !upcoming) chips.push(`${loan.progress.paid} of ${loan.progress.of} paid`)
  if (loan?.extra) chips.push(`${rm(loan.extra.sen)} on top of the price`)
  if (!row.active) chips.push('paused')
  const value = amount(row.amount.replaceAll(',', '') || '0', row.name)

  return (
    <span className="flex w-full min-w-0 items-center gap-3">
      <span className="min-w-0 flex-1 text-left">
        <span className={`block truncate text-sm ${row.active ? 'text-zinc-200' : 'text-zinc-500'}`}>{row.name || 'New payment'}</span>
        <span className="block truncate text-xs text-zinc-500">{[cardName ?? 'Bank', ...chips].join(' · ')}</span>
      </span>
      <span className="shrink-0 text-right text-sm tabular-nums text-zinc-300">
        {row.variable && !value ? 'varies' : `RM ${formatRm(value ?? 0)}`}
        {row.months.length > 0 && info && <span className="block text-xs text-zinc-500">≈ {rm(info.monthly_sen)} a month</span>}
      </span>
    </span>
  )
}

export function PaymentRow({ row, money, plan, open, onToggle, onChange, onRemove, loan, loans, lenders = [] }: {
  row: Row
  money: MoneyForm
  plan: Plan | null
  open: boolean
  onToggle: () => void
  onChange: (next: Partial<Row>) => void
  onRemove: () => void
  /** Set on the Loans screen: the row is a loan, with its progress and cost. */
  loans?: boolean
  loan?: Loan
  /** Lenders already used, offered while typing one so a spelling does not split a group. */
  lenders?: string[]
}) {
  const [monthsOpen, setMonthsOpen] = useState(false)
  const cardName = money.cards.find((c) => c.key === row.card)?.name
  const isLoan = row.kind === 'installment'

  return (
    <div className={open ? 'bg-zinc-900' : ''}>
      <div className="group flex items-center pr-2 hover:bg-zinc-900">
        <button type="button" aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center py-2.5 pl-4 pr-2" onClick={onToggle}>
          <PaymentSummary row={row} plan={plan} cardName={cardName} loan={loan} inLenderGroup={loans && Boolean(row.lender.trim())} />
        </button>
        <TrashButton
          label={`Remove ${row.name || 'payment'}`}
          onClick={() => {
            if (row.id && !window.confirm(`Remove ${row.name}? Closed months keep it.`)) return
            onRemove()
          }}
        />
      </div>
      {open && (
        <div className="space-y-3 px-4 pb-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className={`${labelled} col-span-2`}>
              Name
              <input autoFocus={!row.name} className={`${field} mt-1 w-full`} value={row.name} onChange={(e) => onChange({ name: e.target.value })} />
            </label>
            <label className={labelled}>
              {row.variable ? 'About' : isLoan && !isOnce(row) ? 'Each payment' : 'Amount'}
              <MoneyInput label={`${row.name} amount`} className="mt-1 w-full" value={row.amount} onChange={(text) => onChange({ amount: text })} />
            </label>
            <label className={labelled}>
              Paid from
              <select className={`${field} mt-1 w-full`} value={row.card} onChange={(e) => onChange({ card: e.target.value })}>
                <option value="">Bank</option>
                {money.cards.map((c) => <option key={c.key} value={c.key}>{c.name || 'New card'}</option>)}
              </select>
            </label>
            {isLoan && (
              <label className={labelled}>
                Lender
                <input list="lenders" placeholder="optional, e.g. SPayLater" className={`${field} mt-1 w-full`} value={row.lender} onChange={(e) => onChange({ lender: e.target.value })} />
              </label>
            )}
            {isLoan && !isOnce(row) && (
              <label className={`${labelled} col-span-2`}>
                Price
                <MoneyInput label={`${row.name} price`} className="mt-1 w-full" value={row.price} onChange={(text) => onChange({ price: text })} />
                <span className="mt-1 block text-zinc-600">Optional. What it cost, to show what the plan adds.</span>
              </label>
            )}
            {!isLoan && (
              <label className={labelled}>
                Due day
                <span className="mt-1 block"><DayInput value={row.dueDay} onChange={(dueDay) => onChange({ dueDay })} /></span>
              </label>
            )}
          </div>
          {isLoan && lenders.length > 0 && (
            <datalist id="lenders">{lenders.map((name) => <option key={name} value={name} />)}</datalist>
          )}

          {isLoan && <LoanMonths row={row} onChange={onChange} />}

          <details className="text-xs text-zinc-500">
            <summary className="cursor-pointer hover:text-zinc-300">More</summary>
            <div className="mt-3 space-y-3">
              {!loans && (
                <label className={`${labelled} max-w-48`}>
                  Type
                  <select className={`${field} mt-1 w-full`} value={row.kind} onChange={(e) => onChange({ kind: e.target.value as Kind, ...(isLoan ? { started: '' } : {}) })}>
                    {Object.entries(KIND_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
              )}
              {isOnce(row) ? null : row.months.length === 0 && !monthsOpen ? (
                <p>
                  Due every month. <button type="button" className={`${quiet} underline`} onClick={() => setMonthsOpen(true)}>Only some months</button>
                </p>
              ) : (
                <div>
                  <p>
                    Due in{' '}
                    <button type="button" className={`${quiet} underline`} onClick={() => { onChange({ months: [] }); setMonthsOpen(false) }}>every month instead</button>
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {MONTHS.map((name, i) => {
                      const on = row.months.includes(i + 1)
                      return (
                        <button key={name} type="button" aria-pressed={on} className={on ? toggleOn : toggleOff} onClick={() => onChange({ months: on ? row.months.filter((x) => x !== i + 1) : [...row.months, i + 1] })}>
                          {name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}
              <label className={`${labelled} max-w-48`}>
                Counts as
                <select className={`${field} mt-1 w-full`} value={row.share ?? (row.kind === 'subscription' ? 'want' : 'need')} onChange={(e) => onChange({ share: e.target.value as 'need' | 'want' })}>
                  <option value="need">Need</option>
                  <option value="want">Want</option>
                </select>
              </label>
              <div className="flex flex-wrap items-center gap-3">
                {row.kind === 'bill' && (
                  <label className="flex cursor-pointer items-center gap-2 text-zinc-400">
                    <input type="checkbox" className="size-4 accent-zinc-100" checked={row.variable} onChange={(e) => onChange({ variable: e.target.checked })} />
                    Amount varies
                  </label>
                )}
                {row.kind === 'bill' && (
                  <label className="flex cursor-pointer items-center gap-2 text-zinc-400" title="Counted under Utilities on This month">
                    <input type="checkbox" className="size-4 accent-zinc-100" checked={row.utility ?? true} onChange={(e) => onChange({ utility: e.target.checked })} />
                    Utility
                  </label>
                )}
                {row.card && (
                  <label className="flex cursor-pointer items-center gap-2 text-zinc-400" title="On: the card charges it by itself. Off: you go and pay it.">
                    <input type="checkbox" className="size-4 accent-zinc-100" checked={row.auto ?? row.kind !== 'bill'} onChange={(e) => onChange({ auto: e.target.checked })} />
                    Charged automatically
                  </label>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className={`${labelled} col-span-2`}>
                  Paid for someone else
                  <input aria-label={`${row.name || 'Payment'} paid for`} placeholder="optional, e.g. Aunt" className={`${field} mt-1 w-full`} value={row.forWho} onChange={(e) => onChange({ forWho: e.target.value })} />
                </label>
                {row.forWho.trim() && (
                  <div className={`${labelled} col-span-2`}>
                    <label htmlFor={`${row.key}-back`}>They give back, each payment</label>
                    <span className="mt-1 flex items-center gap-2">
                      <MoneyInput id={`${row.key}-back`} label={`${row.name || 'Payment'} given back`} placeholder="0 if nothing" className="w-full" value={row.back} onChange={(text) => onChange({ back: text })} />
                      {(() => {
                        const all = row.amount.trim() !== '' && row.back.replaceAll(',', '') === row.amount.replaceAll(',', '')
                        return (
                          <button type="button" aria-pressed={all} disabled={!row.amount.trim()} className={all ? toggleOn : toggleOff} onClick={() => onChange({ back: all ? '' : row.amount })}>
                            All of it
                          </button>
                        )
                      })()}
                    </span>
                  </div>
                )}
              </div>
              {row.forWho.trim() && (
                <p>Each payment, not the whole price: “All of it” means they cover every payment. You still owe the full amount, so This month, Loans and the debt score keep it. Planning counts only your part. Record what they really give on This month, under Other income.</p>
              )}
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={quiet} onClick={() => onChange({ active: !row.active })}>
              {row.active ? 'Pause' : 'Paused · resume'}
            </button>
            <button type="button" className={`${quiet} ml-auto`} onClick={onToggle}>Done</button>
          </div>
        </div>
      )}
    </div>
  )
}
