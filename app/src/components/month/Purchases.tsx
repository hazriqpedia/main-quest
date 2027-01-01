/** What was bought, from Belanja: how the last pull went, and what is on record this month. */
import { useState } from 'react'
import type { CameIn, Summary } from '../../../shared.ts'
import { toggleOff } from '../../form.ts'
import { dayLabel, rm, shortDate } from '../../format.ts'
import { Fold } from '../Fold.tsx'

const WHAT = ['Trip', 'Gift', 'Repair', 'Treat']
const shopName = (shop: string) => shop.replace(/^apple pay\s*-\s*/i, '')

/** What the pull brought that was not here, and one question about the biggest of it. */
export function WhatCameIn({ came, locked, onSay }: { came: CameIn; locked: boolean; onSay: (line: string) => void }) {
  const [answered, setAnswered] = useState(false)
  if (came.count === 0) return null
  const big = came.biggest
  return (
    <div className="space-y-2 text-xs text-zinc-400">
      <p className="text-zinc-300">
        {came.count} new here, {rm(came.total_sen)}: {came.kinds.slice(0, 4).map(([kind, n]) => `${kind} ${n}`).join(', ')}.
      </p>
      {big && !answered && !locked && (
        <div>
          <p>
            Biggest: {rm(big.amount_sen)} at {shopName(big.shop)}, {dayLabel(big.date)}. What was it?
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {WHAT.map((what) => (
              <button key={what} type="button" className={toggleOff} onClick={() => { onSay(`${what}: ${rm(big.amount_sen)} on ${dayLabel(big.date)} (${shopName(big.shop)}).`); setAnswered(true) }}>{what}</button>
            ))}
            <button type="button" className={toggleOff} onClick={() => setAnswered(true)}>Skip</button>
          </div>
        </div>
      )}
    </div>
  )
}

export function BoughtSoFar({ bought, rows, addedOn }: {
  bought: Summary['bought']
  /** Purchases added for the month, and when. */
  rows: number | null
  addedOn: string | null
}) {
  const [open, setOpen] = useState(false)
  if (rows === null && !bought) return null
  const max = bought?.by_kind[0]?.[1] ?? 0
  return (
    <Fold
      id="bought"
      title="Bought so far"
      icon="cart"
      open={open}
      onToggle={() => setOpen(!open)}
      figure={bought ? { value: rm(bought.spent_sen), words: bought.through ? `counted to ${dayLabel(bought.through)}` : undefined } : undefined}
    >
      {bought && (
        <ul className="space-y-2.5">
          {bought.by_kind.map(([kind, sen]) => (
            <li key={kind} className="grid grid-cols-[5.5rem_1fr_7rem] items-center gap-3 text-sm">
              <span className="capitalize text-zinc-300">{kind}</span>
              <span className="h-1.5" aria-hidden><span className="block h-full rounded-r bg-zinc-400" style={{ width: `${(sen / max) * 100}%` }} /></span>
              <span className="text-right tabular-nums text-zinc-100">{rm(sen)}</span>
            </li>
          ))}
        </ul>
      )}
      {rows !== null && <p className="mt-3 text-xs text-zinc-500">Belanja: {rows} purchases added{addedOn ? ` ${shortDate(addedOn)}` : ''}.</p>}
    </Fold>
  )
}
