/** The fields of one payment, on Planning's rows and on Loans. */
import { useState } from 'react'
import { field, quiet, toggleOff, toggleOn } from '../../form.ts'
import type { Kind, MoneyForm, Row } from '../../useSetupForm.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { DayInput } from './DayInput.tsx'
import { LoanMonths } from './LoanMonths.tsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const KIND_LABEL: Record<Kind, string> = { bill: 'Bill', installment: 'Installment', subscription: 'Subscription', insurance: 'Insurance' }
const labelled = 'block text-xs text-zinc-500'

/** Paid in one go, on one bill: its first payment is its last. A settled plan's last month was moved, so the one it was meant to run to says. */
export const isOnce = (row: Row) => row.kind === 'installment' && Boolean(row.ends) && row.started === (row.settled ? row.settled.planned_ends : row.ends)

export function PaymentFields({ row, money, onChange, loans, lenders = [] }: {
  row: Row
  money: MoneyForm
  onChange: (next: Partial<Row>) => void
  /** Set on the Loans screen, where the type of a line is not offered. */
  loans?: boolean
  /** Lenders already used, offered while typing one so a spelling does not split a group. */
  lenders?: string[]
}) {
  const [monthsOpen, setMonthsOpen] = useState(false)
  const isLoan = row.kind === 'installment'

  return (
    <>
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

    </>
  )
}
