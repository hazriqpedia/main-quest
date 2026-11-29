/** The side column of Planning: what is left, the cards, where it goes and what is coming. */
import type { Plan } from '../../../shared.ts'
import { monthLabel, rm } from '../../format.ts'
import { Figure } from '../Layout.tsx'
import { Card } from '../ui.tsx'

const heading = 'text-xs uppercase tracking-wider text-zinc-500'

/** Below nothing is said in words, not with a minus sign. */
export const leftText = (sen: number | null) => (sen !== null && sen < 0 ? `over by ${rm(-sen)}` : rm(sen))

export function PlanSummary({ plan, cards }: { plan: Plan | null; cards: { id: string; name: string }[] }) {
  const t = plan?.totals
  return (
    <>
      <section aria-label="Left in this plan">
        <Card className="space-y-3 p-5">
          <Figure label="Left in this plan" value={leftText(t?.balance_sen ?? null)} large />
          <dl className="space-y-1 border-t border-zinc-800/50 pt-3 text-sm">
            {(
              [
                ['Take-home', t?.pay_sen],
                ['Payments', t?.commitments_sen],
                ['Savings', t?.savings_sen],
                ['Everyday', t?.everyday_sen],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-zinc-400">{label}</dt>
                <dd className="tabular-nums text-zinc-100">{rm(value ?? null)}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-zinc-500">Usual amounts, yearly payments spread. What really happened is on Review.</p>
        </Card>
      </section>

      {plan && cards.length > 0 && (
        <section aria-label="Card estimates">
          <Card className="space-y-1 p-5 text-sm">
            <h3 className={`${heading} mb-2`}>A usual card bill</h3>
            {cards.map((card) => (
              <p key={card.id} className="flex justify-between gap-3">
                <span className="text-zinc-400">{card.name}</span>
                <span className="tabular-nums text-zinc-100">{rm(plan.cards[card.id]?.estimate_sen ?? null)}</span>
              </p>
            ))}
          </Card>
        </section>
      )}

      {plan && plan.spread.length > 0 && (
        <section aria-label="Where it goes">
          <Card className="space-y-2 p-5">
            <h3 className={heading}>Where it goes</h3>
            {plan.spread.map((part) => (
              <div key={part.key}>
                <p className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-zinc-400">{part.label}</span>
                  <span className="tabular-nums text-zinc-100">
                    {rm(part.sen)}
                    {part.pct !== null && <span className="ml-2 inline-block w-9 text-right text-xs text-zinc-500">{part.pct}%</span>}
                  </span>
                </p>
                {part.pct !== null && (
                  <div aria-hidden className="mt-0.5 h-1 rounded bg-zinc-800">
                    <div className={`h-1 rounded ${part.key === 'left' ? 'bg-zinc-100' : 'bg-zinc-500'}`} style={{ width: `${Math.min(part.pct, 100)}%` }} />
                  </div>
                )}
              </div>
            ))}
          </Card>
        </section>
      )}

      {plan && plan.ahead.length > 0 && (
        <section aria-label="Ahead">
          <Card className="space-y-2 p-5 text-sm">
            <h3 className={heading}>Ahead</h3>
            {plan.ahead.map((m) => (
              <div key={m.month}>
                <p className="text-zinc-300">{monthLabel(m.month)}</p>
                {m.yearly && <p className="text-xs text-zinc-500">Also due: {m.yearly.names.join(', ')} · {rm(m.yearly.sen)}</p>}
                {m.ends && <p className="text-xs text-zinc-500">Last payment: {m.ends.names.join(', ')} · frees {rm(m.ends.sen)} a month</p>}
              </div>
            ))}
          </Card>
        </section>
      )}
    </>
  )
}
