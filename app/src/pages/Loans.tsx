/** Loans and instalments, buy now pay later included: what they take, when it eases, and what paying early would do. */
import { useMemo, useRef, useState } from 'react'
import type { LoanFix } from '../../shared.ts'
import { earlyPayoff, settle } from '../../../domains/money/loan-early.ts'
import { byPayee, headline, toDo, wayOut, worthKnowing } from '../../../domains/money/loans-words.ts'
import { type LenderGroup, type Loan } from '../../../domains/money/loans.ts'
import { demo } from '../api.ts'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { LARGE } from '../components/life/Theme.tsx'
import { Cleared } from '../components/loans/Cleared.tsx'
import { FindMissing, fixed } from '../components/loans/FindMissing.tsx'
import { LoanOpened } from '../components/loans/LoanOpened.tsx'
import { LoanRows } from '../components/loans/LoanRows.tsx'
import { LoansVerdict } from '../components/loans/LoansVerdict.tsx'
import { PaidOff } from '../components/loans/PaidOff.tsx'
import { Facts, OutOfPay, ToDoCard } from '../components/loans/Side.tsx'
import { TryEarly } from '../components/loans/TryEarly.tsx'
import { WayOut } from '../components/loans/WayOut.tsx'
import { PageFooter, PageHeader } from '../components/Page.tsx'
import { PaymentFields } from '../components/payments/PaymentFields.tsx'
import { newRow } from '../components/payments/PaymentRow.tsx'
import { link } from '../components/planning/words.ts'
import { StayLine } from '../components/planning/StayLine.tsx'
import { Card } from '../components/ui.tsx'
import { amount, quiet } from '../form.ts'
import type { Row } from '../useSetupForm.ts'
import { useLoanChecks } from '../useLoanChecks.ts'
import { useSetupForm } from '../useSetupForm.ts'

