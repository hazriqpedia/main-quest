/** Small controls of the Things page. */
import { useState } from 'react'
import { MOST_THINGS, type Thing, type Warranty } from '../../../../domains/money/things-schemas.ts'
import { warrantyEnd, withWarranty } from '../../../../domains/money/things.ts'
import { cleanLink } from '../../../../domains/money/link.ts'
import { demo } from '../../api.ts'
import { amount, show, toggleOff, toggleOn } from '../../form.ts'
import { rm, shortDate } from '../../format.ts'
import { Day, Line, Named } from '../fields.tsx'
import { MoneyInput } from '../MoneyInput.tsx'

export const priceOf = (value: number) => rm(Math.round(value * 100))

/** RM as saved, from what was typed. Nothing typed, or 0, is "not known". */
export function typedRm(text: string): number | undefined {
  const value = amount(text, 'Price')
  if (value !== undefined && value > MOST_THINGS.rm) throw new Error('That price is too large.')
  return value ? Math.round(value * 100) / 100 : undefined
}

/** An amount kept on Enter or on leaving. */
export function Amount({ label, value, onSave }: { label: string; value: number | undefined; onSave: (value: number | undefined) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [problem, setProblem] = useState<string>()
  const keep = () => {
    if (draft === null) return
    try {
      onSave(typedRm(draft))
      setDraft(null)
      setProblem(undefined)
    } catch (error) {
      setProblem((error as Error).message)
    }
  }
  return (
    <Named label={label}>
      <span onKeyDown={(e) => { if (e.key === 'Enter') keep() }}>
        <MoneyInput label={label} placeholder="0.00" className="w-full" value={draft ?? show(value)} onChange={setDraft} onTyping={(on) => { if (!on) keep() }} />
      </span>
      {problem && <span role="alert" className="mt-1 block text-xs text-zinc-300">{problem}</span>}
    </Named>
  )
}

/** A web address, without what follows an order around. */
export function LinkField({ value, onSave }: { value: string | undefined; onSave: (value: string | undefined) => void }) {
  const [problem, setProblem] = useState<string>()
  return (
    <div>
      <Line label="Link" value={value} most={2000} placeholder="https://" onSave={(text) => {
        const link = text === undefined ? undefined : cleanLink(text)
        setProblem(link === null ? 'That is not a web address.' : undefined)
        if (link !== null) onSave(link)
      }} />
      {problem && <span role="alert" className="mt-1 block text-xs text-zinc-300">{problem}</span>}
    </div>
  )
}

/** The site's own name as the words, so it is plain where a link goes. */
export function SiteLink({ thing }: { thing: Thing }) {
  if (!thing.link) return null
  const site = new URL(thing.link).hostname.replace(/^www\./, '')
  return (
    <a href={thing.link} target="_blank" rel="noopener noreferrer" aria-label={`${thing.name} at ${site}, opens in a new tab`} className="truncate text-xs text-zinc-400 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100">
      {site}
    </a>
  )
}

const LENGTHS = [12, 24, 36]

export function WarrantyChoice({ thing, onChange }: { thing: Thing; onChange: (thing: Thing) => void }) {
  const w = thing.warranty
  const usual = w?.kind === 'months' && LENGTHS.includes(w.months)
  const [other, setOther] = useState(w !== undefined && w.kind !== 'none' && !usual)
  const end = warrantyEnd(thing)
  const set = (next: Warranty | undefined) => { setOther(false); onChange(withWarranty(thing, next)) }
  const chip = (words: string, on: boolean, tap: () => void, off = false) => (
    <button key={words} type="button" disabled={demo || off} aria-pressed={on} className={`${on ? toggleOn : toggleOff} disabled:opacity-40`} onClick={tap}>{words}</button>
  )
  return (
    <Named label="Warranty">
      <div role="group" aria-label="Warranty" className="flex flex-wrap items-center gap-1.5">
        {chip('None', w?.kind === 'none' && !other, () => set({ kind: 'none' }))}
        {LENGTHS.map((months) => chip(months === 12 ? '1 year' : `${months / 12} years`, !other && w?.kind === 'months' && w.months === months, () => set({ kind: 'months', months }), !thing.bought_on))}
        {chip('Other', other, () => setOther(true))}
      </div>
      {other && (
        <div className="mt-2 flex flex-wrap items-start gap-3">
          {thing.bought_on && (
            <div className="w-24">
              <Line label="Months" value={w?.kind === 'months' ? String(w.months) : undefined} most={3} onSave={(text) => {
                const months = Number(text)
                if (text === undefined) onChange(withWarranty(thing, undefined))
                else if (Number.isInteger(months) && months > 0 && months <= MOST_THINGS.months) onChange(withWarranty(thing, { kind: 'months', months }))
              }} />
            </div>
          )}
          <div className="w-44">
            <Day label="Or ends on" value={w?.kind === 'until' ? w.until : end ?? undefined} least={thing.bought_on} most="2100-12-31" onSave={(until) => onChange(withWarranty(thing, until ? { kind: 'until', until } : undefined))} />
          </div>
        </div>
      )}
      {!thing.bought_on && <p className="mt-1.5 text-xs text-zinc-500">Add the day you bought it to choose years.</p>}
      {end && <p className="mt-1.5 text-xs text-zinc-400">Ends {shortDate(end)}</p>}
    </Named>
  )
}
