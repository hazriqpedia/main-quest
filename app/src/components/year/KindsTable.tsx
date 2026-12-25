/** Where it went: each kind by month. The shading makes the table its own graph; the figures stay in it. */
import type { MoneyYearData } from '../../../shared.ts'
import { monthLabel, rm, wholeRm } from '../../format.ts'
import { Card } from '../ui.tsx'

export const SHADE = ['', '', 'bg-zinc-800/50', 'bg-zinc-700/80', 'bg-zinc-600']
const cell = 'px-2.5 py-1.5 text-right whitespace-nowrap'

export function KindsTable({ spending }: { spending: MoneyYearData['spending'] }) {
  const { months, categories, last_year } = spending
  const shown = months.flatMap((m, i) => (m.cover === 'none' ? [] : [{ ...m, i }]))
  if (categories.length === 0) return null
  const notWhole = shown.some((m) => m.cover !== 'full')
  return (
    <Card className="overflow-x-auto p-5">
      <table className="w-full border-separate border-spacing-x-0.5 border-spacing-y-0.5 text-sm tabular-nums">
        <thead className="text-xs text-zinc-500">
          <tr>
            <th scope="col" className="pb-1 text-left font-normal">In RM</th>
            {shown.map((m) => (
              <th key={m.month} scope="col" className="px-2.5 pb-1 text-right font-normal">
                {monthLabel(m.month).slice(0, 3)}
                {m.cover !== 'full' && <><span aria-hidden>*</span><span className="sr-only">, not a whole month</span></>}
              </th>
            ))}
            <th scope="col" className="px-2.5 pb-1 text-right font-normal text-zinc-300">Year</th>
            <th scope="col" className="px-2.5 pb-1 text-right font-normal">Share</th>
            {last_year && <th scope="col" className="px-2.5 pb-1 text-right font-normal">Last year</th>}
          </tr>
        </thead>
        <tbody>
          {categories.map((c) => (
            <tr key={c.category}>
              <th scope="row" className="pr-3 text-left font-normal capitalize text-zinc-300">{c.category}</th>
              {shown.map((m) => {
                const sen = c.months[m.i] ?? 0
                return (
                  <td key={m.month} title={rm(sen)} className={`${cell} rounded ${SHADE[c.shades[m.i] ?? 0]} ${sen === 0 ? 'text-zinc-600' : c.shades[m.i] === 4 ? 'text-white' : 'text-zinc-300'}`}>
                    {sen === 0 ? '–' : wholeRm(sen)}
                  </td>
                )
              })}
              <td className={`${cell} text-zinc-100`}>{rm(c.total_sen)}</td>
              <td className={`${cell} text-zinc-500`}>{c.share_pct}%</td>
              {c.last_year && (
                <td className={`${cell} text-xs text-zinc-400`}>
                  {c.last_year.change_pct === null ? '–' : `${c.last_year.change_pct >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(c.last_year.change_pct))}%`}
                </td>
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="pt-2 pb-1.5 text-left font-medium text-zinc-200">Bought</th>
            {shown.map((m) => <td key={m.month} className={`${cell} pt-2 text-zinc-200`}>{wholeRm(m.bought_sen!)}</td>)}
            <td className={`${cell} pt-2 font-medium text-zinc-100`}>{rm(spending.bought_sen)}</td>
            <td colSpan={last_year ? 2 : 1} />
          </tr>
          {spending.bills && (
            <tr className="text-zinc-500">
              <th scope="row" className="text-left font-normal">Bills and loans</th>
              {shown.map((m) => <td key={m.month} className={cell}>{m.bills_sen === null ? '' : wholeRm(m.bills_sen)}</td>)}
              <td className={cell}>{rm(spending.bills.total_sen)}</td>
              <td colSpan={last_year ? 2 : 1} />
            </tr>
          )}
        </tfoot>
      </table>
      <p className="mt-3 text-xs text-zinc-500">
        The brighter a month, the more it was above an ordinary month for that kind.
        {notWhole && ' * Not a whole month.'}
        {last_year && ` Last year compares only the ${last_year.months.length} ${last_year.months.length === 1 ? 'month' : 'months'} recorded in full in both years.`}
      </p>
    </Card>
  )
}
