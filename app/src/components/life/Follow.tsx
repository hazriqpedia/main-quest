/** What a goal can follow: a saving, one kind of spending, or the Hajj cost. Used when adding a goal and in Edit. */
import { useId, useState } from 'react'
import { firstMonth } from '../../../../domains/money/spending-goal.ts'
import type { LifeData, LifeGoal } from '../../../shared.ts'
import { field, quiet, required, today } from '../../form.ts'
import { monthLabel, wholeRm } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { Choices } from '../savings/forms.tsx'
import { about, kindName } from './goalWords.ts'

const KINDS = [['none', 'No, I tick it'], ['account', 'One of my savings'], ['spending', 'A kind of spending'], ['hajj', 'Hajj cost']] as const
type Kind = (typeof KINDS)[number][0]
export type FollowData = Pick<LifeData, 'accounts' | 'spending_kinds'>

export function useFollow(data: FollowData, year: number) {
  const [kind, setKind] = useState<Kind>('none')
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [category, setCategory] = useState('')
  const [limit, setLimit] = useState('')
  const account = data.accounts.find((a) => a.name.toLowerCase() === name.trim().toLowerCase())
  const spending = data.spending_kinds.find((k) => k.category === category)
  /** What is saved on the goal, or a reason why not yet. */
  const link = (): LifeGoal['link'] => {
    if (kind === 'hajj') return { kind }
    if (kind === 'account') {
      if (!account) throw new Error('Pick one of your savings by name.')
      const amount = required(target, 'Target')
      if (amount === 0) throw new Error('Target: enter more than zero.')
      return { kind, account: account.id, target: amount }
    }
    if (kind === 'spending') {
      if (!spending) throw new Error('Pick a kind of spending.')
      const limit_rm = required(limit, 'At most a month')
      if (limit_rm === 0) throw new Error('At most a month: enter more than zero.')
      const { usual } = spending
      return { kind, category: spending.category, limit_rm, since: today(), ...(typeof usual === 'object' ? { before: { usual_rm: usual.usual_sen / 100, months: usual.months, from: usual.from, to: usual.to } } : {}) }
    }
    return undefined
  }
  const reset = () => { setKind('none'); setName(''); setTarget(''); setCategory(''); setLimit('') }
  return { kind, setKind, name, setName, target, setTarget, category, setCategory, limit, setLimit, account, spending, year, link, reset }
}

export function FollowFields({ follow: f, data }: { follow: ReturnType<typeof useFollow>; data: FollowData }) {
  const list = useId()
  const usual = f.spending?.usual
  const suggested = f.spending?.suggested
  const typed = Number(f.target.replaceAll(',', ''))
  const held = f.account && f.year === Number(today().slice(0, 4)) && typed > 0 && f.account.most >= Math.round(typed * 100) ? f.account : undefined
  const from = firstMonth(f.year, today())
  return (
    <>
      <Choices label="Follow a figure" options={KINDS} value={f.kind} onChange={f.setKind} />
      {f.kind === 'account' && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-zinc-500">
            Which saving
            <input aria-label="Which saving" list={list} autoComplete="off" className={`${field} mt-1 w-full`} value={f.name} onChange={(e) => f.setName(e.target.value)} />
            <datalist id={list}>{data.accounts.map((a) => <option key={a.id} value={a.name} />)}</datalist>
          </label>
          <label className="block text-xs text-zinc-500">
            Target
            <input aria-label="Target" inputMode="decimal" className={`${field} mt-1 w-full text-right`} value={f.target} onChange={(e) => f.setTarget(e.target.value)} />
          </label>
          {held && <p role="status" className="col-span-2 text-xs text-zinc-300">{held.name} already held {about(held.most, held.unit)} this year, so the goal counts as reached once saved. Pick a higher target for something still to do.</p>}
        </div>
      )}
      {f.kind === 'spending' && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs text-zinc-500">
              Kind of spending
              <select aria-label="Kind of spending" className={`${field} mt-1 block w-full`} value={f.category} onChange={(e) => f.setCategory(e.target.value)}>
                <option value="">Choose one</option>
                {data.spending_kinds.filter((k) => k.category !== 'other').map((k) => <option key={k.category} value={k.category}>{kindName(k.category, true)}</option>)}
              </select>
            </label>
            <div className="text-xs text-zinc-500">
              At most a month
              <MoneyInput label="At most a month" className="mt-1 !block w-full" value={f.limit} onChange={f.setLimit} />
            </div>
          </div>
          {f.spending && (
            <p className="text-xs text-zinc-400">
              {typeof usual === 'object' ? (
                <>
                  A usual month is RM {wholeRm(usual.usual_sen)}, over {usual.months} full months.{' '}
                  {suggested ? (
                    <>
                      {suggested.kept} of {suggested.of} stayed within RM {wholeRm(suggested.limit_sen)}.{' '}
                      <button type="button" className={`${quiet} underline underline-offset-4`} onClick={() => f.setLimit(String(suggested.limit_sen / 100))}>Use RM {wholeRm(suggested.limit_sen)}</button>
                    </>
                  ) : 'No lower amount stands out, so the limit is yours to choose.'}
                </>
              ) : usual === 'rare' ? 'Most months have nothing of this kind, so there is no usual to go by.' : 'Too few full months on record to suggest a limit, so it is yours to choose.'}
            </p>
          )}
          <p className="text-xs text-zinc-500">Counted from your Belanja purchases, less refunds. Bills in Planning are not counted, and only your part of a shared bill is, once synced. You tick the goal yourself.{f.year > Number(today().slice(0, 4)) || from === today().slice(0, 7) ? '' : ` It counts from ${monthLabel(from)}, as this month is well under way.`}</p>
        </div>
      )}
    </>
  )
}