export function Loans({ month }: { month: string }) {
  const { money, change, retry, setup, status, loansView, reloadLoansView, liveLoans, error } = useSetupForm(month)
  const [openKey, setOpenKey] = useState<string>()
  /** Rows showing their form rather than their facts. */
  const [editing, setEditing] = useState<string>()
  /** Added on this visit: they stay where they were typed until closed, so saving never moves the cursor. */
  const [added, setAdded] = useState<string[]>([])
  const [trying, setTrying] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [figure, setFigure] = useState('')
  const [paying, setPaying] = useState<string[]>()
  const [celebrate, setCelebrate] = useState(false)
  const header = useRef<HTMLDivElement>(null)
  const bank = useLoanChecks(month, setup?.commitments)
  /** What taking the bank's word changed on this visit, so it can be undone. */
  const [updated, setUpdated] = useState<{ names: string[]; before: Record<string, Partial<Row>> }>()

  const loans = liveLoans
  let typed: number | undefined
  try {
    const rm = amount(figure, 'The lender’s figure')
    typed = rm === undefined ? undefined : Math.round(rm * 100)
  } catch {
    typed = undefined
  }
  const early = useMemo(() => (setup && trying ? earlyPayoff(setup, month, picked, typed) : undefined), [setup, month, trying, picked, typed])

  if (!money || !loansView) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  const rows = money.rows.filter((r) => r.kind === 'installment')
  const byId = new Map(rows.filter((r) => r.id && !added.includes(r.key)).map((r) => [r.id, r]))
  const groups = loans?.lenders ?? []
  const lenders = groups.filter((g) => g.label).map((g) => g.label)
  const known = new Set([...groups.flatMap((g) => g.loans.map((l) => l.id)), ...(loans?.finished.map((f) => f.id) ?? [])])
  // Lines still being typed are not worked out yet, so they wait at the top.
  const fresh = rows.filter((r) => added.includes(r.key) || !known.has(r.id))
  const head = loans ? headline(loans) : { small: 'Loans', large: 'Nothing owed', sentence: '' }
  const nothing = !loans || (loans.count === 0 && loans.paused === 0)

  const changeRow = (key: string, next: Partial<Row>) => change({ rows: money.rows.map((r) => (r.key === key ? { ...r, ...next } : r)) })
  const add = (from: Partial<Row> = {}) => {
    const row = { ...newRow('installment', money), ...from }
    change({ rows: [...money.rows, row] })
    setAdded([...added, row.key])
  }
  const addTo = (group: LenderGroup) => {
    const like = rows.find((r) => group.loans.some((l) => l.id === r.id))
    add({ lender: like?.lender ?? '', card: like?.card ?? '', dueDay: like?.dueDay ?? '' })
  }
  const remove = (row: Row) => {
    if (row.id && !window.confirm(`Remove ${row.name}? Closed months keep it.`)) return
    change({ rows: money.rows.filter((r) => r.key !== row.key) })
    setAdded(added.filter((k) => k !== row.key))
  }
  const open = (id: string) => {
    const row = rows.find((r) => r.id === id)
    if (!row) return
    setOpenKey(row.key)
    setEditing(row.key)
  }
  const tryOne = (ids: string[]) => {
    setPicked(ids)
    setTrying(true)
    document.getElementById('way-out')?.scrollIntoView?.({ block: 'start' })
  }
  const drop = () => {
    setTrying(false)
    setPicked([])
    setFigure('')
  }

  const update = (fixes: LoanFix[]) => {
    const before: Record<string, Partial<Row>> = {}
    change({
      rows: money.rows.map((r) => {
        const fix = fixes.find((f) => f.id === r.id)
        if (!fix) return r
        before[r.id] = { started: r.started, ends: r.ends, amount: r.amount, price: r.price }
        return { ...r, ...fixed(fix) }
      }),
    })
    setUpdated({ names: fixes.map((f) => f.name), before })
  }
  const undoUpdate = () => {
    change({ rows: money.rows.map((r) => ({ ...r, ...updated?.before[r.id] })) })
    setUpdated(undefined)
  }

  /** Writes the payoff on each plan; what was paid is kept once, on the first. */
  const paidOff = (ids: string[], done: { on: string; paidThisMonth: boolean; paid_rm?: number | undefined }) => {
    change({
      rows: money.rows.map((r) => {
        const at = ids.indexOf(r.id)
        if (at < 0 || !setup) return r
        const found = setup.commitments.find((c) => c.id === r.id)
        if (!found) return r
        const next = settle(found, month, { ...done, paid_rm: at === 0 ? done.paid_rm : undefined })
        return { ...r, ends: next.ends!, settled: next.settled }
      }),
    })
    setPaying(undefined)
    setCelebrate(true)
    setOpenKey(undefined)
    drop()
  }
  const undoPaidOff = (id: string) => {
    setCelebrate(false)
    change({ rows: money.rows.map((r) => (r.id === id && r.settled ? { ...r, ends: r.settled.planned_ends ?? '', settled: undefined } : r)) })
  }

  const form = (row: Row, done: () => void) => (
    <div className="space-y-3 px-4 pb-4 pt-2">
      <PaymentFields row={row} money={money} loans lenders={lenders} onChange={(next) => changeRow(row.key, next)} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={quiet} onClick={() => remove(row)}>Remove</button>
        <button type="button" className={`${quiet} ml-auto`} onClick={done}>Done</button>
      </div>
    </div>
  )
  const panel = (row: Row, loan: Loan) =>
    editing === row.key || !loan.ends ? (
      form(row, () => { setEditing(undefined); setOpenKey(undefined) })
    ) : (
      <LoanOpened
        loan={loan}
        check={bank.checks.find((c) => c.id === loan.id)}
        row={row}
        money={money}
        onTry={() => tryOne([loan.id])}
        onEdit={() => setEditing(row.key)}
        onPause={() => changeRow(row.key, { active: !row.active })}
        onPaidOff={() => setPaying([loan.id])}
        onRemove={() => remove(row)}
      />
    )

  const aside = loans && !nothing && (
    <>
      <ToDoCard
        tasks={toDo(loans, bank.fixes.map((c) => c.id))}
        fixes={bank.fixes}
        onOpen={open}
        onUpdate={update}
        onFine={demo ? undefined : (check) => void bank.markFine(check)}
        updated={updated?.names}
        onUndo={undoUpdate}
      />
      <OutOfPay loans={loans} cards={money.cards} saved={setup?.commitments.filter((c) => c.kind === 'installment') ?? []} />
      <Facts facts={worthKnowing(loans)} />
    </>
  )

  const main = (
    <>
      {paying && (
        <PaidOff
          names={rows.filter((r) => paying.includes(r.id)).map((r) => r.name)}
          onCard={rows.some((r) => paying.includes(r.id) && r.card)}
          onSave={(done) => paidOff(paying, done)}
          onClose={() => setPaying(undefined)}
        />
      )}

      {loans && loans.count > 0 && (
        <div id="way-out" className="scroll-mt-24">
          <WayOut
            rows={wayOut(loans)}
            loans={loans}
            trial={early && early.plans.length ? { loans: early.trial.lenders.flatMap((g) => g.loans) } : undefined}
            action={!trying && <button type="button" className={`${link} text-xs`} onClick={() => setTrying(true)}>Try paying early</button>}
          >
            {trying && early && (
              <TryEarly groups={groups} picked={picked} onPick={setPicked} early={early} figure={figure} onFigure={setFigure} onRecord={() => setPaying(early.plans.map((p) => p.id))} onDrop={drop} />
            )}
          </WayOut>
        </div>
      )}

      <fieldset disabled={demo} className="min-w-0">
        <LoanRows
          groups={loans ? byPayee(loans, money.cards) : []}
          byId={byId}
          openKey={openKey}
          onOpen={(key) => { setOpenKey(key); setEditing(undefined) }}
          panel={panel}
          onAddTo={addTo}
          action={<button type="button" className={`${quiet} underline underline-offset-4`} onClick={() => add()}>+ Loan</button>}
        />

        {nothing && fresh.length === 0 && (
          <p className="text-sm text-zinc-400">No loans or instalments. Add one, such as a phone plan or a buy-now-pay-later purchase.</p>
        )}

        {fresh.length > 0 && (
          <section aria-label="New" className="mb-3">
            <Card className="divide-y divide-zinc-800/40 px-0 py-0">
              {fresh.map((row) => <div key={row.key}>{form(row, () => setAdded(added.filter((k) => k !== row.key)))}</div>)}
            </Card>
          </section>
        )}

        <FindMissing month={month} money={money} said={bank.said} onRows={(next) => change({ rows: next })} onOpen={(key) => { setOpenKey(key); setEditing(key) }} />

        <Cleared finished={loans?.finished ?? []} month={month} celebrate={celebrate} onUndo={undoPaidOff} />
      </fieldset>
    </>
  )

  return (
    <>
      <div ref={header}>
        <PageHeader>
          <p className="text-sm text-zinc-400">{head.small}</p>
          <section aria-label="What loans take">
            <h1 className={`${LARGE} mt-1 tabular-nums`}>{head.large}</h1>
          </section>
          {head.sentence && <p className="mt-2 max-w-3xl text-sm text-zinc-400">{head.sentence}</p>}
        </PageHeader>
      </div>
      <StayLine watch={header}>{[head.large, status].filter(Boolean).join(' · ')}</StayLine>

      {aside ? <WithAside flow slim aside={aside}>{main}</WithAside> : main}

      <div className="mt-4">
        <SaveLine status={status} />
        {status.startsWith('Not saved') && <button type="button" className={`${quiet} underline`} onClick={retry}>Try again</button>}
      </div>

      <PageFooter>
        <div>
          <LoansVerdict data={loansView} onRefreshed={() => void reloadLoansView()} />
          <p className="mt-4 text-right text-sm"><a href="#/credit" className={link}>Credit report →</a></p>
        </div>
      </PageFooter>
    </>
  )
}
