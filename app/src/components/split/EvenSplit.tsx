/** Opened from an item's price: type what it cost, choose who had it, and it is shared evenly. */
import { useRef, useState } from 'react'
import type { SplitFriend, SplitItem } from '../../../../domains/money/schemas.ts'
import { priceSen, shareSen, splitEvenly } from '../../../../domains/money/split.ts'
import { quiet, secondary, toggleOff, toggleOn } from '../../form.ts'
import { formatRm, rm } from '../../format.ts'
import { isUneven, personName, readSen } from './edit.ts'

export function EvenSplit({ friends, item, onApply, onSkip, onCancel }: {
  friends: SplitFriend[]
  item: SplitItem
  onApply: (price_sen: number, people: string[]) => void
  /** Enter with no price typed. */
  onSkip: () => void
  onCancel: () => void
}) {
  const [price, setPrice] = useState(() => (priceSen(item) ? (priceSen(item) / 100).toFixed(2) : ''))
  // Two or more already sharing: keep that group. Otherwise start with everyone.
  const [sharing, setSharing] = useState<string[]>(() => {
    const now = friends.filter((f) => shareSen(item, f.id) !== 0)
    return (now.length < 2 ? friends : now).map((f) => f.id)
  })
  const field = useRef<HTMLInputElement>(null)
  const toggle = (id: string) => {
    setSharing(sharing.includes(id) ? sharing.filter((x) => x !== id) : [...sharing, id])
    // Back to the price, so Enter splits and does not press the name again.
    field.current?.focus()
  }
  const people = friends.filter((f) => sharing.includes(f.id)).map((f) => f.id)
  const sen = readSen(price)
  const ready = Boolean(sen) && people.length > 0
  const shares = ready ? splitEvenly(sen!, people.length) : []
  const [low, high] = [Math.min(...shares), Math.max(...shares)]
  const apply = () => { if (ready) onApply(sen!, people) }

  return (
    <div role="group" aria-label={`Split ${item.name.trim() || 'this item'} evenly`} className="flex flex-wrap items-center gap-2 text-xs" onKeyDown={(e) => { if (e.key === 'Escape') onCancel() }}>
      <span className="relative inline-block">
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-zinc-500">RM</span>
        <input
          ref={field}
          autoFocus
          aria-label="Price"
          aria-invalid={sen === undefined || undefined}
          inputMode="decimal"
          autoComplete="off"
          placeholder="Price"
          className={`w-28 rounded-lg border bg-zinc-900 py-1.5 pl-9 pr-2 text-right text-sm tabular-nums text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-600 focus:outline-none ${sen === undefined ? 'border-red-400/60' : 'border-zinc-800'}`}
          value={price}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setPrice(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            if (ready) apply()
            else if (sen === null) onSkip()
          }}
        />
      </span>
      {friends.map((f, i) => {
        const on = sharing.includes(f.id)
        return (
          <button key={f.id} type="button" aria-pressed={on} className={on ? toggleOn : toggleOff} onClick={() => toggle(f.id)}>
            {on && '✓ '}{personName(f, i)}
          </button>
        )
      })}
      {ready && <span className="tabular-nums text-zinc-400">{low === high ? rm(low) : `${rm(low)} to ${formatRm(Math.abs(high) / 100)}`} each</span>}
      <span className="ml-auto flex items-center gap-3">
        {isUneven(item, friends) && <span className="text-zinc-400">Shares differ now. This makes them even.</span>}
        <button type="button" className={secondary} disabled={!ready} onClick={apply}>Split evenly</button>
        <button type="button" className={quiet} onClick={onCancel}>Cancel</button>
      </span>
    </div>
  )
}
