/** Bills, subscriptions and insurance: folded to a line each, read as lines, tap one to change it. Loans have their own screen. */
import { useState } from 'react'
import type { Plan } from '../../../shared.ts'
import { quiet } from '../../form.ts'
import { monthLabel, rm } from '../../format.ts'
import type { Kind, MoneyForm, Row } from '../../useSetupForm.ts'
import { Fold } from '../Fold.tsx'
import type { IconName } from '../icons.tsx'
import { newRow, PaymentRow } from '../payments/PaymentRow.tsx'
import { KIND_LABEL } from '../payments/PaymentFields.tsx'
import { Card } from '../ui.tsx'

export const PAYMENT_GROUPS: { id: string; title: string; icon: IconName; kinds: Kind[] }[] = [
  { id: 'bills', title: 'Bills', icon: 'bills', kinds: ['bill'] },
  { id: 'subscriptions', title: 'Subscriptions and insurance', icon: 'calendar', kinds: ['subscription', 'insurance'] },
]

export function Payments({ money, change, plan, isOpen, toggle }: {
  money: MoneyForm
  change: (next: Partial<MoneyForm>) => void
  plan: Plan | null
  isOpen: (id: string) => boolean
  toggle: (id: string) => void
}) {
  const [openRow, setOpenRow] = useState<string>()
  const changeRow = (rowKey: string, next: Partial<Row>) => change({ rows: money.rows.map((r) => (r.key === rowKey ? { ...r, ...next } : r)) })
  const addRow = (kind: Kind, group: string) => {
    const row = newRow(kind, money)
    change({ rows: [...money.rows, row] })
    setOpenRow(row.key)
    if (!isOpen(group)) toggle(group)
  }
  const finished = (row: Row) => plan?.commitments[row.id]?.status === 'finished'
  const shown = PAYMENT_GROUPS.flatMap((g) => g.kinds)
  const done = money.rows.filter((r) => shown.includes(r.kind) && finished(r))

  return (
    <div>
      {PAYMENT_GROUPS.map(({ id, title, icon, kinds }) => {
        const rows = money.rows.filter((r) => kinds.includes(r.kind) && !finished(r))
        const total = kinds.reduce((sum, k) => sum + (plan?.groups[k] ?? 0), 0)
        return (
          <Fold
            key={id}
            id={id}
            title={title}
            icon={icon}
            open={isOpen(id)}
            onToggle={() => toggle(id)}
            summary={<><span className="text-base tabular-nums text-zinc-100">{total ? rm(total) : 'nothing yet'}</span></>}
          >
            <Card className="divide-y divide-zinc-800/40 px-0 py-0">
              {rows.map((row) => (
                <PaymentRow
                  key={row.key}
                  row={row}
                  money={money}
                  plan={plan}
                  open={openRow === row.key}
                  onToggle={() => setOpenRow(openRow === row.key ? undefined : row.key)}
                  onChange={(next) => changeRow(row.key, next)}
                  onRemove={() => change({ rows: money.rows.filter((r) => r.key !== row.key) })}
                />
              ))}
              <div className="flex gap-2 px-4 py-3">
                {kinds.map((k) => (
                  <button key={k} type="button" className={quiet} onClick={() => addRow(k, id)}>+ {KIND_LABEL[k]}</button>
                ))}
              </div>
            </Card>
          </Fold>
        )
      })}

      {done.length > 0 && (
        <details className="mt-6 rounded-xl border border-zinc-800/50 px-4 py-3">
          <summary className="cursor-pointer text-sm text-zinc-400">Finished ({done.length})</summary>
          {done.map((row) => (
            <p key={row.key} className="py-1 text-sm text-zinc-500">{row.name} · last paid {monthLabel(row.ends)}</p>
          ))}
        </details>
      )}
    </div>
  )
}
