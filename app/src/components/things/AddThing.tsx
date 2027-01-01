/** One line to write down a thing: to buy, or already owned. */
import { useRef, useState } from 'react'
import { MOST_THINGS, type Thing } from '../../../../domains/money/things-schemas.ts'
import { cleanLink } from '../../../../domains/money/link.ts'
import { cleanLine, field, letterId, primary, quiet } from '../../form.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { typedRm } from './parts.tsx'

export function AddThing({ today, onAdd }: { today: string; onAdd: (thing: Thing) => void }) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [link, setLink] = useState('')
  const [problem, setProblem] = useState<string>()
  const first = useRef<HTMLInputElement>(null)
  const add = (mine: boolean) => {
    try {
      const clean = cleanLine(name, MOST_THINGS.line)
      if (!clean) return
      const rm = typedRm(price)
      const address = link.trim() ? cleanLink(link) : undefined
      if (address === null) throw new Error('That is not a web address.')
      const base = { id: letterId('t'), name: clean, added_on: today, ...(address && { link: address }) }
      onAdd(
        mine
          ? { ...base, state: 'owned', ...(rm !== undefined && { paid_rm: rm }) }
          : { ...base, state: 'planned', year: Number(today.slice(0, 4)), ...(rm !== undefined && { price_rm: rm, priced_on: today }) },
      )
      setName('')
      setPrice('')
      setLink('')
      setProblem(undefined)
      first.current?.focus()
    } catch (error) {
      setProblem((error as Error).message)
    }
  }
  return (
    <div className="mb-4">
      <form aria-label="New thing" className="flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); add(false) }}>
        <input ref={first} aria-label="What" placeholder="What" maxLength={MOST_THINGS.line} autoComplete="off" className={`${field} min-w-48 flex-1`} value={name} onChange={(e) => setName(e.target.value)} />
        <MoneyInput label="Price" placeholder="0.00" value={price} onChange={setPrice} />
        <input aria-label="Link" placeholder="Link" maxLength={2000} autoComplete="off" className={`${field} min-w-48 flex-1`} value={link} onChange={(e) => setLink(e.target.value)} />
        <button type="submit" className={primary} disabled={!name.trim()}>Add</button>
        <button type="button" className={quiet} disabled={!name.trim()} onClick={() => add(true)}>I already own it</button>
      </form>
      {problem && <p role="alert" className="mt-2.5 text-sm text-zinc-300">{problem}</p>}
    </div>
  )
}
