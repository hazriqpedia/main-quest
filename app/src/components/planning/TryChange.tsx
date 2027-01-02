/**
 * Try something on the months without saving it. The changes live outside the form, so nothing is
 * written until Keep; leaving the page keeps them here until the app is reloaded.
 */
import { useState } from 'react'
import { takesMonths, type MonthAhead } from '../../../../domains/money/plan-months.ts'
import type { Change } from '../../../../domains/money/plan-try.ts'
import type { Plan, Setup } from '../../../shared.ts'
import { amount, field, letterId, parseMonth, primary, quiet, secondary, toggleOff, toggleOn } from '../../form.ts'
import { monthLabel, rm } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { link, listed, monthWord } from './words.ts'

const KINDS = [
  ['payment', 'New monthly'],
  ['once', 'One-time cost'],
  ['amount', 'Change a line'],
  ['stop', 'Stop a line'],
  ['pay', 'Pay'],
] as const
type Kind = (typeof KINDS)[number][0]

/** The lines that can be changed or stopped. Instalments are owed, so they are not offered. */
function targets(setup: Setup): { value: string; label: string }[] {
  return [
    ...setup.everyday.map((e) => ({ value: `everyday:${e.id}`, label: e.name })),
    ...setup.commitments.filter((c) => c.active && c.kind !== 'installment').map((c) => ({ value: `payment:${c.id}`, label: c.name })),
    ...setup.savings_plan.map((s) => ({ value: `saving:${s.name}`, label: `${s.name} (saving)` })),
  ]
}

export function describe(change: Change, setup: Setup): string {
  const name = (target: string) => targets(setup).find((t) => t.value === target)?.label ?? target.slice(target.indexOf(':') + 1)
  if (change.kind === 'payment') return `${change.name}: ${rm(Math.round(change.amount_rm * 100))} a month from ${monthLabel(change.from)}${change.ends ? ` to ${monthLabel(change.ends)}` : ''}`
  if (change.kind === 'once') return `${change.name}: ${rm(Math.round(change.amount_rm * 100))} in ${monthLabel(change.month)}`
  if (change.kind === 'stop') return `Without ${name(change.target)}`
  if (change.kind === 'pay') return `Take-home ${rm(Math.round(change.net_rm * 100))} from ${monthLabel(change.from)}`
  return `${name(change.target)} at ${rm(Math.round(change.amount_rm * 100))}${change.from ? ` from ${monthLabel(change.from)}` : ''}`
}

const lowest = (months: MonthAhead[]) => months.slice(1).filter((m) => m.left_sen !== null).toSorted((a, b) => a.left_sen! - b.left_sen!)[0]
const shortInAll = (months: MonthAhead[]) => months.reduce((total, m) => total + (m.short_with_costs_sen ?? 0), 0)

