/** Ways to the office, priced for a usual month. One is chosen at the top of the section and only that one is counted. Its monthly part can be a bill on This month. */
import type { Plan } from '../../../shared.ts'
import { field, quiet, toggleOff, toggleOn, today } from '../../form.ts'
import { rm } from '../../format.ts'
import type { CommuteRow, MoneyForm } from '../../useSetupForm.ts'
import { Fold } from '../Fold.tsx'
import { MoneyInput } from '../MoneyInput.tsx'
import { DayInput } from '../payments/DayInput.tsx'
import { newRow } from '../payments/PaymentRow.tsx'
import { TrashButton } from '../rows.tsx'
import { Card, Tag } from '../ui.tsx'

type Change = (next: Partial<MoneyForm>) => void

/** Common ways in, so a row takes one tap and its prices. */
const SUGGESTIONS = ['Public transport', 'Season parking', 'Daily parking']
/** Everyday lines that may be the same cost as a way to the office. */
const LOOKS_LIKE_COMMUTE = /parking|petrol|fuel|toll|train|bus|lrt|mrt|grab/i

/**
 * The form row behind a priced option: by id once saved. Before that, by its place among the named
 * rows, since the figures move as soon as something is typed.
 */
const rowOf = (money: MoneyForm, id: string, place: number) => money.commute.options.find((o) => o.id === id) ?? money.commute.options.filter((o) => o.name.trim())[place]

/** Only the way in use is paid: the bills of the others are paused, and its own runs again. */
const onlyPaying = (money: MoneyForm, chosen: string) =>
  money.rows.map((r) => {
    const way = money.commute.options.find((o) => o.bill === r.key)
    return way ? { ...r, active: way.key === chosen } : r
  })

/** Asked before a saved bill goes, in the words Planning uses for any payment. */
const mayRemove = (money: MoneyForm, way: CommuteRow) => {
  const bill = money.rows.find((r) => r.key === way.bill)
  return !bill?.id || window.confirm(`Remove ${bill.name} from your bills? Closed months keep it.`)
}

/** Turns the monthly part of the chosen way into a bill to tick on This month, and says by when. */
function PayIt({ way, money, change, month }: { way: CommuteRow; money: MoneyForm; change: Change; month: string }) {
  const bill = money.rows.find((r) => r.key === way.bill)
  if (!bill && !way.monthly.trim()) return null
  const link = (key: string) => ({ ...money.commute, options: money.commute.options.map((o) => (o.key === way.key ? { ...o, bill: key } : o)) })
  const toggle = (on: boolean) => {
    if (on) {
      // It begins now: a month that has passed does not gain a bill.
      const row = { ...newRow('bill', money), name: way.name, amount: way.monthly, card: way.card, utility: false, started: month }
      change({ rows: [...money.rows, row], commute: link(row.key) })
    } else if (mayRemove(money, way)) change({ rows: money.rows.filter((r) => r.key !== way.bill), commute: link('') })
  }
  return (
    <div className="mt-3 border-t border-zinc-800/40 pt-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-zinc-300">
        <label className="flex min-h-9 cursor-pointer items-center gap-2">
          <input type="checkbox" className="size-4 accent-zinc-100" checked={Boolean(bill)} onChange={(e) => toggle(e.target.checked)} />
          Pay it on This month
        </label>
        {bill && (
          <label className="flex items-center gap-2 text-xs text-zinc-500">
            Renew by day
            <span className="w-24"><DayInput label="Renew by day" value={bill.dueDay} onChange={(dueDay) => change({ rows: money.rows.map((r) => (r.key === bill.key ? { ...r, dueDay } : r)) })} /></span>
          </label>
        )}
      </div>
      <p className="mt-1 text-xs text-zinc-500">
        {!bill
          ? 'Lists it under Bills every month, to tick once paid.'
          : !bill.active
            ? 'Paused in Bills, so it is not listed.'
            : bill.dueDay
              ? 'Listed under Bills every month. The Dashboard reminds you from a week before.'
              : 'Listed under Bills every month. Add the day to be reminded before it is due.'}
      </p>
    </div>
  )
}

