/** One payment as a line on Planning: read first, tap to change it. */
import type { ReactNode } from 'react'
import type { Plan } from '../../../shared.ts'
import { amount, quiet, showDue } from '../../form.ts'
import { formatRm, monthLabel, rm } from '../../format.ts'
import type { Kind, MoneyForm, Row } from '../../useSetupForm.ts'
import { TrashButton } from '../rows.tsx'
import { isOnce, PaymentFields } from './PaymentFields.tsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monthsText = (months: number[]) => [...months].sort((a, b) => a - b).map((m) => MONTHS[m - 1]).join(', ')

/** A new, empty payment line. Subscriptions are usually linked to a card. */
export function newRow(kind: Kind, money: MoneyForm): Row {
  const card = kind === 'subscription' ? (money.cards[0]?.key ?? '') : ''
  return { key: crypto.randomUUID(), id: '', kind, name: '', amount: '', card, months: [], dueDay: '', ends: '', lender: '', started: '', price: '', variable: false, active: true, auto: undefined, forWho: '', back: '' }
}

function PaymentSummary({ row, plan, cardName }: { row: Row; plan: Plan | null; cardName: string | undefined }) {
  const info = plan?.commitments[row.id]
  const chips: ReactNode[] = []
  if (row.kind === 'installment' && row.lender.trim()) chips.push(row.lender.trim())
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

export function PaymentRow({ row, money, plan, open, onToggle, onChange, onRemove }: {
  row: Row
  money: MoneyForm
  plan: Plan | null
  open: boolean
  onToggle: () => void
  onChange: (next: Partial<Row>) => void
  onRemove: () => void
}) {
  const cardName = money.cards.find((c) => c.key === row.card)?.name

  return (
    <div className={open ? 'bg-zinc-900' : ''}>
      <div className="group flex items-center pr-2 hover:bg-zinc-900">
        <button type="button" aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center py-2.5 pl-4 pr-2" onClick={onToggle}>
          <PaymentSummary row={row} plan={plan} cardName={cardName} />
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
          <PaymentFields row={row} money={money} onChange={onChange} />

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
