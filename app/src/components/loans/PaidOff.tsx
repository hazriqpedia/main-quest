/** Records that plans were paid off early. The lump sum is kept as a note; no total counts it. */
import { useState } from 'react'
import { amount, field, primary, quiet, today, toggleOff, toggleOn } from '../../form.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { listed } from '../planning/words.ts'

export function PaidOff({ names, onCard, onSave, onClose }: {
  names: string[]
  /** Any of them charged to a card, where there is nothing to tick. */
  onCard: boolean
  onSave: (done: { on: string; paidThisMonth: boolean; paid_rm?: number | undefined }) => void
  onClose: () => void
}) {
  const [on, setOn] = useState(today())
  const [paidThisMonth, setPaid] = useState(true)
  const [figure, setFigure] = useState('')
  const [problem, setProblem] = useState('')
  const save = () => {
    try {
      if (!on) throw new Error('Choose the day.')
      onSave({ on, paidThisMonth, paid_rm: amount(figure, 'What you paid') })
    } catch (error) {
      setProblem((error as Error).message)
    }
  }
  return (
    <section aria-label="Paid off" className="mb-4 rounded-xl border border-zinc-700 bg-zinc-900/60 p-4">
      <p className="mb-3 text-sm text-zinc-200">Paid off: {listed(names)}</p>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); save() }}>
        <label className="block text-xs text-zinc-500">On<input type="date" className={`${field} mt-1 block`} value={on} onChange={(e) => setOn(e.target.value)} /></label>
        <div role="group" aria-label="This month’s instalment" className="text-xs text-zinc-500">
          This month’s instalment
          <div className="mt-1 flex gap-1.5">
            {([[true, onCard ? 'Charged separately' : 'Paid separately or still to pay'], [false, 'Covered by the payoff']] as const).map(([value, words]) => (
              <button key={words} type="button" aria-pressed={paidThisMonth === value} className={paidThisMonth === value ? toggleOn : toggleOff} onClick={() => setPaid(value)}>{words}</button>
            ))}
          </div>
        </div>
        <label className="block text-xs text-zinc-500">What you paid (optional)<span className="mt-1 block"><MoneyInput label="What you paid" className="w-32" value={figure} onChange={setFigure} /></span></label>
        <button type="submit" className={primary}>Save</button>
        <button type="button" className={quiet} onClick={onClose}>Cancel</button>
      </form>
      <p className="mt-2 text-xs text-zinc-500">A payoff charged to a card shows up in that card’s statement, and raises what looks usual for a while.</p>
      {problem && <p role="alert" className="mt-2 text-xs text-zinc-200">{problem}</p>}
    </section>
  )
}
