/** Card charges that Belanja does not have, largest first. They are shown and never added by themselves. */
import { useState } from 'react'
import type { MoneyYearData } from '../../../shared.ts'
import { quiet } from '../../form.ts'
import { dayLabel, monthLabel, rm } from '../../format.ts'
import { Card } from '../ui.tsx'

const FIRST = 8

export function Missing({ missing }: { missing: NonNullable<MoneyYearData['spending']['missing']> }) {
  const [all, setAll] = useState(false)
  const list = [...missing.list].sort((a, b) => b.amount_sen - a.amount_sen)
  return (
    <Card className="mt-4 p-5 text-sm">
      <p className="text-zinc-300">
        These are on a card statement, but no purchase in Belanja is like them. Planned bills, instalments and what looks like your part of a shared bill are left out.
        They are not in “What you bought”, so that figure is too low by about this much.
      </p>
      <p className="mt-2 text-xs text-zinc-500">By month: {missing.months.map((m) => `${monthLabel(m.month).slice(0, 3)} ${rm(m.sen)}`).join(' · ')}</p>
      <ul className="mt-3 divide-y divide-zinc-800/40">
        {(all ? list : list.slice(0, FIRST)).map((l, i) => (
          <li key={`${l.date}${l.description}${i}`} className="flex items-baseline gap-3 py-1.5">
            <span className="w-14 shrink-0 text-xs text-zinc-500">{dayLabel(l.date)}</span>
            <span className="min-w-0 flex-1 truncate text-zinc-300">{l.description}</span>
            <span className="text-xs text-zinc-500">{l.card}</span>
            <span className="w-24 text-right tabular-nums text-zinc-100">{rm(l.amount_sen)}</span>
          </li>
        ))}
      </ul>
      {list.length > FIRST && <button type="button" className={`${quiet} mt-2`} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button>}
    </Card>
  )
}
