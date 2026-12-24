/** The side column of Loans: what is paid and owed, when you are free, and what each last payment frees. */
import type { Loans } from '../../../shared.ts'
import { monthLabel, rm } from '../../format.ts'
import { Card } from '../ui.tsx'

const heading = 'text-xs uppercase tracking-wider text-zinc-500'

function Line({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <div className="flex justify-between gap-3 text-sm">
        <dt className="text-zinc-400">{label}</dt>
        <dd className="tabular-nums text-zinc-100">{value}</dd>
      </div>
      {note && <p className="text-xs text-zinc-500">{note}</p>}
    </div>
  )
}

export function freeText(loans: Loans): string {
  if (loans.count === 0) return 'nothing owed'
  return loans.debt_free ? monthLabel(loans.debt_free) : 'not known yet'
}

export function LoansSummary({ loans }: { loans: Loans | null }) {
  if (!loans) return null
  return (
    <>
      <section aria-label="What you owe">
        <Card className="space-y-3 p-5">
          <div>
            <p className={heading}>Paid each month</p>
            <p className="text-3xl font-semibold tabular-nums">{rm(loans.monthly_sen)}</p>
            <p className="mt-1 text-xs text-zinc-500">
              {loans.share_pct === null ? 'Add your pay in Setup to see the share.' : `${loans.share_pct}% of your take-home pay.`}
            </p>
          </div>
          <dl className="space-y-2 border-t border-zinc-800/50 pt-3">
            <Line
              label="Still to pay"
              value={rm(loans.owed_sen)}
              note={loans.open_ended ? `More than this: ${loans.open_ended} ${loans.open_ended === 1 ? 'plan has' : 'plans have'} no last month.` : undefined}
            />
            <Line label="Free in" value={freeText(loans)} note={loans.debt_free ? 'The month after the last payment.' : undefined} />
            {loans.debt_score !== null && <Line label="Debt score" value={`${loans.debt_score} of 100`} note="From the share of pay. Under 10% is light; 35% or more is heavy." />}
          </dl>
        </Card>
      </section>

      {loans.schedule.length > 0 && (
        <section aria-label="When it ends">
          <Card className="space-y-3 p-5 text-sm">
            <h3 className={heading}>When it ends</h3>
            {loans.schedule.map((step, i) => (
              <div key={step.month} className="space-y-1">
                {step.ends.length > 0 && (
                  <div>
                    <p className="flex justify-between gap-3">
                      <span className="text-zinc-400">{monthLabel(step.month)}</span>
                      <span className="tabular-nums text-zinc-100">{rm(step.freed_sen)} a month back</span>
                    </p>
                    <p className="text-xs text-zinc-500">
                      {step.ends.join(', ')} · {step.monthly_after_sen === 0 && i === loans.schedule.length - 1 ? 'nothing left to pay' : `${rm(step.monthly_after_sen)} a month after`}
                    </p>
                  </div>
                )}
                {step.once && (
                  <div>
                    <p className="flex justify-between gap-3">
                      <span className="text-zinc-400">{step.ends.length ? '' : monthLabel(step.month)}</span>
                      <span className="tabular-nums text-zinc-100">{rm(step.once.sen)} once</span>
                    </p>
                    <p className="text-xs text-zinc-500">{step.once.names.join(', ')} · paid in one go</p>
                  </div>
                )}
              </div>
            ))}
            <p className="border-t border-zinc-800/50 pt-2 text-xs text-zinc-500">The month shown is the last payment. Money comes back the month after.</p>
          </Card>
        </section>
      )}
    </>
  )
}
