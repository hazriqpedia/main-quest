/** Bills, installments, subscriptions and insurance: read as lines, tap one to change it. */
import { useState, type ReactNode } from 'react'
import type { Plan } from '../../../shared.ts'
import { amount, field, quiet, toggleOff, toggleOn } from '../../form.ts'
import { formatRm, monthLabel, rm } from '../../format.ts'
import type { Kind, MoneyForm, Row } from '../../useSetupForm.ts'
import type { IconName } from '../icons.tsx'
import { MoneyInput } from '../MoneyInput.tsx'
import { MonthInput } from '../MonthInput.tsx'
import { TrashButton } from '../rows.tsx'
import { Card, Section } from '../ui.tsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const KIND_LABEL: Record<Kind, string> = { bill: 'Bill', installment: 'Installment', subscription: 'Subscription', insurance: 'Insurance' }
const GROUPS: { title: string; icon: IconName; kinds: Kind[]; hint?: string }[] = [
  { title: 'Bills', icon: 'bills', kinds: ['bill'], hint: 'Mark the ones that vary; you type those each month' },
  { title: 'Loans and installments', icon: 'loans', kinds: ['installment'] },
  { title: 'Subscriptions and insurance', icon: 'calendar', kinds: ['subscription', 'insurance'] },
]
const labelled = 'block text-xs text-zinc-500'
const monthsText = (months: number[]) => [...months].sort((a, b) => a - b).map((m) => MONTHS[m - 1]).join(', ')

