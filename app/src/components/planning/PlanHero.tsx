/** The top of Planning: take-home, what is planned to go out, what is kept, and what is left, on one line and one bar. */
import type { Plan } from '../../../shared.ts'
import { monthLabel, rm } from '../../format.ts'
import { Card } from '../ui.tsx'
import { leftText } from './PlanSummary.tsx'

const label = 'text-xs uppercase tracking-wider text-zinc-500'

function Figure({ name, value, note, large }: { name: string; value: string; note?: string; large?: boolean }) {
  return (
    <div>
      <dt className={label}>{name}</dt>
      <dd className={`${large ? 'text-2xl' : 'text-lg'} font-semibold tabular-nums`}>{value}</dd>
      {note && <p className="text-xs text-zinc-500">{note}</p>}
    </div>
  )
}

/** Paler to darker would mean more; these only tell the parts apart, and the legend names each. */
const SHADES = ['bg-zinc-600', 'bg-zinc-500', 'bg-zinc-400', 'bg-zinc-300', 'bg-zinc-100']

export function PlanHero({ plan }: { plan: Plan | null }) {
  if (!plan || plan.totals.pay_sen === null) return null
  const { pay_sen, payments_sen, loans_sen, everyday_sen, savings_sen, spending_sen, balance_sen, back_sen } = plan.totals
  const { savings_target: target, over, forecast } = plan
  // The first month ahead is this one; the next is the one after.
  const next = forecast[1]
  const current = plan.pay.find((p) => p.status === 'current')
  const parts = [
    { name: 'Payments', sen: payments_sen },
    { name: 'Loans', sen: loans_sen },
    { name: 'Everyday', sen: everyday_sen },
    { name: 'Savings', sen: savings_sen },
    { name: 'Left', sen: Math.max(balance_sen ?? 0, 0) },
  ].filter((part) => part.sen > 0)
  // Over take-home, the bar is the whole plan, so nothing runs off the end.
  const whole = Math.max(pay_sen!, payments_sen + loans_sen + everyday_sen + savings_sen)

  return (
    <section aria-label="Your month" className="mb-6">
      <Card className="space-y-4 p-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          <Figure
            name="Take-home"
            value={rm(pay_sen)}
            note={current ? `since ${monthLabel(current.from)}${current.change_pct ? `, ${current.change_pct > 0 ? '+' : ''}${current.change_pct}%` : ''}` : undefined}
          />
          <Figure name="Planned spending" value={rm(spending_sen)} note={back_sen > 0 ? `payments, loans, everyday; ${rm(back_sen)} comes back from others` : 'payments, loans, everyday'} />
          <Figure
            name="Saved"
            value={rm(savings_sen)}
            note={target && target.target_sen > 0 ? (target.short_sen > 0 ? `${rm(target.short_sen)} short of your ${rm(target.target_sen)} target` : `meets your ${rm(target.target_sen)} target`) : 'each month'}
          />
          <Figure
            name={over ? 'Over' : 'Left'}
            value={leftText(balance_sen).replace('over by ', '')}
            note={next && next.left_sen !== null ? `${monthLabel(next.month)}: ${leftText(next.left_sen)}${next.due.length ? `, with ${next.due.join(', ')} due` : ''}` : undefined}
            large
          />
        </dl>
        {over && (
          <p className="border-t border-zinc-800/50 pt-3 text-sm text-zinc-300">
            {over.cut_pct === null
              ? 'Everyday spending alone could not cover it: something fixed or saved has to change too.'
              : `Taking ${over.cut_pct}% off everyday spending would clear it.`}
          </p>
        )}
        <div>
          <div aria-label="Where take-home goes" role="img" className="flex h-2.5 gap-px overflow-hidden rounded-sm bg-zinc-800">
            {parts.map((part, i) => (
              <span key={part.name} className={SHADES[SHADES.length - parts.length + i] ?? SHADES[0]} style={{ width: `${(part.sen / whole) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
            {parts.map((part, i) => (
              <li key={part.name} className="flex items-center gap-1.5">
                <i aria-hidden className={`size-2 ${SHADES[SHADES.length - parts.length + i] ?? SHADES[0]}`} />
                {part.name} <span className="tabular-nums text-zinc-400">{rm(part.sen)}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-zinc-500">
          A usual month: yearly bills spread over twelve. Change your pay in <a href="#/setup" className="text-zinc-300 underline">Setup</a>; what really happened is on Review.
        </p>
      </Card>
    </section>
  )
}
