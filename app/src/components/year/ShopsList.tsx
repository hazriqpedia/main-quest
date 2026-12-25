/** The shops of the year, all branches as one: where you go, and where the money goes. */
import type { MoneyYearData } from '../../../shared.ts'
import { rm } from '../../format.ts'
import { Card } from '../ui.tsx'

type Shops = MoneyYearData['spending']['shops']

function List({ title, shops, lead }: { title: string; shops: Shops['most_money']; lead: 'times' | 'money' }) {
  return (
    <Card className="p-5">
      <h3 className="mb-2 text-xs uppercase tracking-wider text-zinc-500">{title}</h3>
      <ol className="divide-y divide-zinc-800/40 text-sm tabular-nums">
        {shops.map((s) => {
          const times = `${s.times} ${s.times === 1 ? 'time' : 'times'}`
          return (
            <li key={s.name} className="flex items-baseline gap-3 py-2">
              <span className="min-w-0 flex-1 truncate text-zinc-200">{s.name}</span>
              <span className="text-xs text-zinc-500">{lead === 'times' ? rm(s.total_sen) : times}</span>
              <span className="w-24 text-right text-zinc-100">{lead === 'times' ? times : rm(s.total_sen)}</span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

export function ShopsList({ shops }: { shops: Shops }) {
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      {shops.most_visits.length > 0 && <List title="Most visits" shops={shops.most_visits} lead="times" />}
      {shops.most_money.length > 0 && <List title="Most money" shops={shops.most_money} lead="money" />}
    </div>
  )
}
