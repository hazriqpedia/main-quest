/** Try paying plans early. Nothing here is saved: paying happens with the lender, and is recorded after. */
import { useEffect, useState } from 'react'
import { afterPaying, monthsCovered, type Early } from '../../../../domains/money/loan-early.ts'
import type { LenderGroup } from '../../../../domains/money/loans.ts'
import type { SavingsData } from '../../../shared.ts'
import { api } from '../../api.ts'
import { field, quiet, secondary, toggleOff, toggleOn } from '../../form.ts'
import { monthLabel, rm } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { link, listed } from '../planning/words.ts'

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-3">
      <dt className="text-zinc-400">{label}</dt>
      <dd className="tabular-nums text-zinc-100">{value}</dd>
    </div>
  )
}

/** Where the money could come from: only what can be taken out now. */
function Source({ pay_out_sen }: { pay_out_sen: number | null }) {
  const [data, setData] = useState<SavingsData>()
  const [failed, setFailed] = useState(false)
  const [id, setId] = useState('')
  useEffect(() => {
    api<SavingsData>('savings').then(setData).catch(() => setFailed(true))
  }, [])
  if (failed) return <p className="text-xs text-zinc-500">Could not read your savings.</p>
  if (!data) return null
  const reach = data.reach
  const usable = [...reach.ready, ...reach.sellable, ...reach.epf_now, ...reach.hajj_spare]
  if (!usable.length) return null
  const chosen = usable.find((a) => a.id === id)
  const covered = chosen ? monthsCovered(reach.with_hajj_sen, pay_out_sen, data.usual_monthly_sen, data.usual_months) : null
  return (
    <div className="min-w-0 space-y-2">
      <label className="block text-xs text-zinc-500">
        From which savings
        <select className={`${field} mt-1 block w-full`} value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Not chosen</option>
          {usable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      {chosen && (
        <dl aria-label="Your savings after" className="space-y-1 text-sm">
          {pay_out_sen !== null && <Line label={`Can be used from ${chosen.name}`} value={`${rm(chosen.amount_sen)} → ${rm(afterPaying(chosen.amount_sen, pay_out_sen))}`} />}
          {covered && <Line label="Months your usable savings would last" value={`${covered.before} → ${covered.after}`} />}
        </dl>
      )}
      {chosen && pay_out_sen !== null && pay_out_sen > chosen.amount_sen && <p className="text-xs text-amber-400">That is more than can be used from it.</p>}
      {chosen?.id === 'hajj' && <p className="text-xs text-zinc-400">This is Tabung Haji money above what is kept for the Hajj queue.</p>}
      {covered && <p className="text-xs text-zinc-500">Rests on {data.usual_months} closed {data.usual_months === 1 ? 'month' : 'months'} of spending, which may still include these instalments, so the after figure is on the low side.</p>}
    </div>
  )
}

export function TryEarly({ groups, picked, onPick, early, figure, onFigure, onRecord, onDrop }: {
  groups: LenderGroup[]
  picked: string[]
  onPick: (ids: string[]) => void
  early: Early
  figure: string
  onFigure: (text: string) => void
  /** Opens the record of a payoff already made. */
  onRecord: () => void
  onDrop: () => void
}) {
  const open = groups.flatMap((g) => g.loans).filter((l) => (l.status === 'current' || l.status === 'upcoming') && !l.once)
  const lenders = groups.flatMap((g) => {
    const ids = g.loans.filter((l) => open.includes(l)).map((l) => l.id)
    return g.label && ids.length > 1 ? [{ label: g.label, ids }] : []
  })
  const toggle = (id: string) => onPick(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
  const same = (ids: string[]) => ids.length === picked.length && ids.every((id) => picked.includes(id))
  const byCostKind = (cost: Early['plans'][number]['cost']) => early.plans.filter((p) => p.cost === cost).map((p) => p.name)
  const [none, adds, unknown] = [byCostKind('none'), byCostKind('adds'), byCostKind('unknown')]
  const pair = (a: string, b: string) => (a === b ? a : `${a} → ${b}`)
  const last = (month: string | null) => (month ? monthLabel(month) : 'not known')
  const share = (pct: number | null) => (pct === null ? '—' : `${pct}%`)

  return (
    <section aria-label="Try paying early" className="mb-3 space-y-4 rounded-xl border border-dashed border-zinc-500 p-4">
      <p className="flex justify-between gap-3 text-xs uppercase tracking-wider text-zinc-400">
        Trying, not saved
        <button type="button" className={`${quiet} normal-case tracking-normal`} onClick={onDrop}>Drop</button>
      </p>
      <div role="group" aria-label="Which plans" className="space-y-2">
        {lenders.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {lenders.map((l) => <button key={l.label} type="button" aria-pressed={same(l.ids)} className={same(l.ids) ? toggleOn : toggleOff} onClick={() => onPick(same(l.ids) ? [] : l.ids)}>All of {l.label}</button>)}
          </div>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {open.map((loan) => (
            <label key={loan.id} className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
              <input type="checkbox" className="size-4 accent-zinc-100" checked={picked.includes(loan.id)} onChange={() => toggle(loan.id)} />
              {loan.name}
            </label>
          ))}
        </div>
      </div>

      {early.plans.length > 0 && (
        <>
          <dl aria-label="Before and after" className="space-y-1 border-t border-zinc-800/50 pt-3 text-sm">
            <Line label={`Not paid from ${monthLabel(early.from)}`} value={`${rm(early.frees_sen)} a month`} />
            <Line label="Payments left after this month" value={early.most_sen === null ? 'not known' : rm(early.most_sen)} />
            <Line label={`A month from ${monthLabel(early.from)}`} value={pair(rm(early.monthly_before_sen), rm(early.monthly_after_sen))} />
            {early.share_before_pct !== null && <Line label="Share of pay" value={pair(share(early.share_before_pct), share(early.share_after_pct))} />}
            {(early.none_left || early.last_before !== early.last_after) && <Line label="Last payment of all" value={early.none_left ? `${last(early.last_before)} → nothing left` : pair(last(early.last_before), last(early.last_after))} />}
          </dl>
          <p className="text-xs text-zinc-400">{early.ends_by && `${early.plans.length === 1 ? 'It' : 'They'} would ${early.plans.length === 1 ? '' : 'all '}have ended by ${monthLabel(early.ends_by)} anyway. `}The lender may add a fee.</p>
          {early.back_sen > 0 && <p className="text-xs text-zinc-400">{rm(early.back_sen)} a month of that is usually given back by someone else.</p>}
          <div className="space-y-1 text-xs text-zinc-400">
            {none.length > 0 && <p>{listed(none)}: nothing over the price, so paying early saves no charges.</p>}
            {adds.length > 0 && <p>{listed(adds)}: costs more than the price. Whether any of that comes off is the lender’s to say.</p>}
            {unknown.length > 0 && <p>{listed(unknown)}: cost not known.</p>}
            {early.unknown.length > 0 && <p>{listed(early.unknown)}: no last month, so ask what is still owed.</p>}
          </div>
          <div className="grid items-start gap-4 border-t border-zinc-800/50 pt-3 md:grid-cols-2">
          <div>
            <label className="block text-xs text-zinc-500">
              The lender’s figure to settle (optional)
              <span className="mt-1 block"><MoneyInput label="The lender’s figure" className="w-40" value={figure} onChange={onFigure} /></span>
            </label>
            <p className="mt-1 text-xs text-zinc-500">Leave out this month’s instalment.</p>
            <p role="status" className="mt-1 text-sm text-zinc-200">
              {early.saves_sen !== null
                ? `Saves ${rm(early.saves_sen)} against the payments left.`
                : figure.trim() && early.most_sen !== null && early.pay_out_sen !== null && early.pay_out_sen >= early.most_sen
                  ? 'That is not less than the payments left.'
                  : ''}
            </p>
            {early.saves_sen === null && !figure.trim() && <p className="text-xs text-zinc-500">Ask the lender for it. Without it there is no saving to state.</p>}
          </div>
          <Source pay_out_sen={early.pay_out_sen} />
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-zinc-800/50 pt-3">
            <button type="button" className={secondary} onClick={onRecord}>I have paid {early.plans.length === 1 ? 'it' : 'these'} off</button>
            <span className="text-xs text-zinc-500">Pay with the lender first. <a href="#/savings" className={link}>Savings</a> keeps the balance.</span>
          </div>
        </>
      )}
    </section>
  )
}
