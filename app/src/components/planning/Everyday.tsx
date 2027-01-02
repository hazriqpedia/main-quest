/** What is bought day to day in a usual month: by kind beside what is really spent, or by the card or bank that pays. */
import { useState, type ReactNode } from 'react'
import { CATEGORIES, type Category } from '../../../../domains/money/categories.ts'
import { shareOfEveryday, type Share } from '../../../../domains/money/plan.ts'
import type { Real, KindReal } from '../../../../domains/money/plan-real.ts'
import { USUAL } from '../../../../domains/money/usual.ts'
import type { Plan } from '../../../shared.ts'
import { field, quiet, toggleOff, toggleOn } from '../../form.ts'
import { monthLabel, rm } from '../../format.ts'
import type { EverydayRow, MoneyForm } from '../../useSetupForm.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { TrashButton } from '../rows.tsx'
import { Fold } from '../Fold.tsx'
import { Card, Tag } from '../ui.tsx'
import { link, titled } from './words.ts'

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

const VIEW_KEY = 'planning-everyday-view'
const readView = () => {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'card' ? 'card' : 'kind'
  } catch {
    return 'kind'
  }
}
const monthShort = (month: string) => monthLabel(month, 'short')

/** What a kind has really cost, said as surely as the records allow. */
function usualWords(kind: KindReal | undefined, months: number): string {
  if (months === 0 || !kind || kind.usual_sen === null) return ''
  return `usually ${rm(kind.usual_sen)}`
}

