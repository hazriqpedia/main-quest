/** What is under a plan's line: its facts, then what can be done with it. */
import type { Loan } from '../../../../domains/money/loans.ts'
import type { LoanCheck } from '../../../shared.ts'
import { quiet, showDue } from '../../form.ts'
import { monthLabel, rm } from '../../format.ts'
import type { MoneyForm, Row } from '../../useSetupForm.ts'

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="text-sm tabular-nums text-zinc-200">{value}</dd>
    </div>
  )
}

export function LoanOpened({ loan, check, row, money, onTry, onEdit, onPause, onPaidOff, onRemove }: {
  loan: Loan
  /** What the card statements say about it. */
  check: LoanCheck | undefined
  row: Row
  money: MoneyForm
  onTry: () => void
  onEdit: () => void
  onPause: () => void
  onPaidOff: () => void
  onRemove: () => void
}) {
  const card = money.cards.find((c) => c.key === row.card)?.name
  const cost = loan.once
    ? null
    : loan.extra
      ? loan.extra.sen > 0 ? `${rm(loan.extra.sen)} over its price` : 'Nothing over its price'
      : 'Add price and first payment'
  return (
    <div className="space-y-3 px-4 pb-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {loan.progress && <Fact label="Paid so far" value={`${loan.progress.paid} of ${loan.progress.of}`} />}
        {loan.left && <Fact label="Still to pay" value={rm(loan.left.sen)} />}
        {loan.ends && !loan.once && <Fact label="Last payment" value={monthLabel(loan.ends)} />}
        {row.dueDay && <Fact label="Due day" value={row.dueDay} />}
        <Fact label="Paid from" value={card ?? 'Bank'} />
        {cost && <Fact label="Cost of the plan" value={cost} />}
        {loan.starts && <Fact label="First payment" value={showDue(loan.starts, row.dueDay)} />}
        {loan.for_someone && <Fact label={`For ${loan.for_someone.who}`} value={loan.for_someone.back_sen ? `${rm(loan.for_someone.back_sen)} a month back` : 'Nothing back'} />}
      </dl>
      {check
        ? <p className={`text-xs ${check.verdict === 'differs' ? 'text-zinc-200' : 'text-zinc-500'}`}>{check.why}</p>
        : loan.progress && <p className="text-xs text-zinc-500">Paid so far is counted from the calendar, not from ticks.</p>}
      <div className="flex flex-wrap items-center gap-4">
        {loan.status !== 'paused' && !loan.once && <button type="button" className={quiet} onClick={onTry}>Try paying it off</button>}
        <button type="button" className={quiet} onClick={onEdit}>Edit</button>
        <button type="button" className={quiet} onClick={onPause}>{row.active ? 'Pause' : 'Paused · resume'}</button>
        {loan.status !== 'paused' && <button type="button" className={quiet} onClick={onPaidOff}>I have paid it off</button>}
        <button type="button" className={`${quiet} ml-auto`} onClick={onRemove}>Remove</button>
      </div>
    </div>
  )
}
