import type { MonthView } from '../../shared.ts'
import { monthLabel, rm } from '../format.ts'
import { Card } from './ui.tsx'

/** This month's variable spend per category, with a tick at the trailing average. */
export function CategoryBars({ month }: { month: MonthView }) {
  const now = month.variable_by_category_sen
  const usual = month.trend.average_by_category_sen
  const names = [...new Set([...Object.keys(now), ...Object.keys(usual)])].sort(
    (a, b) => (now[b] ?? 0) - (now[a] ?? 0),
  )
  const max = Math.max(...names.map((n) => Math.max(now[n] ?? 0, usual[n] ?? 0)), 1)
  const width = (sen: number) => `${(Math.max(sen, 0) / max) * 100}%`

  return (
    <Card className="space-y-3">
      {names.map((name) => (
        <div
          key={name}
          className="grid grid-cols-[6.5rem_1fr_7rem] items-center gap-3 text-sm"
          title={`${name}: ${rm(now[name] ?? 0)}${usual[name] === undefined ? '' : `, average ${rm(usual[name])}`}`}
        >
          <span className="capitalize text-zinc-300">{name}</span>
          <span className="relative h-3">
            <span className="absolute inset-y-0 left-0 rounded-r bg-zinc-400" style={{ width: width(now[name] ?? 0) }} />
            {usual[name] !== undefined && (
              <span
                className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-zinc-100 ring-2 ring-zinc-950"
                style={{ left: width(usual[name]) }}
              />
            )}
          </span>
          <span className="text-right tabular-nums text-zinc-300">{rm(now[name] ?? 0)}</span>
        </div>
      ))}
      {names.length === 0 && <p className="text-sm text-zinc-500">No categories. Add a Belanja export to see them.</p>}
    </Card>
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
