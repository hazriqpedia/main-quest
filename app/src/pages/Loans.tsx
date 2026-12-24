/** Loans and installments, buy now pay later included: who is owed, how far along, when you are free. */
import { useState } from 'react'
import { demo } from '../api.ts'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { FindMissing } from '../components/loans/FindMissing.tsx'
import { freeText, LoansSummary } from '../components/loans/Summary.tsx'
import { newRow, PaymentRow } from '../components/payments/PaymentRow.tsx'
import { PlanViewCard, type Look } from '../components/planning/PlanViewCard.tsx'
import { Card } from '../components/ui.tsx'
import { quiet } from '../form.ts'
import { monthLabel, rm } from '../format.ts'
import type { Row } from '../useSetupForm.ts'
import { useSetupForm } from '../useSetupForm.ts'

export function Loans({ month }: { month: string }) {
  const { money, change, status, plan, loans, loansView, reloadLoansView, error } = useSetupForm(month)
  const [openRow, setOpenRow] = useState<string>()

  if (!money || !loansView) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  const changeRow = (rowKey: string, next: Partial<Row>) => change({ rows: money.rows.map((r) => (r.key === rowKey ? { ...r, ...next } : r)) })
  const add = () => {
    const row = newRow('installment', money)
    change({ rows: [...money.rows, row] })
    setOpenRow(row.key)
  }

  const byId = new Map(money.rows.map((row) => [row.id, row]))
  const lenders = (loans?.lenders ?? []).filter((g) => g.label).map((g) => g.label)
  const known = new Set((loans?.lenders ?? []).flatMap((g) => g.loans.map((l) => l.id)))
  // Lines still being typed are not worked out yet, so they wait at the end.
  const fresh = money.rows.filter((row) => row.kind === 'installment' && !known.has(row.id) && !loans?.finished.some((f) => f.id === row.id))
  const looks: Look[] = (loans?.checks ?? []).map((check) => ({ ...check, ...(check.code === 'ends' ? { href: '#/planning' } : {}) }))

  const aside = (
    <>
      <LoansSummary loans={loans} />
      <SaveLine status={status} />
    </>
  )
  const bar = (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span>
        <span className="text-xs text-zinc-500">Paid each month </span>
        <span className="font-semibold tabular-nums">{rm(loans?.monthly_sen ?? 0)}</span>
      </span>
      <span className="text-xs text-zinc-500">{loans ? `Free in ${freeText(loans)}` : status}</span>
    </div>
  )

  const line = (row: Row, loan?: NonNullable<typeof loans>['lenders'][number]['loans'][number]) => (
    <PaymentRow
      key={row.key}
      row={row}
      money={money}
      plan={plan}
      loans
      loan={loan}
      lenders={lenders}
      open={openRow === row.key}
      onToggle={() => setOpenRow(openRow === row.key ? undefined : row.key)}
      onChange={(next) => changeRow(row.key, next)}
      onRemove={() => change({ rows: money.rows.filter((r) => r.key !== row.key) })}
    />
  )

  return (
    <WithAside aside={aside} bar={bar}>
      <PlanViewCard kind="loans" data={loansView} looks={looks} onRefreshed={() => void reloadLoansView()} />

      <fieldset disabled={demo} className="min-w-0">
        <FindMissing month={month} money={money} onRows={(rows) => change({ rows })} onOpen={setOpenRow} />

        {loans && loans.count === 0 && fresh.length === 0 && loans.paused === 0 && (
          <p className="mb-4 text-sm text-zinc-400">No loans or installments. Add one, such as a phone plan or a buy-now-pay-later purchase.</p>
        )}

        {(loans?.lenders ?? []).map((group) => (
          <section key={group.key || 'other'} aria-label={group.label || 'Other loans'} className="mb-8">
            <div className="mb-2 border-b border-zinc-800/50 pb-2">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-base font-medium text-zinc-200">{group.label || 'Other loans'}</h2>
                <span className="text-base font-medium tabular-nums">{rm(group.monthly_sen)} a month</span>
              </div>
              <p className="flex justify-between gap-3 text-xs tabular-nums text-zinc-500">
                <span>{group.loans.length} {group.loans.length === 1 ? 'plan' : 'plans'} · {rm(group.owed_sen)} to pay</span>
                <span>{group.last_end ? `last payment ${monthLabel(group.last_end)}` : 'no last month for some'}</span>
              </p>
            </div>
            <Card className="divide-y divide-zinc-800/40 px-0 py-0">
              {group.loans.map((loan) => {
                const row = byId.get(loan.id)
                return row ? line(row, loan) : null
              })}
            </Card>
          </section>
        ))}

        {fresh.length > 0 && (
          <section aria-label="New" className="mb-8">
            <Card className="divide-y divide-zinc-800/40 px-0 py-0">{fresh.map((row) => line(row))}</Card>
          </section>
        )}

        <button type="button" className={quiet} onClick={add}>+ Loan</button>

        {loans && loans.finished.length > 0 && (
          <details className="mt-8 rounded-xl border border-zinc-800/50 px-4 py-3">
            <summary className="cursor-pointer text-sm text-zinc-400">
              Cleared ({loans.finished.length}) · {rm(loans.finished.reduce((sum, l) => sum + (l.once ? 0 : l.monthly_sen), 0))} a month back
            </summary>
            {loans.finished.map((done) => (
              <p key={done.id} className="py-1 text-sm text-zinc-500">{done.name} · last paid {monthLabel(done.ends)}</p>
            ))}
          </details>
        )}
        <p className="mt-6 text-xs text-zinc-500">
          Each payment is counted in your <a href="#/planning" className="text-zinc-300 underline">plan</a> and on <a href="#/month" className="text-zinc-300 underline">This month</a>.
        </p>
      </fieldset>
    </WithAside>
  )
}
