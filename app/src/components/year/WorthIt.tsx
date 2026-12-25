/** The biggest buys of the year, each with one tap: was it worth it? Claude leans on the answers. */
import type { MoneyYearData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { toggleOff, toggleOn } from '../../form.ts'
import { dayLabel, rm } from '../../format.ts'
import { Card } from '../ui.tsx'

export function WorthIt({ buys, answers, onAnswer }: {
  buys: MoneyYearData['spending']['biggest']
  answers: Record<string, boolean>
  /** Null takes the answer back. */
  onAnswer: (key: string, worth: boolean | null) => void
}) {
  return (
    <Card className="px-5 py-2">
      <ul className="divide-y divide-zinc-800/40">
        {buys.map((b) => (
          <li key={b.key} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-zinc-200">{b.merchant}</span>
              <span className="block text-xs text-zinc-500">{dayLabel(b.date)} · <span className="capitalize">{b.category}</span>{b.instalments && ` · paid in ${b.instalments} instalments`}</span>
            </span>
            <span className="tabular-nums text-zinc-100">{rm(b.amount_sen)}</span>
            <span role="group" aria-label={`Was ${b.merchant} worth it?`} className="flex gap-1.5">
              {([[true, 'Worth it'], [false, 'Not really']] as const).map(([value, label]) => {
                const on = answers[b.key] === value
                return (
                  <button key={label} type="button" disabled={demo} aria-pressed={on} className={on ? toggleOn : toggleOff} onClick={() => onAnswer(b.key, on ? null : value)}>
                    {label}
                  </button>
                )
              })}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}
