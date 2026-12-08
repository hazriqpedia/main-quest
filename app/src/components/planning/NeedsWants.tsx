/** The plan as needs, wants and savings beside the split set in Setup. Each line can be moved between needs and wants. */
import type { Share } from '../../../../domains/money/plan.ts'
import type { Plan } from '../../../shared.ts'
import { quiet } from '../../form.ts'
import { rm } from '../../format.ts'
import type { MoneyForm } from '../../useSetupForm.ts'
import { Fold } from '../Fold.tsx'
import { Card } from '../ui.tsx'

const NAME = { need: 'Needs', want: 'Wants', savings: 'Savings' } as const

export function NeedsWants({ money, change, plan, open, onToggle }: { money: MoneyForm; change: (next: Partial<MoneyForm>) => void; plan: Plan | null; open: boolean; onToggle: () => void }) {
  const split = plan?.split
  const target = `${money.budget.needs} / ${money.budget.wants} / ${money.budget.savings}`

  /** Says what a line is; the plan works out the rest. */
  const move = (key: string, share: Share) => {
    const [from, id] = key.split(':')
    if (from === 'payment') change({ rows: money.rows.map((r) => (r.id === id ? { ...r, share } : r)) })
    if (from === 'everyday') change({ everyday: money.everyday.map((e) => (e.id === id ? { ...e, share } : e)) })
  }

  return (
    <Fold
      id="split"
      title="Needs, wants and savings"
      icon="budget"
      open={open}
      onToggle={onToggle}
      summary={<span className="tabular-nums">{split ? `${split.parts.map((p) => p.pct).join(' / ')} · aim ${target}` : `aim ${target}`}</span>}
    >
      <p className="mb-3 text-xs text-zinc-500">
        Your plan beside the split you aim for, set in <a href="#/setup" className="text-zinc-300 underline">Setup</a>. Only the plan is split this way; real spending is not, because a card statement cannot be split.
      </p>
      {!split ? (
        <p className="text-sm text-zinc-400">Add your pay in Setup to see the split.</p>
      ) : (
        <div className="space-y-3">
          <Card className="space-y-3">
            {split.parts.map((part) => (
              <div key={part.share}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="text-zinc-300">{NAME[part.share]}</span>
                  <span className="tabular-nums text-zinc-400">
                    {rm(part.sen)} · <span className="text-zinc-100">{part.pct}%</span> <span className="text-xs text-zinc-500">of {part.target_pct}%</span>
                  </span>
                </div>
                <div role="img" aria-label={`${NAME[part.share]}: ${part.pct}% of take-home, aim ${part.target_pct}%`} className="relative mt-1 h-1.5 rounded-sm bg-zinc-800">
                  <span className="absolute inset-y-0 left-0 rounded-sm bg-zinc-400" style={{ width: `${Math.min(part.pct, 100)}%` }} />
                  <span aria-hidden className="absolute -inset-y-1 w-px bg-zinc-100" style={{ left: `${part.target_pct}%` }} />
                </div>
              </div>
            ))}
            <p className="border-t border-zinc-800/50 pt-2 text-xs text-zinc-500">
              {split.left_sen >= 0 ? `Not given a job yet: ${rm(split.left_sen)}.` : `The plan is over take-home by ${rm(-split.left_sen)}.`} The line marks your aim.
            </p>
          </Card>

          <div className="grid gap-3 sm:grid-cols-2">
            {(['need', 'want'] as const).map((share) => {
              const lines = split.lines.filter((l) => l.share === share)
              const other = share === 'need' ? 'want' : 'need'
              return (
                <Card key={share} className="py-3">
                  <section aria-label={NAME[share]}>
                    <h3 className="mb-1 text-sm font-medium text-zinc-100">{NAME[share]}</h3>
                    {lines.length === 0 && <p className="text-xs text-zinc-500">Nothing here.</p>}
                    <ul className="space-y-0.5">
                      {lines.map((line) => (
                        <li key={line.key} className="group flex items-center gap-2 text-sm">
                          <span className="min-w-0 flex-1 truncate text-zinc-300">{line.label}</span>
                          {line.key !== 'commute' && (
                            <button type="button" aria-label={`Move ${line.label} to ${NAME[other].toLowerCase()}`} className={`${quiet} opacity-0 group-hover:opacity-100 focus:opacity-100`} onClick={() => move(line.key, other)}>
                              → {NAME[other].toLowerCase()}
                            </button>
                          )}
                          <span className="tabular-nums text-zinc-400">{rm(line.sen)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </Card>
              )
            })}
          </div>
          <p className="text-xs text-zinc-500">Bills, loans, insurance, groceries, transport, health and family start as needs; the rest as wants. Hover a line to move it.</p>
        </div>
      )}
    </Fold>
  )
}
