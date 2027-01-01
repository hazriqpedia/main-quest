/** One place to write down coffee: a bag for home or a cup at a café, each with its own fields. */
import { useRef, useState } from 'react'
import { MOST_COFFEE, type Bag, type Cafes, type Cup } from '../../../../domains/life/coffee-schemas.ts'
import { hadBefore, recentDrinks } from '../../../../domains/life/coffee.ts'
import { amount, cleanLine, field, letterId, primary, quiet, toggleOff, toggleOn } from '../../form.ts'
import { monthLabel, rm } from '../../format.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { cupPrice } from './parts.tsx'

export type Kind = 'bag' | 'cup'
type Change = (change: (cafes: Cafes) => Cafes) => void

export interface NewBag { name: string; grams: number; price_rm: number | undefined; bought_on: string; same: Bag | null }

function AddBag({ bags, today, onAdd }: { bags: Bag[]; today: string; onAdd: (bag: NewBag) => void }) {
  const [name, setName] = useState('')
  const [grams, setGrams] = useState('')
  const [price, setPrice] = useState('')
  const [on, setOn] = useState(today)
  const [problem, setProblem] = useState<string>()
  const before = name.trim() ? hadBefore(name, bags) : null
  const add = (same: Bag | null) => {
    try {
      const clean = cleanLine(name, MOST_COFFEE.line)
      const weight = amount(grams, 'Grams')
      if (!clean || !weight) throw new Error('A bag needs a name and its grams.')
      if (!on || on > today || on < '2000-01-01') throw new Error('Choose the day you bought it, up to today.')
      onAdd({ name: clean, grams: weight, bought_on: on, price_rm: amount(price, 'Price') || undefined, same })
    } catch (error) {
      setProblem((error as Error).message)
    }
  }
  return (
    <div>
      <form aria-label="New bag" className="flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); add(null) }}>
        <input aria-label="Which coffee?" placeholder="Which coffee?" maxLength={MOST_COFFEE.line} autoComplete="off" className={`${field} min-w-60 flex-1`} value={name} onChange={(e) => setName(e.target.value)} />
        <input aria-label="Grams" placeholder="Grams" inputMode="decimal" autoComplete="off" className={`${field} w-24 text-right tabular-nums`} value={grams} onChange={(e) => setGrams(e.target.value)} />
        <MoneyInput label="Price, if you know it" placeholder="0.00" value={price} onChange={setPrice} />
        <label className="flex items-center gap-2 text-xs text-zinc-500">Bought<input type="date" aria-label="Bought on" min="2000-01-01" max={today} className={field} value={on} onChange={(e) => setOn(e.target.value)} /></label>
        <button type="submit" className={primary} disabled={!name.trim() || !grams.trim()}>Add</button>
      </form>
      {before && (
        <p className="mt-2.5 text-sm text-zinc-400">
          You had a {before.name} in {monthLabel(before.bought_on.slice(0, 7))}. <button type="button" className="cursor-pointer text-zinc-200 underline decoration-zinc-600 underline-offset-4 disabled:opacity-40" disabled={!grams.trim()} onClick={() => add(before)}>It is the same coffee</button>, and its label is copied.
        </p>
      )}
      {problem && <p role="alert" className="mt-2.5 text-sm text-zinc-300">{problem}</p>}
    </div>
  )
}

function AddCup({ cups, today, onChange }: { cups: Cup[]; today: string; onChange: Change }) {
  const [drink, setDrink] = useState('')
  const [cafe, setCafe] = useState('')
  const [paid, setPaid] = useState('')
  const [on, setOn] = useState(today)
  const [last, setLast] = useState<number>()
  const [problem, setProblem] = useState<string>()
  const first = useRef<HTMLInputElement>(null)
  const add = () => {
    try {
      const name = cleanLine(drink, MOST_COFFEE.line)
      if (!name) return
      if (!on || on > today || on < '2000-01-01') throw new Error('Choose today or an earlier day.')
      const place = cleanLine(cafe, MOST_COFFEE.line)
      const price_rm = cupPrice(paid)
      onChange((c) => ({ ...c, cups: [...c.cups, { id: letterId('k'), on, drink: name, ...(place && { cafe: place }), ...(price_rm && { price_rm }) }] }))
      setDrink('')
      setPaid('')
      setLast(undefined)
      setProblem(undefined)
      first.current?.focus()
    } catch (error) {
      setProblem((error as Error).message)
    }
  }
  return (
    <div>
      <form aria-label="New cup" className="flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); add() }}>
        <input ref={first} aria-label="Drink" placeholder="Drink, as on the menu" maxLength={MOST_COFFEE.line} autoComplete="off" className={`${field} min-w-48 flex-1`} value={drink} onChange={(e) => setDrink(e.target.value)} />
        <input aria-label="Café" placeholder="Café" maxLength={MOST_COFFEE.line} autoComplete="off" className={`${field} min-w-40 flex-1`} value={cafe} onChange={(e) => setCafe(e.target.value)} />
        <MoneyInput label="Price" placeholder="0.00" value={paid} onChange={setPaid} className="w-32" />
        <input type="date" aria-label="Day" min="2000-01-01" max={today} className={field} value={on} onChange={(e) => setOn(e.target.value)} />
        <button type="submit" className={primary} disabled={!drink.trim()}>Add</button>
      </form>
      <p className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-500">
        {last !== undefined && <span className="text-zinc-300">{rm(Math.round(last * 100))} last time</span>}
        {recentDrinks(cups, 3).map((r) => <button key={`${r.drink}|${r.cafe}`} type="button" className={quiet} onClick={() => { setDrink(r.drink); setCafe(r.cafe ?? ''); setLast(r.last_rm) }}>{r.drink}{r.cafe && `, ${r.cafe}`}</button>)}
      </p>
      {problem && <p role="alert" className="mt-2 text-sm text-zinc-300">{problem}</p>}
    </div>
  )
}

const KINDS: [Kind, string][] = [['bag', 'Bag of beans'], ['cup', 'Café cup']]

/** Without `cafes`, whose file could not be read, only a bag can be added. */
export function AddCoffee({ kind, onKind, bags, cafes, today, onBag, onCafes }: {
  kind: Kind; onKind: (kind: Kind) => void; bags: Bag[]; cafes: Cafes | null; today: string; onBag: (bag: NewBag) => void; onCafes: Change
}) {
  return (
    <div className="mb-10">
      {cafes && (
        <div role="group" aria-label="What to add" className="mb-3 flex gap-1.5">
          {KINDS.map(([id, words]) => <button key={id} type="button" aria-pressed={kind === id} className={kind === id ? toggleOn : toggleOff} onClick={() => onKind(id)}>{words}</button>)}
        </div>
      )}
      {kind === 'cup' && cafes ? <AddCup cups={cafes.cups} today={today} onChange={onCafes} /> : <AddBag bags={bags} today={today} onAdd={onBag} />}
    </div>
  )
}
