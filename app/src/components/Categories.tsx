import { isComplete } from '../../../domains/money/complete.ts'
import { USUAL } from '../../../domains/money/usual.ts'
import { addMonths } from '../../../core/month.ts'
import type { MonthView } from '../../shared.ts'
import { monthLabel, rm, wholeRm } from '../format.ts'
import { Card } from './ui.tsx'

/** A smaller difference than this is not worth an arrow. */
const WORTH_SAYING_SEN = 5000

/** What the shops got, by kind, biggest first, and how each differs from usual. */
export function SpentOn({ month, before }: { month: MonthView; before?: MonthView | undefined }) {
  const now = month.variable_by_category_sen
  const known = month.category_usual ?? { months: [], categories: {} }
  const names = Object.keys(now).filter((n) => now[n]! > 0).sort((a, b) => now[b]! - now[a]!)
  if (names.length === 0) return null
  const max = now[names[0]!]!
  const complete = isComplete(month)
  const compared = known.months.length >= USUAL.from
  // Until there is a usual, the month before stands beside it, when its records are whole: a fact, not a verdict.
  const last = !compared && before && before.month === addMonths(month.month, -1) && before.totals.transaction_count > 0 && isComplete(before) ? before : undefined
  const against = (name: string) => (compared ? (known.categories[name]?.usual_sen ?? 0) : last!.variable_by_category_sen[name] ?? 0)
  // While purchases are still coming in, only "more" can be said.
  const change = (name: string) => {
    const by = compared || last ? now[name]! - against(name) : 0
    return complete ? by : Math.max(by, 0)
  }
  return (
    <section aria-label="What you spent on">
      <Card className="p-5">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-xs uppercase tracking-wider text-zinc-500">What you spent on</h2>
          <span className="text-xs text-zinc-500">{compared ? 'against usual' : `${last ? `against ${monthLabel(last.month).split(' ')[0]} · ` : ''}no usual yet: ${known.months.length} of ${USUAL.from} full months`}</span>
        </div>
        <ul className="space-y-2.5">
          {names.map((name) => {
            const more = change(name)
            return (
              <li key={name} className="grid grid-cols-[5.5rem_1fr_6rem_4rem] items-center gap-3 text-sm">
                <span className="capitalize text-zinc-300">{name}</span>
                <span className="h-1.5" aria-hidden>
                  <span className="block h-full rounded-r bg-zinc-400" style={{ width: `${(now[name]! / max) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums text-zinc-100">{rm(now[name]!)}</span>
                <span className="text-right text-xs tabular-nums text-zinc-500">
                  {Math.abs(more) >= WORTH_SAYING_SEN && <><span className="sr-only">{more > 0 ? 'more by' : 'less by'} </span><span aria-hidden>{more > 0 ? '▲' : '▼'} </span>{wholeRm(Math.abs(more))}</>}
                </span>
              </li>
            )
          })}
        </ul>
      </Card>
    </section>
  )
}

export function CategoryTable({ months }: { months: MonthView[] }) {
  const names = [...new Set(months.flatMap((m) => Object.keys(m.variable_by_category_sen)))].sort()

  return (
    <Card className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead className="text-xs text-zinc-500">
          <tr>
            <th className="pb-2 text-left font-normal">Category</th>
            {months.map((m) => (
              <th key={m.month} className="pb-2 pl-4 text-right font-normal">{monthLabel(m.month, 'short')}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {names.map((name) => (
            <tr key={name} className="border-t border-zinc-800/50">
              <td className="py-1.5 capitalize text-zinc-300">{name}</td>
              {months.map((m) => (
                <td key={m.month} className="py-1.5 pl-4 text-right whitespace-nowrap text-zinc-400">
                  {rm(m.variable_by_category_sen[name] ?? 0)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          {(
            [
              ['From bank', 'bank_sen'],
              ['Cards', 'card_sen'],
              ['Money out', 'spend_sen'],
              ['Income', 'income_sen'],
            ] as const
          ).map(([label, key]) => (
            <tr key={key} className="border-t border-zinc-800">
              <th scope="row" className="py-1.5 text-left font-medium text-zinc-200">{label}</th>
              {months.map((m) => (
                <td key={m.month} className="py-1.5 pl-4 text-right whitespace-nowrap text-zinc-200">
                  {rm(m.totals[key])}
                </td>
              ))}
            </tr>
          ))}
        </tfoot>
      </table>
    </Card>
  )
}
