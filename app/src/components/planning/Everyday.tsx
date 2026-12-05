/** What is bought day to day in a usual month, by the card or bank that pays for it. */
import { useState } from 'react'
import { CATEGORIES, type Category } from '../../../../domains/money/categories.ts'
import type { Plan } from '../../../shared.ts'
import { field, quiet, toggleOff } from '../../form.ts'
import { monthLabel, rm } from '../../format.ts'
import type { EverydayRow, MoneyForm } from '../../useSetupForm.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { TrashButton } from '../rows.tsx'
import { Fold } from '../Fold.tsx'
import { Card, Tag } from '../ui.tsx'

const title = (category: string) => `${category[0]!.toUpperCase()}${category.slice(1)}`
const labelled = 'block text-xs text-zinc-500'

/** Common things to plan for, so a line takes one tap and an amount. */
const SUGGESTIONS: [string, Category][] = [
  ['Food', 'food'],
  ['Groceries', 'groceries'],
  ['Fun', 'entertainment'],
  ['Coffee', 'food'],
  ['Petrol', 'transport'],
  ['Parking', 'transport'],
  ['Health', 'health'],
  ['Family', 'family'],
  ['Shopping', 'shopping'],
  ['Travel', 'travel'],
]

export function Everyday({ money, change, plan, open: folded, onToggle }: { money: MoneyForm; change: (next: Partial<MoneyForm>) => void; plan: Plan | null; open: boolean; onToggle: () => void }) {
  const [openRow, setOpenRow] = useState<string>()
  const edit = (key: string, next: Partial<EverydayRow>) => change({ everyday: money.everyday.map((e) => (e.key === key ? { ...e, ...next } : e)) })
  const add = (card: string) => {
    const row: EverydayRow = { key: crypto.randomUUID(), id: '', name: '', amount: '', category: 'food', card }
    change({ everyday: [...money.everyday, row] })
    setOpenRow(row.key)
  }

  const line = (row: EverydayRow) => {
    const open = openRow === row.key
    return (
      <div key={row.key} className={open ? 'rounded-lg bg-zinc-900' : ''}>
        <div className="group flex items-center gap-2 py-0.5">
          <button type="button" aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 text-left text-sm text-zinc-300" onClick={() => setOpenRow(open ? undefined : row.key)}>
            <span className="truncate">{row.name || 'New line'}</span>
            <Tag>{row.category}</Tag>
          </button>
          <MoneyInput plain className="w-36" label={`${row.name || 'Line'} planned`} placeholder="amount" value={row.amount} onChange={(text) => edit(row.key, { amount: text })} />
          <TrashButton label={`Remove ${row.name || 'line'}`} onClick={() => change({ everyday: money.everyday.filter((e) => e.key !== row.key) })} />
        </div>
        {open && !row.name && (
          <div className="flex flex-wrap gap-1.5 px-2 pb-3">
            {SUGGESTIONS.filter(([name]) => !money.everyday.some((e) => e.name === name)).map(([name, category]) => (
              <button key={name} type="button" className={toggleOff} onClick={() => edit(row.key, { name, category })}>
                {name}
              </button>
            ))}
          </div>
        )}
        {open && (
          <div className="grid grid-cols-2 items-end gap-3 px-2 pb-3 sm:grid-cols-4">
            <label className={`${labelled} col-span-2`}>
              Name
              <input autoFocus={!row.name} placeholder="Food, petrol, coffee…" className={`${field} mt-1 w-full`} value={row.name} onChange={(e) => edit(row.key, { name: e.target.value })} />
            </label>
            <label className={labelled}>
              Category
              <select className={`${field} mt-1 w-full`} value={row.category} onChange={(e) => edit(row.key, { category: e.target.value as Category })}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{title(c)}</option>)}
              </select>
            </label>
            <label className={labelled}>
              Paid with
              <select className={`${field} mt-1 w-full`} value={row.card} onChange={(e) => edit(row.key, { card: e.target.value })}>
                <option value="">Bank or cash</option>
                {money.cards.map((c) => <option key={c.key} value={c.key}>{c.name || 'New card'}</option>)}
              </select>
            </label>
            <button type="button" className={`${quiet} col-span-full justify-self-end`} onClick={() => setOpenRow(undefined)}>Done</button>
          </div>
        )}
      </div>
    )
  }

  const places = [...money.cards.filter((c) => c.name.trim()), { key: '', id: '', name: 'Bank or cash' }]

  return (
    <Fold
      id="everyday"
      title="Cards and everyday spending"
      icon="transactions"
      open={folded}
      onToggle={onToggle}
      summary={<span className="tabular-nums">{money.everyday.length} {money.everyday.length === 1 ? 'line' : 'lines'} · {rm(plan?.totals.everyday_sen ?? 0)}</span>}
    >
      <p className="mb-3 text-xs text-zinc-500">Try amounts freely: a simulation, never counted as spent.</p>
      <div className="space-y-3">
        {places.map((place) => {
          const info = place.key ? plan?.cards[place.id] : undefined
          const total = place.key ? info?.estimate_sen : plan?.bank.everyday_sen
          return (
            <Card key={place.key || 'bank'} className="py-3">
              <section aria-label={place.name}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h3 className="text-sm font-medium text-zinc-100">{place.name}</h3>
                  <p className="text-xs tabular-nums text-zinc-500">
                    {total !== undefined && <span className="text-sm text-zinc-300">{place.key ? 'about ' : ''}{rm(total)}</span>}
                    {info?.last && ` · ${info.last.from === 'statement' ? 'statement charged' : 'you paid'} ${rm(info.last.sen)} in ${monthLabel(info.last.month)}`}
                  </p>
                </div>
                {info && info.parts.length > 0 && (
                  <details className="mt-1 border-b border-zinc-800/40 pb-1">
                    <summary className="cursor-pointer py-1 text-xs text-zinc-500 hover:text-zinc-300">Already on this card · {info.parts.reduce((n, part) => n + part.names.length, 0)} payments</summary>
                    <dl className="space-y-1 pb-1 pt-1 text-sm text-zinc-500">
                      {info.parts.map((part) => (
                        <div key={part.label}>
                          <div className="flex justify-between gap-3">
                            <dt>{part.label}</dt>
                            <dd className="tabular-nums">{rm(part.sen)}</dd>
                          </div>
                          <p className="text-xs">{part.names.join(', ')}</p>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
                <div className="mt-1">{money.everyday.filter((e) => e.card === place.key).map(line)}</div>
                <button type="button" aria-label={`Add a line to ${place.name}`} className={quiet} onClick={() => add(place.key)}>+ Line</button>
              </section>
            </Card>
          )
        })}
      </div>
    </Fold>
  )
}
