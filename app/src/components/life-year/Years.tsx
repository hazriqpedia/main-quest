/** The years side by side. Each row is shaded against its own lowest and highest, so the table is its own graph. */
import type { YearData } from '../../../shared.ts'
import { wholeRm } from '../../format.ts'
import { Card } from '../ui.tsx'
import { SHADE } from '../year/KindsTable.tsx'
import { hours } from './words.ts'

type Table = NonNullable<YearData['table']>
type Id = Table['rows'][number]['id']

const ROWS: Record<Id, { name: string; unit: string; show: (value: number) => string }> = {
  pay: { name: 'Take-home pay', unit: 'RM a month', show: wholeRm },
  put_by: { name: 'Put by', unit: 'RM at year end', show: wholeRm },
  sleep: { name: 'Sleep', unit: 'a night', show: hours },
  walking: { name: 'Walks', unit: 'min a month', show: (v) => v.toLocaleString('en-MY') },
  weight: { name: 'Weight', unit: 'kg, last weigh-in', show: String },
}
const cell = 'px-2 py-1.5 text-right whitespace-nowrap'

export function Years({ table, year, now }: { table: Table; year: number; now: number }) {
  const marks = table.rows.flatMap((r) => r.cells.map((c) => c.mark))
  const here = (y: number) => (y === year ? 'text-zinc-100' : 'text-zinc-500')
  return (
    <Card className="overflow-x-auto p-5">
      <table className="w-full border-separate border-spacing-0.5 text-sm tabular-nums">
        <thead className="text-xs">
          <tr>
            <td />
            {table.years.map((y) => (
              <th key={y} scope="col" className={`px-2 pb-1 text-right font-normal ${here(y)}`}>
                <a href={`#/life/${y}`} aria-current={y === year ? 'page' : undefined} className="hover:text-zinc-100">{y}</a>
                {y === now && <span className="block text-[10px] text-zinc-600">so far</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => {
            const { name, unit, show } = ROWS[row.id]
            return (
              <tr key={row.id}>
                <th scope="row" className="pr-3 text-left font-normal text-zinc-300">{name} <span className="text-xs text-zinc-600">{unit}</span></th>
                {row.cells.map((c, i) => (
                  <td key={table.years[i]} className={`${cell} rounded ${SHADE[c.shade] ?? ''} ${c.value === null ? 'text-zinc-700' : c.mark ? 'text-zinc-500' : c.shade === 4 ? 'text-white' : 'text-zinc-300'}`}>
                    {c.value === null ? <><span aria-hidden>–</span><span className="sr-only">not recorded</span></> : <>{show(c.value)}{c.mark && <><span aria-hidden>{c.mark === 'stale' ? '†' : '*'}</span><span className="sr-only">{c.mark === 'stale' ? ', mostly an older figure' : ', few months recorded'}</span></>}</>}
                  </td>
                ))}
              </tr>
            )
          })}
          {table.goals.some((g) => g.total > 0) && (
            <tr>
              <th scope="row" className="pr-3 text-left font-normal text-zinc-300">Goals done</th>
              {table.goals.map((g, i) => <td key={table.years[i]} className={`${cell} ${g.total ? 'text-zinc-300' : 'text-zinc-700'}`}>{g.total ? `${g.done} of ${g.total}` : '–'}</td>)}
            </tr>
          )}
          {table.jobs.some(Boolean) && (
            <tr>
              <th scope="row" className="py-1.5 pr-3 text-left align-top font-normal text-zinc-300">Working at</th>
              {table.jobs.map((job, i) => <td key={table.years[i]} className="px-2 py-1.5 text-right align-top text-xs leading-snug text-zinc-500">{job && job !== table.jobs[i - 1] ? job : job ? <span aria-label={job}>″</span> : '–'}</td>)}
            </tr>
          )}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-zinc-500">
        The brighter a year, the closer it is to the highest of its row. Higher is not always better.
        {marks.includes('thin') && ' * Fewer than six months recorded well enough, so not compared.'}
        {marks.includes('stale') && ' † Most of the money was not checked that year, so the figure is partly from before.'}
      </p>
    </Card>
  )
}