function PaymentSummary({ row, plan, cardName }: { row: Row; plan: Plan | null; cardName: string | undefined }) {
  const info = plan?.commitments[row.id]
  const chips: ReactNode[] = []
  if (cardName && (row.auto ?? row.kind !== 'bill')) chips.push('charged automatically')
  if (row.variable) chips.push('varies')
  if (row.kind === 'bill' && row.utility === false) chips.push('not a utility')
  if (row.months.length) chips.push(monthsText(row.months))
  if (row.dueDay) chips.push(`due ${row.dueDay}`)
  if (row.kind === 'insurance') chips.push('insurance')
  if (row.ends) {
    chips.push(info?.left ? `${info.left.months} left · ${rm(info.left.sen)} to go` : `ends ${monthLabel(row.ends)}`)
  }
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

export function Payments({ money, change, plan }: { money: MoneyForm; change: (next: Partial<MoneyForm>) => void; plan: Plan | null }) {
  const [openRow, setOpenRow] = useState<string>()
  const [monthsFor, setMonthsFor] = useState<string>()
  const changeRow = (rowKey: string, next: Partial<Row>) => change({ rows: money.rows.map((r) => (r.key === rowKey ? { ...r, ...next } : r)) })
  const addRow = (kind: Kind) => {
    // Subscriptions are usually linked to a card.
    const card = kind === 'subscription' ? (money.cards[0]?.key ?? '') : ''
    const row: Row = { key: crypto.randomUUID(), id: '', kind, name: '', amount: '', card, months: [], dueDay: '', ends: '', variable: false, active: true, auto: undefined }
    change({ rows: [...money.rows, row] })
    setOpenRow(row.key)
  }
  const finished = (row: Row) => plan?.commitments[row.id]?.status === 'finished'

  return (
        <div>
          {GROUPS.map(({ title, icon, kinds, hint }) => {
            const rows = money.rows.filter((r) => kinds.includes(r.kind) && !finished(r))
            const total = kinds.reduce((sum, k) => sum + (plan?.groups[k] ?? 0), 0)
            return (
              <Section key={title} title={title} icon={icon} aside={hint ?? (total ? `${rm(total)} a month` : undefined)}>
                <Card className="divide-y divide-zinc-800/40 px-0 py-0">
                  {rows.map((row) => {
                    const open = openRow === row.key
                    const cardName = money.cards.find((c) => c.key === row.card)?.name
                    return (
                      <div key={row.key} className={open ? 'bg-zinc-900' : ''}>
                        <div className="group flex items-center pr-2 hover:bg-zinc-900">
                          <button type="button" aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center py-2.5 pl-4 pr-2" onClick={() => setOpenRow(open ? undefined : row.key)}>
                            <PaymentSummary row={row} plan={plan} cardName={cardName} />
                          </button>
                          <TrashButton
                            label={`Remove ${row.name || 'payment'}`}
                            onClick={() => {
                              if (row.id && !window.confirm(`Remove ${row.name}? Closed months keep it.`)) return
                              change({ rows: money.rows.filter((r) => r.key !== row.key) })
                            }}
                          />
                        </div>
                        {open && (
                          <div className="space-y-3 px-4 pb-4">
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                              <label className={`${labelled} col-span-2`}>
                                Name
                                <input autoFocus={!row.name} className={`${field} mt-1 w-full`} value={row.name} onChange={(e) => changeRow(row.key, { name: e.target.value })} />
                              </label>
                              <label className={labelled}>
                                {row.variable ? 'About' : 'Amount'}
                                <MoneyInput label={`${row.name} amount`} className="mt-1 w-full" value={row.amount} onChange={(text) => changeRow(row.key, { amount: text })} />
                              </label>
                              <label className={labelled}>
                                Type
                                <select className={`${field} mt-1 w-full`} value={row.kind} onChange={(e) => changeRow(row.key, { kind: e.target.value as Kind })}>
                                  {Object.entries(KIND_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </select>
                              </label>
                              <label className={labelled}>
                                Paid from
                                <select className={`${field} mt-1 w-full`} value={row.card} onChange={(e) => changeRow(row.key, { card: e.target.value })}>
                                  <option value="">Bank</option>
                                  {money.cards.map((c) => <option key={c.key} value={c.key}>{c.name || 'New card'}</option>)}
                                </select>
                              </label>
                              <label className={labelled}>
                                Due day
                                <input inputMode="numeric" placeholder="optional" className={`${field} mt-1 w-full`} value={row.dueDay} onChange={(e) => changeRow(row.key, { dueDay: e.target.value })} />
                              </label>
                              {row.kind === 'installment' && (
                                <label className={`${labelled} col-span-2`}>
                                  Last payment
                                  <span className="mt-1 block">
                                    <MonthInput label="Last payment" value={row.ends} onChange={(ends) => changeRow(row.key, { ends })} />
                                  </span>
                                </label>
                              )}
                            </div>

                            {row.months.length === 0 && monthsFor !== row.key ? (
                              <p className="text-xs text-zinc-500">
                                Due every month. <button type="button" className={`${quiet} underline`} onClick={() => setMonthsFor(row.key)}>Only some months</button>
                              </p>
                            ) : (
                              <div>
                                <p className={labelled}>
                                  Due in{' '}
                                  <button type="button" className={`${quiet} underline`} onClick={() => { changeRow(row.key, { months: [] }); setMonthsFor(undefined) }}>every month instead</button>
                                </p>
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                  {MONTHS.map((name, i) => {
                                    const on = row.months.includes(i + 1)
                                    return (
                                      <button key={name} type="button" aria-pressed={on} className={on ? toggleOn : toggleOff} onClick={() => changeRow(row.key, { months: on ? row.months.filter((x) => x !== i + 1) : [...row.months, i + 1] })}>
                                        {name}
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2">
                              {row.kind === 'bill' && (
                                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                                  <input type="checkbox" className="size-4 accent-zinc-100" checked={row.variable} onChange={(e) => changeRow(row.key, { variable: e.target.checked })} />
                                  Amount varies
                                </label>
                              )}
                              {row.kind === 'bill' && (
                                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400" title="Counted under Utilities on This month">
                                  <input type="checkbox" className="size-4 accent-zinc-100" checked={row.utility ?? true} onChange={(e) => changeRow(row.key, { utility: e.target.checked })} />
                                  Utility
                                </label>
                              )}
                              {row.card && (
                                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400" title="On: the card charges it by itself. Off: you go and pay it.">
                                  <input type="checkbox" className="size-4 accent-zinc-100" checked={row.auto ?? row.kind !== 'bill'} onChange={(e) => changeRow(row.key, { auto: e.target.checked })} />
                                  Charged automatically
                                </label>
                              )}
                              <button type="button" className={quiet} onClick={() => changeRow(row.key, { active: !row.active })}>
                                {row.active ? 'Pause' : 'Paused · resume'}
                              </button>
                              <button type="button" className={`${quiet} ml-auto`} onClick={() => setOpenRow(undefined)}>Done</button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                  <div className="flex gap-2 px-4 py-3">
                    {kinds.map((k) => (
                      <button key={k} type="button" className={quiet} onClick={() => addRow(k)}>+ {KIND_LABEL[k]}</button>
                    ))}
                  </div>
                </Card>
              </Section>
            )
          })}

          {money.rows.some(finished) && (
            <details className="mt-6 rounded-xl border border-zinc-800/50 px-4 py-3">
              <summary className="cursor-pointer text-sm text-zinc-400">Finished ({money.rows.filter(finished).length})</summary>
              {money.rows.filter(finished).map((row) => (
                <p key={row.key} className="py-1 text-sm text-zinc-500">{row.name} · last paid {monthLabel(row.ends)}</p>
              ))}
            </details>
          )}
        </div>
  )
}
