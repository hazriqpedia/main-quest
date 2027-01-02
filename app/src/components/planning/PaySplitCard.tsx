/**
 * A usual month on the side: a pie of take-home and the sum under it, which is also the pie's key.
 * Then needs, wants and savings beside the aim set in Setup.
 */
import { useState } from 'react'
import { payParts } from '../../../../domains/money/plan.ts'
import type { Plan } from '../../../shared.ts'
import { rm } from '../../format.ts'
import { CardLabel } from '../CardLabel.tsx'
import { KeyRow, Pie, SLICES, type Part } from '../Pie.tsx'
import { Card } from '../ui.tsx'
import { link } from './words.ts'

const NAME = { need: 'Needs', want: 'Wants', savings: 'Savings' } as const

/** The pie's parts. What is left is green, as it is everywhere on Planning. */
const PARTS = [
  ['commitments', 'All commitments', SLICES[0]!],
  ['everyday', 'Everyday', SLICES[1]!],
  ['savings', 'Savings', SLICES[2]!],
  ['left', 'Left', 'text-green-400'],
] as const

export function PaySplitCard({ plan }: { plan: Plan | null }) {
  const [at, setAt] = useState<string>()
  const split = plan && payParts(plan)
  if (!plan || !split) return null
  const { payments_sen, loans_sen, loans_once_sen, balance_sen, back_sen, pay_sen } = plan.totals
  const over = balance_sen! < 0
  const parts: Part[] = PARTS.map(([key, name, colour]) => ({ key, name, colour, size: split[key].sen, pct: split[key].pct }))
  const row = (key: (typeof PARTS)[number][0], className = '') => {
    const part = parts.find((p) => p.key === key)!
    return <KeyRow name={part.name} value={rm(part.size)} part={part} at={at} onAt={setAt} className={className} />
  }
  const plain = (name: string, value: string) => <KeyRow name={name} value={value} onAt={setAt} />
  return (
    <>
      <Card>
        <section aria-label="Where your pay goes">
          <CardLabel icon="budget">Where your pay goes</CardLabel>
          <Pie label="Where take-home goes" parts={parts} at={at} onAt={setAt}>
            {!over && (
              <p className="flex flex-col items-center">
                <span className="text-2xl font-semibold tabular-nums text-zinc-100">{split.left.pct}%</span>
                left
              </p>
            )}
          </Pie>
          <dl className="text-sm text-zinc-400" onPointerLeave={() => setAt(undefined)}>
            {plain('Take-home', rm(pay_sen!))}
            {plain('Bills and subscriptions', rm(payments_sen))}
            {plain('Loans', rm(loans_sen))}
            {loans_once_sen > 0 && plain('Loans, this month only', rm(loans_once_sen))}
            {back_sen > 0 && plain('Others give back', `+ ${rm(back_sen)}`)}
            <div className="mt-1 border-t border-zinc-800 pt-1">{row('commitments', 'text-zinc-100')}</div>
            {row('everyday')}
            {row('savings')}
            <div className={`mt-1 border-t border-zinc-800 pt-1.5 ${over ? 'text-red-400' : 'text-zinc-100'}`}>
              <KeyRow name={over ? 'Over by' : 'Left'} value={rm(Math.abs(balance_sen!))} part={over ? undefined : parts[3]} at={at} onAt={setAt} className="[&>dd]:text-xl [&>dd]:font-semibold" />
            </div>
          </dl>
          {plan.differs.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs text-zinc-500">
              {plan.differs.map((d) => <li key={d.id}>{d.name}: {rm(d.sen)} this month, usually {rm(d.usual_sen)}.</li>)}
            </ul>
          )}
        </section>
      </Card>
      {plan.split && (
        <Card>
          <section aria-label="Against your aim">
            <CardLabel icon="goals">Against your aim</CardLabel>
            <div className="space-y-2">
              {plan.split.parts.map((part) => (
                <div key={part.share}>
                  <p className="flex justify-between gap-3 text-xs">
                    <span className="text-zinc-400">{NAME[part.share]}</span>
                    <span className="tabular-nums text-zinc-500"><span className="text-zinc-200">{part.pct}%</span> of {part.target_pct}%</span>
                  </p>
                  <div role="img" aria-label={`${NAME[part.share]}: ${part.pct}% of take-home, aim ${part.target_pct}%`} className="relative mt-1 h-1.5 rounded-sm bg-zinc-800">
                    <span className="absolute inset-y-0 left-0 rounded-sm bg-zinc-400" style={{ width: `${Math.min(part.pct, 100)}%` }} />
                    <span aria-hidden className="absolute -inset-y-1 w-px bg-zinc-100" style={{ left: `${part.target_pct}%` }} />
                  </div>
                </div>
              ))}
              <p className="text-xs text-zinc-500">The line is your aim, set in <a href="#/setup" className={link}>Setup</a>.</p>
            </div>
          </section>
        </Card>
      )}
    </>
  )
}
