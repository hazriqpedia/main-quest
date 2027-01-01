/** Brews of one bag worth keeping. Never asked for, and none is ever counted as missing. */
import { useEffect, useRef, useState } from 'react'
import { MOST_COFFEE, type Bag, type Brew } from '../../../../domains/life/coffee-schemas.ts'
import { bestBrew, nextBrew } from '../../../../domains/life/coffee.ts'
import { demo } from '../../api.ts'
import { amount, cleanLine, field, letterId, primary, quiet, show } from '../../form.ts'
import { dayLabel } from '../../format.ts'
import { TrashButton } from '../rows.tsx'
import { Steps } from '../Steps.tsx'
import { Section } from '../ui.tsx'
import { Named } from '../fields.tsx'

const METHODS = ['Espresso', 'V60', 'AeroPress', 'French press', 'Moka pot', 'Cold brew']
const sizes = (brew: Brew) => [brew.grams_in && `${brew.grams_in} g in`, brew.grams_out && `${brew.grams_out} g out`, brew.seconds && `${brew.seconds} s`, brew.grind && `grind ${brew.grind}`, brew.heat_c !== undefined && `${brew.heat_c}°C`].filter(Boolean).join(' · ')

function BrewForm({ start, today, least, onSave, onCancel }: { start: Brew; today: string; least: string; onSave: (brew: Brew) => void; onCancel: () => void }) {
  const [on, setOn] = useState(today)
  const [method, setMethod] = useState(start.method ?? '')
  const [text, setText] = useState({ in: show(start.grams_in), out: show(start.grams_out), seconds: show(start.seconds), grind: start.grind ?? '', heat: show(start.heat_c), note: '' })
  const [rating, setRating] = useState(0)
  const [more, setMore] = useState(Boolean(start.seconds || start.grind || start.heat_c))
  const [problem, setProblem] = useState<string>()
  const box = (key: keyof typeof text, label: string, width = 'w-28') => (
    <Named label={label}><input aria-label={label} inputMode={key === 'grind' ? undefined : 'decimal'} maxLength={MOST_COFFEE.line} autoComplete="off" className={`${field} ${width}`} value={text[key]} onChange={(e) => setText((t) => ({ ...t, [key]: e.target.value }))} /></Named>
  )
  const save = () => {
    try {
      const grams_in = amount(text.in, 'Coffee in') || undefined
      const grams_out = amount(text.out, 'Drink out') || undefined
      const seconds = Math.round(amount(text.seconds, 'Seconds') ?? 0) || undefined
      const heat_c = amount(text.heat, 'Heat')
      if ((grams_in ?? 0) > 500 || (grams_out ?? 0) > 5000 || (heat_c ?? 0) > 100) throw new Error('One of these numbers is too large.')
      if (on < least || on > today) throw new Error('Choose a day since you bought it, up to today.')
      const grind = cleanLine(text.grind, MOST_COFFEE.line)
      const note = cleanLine(text.note, MOST_COFFEE.note)
      const how = cleanLine(method, MOST_COFFEE.line)
      onSave({ id: start.id, on, ...(how && { method: how }), ...(grams_in && { grams_in }), ...(grams_out && { grams_out }), ...(seconds && { seconds }), ...(grind && { grind }), ...(heat_c !== undefined && { heat_c }), ...(rating && { rating }), ...(note && { note }) })
    } catch (error) {
      setProblem((error as Error).message)
    }
  }
  return (
    <form aria-label="New brew" className="mb-4 space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-4" onSubmit={(e) => { e.preventDefault(); save() }}>
      <div className="flex flex-wrap items-end gap-3">
        <Named label="How"><input aria-label="How" list="brew-methods" maxLength={MOST_COFFEE.line} placeholder="Espresso, V60…" className={`${field} w-40`} value={method} onChange={(e) => setMethod(e.target.value)} /></Named>
        <datalist id="brew-methods">{METHODS.map((m) => <option key={m} value={m} />)}</datalist>
        {box('in', 'Coffee in, g')}
        {box('out', 'Drink out, g')}
        <Named label="Day"><input type="date" aria-label="Day" min={least} max={today} className={field} value={on} onChange={(e) => setOn(e.target.value)} /></Named>
        {!more && <button type="button" className={`${quiet} pb-2`} onClick={() => setMore(true)}>+ Time, grind, heat</button>}
      </div>
      {more && <div className="flex flex-wrap gap-3">{box('seconds', 'Seconds')}{box('grind', 'Grind')}{box('heat', 'Heat, °C')}</div>}
      <div className="flex flex-wrap items-center gap-3 text-sm text-zinc-300">How was it? <Steps label="How was it" value={rating} onTap={(n) => setRating(n === rating ? 0 : n)} /> <span className="text-xs text-zinc-500">1 is poor, 5 is great</span></div>
      <input aria-label="Anything to remember?" placeholder="Anything to remember?" maxLength={MOST_COFFEE.note} className={`${field} w-full`} value={text.note} onChange={(e) => setText((t) => ({ ...t, note: e.target.value }))} />
      {problem && <p role="alert" className="text-sm text-zinc-300">{problem}</p>}
      <div className="flex items-center gap-5"><button type="submit" className={primary}>Save brew</button><button type="button" className={quiet} onClick={onCancel}>Cancel</button></div>
    </form>
  )
}