export function Everyday({ money, change, plan, real, guessed, open: folded, onToggle, children }: {
  money: MoneyForm
  change: (next: Partial<MoneyForm>) => void
  plan: Plan | null
  real: Real | null
  /** Kinds with a line when the page opened. A new kind keeps its usual hidden until an amount is typed. */
  guessed: Set<string>
  open: boolean
  onToggle: () => void
  /** Sits under the lines: the way to the office. */
  children?: ReactNode
}) {
  const [openRow, setOpenRow] = useState<string>()
  const [openKind, setOpenKind] = useState<string>()
  const [view, setView] = useState(readView)
  const pick = (next: 'kind' | 'card') => {
    setView(next)
    try {
      window.localStorage.setItem(VIEW_KEY, next)
    } catch {
      // Only the choice of view is lost.
    }
  }
  const edit = (key: string, next: Partial<EverydayRow>) => change({ everyday: money.everyday.map((e) => (e.key === key ? { ...e, ...next } : e)) })
  const add = (card: string, category: Category = 'food') => {
    const row: EverydayRow = { key: crypto.randomUUID(), id: '', name: '', amount: '', category, card }
    change({ everyday: [...money.everyday, row] })
    setOpenRow(row.key)
  }

  /** With `lead`, the line stands for its whole kind, so the name is said once. */
  const line = (row: EverydayRow, lead?: { words: ReactNode; toggle: () => void }) => {
    const open = openRow === row.key
    return (
      <div key={row.key} className={open ? 'rounded-lg bg-zinc-900' : ''}>
        <div className="group flex items-center gap-2 py-0.5">
          <button type="button" aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 text-left text-sm text-zinc-300" onClick={() => { setOpenRow(open ? undefined : row.key); lead?.toggle() }}>
            <span className="truncate">{row.name || 'New line'}</span>
            {lead?.words}
            {view === 'card' && <Tag>{row.category}</Tag>}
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
            <label className={labelled}>
              Counts as
              <select className={`${field} mt-1 w-full`} value={row.share ?? shareOfEveryday({ id: 'x', name: 'x', amount_rm: 0, category: row.category })} onChange={(e) => edit(row.key, { share: e.target.value as Share })}>
                <option value="need">Need</option>
                <option value="want">Want</option>
              </select>
            </label>
            <button type="button" className={`${quiet} col-span-3 justify-self-end`} onClick={() => setOpenRow(undefined)}>Done</button>
          </div>
        )}
      </div>
    )
  }

  const places = [...money.cards.filter((c) => c.name.trim()), { key: '', id: '', name: 'Bank or cash' }]
  const months = real?.months.length ?? 0
  const kinds = [...new Set(money.everyday.map((e) => e.category))]
  const planned = (category: string) => real?.kinds.find((k) => k.category === category)
  kinds.sort((a, b) => (planned(b)?.planned_sen ?? 0) - (planned(a)?.planned_sen ?? 0))
  const commute = plan?.commute?.options.find((o) => o.id === plan.commute!.chosen)
  const commuteSen = plan?.split?.lines.find((l) => l.key === 'commute')?.sen ?? 0
  if (commute && commuteSen > 0 && !kinds.includes('transport')) kinds.push('transport')

  const byKind = (
    <Card className="divide-y divide-zinc-800/40 py-1">
      {kinds.map((category) => {
        const kind = planned(category)
        const rows = money.everyday.filter((e) => e.category === category)
        const name = titled(category)
        const typed = rows.some((r) => Number(r.amount.replaceAll(',', '')) > 0)
        const hidden = !guessed.has(category) && !typed && kind?.usual_sen != null
        const guess = !guessed.has(category) && typed && kind?.usual_sen != null ? Math.abs(kind.usual_sen - kind.planned_sen) : null
        const opened = openKind === category
        const only = kind && kind.lines.length === 1 ? rows.find((r) => r.id === kind.lines[0]) : undefined
        const toCommute = category === 'transport' && commute && commuteSen > 0
        const alone = rows.length === 1 && !toCommute && rows[0]!.name.trim().toLowerCase() === category
        const dot = kind?.off && <span title="Plan and usual differ" className="size-2 shrink-0 rounded-full bg-zinc-100"><span className="sr-only">Plan and usual differ</span></span>
        const words = hidden ? 'Type your guess first' : usualWords(kind, months)
        const said = words && <span className="text-xs tabular-nums text-zinc-500">{words}</span>
        const toggleKind = () => setOpenKind(opened ? undefined : category)
        return (
          <section key={category} aria-label={name} className="py-2">
            {!alone && (
              <button type="button" aria-expanded={opened} className="flex w-full cursor-pointer flex-wrap items-baseline justify-between gap-x-3 text-left" onClick={toggleKind}>
                <span className="flex items-center gap-2 text-sm font-medium text-zinc-100">{name}{dot}</span>
                <span className="flex items-baseline gap-3">
                  {said}
                  {kind && <span className="text-sm tabular-nums text-zinc-300">{rm(kind.planned_sen)}</span>}
                </span>
              </button>
            )}
            {guess !== null && <p className="text-xs text-zinc-400">Usually {rm(kind!.usual_sen)}. You were {rm(guess)} away.</p>}
            {alone ? line(rows[0]!, { words: <>{dot}{said}</>, toggle: toggleKind }) : <div className="pl-3">{rows.map((row) => line(row))}</div>}
            {toCommute && (
              <p className="flex justify-between gap-3 py-1.5 pl-3 pr-9 text-sm text-zinc-300"><span>{commute.name}, to the office</span><span className="tabular-nums">{rm(commuteSen)}</span></p>
            )}
            {opened && kind && !hidden && (kind.usual_sen !== null || kind.recent.length > 0) && (
              <div className="pb-1 text-xs text-zinc-400">
                {kind.usual_sen !== null && <p>Usually {rm(kind.usual_sen)}, the middle of {months} full months.</p>}
                {kind.off && <p>{kind.past} of {months} full months {kind.off === 'low' ? 'went past' : 'stayed under'} the plan.</p>}
                {kind.recent.length > 0 && <p className="tabular-nums">Latest full months: {kind.recent.map((r) => `${monthShort(r.month)} ${rm(r.sen)}`).join(' · ')}</p>}
                {kind.off && only && <button type="button" className={`${link} mt-1`} onClick={() => edit(only.key, { amount: String(kind.usual_sen! / 100) })}>Use {rm(kind.usual_sen)}</button>}
              </div>
            )}
          </section>
        )
      })}
      <div className="py-2"><button type="button" className={quiet} onClick={() => add('')}>+ Line</button></div>
    </Card>
  )

  const byCard = (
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
                <div className="mt-1">{money.everyday.filter((e) => e.card === place.key).map((row) => line(row))}</div>
                <button type="button" aria-label={`Add a line to ${place.name}`} className={quiet} onClick={() => add(place.key)}>+ Line</button>
              </section>
            </Card>
          )
        })}
      </div>
  )

  return (
    <Fold
      id="everyday"
      title="Everyday spending"
      icon="transactions"
      open={folded}
      onToggle={onToggle}
      summary={<><span className="text-base tabular-nums text-zinc-100">{rm(plan?.totals.everyday_sen ?? 0)}</span></>}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">{months < USUAL.from ? `Your usual shows after ${USUAL.from} full months: ${months} so far.` : 'A plan. Nothing here is counted as spent.'}</p>
        <div role="group" aria-label="Group everyday lines" className="flex gap-2">
          <button type="button" aria-pressed={view === 'kind'} className={view === 'kind' ? toggleOn : toggleOff} onClick={() => pick('kind')}>By kind</button>
          <button type="button" aria-pressed={view === 'card'} className={view === 'card' ? toggleOn : toggleOff} onClick={() => pick('card')}>By card</button>
        </div>
      </div>
      {view === 'kind' ? byKind : byCard}
      {children}
    </Fold>
  )
}
