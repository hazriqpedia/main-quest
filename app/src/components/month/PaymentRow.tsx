/** One bill or automatic charge: tick, name, what tells it apart, and its amount. */
import type { ReactNode } from 'react'
import type { Commitment } from '../../../shared.ts'
import { quiet } from '../../form.ts'
import { formatRm } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { Check, Row, TrashButton } from '../rows.tsx'
import { Tag } from '../ui.tsx'
import { unreadable } from './form.ts'

/** A box that cannot be read says so beside itself; the rest of the month still saves. */
export const NotAnAmount = ({ text }: { text: string | undefined }) =>
  unreadable(text) ? <span role="alert" className="text-xs text-zinc-100">not an amount, so not saved</span> : null

/** A figure as plain text, on a closed month. */
export const Figure = ({ text }: { text: string }) => (
  <span className="pr-3 text-sm tabular-nums text-zinc-100">{text.trim() && !unreadable(text) ? formatRm(Number(text.replaceAll(',', ''))) : text || '—'}</span>
)

export function PaymentRow({ commitment: c, locked, auto, value, paid, fresh, needsAmount, placeholder, last, due, tags, children, onAmount, onPaid, onRemove, onTyping }: {
  commitment: Commitment
  locked: boolean
  /** Charged by its card, so its tick follows the card's. */
  auto: boolean
  value: string
  paid: boolean
  /** Ticked while the page was open, so the tick draws itself. */
  fresh: boolean
  needsAmount: boolean
  placeholder: string
  /** What it came to last time. */
  last: number | undefined
  /** When it is due, already in words and colour. */
  due: ReactNode
  tags: ReactNode
  /** Hints and remarks after the name. */
  children: ReactNode
  onAmount: (text: string) => void
  onPaid: (on: boolean) => void
  onRemove: () => void
  onTyping: (on: boolean) => void
}) {
  const checked = !needsAmount && paid
  // The name is a second, larger place to tap. Without an amount there is nothing to tick yet, so it goes to the box.
  const press = () => {
    if (locked || auto) return
    if (needsAmount) document.getElementById(`fill-${c.id}`)?.focus()
    else onPaid(!paid)
  }
  return (
    <Row
      id={`row-${c.id}`}
      check={<Check label={auto ? `${c.name} is paid with its card` : `${c.name} paid`} checked={checked} disabled={needsAmount} draw={fresh} onChange={auto ? undefined : onPaid} />}
      amount={
        locked ? (
          <Figure text={value || (c.variable ? '' : String(c.amount_rm))} />
        ) : (
          <MoneyInput
            onTyping={onTyping}
            id={`fill-${c.id}`}
            fill={!paid && !auto && c.variable}
            plain={!c.variable}
            className="w-full"
            label={`${c.name} amount`}
            placeholder={placeholder}
            value={value}
            onChange={onAmount}
          />
        )
      }
      trash={!locked && <TrashButton label={`Remove ${c.name} for this month`} onClick={onRemove} />}
    >
      <span className={`truncate ${auto || locked ? '' : 'cursor-pointer hover:text-zinc-100'} ${checked ? 'text-zinc-500' : ''}`} onClick={press}>{c.name}</span>
      {tags}
      {due}
      {needsAmount && last !== undefined && !locked && (
        <button type="button" className={`${quiet} !text-zinc-300 underline decoration-zinc-700 underline-offset-4`} aria-label={`${c.name}: same as last time, ${formatRm(last)}`} onClick={() => onAmount(String(last))}>same as last</button>
      )}
      <NotAnAmount text={value} />
      {children}
      {c.due_months && <Tag>yearly</Tag>}
    </Row>
  )
}
