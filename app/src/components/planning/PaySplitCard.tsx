/**
 * A usual month on the side: a pie of take-home and the sum under it, which is also the pie's key.
 * Then needs, wants and savings beside the aim set in Setup.
 */
import type { Plan } from '../../../shared.ts'
import { rm } from '../../format.ts'
import { CardLabel } from '../CardLabel.tsx'
import { Card } from '../ui.tsx'
import { link } from './words.ts'

const NAME = { need: 'Needs', want: 'Wants', savings: 'Savings' } as const

/** The pie's parts. Only what is left has a colour. */
const PARTS = { commitments: 'text-zinc-600', everyday: 'text-zinc-400', savings: 'text-zinc-200', left: 'text-green-400' }
type Part = keyof typeof PARTS

const Dot = ({ part }: { part: Part }) => <i aria-hidden className={`inline-block size-2.5 rounded-sm bg-current ${PARTS[part]}`} />

function Pie({ sizes, pct }: { sizes: Record<Part, number>; pct: number | null }) {
  const whole = Object.values(sizes).reduce((total, sen) => total + sen, 0)
  const parts = (Object.keys(PARTS) as Part[]).filter((part) => sizes[part] > 0)
  let before = 0
  return (
    <div className="relative mx-auto my-3 size-40">
      {/* A circle of radius 15.9 is 100 round, so each part's length is its percentage. */}
      <svg role="img" aria-label="Where take-home goes" viewBox="0 0 42 42" className="size-full -rotate-90">
        {parts.map((part) => {
          const share = (sizes[part] / whole) * 100
          const at = before
          before += share
          return <circle key={part} cx="21" cy="21" r="15.915" fill="none" stroke="currentColor" strokeWidth="6" strokeDasharray={`${Math.max(share - 0.6, 0.4)} ${100 - Math.max(share - 0.6, 0.4)}`} strokeDashoffset={-at} className={`transition-all duration-300 motion-reduce:transition-none ${PARTS[part]}`} />
        })}
      </svg>
      {pct !== null && (
        <p className="absolute inset-0 flex flex-col items-center justify-center text-xs text-zinc-500">
          <span className="text-2xl font-semibold tabular-nums text-zinc-100">{pct}%</span>
          left
        </p>
      )}
    </div>
  )
}

function Row({ name, sen, part, strong, sign = '' }: { name: string; sen: number; part?: Part; strong?: boolean; sign?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? 'border-t border-zinc-800 pt-1.5 text-zinc-100' : 'text-zinc-400'}`}>
      <dt className="flex items-center gap-1.5">{part && <Dot part={part} />}{name}</dt>
      <dd className="tabular-nums">{sign}{rm(sen)}</dd>
    </div>
  )
}

export function PaySplitCard({ plan }: { plan: Plan | null }) {
  if (!plan || plan.totals.pay_sen === null || plan.totals.balance_sen === null) return null
  const { pay_sen, payments_sen, loans_sen, everyday_sen, savings_sen, balance_sen, back_sen } = plan.totals
  const commitments = payments_sen + loans_sen - back_sen
  const over = balance_sen < 0
  return (
    <>
      <Card>
        <section aria-label="Where your pay goes">
          <CardLabel icon="budget">Where your pay goes</CardLabel>
          <Pie sizes={{ commitments, everyday: everyday_sen, savings: savings_sen, left: Math.max(balance_sen, 0) }} pct={over ? null : Math.round((balance_sen * 100) / Math.max(pay_sen, 1))} />
          <dl className="space-y-1.5 text-sm">
            <Row name="Take-home" sen={pay_sen} />
            <Row name="Bills and subscriptions" sen={payments_sen} />
            <Row name="Loans" sen={loans_sen} />
            {back_sen > 0 && <Row name="Others give back" sen={back_sen} sign="+ " />}
            <Row name="All commitments" sen={commitments} part="commitments" strong />
            <Row name="Everyday" sen={everyday_sen} part="everyday" />
            <Row name="Savings" sen={savings_sen} part="savings" />
            <div className={`flex items-baseline justify-between gap-3 border-t border-zinc-800 pt-2 ${over ? 'text-red-400' : 'text-zinc-100'}`}>
              <dt className="flex items-center gap-1.5">{!over && <Dot part="left" />}{over ? 'Over by' : 'Left'}</dt>
              <dd className="text-xl font-semibold tabular-nums">{rm(Math.abs(balance_sen))}</dd>
            </div>
          </dl>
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
