/** The split aimed for, as one bar; tap to change the three shares. */
import { useState } from 'react'
import type { Plan } from '../../../shared.ts'
import { field, quiet } from '../../form.ts'
import { rm } from '../../format.ts'
import type { MoneyForm } from '../../useSetupForm.ts'
import { Card } from '../ui.tsx'

const BUCKETS = [
  ['needs', 'Needs', 'bg-zinc-100'],
  ['wants', 'Wants', 'bg-zinc-400'],
  ['savings', 'Savings', 'bg-zinc-600'],
] as const

export function PaySplit({ money, change, plan }: { money: MoneyForm; change: (next: Partial<MoneyForm>) => void; plan: Plan | null }) {
  const [open, setOpen] = useState(false)
  const share = (bucket: keyof MoneyForm['budget']) => Math.min(Math.max(Number(money.budget[bucket]) || 0, 0), 100)
  const planned = plan?.split?.parts.reduce((sum, part) => sum + part.pct, 0)

  return (
    <Card className="space-y-3">
      <div aria-hidden className="flex h-2.5 gap-0.5">
        {BUCKETS.map(([id, , shade]) => <i key={id} className={shade} style={{ width: `${share(id)}%` }} />)}
      </div>
      <ul className="grid grid-cols-3 gap-3">
        {BUCKETS.map(([id, label, shade]) => (
          <li key={id} className="text-xs text-zinc-500">
            <span className="flex items-center gap-1.5"><i aria-hidden className={`size-2 ${shade}`} />{label}</span>
            <span className="mt-1 block text-lg font-semibold tabular-nums text-zinc-100">{money.budget[id] || 0}%</span>
            {plan?.budget && <span className="block tabular-nums">{rm(plan.budget[`${id}_sen`])}</span>}
          </li>
        ))}
      </ul>
      {open && (
        <div className="grid grid-cols-3 gap-3">
          {BUCKETS.map(([id, label]) => (
            <label key={id} className="block text-xs text-zinc-500">
              {label} (%)
              <input inputMode="numeric" aria-label={`${id} percent`} className={`${field} mt-1 w-full`} value={money.budget[id]} onChange={(e) => change({ budget: { ...money.budget, [id]: e.target.value } })} />
            </label>
          ))}
          <p className="col-span-full text-xs text-zinc-500">The three add up to 100.</p>
        </div>
      )}
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-zinc-500">
        {plan?.split ? (
          <p>
            Your plan now: <span className="tabular-nums text-zinc-300">{plan.split.parts.map((p) => p.pct).join(' / ')}</span>
            {planned !== undefined && planned < 100 && ` · ${100 - planned}% not planned`} · <a href="#/planning" className="text-zinc-300 underline">Planning</a>
          </p>
        ) : <span />}
        <button type="button" aria-expanded={open} className={quiet} onClick={() => setOpen(!open)}>{open ? 'Done' : 'Change'}</button>
      </div>
    </Card>
  )
}