function Compare({ before, after, real, tried }: { before: Plan; after: Plan; real: MonthAhead[]; tried: MonthAhead[] }) {
  const pair = (a: string, b: string) => (a === b ? a : `${a} → ${b}`)
  const low = [lowest(real), lowest(tried)]
  const say = (m: MonthAhead | undefined) => (m ? `${m.left_sen! < 0 ? `over ${rm(-m.left_sen!)}` : rm(m.left_sen)} in ${monthWord(m.month)}` : '—')
  return (
    <dl aria-label="Before and after" className="space-y-1 text-sm">
      {[
        ['A usual month', pair(rm(before.totals.balance_sen), rm(after.totals.balance_sen))],
        ['Lowest month', pair(say(low[0]), say(low[1]))],
        ['Short in all, with costs', pair(rm(shortInAll(real)), rm(shortInAll(tried)))],
      ].map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-x-3">
          <dt className="text-zinc-400">{label}</dt>
          <dd className="tabular-nums text-zinc-100">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function TryChange({ setup, month, changes, set, before, after, real, tried, canKeep, onKeep, onClose }: {
  setup: Setup
  month: string
  changes: Change[]
  set: (next: Change[]) => void
  before: Plan
  after: Plan
  real: MonthAhead[]
  tried: MonthAhead[]
  canKeep: boolean
  onKeep: () => void
  onClose: () => void
}) {
  const [kind, setKind] = useState<Kind>('payment')
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const [from, setFrom] = useState('')
  const [ends, setEnds] = useState('')
  const [target, setTarget] = useState('')
  const [problem, setProblem] = useState('')
  const lines = targets(setup).filter((t) => kind !== 'stop' || !t.value.startsWith('saving:'))

  const add = () => {
    try {
      const month_ = from.trim() ? parseMonth(from) : month
      if (!month_) throw new Error('Type the month like Mar 2027.')
      const ended = ends.trim() ? parseMonth(ends) : undefined
      if (ends.trim() && (!ended || ended < month_)) throw new Error('The last month comes after the first.')
      const typed = amount(value, 'Amount')
      if (kind !== 'stop' && typed === undefined) throw new Error('Type an amount.')
      if ((kind === 'stop' || kind === 'amount') && !lines.some((l) => l.value === target)) throw new Error('Pick a line.')
      if ((kind === 'payment' || kind === 'once') && !name.trim()) throw new Error('Give it a name.')
      const change: Change =
        kind === 'payment' ? { kind, id: letterId('pay'), name: name.trim(), amount_rm: typed!, from: month_, ends: ended }
        : kind === 'once' ? { kind, name: name.trim(), amount_rm: typed!, month: month_ }
        : kind === 'pay' ? { kind, from: month_, net_rm: typed! }
        : kind === 'stop' ? { kind, target: target as `payment:${string}` }
        : { kind, target: target as `payment:${string}`, amount_rm: typed! }
      set([...changes, change])
      setName('')
      setValue('')
      setProblem('')
    } catch (error) {
      setProblem((error as Error).message)
    }
  }

  const label = 'block text-xs text-zinc-500'
  const later = changes.filter((c) => c.kind === 'amount' && c.from && c.from > month)
  return (
    <section aria-label="Try a change" className="mb-3 rounded-xl border border-dashed border-zinc-500 p-4">
      <p className="mb-3 flex justify-between gap-3 text-xs uppercase tracking-wider text-zinc-400">
        Trying, not saved
        <button type="button" className={`${quiet} normal-case tracking-normal`} onClick={onClose}>Close</button>
      </p>
      <div role="group" aria-label="What to try" className="mb-3 flex flex-wrap gap-2">
        {KINDS.map(([id, words]) => <button key={id} type="button" aria-pressed={kind === id} className={kind === id ? toggleOn : toggleOff} onClick={() => setKind(id)}>{words}</button>)}
      </div>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add() }}>
        {(kind === 'payment' || kind === 'once') && <label className={label}>Name<input aria-label="Name of what is tried" className={`${field} mt-1 block w-40`} value={name} onChange={(e) => setName(e.target.value)} /></label>}
        {(kind === 'stop' || kind === 'amount') && (
          <label className={label}>
            Line
            <select className={`${field} mt-1 block w-44`} value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Pick one</option>
              {lines.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </label>
        )}
        {kind !== 'stop' && <label className={label}>{kind === 'pay' ? 'Take-home' : 'Amount'}<span className="mt-1 block"><MoneyInput label="Amount to try" className="w-32" value={value} onChange={setValue} /></span></label>}
        {(kind === 'payment' || kind === 'once' || kind === 'pay') && <label className={label}>{kind === 'once' ? 'In' : 'From'}<input aria-label={kind === 'once' ? 'In' : 'From'} placeholder={monthLabel(month)} className={`${field} mt-1 block w-36`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>}
        {kind === 'payment' && <label className={label}>Last month<input aria-label="Last month" placeholder="none" className={`${field} mt-1 block w-36`} value={ends} onChange={(e) => setEnds(e.target.value)} /></label>}
        <button type="submit" className={secondary}>Try it</button>
      </form>
      {problem && <p role="alert" className="mt-2 text-xs text-zinc-300">{problem}</p>}
      {changes.length > 0 && (
        <div className="mt-4 space-y-3 border-t border-zinc-800/50 pt-3">
          <ul className="space-y-1 text-sm text-zinc-300">
            {changes.map((change, i) => {
              const takes = change.kind === 'once' ? takesMonths(tried, change.month, Math.round(change.amount_rm * 100)) : null
              return (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span>
                    {describe(change, setup)}
                    {takes && <span className="text-zinc-500">{takes.covered ? ` · what ${listed(takes.months.map(monthWord))} leave${takes.months.length === 1 ? 's' : ''} covers it` : ' · more than the months up to then leave'}</span>}
                  </span>
                  <button type="button" aria-label={`Remove ${describe(change, setup)}`} className={quiet} onClick={() => set(changes.filter((_, j) => j !== i))}>Remove</button>
                </li>
              )
            })}
          </ul>
          {changes.flatMap((c) => (c.kind === 'stop' && c.target.startsWith('payment:') ? [setup.commitments.find((x) => `payment:${x.id}` === c.target)?.name] : [])).map((name) => (
            <p key={name} className="text-xs text-zinc-400">Keeping pauses {name}, so This month no longer asks you to pay it.</p>
          ))}
          <Compare before={before} after={after} real={real} tried={tried} />
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" className={primary} disabled={!canKeep || later.length === changes.length} onClick={onKeep}>Keep it</button>
            <button type="button" className={link} onClick={() => set([])}>Drop</button>
            {later.length > 0 && <span className="text-xs text-zinc-500">A saving that starts later can be kept once {monthWord((later[0] as { from: string }).from)} is here.</span>}
          </div>
        </div>
      )}
    </section>
  )
}