/** The choice at the top of the section: tap a way to count it in the plan, tap it again to count none. */
function CommuteChoice({ money, change, plan }: { money: MoneyForm; change: Change; plan: Plan | null }) {
  const commute = plan?.commute
  if (!commute) return null
  const choose = (id: string) => {
    const row = rowOf(money, id, commute.options.findIndex((o) => o.id === id))
    if (!row) return
    const again = money.commute.chosen === row.key
    const key = again ? '' : row.key
    change({ rows: onlyPaying(money, key), commute: { ...money.commute, chosen: key, chosenOn: again ? '' : today() } })
  }
  const chosen = commute.options.find((o) => o.id === commute.chosen)
  const cheapest = commute.options.find((o) => o.id === commute.cheapest)!
  const way = money.commute.options.find((o) => o.key === money.commute.chosen)
  const paused = money.commute.options.filter((o) => o !== way && money.rows.some((r) => r.key === o.bill && !r.active))

  return (
    <Card className="mb-3">
      <div role="group" aria-label="Getting to work">
        <p className="mb-2 text-xs uppercase tracking-wider text-zinc-500">Getting to work · {commute.days_per_week} days a week</p>
        <div className="flex flex-wrap gap-2">
          {commute.options.map((o) => (
            <button key={o.id} type="button" aria-pressed={o.id === commute.chosen} className={o.id === commute.chosen ? toggleOn : toggleOff} onClick={() => choose(o.id)}>
              {o.name} <span className="tabular-nums">· {rm(o.monthly_sen)}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          {!chosen
            ? 'None counted yet. Pick one to see the month with it.'
            : chosen.more_than_cheapest_sen > 0
              ? `${rm(chosen.more_than_cheapest_sen)} a month more than ${cheapest.name}.`
              : commute.options.length > 1
                ? 'The cheapest of these.'
                : 'Counted in the plan.'}
          {paused.length > 0 && ` ${paused.map((o) => o.name).join(', ')} is paused in Bills until you pick it again.`}
        </p>
        {way && <PayIt way={way} money={money} change={change} month={plan.month} />}
      </div>
    </Card>
  )
}

export function Commute({ money, change, plan, open, onToggle }: { money: MoneyForm; change: Change; plan: Plan | null; open: boolean; onToggle: () => void }) {
  const form = money.commute
  const priced = plan?.commute
  /** What a bill holds is changed on the bill, and the way follows it. */
  const edit = (row: CommuteRow, next: Partial<Pick<CommuteRow, 'name' | 'monthly' | 'perDay' | 'card'>>) =>
    change({
      commute: { ...form, options: form.options.map((o) => (o.key === row.key ? { ...o, ...next } : o)) },
      rows: money.rows.map((r) => (r.key === row.bill ? { ...r, name: next.name ?? r.name, amount: next.monthly ?? r.amount, card: next.card ?? r.card } : r)),
    })
  const add = (name = '') => change({ commute: { ...form, options: [...form.options, { key: crypto.randomUUID(), id: '', name, monthly: '', perDay: '', card: '', bill: '' }] } })
  const remove = (row: CommuteRow) => {
    if (!mayRemove(money, row)) return
    change({
      commute: { ...form, options: form.options.filter((o) => o.key !== row.key), chosen: form.chosen === row.key ? '' : form.chosen },
      rows: money.rows.filter((r) => r.key !== row.bill),
    })
  }
  const chosen = priced?.options.find((o) => o.id === priced.chosen)
  const twice = chosen ? money.everyday.filter((e) => LOOKS_LIKE_COMMUTE.test(e.name)) : []

  return (
    <Fold
      id="commute"
      title="Getting to the office"
      icon="transactions"
      open={open}
      onToggle={onToggle}
      summary={
        <span className="tabular-nums">
          {chosen ? `${chosen.name} · ${rm(chosen.monthly_sen)} a month` : form.options.length ? `${form.options.length} ways · none chosen` : 'Not set'}
        </span>
      }
    >
      <CommuteChoice money={money} change={change} plan={plan} />
      <Card className="space-y-3">
        <label className="flex items-center gap-2 text-xs text-zinc-500">
          Office days a week
          <input inputMode="numeric" aria-label="Office days a week" className={`${field} w-14 text-center`} value={form.days} onChange={(e) => change({ commute: { ...form, days: e.target.value } })} />
          {priced && <span>about {priced.days_per_month} days a month</span>}
        </label>

        <div className="space-y-2">
          {form.options.map((row) => {
            const place = form.options.filter((o) => o.name.trim()).indexOf(row)
            const price = priced?.options.find((o) => o.id === row.id) ?? (row.id ? undefined : priced?.options[place])
            return (
              <div key={row.key} className="group flex flex-wrap items-center gap-2">
                <input aria-label="Way to the office" placeholder="Public transport, season parking…" className={`${field} min-w-40 flex-1`} value={row.name} onChange={(e) => edit(row, { name: e.target.value })} />
                <MoneyInput className="w-32" label={`${row.name || 'Way'} each month`} placeholder="each month" value={row.monthly} onChange={(text) => edit(row, { monthly: text })} />
                <MoneyInput className="w-32" label={`${row.name || 'Way'} each office day`} placeholder="each day" value={row.perDay} onChange={(text) => edit(row, { perDay: text })} />
                <select aria-label={`${row.name || 'Way'} paid with`} className={`${field} w-32`} value={row.card} onChange={(e) => edit(row, { card: e.target.value })}>
                  <option value="">Bank or cash</option>
                  {money.cards.map((c) => <option key={c.key} value={c.key}>{c.name || 'New card'}</option>)}
                </select>
                <span className="w-28 text-right text-sm tabular-nums text-zinc-300">{price ? rm(price.monthly_sen) : ''}</span>
                <span className="w-16">{price && priced!.options.length > 1 && price.id === priced!.cheapest && <Tag>cheapest</Tag>}</span>
                <TrashButton label={`Remove ${row.name || 'way'}`} onClick={() => remove(row)} />
              </div>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {SUGGESTIONS.filter((name) => !form.options.some((o) => o.name === name)).map((name) => (
            <button key={name} type="button" className={toggleOff} onClick={() => add(name)}>+ {name}</button>
          ))}
          <button type="button" className={quiet} onClick={() => add()}>+ Other way</button>
        </div>

        {twice.length > 0 && (
          <p className="text-xs text-zinc-400">
            {twice.map((e) => e.name).join(', ')} {twice.length === 1 ? 'is' : 'are'} also in everyday spending. If it is the same cost as {chosen!.name}, remove one so it is not counted twice.
          </p>
        )}

        {priced && priced.options.length > 1 && (
          <details>
            <summary className="cursor-pointer py-1 text-xs text-zinc-500 hover:text-zinc-300">If your office days change</summary>
            <table aria-label="By office days" className="mt-2 w-full text-sm tabular-nums">
              <thead>
                <tr className="text-xs text-zinc-500">
                  <th className="py-1 text-left font-normal">Days a week</th>
                  {priced.options.map((o) => <th key={o.id} className="py-1 text-right font-normal">{o.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {priced.cheapest_by_days.map((best, i) => (
                  <tr key={i} className={i + 1 === priced.days_per_week ? 'text-zinc-100' : 'text-zinc-400'}>
                    <td className="py-0.5">{i + 1}</td>
                    {priced.options.map((o) => (
                      <td key={o.id} className={`py-0.5 text-right ${o.id === best ? 'font-semibold' : ''}`}>{rm(o.by_days[i]!)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-xs text-zinc-500">The cheapest for each number of days is in bold.</p>
          </details>
        )}
      </Card>
    </Fold>
  )
}