export function Brews({ bag, bags, today, perCup, onChange }: { bag: Bag; bags: Bag[]; today: string; perCup: number; onChange: (change: (bag: Bag) => Bag) => void }) {
  const fresh = () => nextBrew(bag, bags, letterId('w'), today, perCup)
  // From + Brew on the list, whose address ends in /brew.
  const asked = window.location.hash.endsWith('/brew')
  const [start, setStart] = useState<Brew | null>(() => (asked && !demo ? fresh() : null))
  const form = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (window.location.hash.endsWith('/brew')) form.current?.scrollIntoView?.({ block: 'center' })
  }, [])
  /** The address goes back to the bag's own, so a reload does not start another brew. */
  const close = () => {
    setStart(null)
    window.history.replaceState(null, '', `#/coffee/${bag.id}`)
  }
  const best = bestBrew(bag)
  const brews = bag.brews.map((brew, i) => ({ brew, i })).sort((a, b) => b.brew.on.localeCompare(a.brew.on) || b.i - a.i)
  return (
    <Section title="Brews worth keeping" icon="notes" label="Brews" aside={!demo && !start && bag.brews.length < MOST_COFFEE.brews && <button type="button" className={quiet} onClick={() => setStart(fresh())}>+ Brew</button>}>
      {start && <div ref={form}><BrewForm start={start} today={today} least={bag.bought_on} onCancel={close} onSave={(brew) => { onChange((b) => ({ ...b, brews: [...b.brews, brew] })); close() }} /></div>}
      {best && <p className="mb-2 text-sm text-zinc-300">Best so far: {[best.method, sizes(best)].filter(Boolean).join(', ')}</p>}
      {brews.length === 0 && !start && <p className="py-2 text-sm text-zinc-500">Write one down when it is worth repeating.</p>}
      <ul className="divide-y divide-zinc-800">
        {brews.map(({ brew }) => (
          <li key={brew.id} className="group grid grid-cols-[4rem_7rem_minmax(0,1fr)_2.5rem_1.75rem] items-baseline gap-x-3 py-2.5 text-sm">
            <span className="text-xs text-zinc-400">{dayLabel(brew.on)}</span>
            <span className="truncate text-zinc-100">{brew.method ?? 'Brew'}</span>
            <span className="min-w-0 text-zinc-300"><span className="text-xs text-zinc-400">{sizes(brew)}</span>{brew.note && <span className="ml-3">{brew.note}</span>}</span>
            <span className="text-right tabular-nums text-zinc-300">{brew.rating ? <>{brew.rating}<span className="text-zinc-600">/5</span></> : ''}</span>
            {!demo && <TrashButton label={`Delete the brew of ${dayLabel(brew.on)}`} onClick={() => { if (window.confirm('Delete this brew?')) onChange((b) => ({ ...b, brews: b.brews.filter((x) => x.id !== brew.id) })) }} />}
          </li>
        ))}
      </ul>
    </Section>
  )
}
