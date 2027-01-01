/** Small controls shared by the coffee pages. */
import { useState } from 'react'
import { ANSWERS, MOST_COFFEE, TASTES, type Answer, type Bag } from '../../../../domains/life/coffee-schemas.ts'
import { daysBetween, stateOf } from '../../../../domains/life/coffee.ts'
import { demo } from '../../api.ts'
import { amount, cleanLine, toggleOff, toggleOn } from '../../form.ts'
import { dayLabel, shortDate } from '../../format.ts'

const ANSWER: Record<'bag' | 'cup', Record<Answer, string>> = {
  bag: { again: 'Buy again', fine: 'Fine', no: 'Not for me' },
  cup: { again: 'Have again', fine: 'Fine', no: 'Not for me' },
}
export const answerWords = (kind: 'bag' | 'cup', answer: Answer) => ANSWER[kind][answer]

export function Judge({ kind, name, answer, onTap }: { kind: 'bag' | 'cup'; name: string; answer: Answer | undefined; onTap: (answer: Answer) => void }) {
  return (
    <span role="group" aria-label={`What you thought of ${name}`} className="flex flex-wrap gap-1.5">
      {ANSWERS.map((a) => <button key={a} type="button" disabled={demo} aria-pressed={answer === a} className={answer === a ? toggleOn : toggleOff} onClick={() => onTap(a)}>{ANSWER[kind][a]}</button>)}
    </span>
  )
}

/** What the user tasted: a short list, and any word of their own. */
export function Tastes({ tastes, onChange }: { tastes: string[]; onChange: (tastes: string[]) => void }) {
  const [own, setOwn] = useState('')
  const all = [...TASTES, ...tastes.filter((t) => !TASTES.some((known) => known === t))]
  const add = () => {
    const typed = cleanLine(own, 40)
    setOwn('')
    if (!typed) return
    const word = TASTES.find((t) => t.toLowerCase() === typed.toLowerCase()) ?? typed
    if (!tastes.some((t) => t.toLowerCase() === word.toLowerCase())) onChange([...tastes, word])
  }
  return (
    <div role="group" aria-label="What you tasted" className="flex flex-wrap items-center gap-1.5">
      {all.map((t) => {
        const on = tastes.includes(t)
        return <button key={t} type="button" disabled={demo || (!on && tastes.length >= MOST_COFFEE.tastes)} aria-pressed={on} className={on ? toggleOn : toggleOff} onClick={() => onChange(on ? tastes.filter((x) => x !== t) : [...tastes, t])}>{t}</button>
      })}
      {!demo && tastes.length < MOST_COFFEE.tastes && (
        <input aria-label="Your own word for the taste" placeholder="+ Your own word" maxLength={40} className="w-32 rounded border border-transparent bg-transparent px-1.5 py-1 text-xs text-zinc-300 placeholder:text-zinc-500 hover:border-zinc-800 focus:border-zinc-600 focus:outline-none" value={own} onChange={(e) => setOwn(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
      )}
    </div>
  )
}

const ago = (days: number) => (days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`)
/** Where a bag is, in words. How long since the roast is a fact; whether that is good is left to the user. */
export function stateWords(bag: Bag, today: string): string {
  const state = stateOf(bag)
  const day = (on: string) => (on.startsWith(today.slice(0, 4)) ? dayLabel(on) : shortDate(on))
  if (state === 'finished') return `Finished ${day(bag.finished_on!)}`
  const roasted = bag.roasted_on && bag.roasted_on <= today ? ` · roasted ${ago(daysBetween(bag.roasted_on, today))}` : ''
  return state === 'open' ? `Open since ${day(bag.opened_on!)}${roasted}` : `Not opened${roasted}`
}

/** RM as saved, or a message when it cannot be. */
export function cupPrice(text: string): number | undefined {
  const value = amount(text, 'Price')
  if (value !== undefined && value > MOST_COFFEE.rm) throw new Error('That price is too large.')
  return value ? Math.round(value * 100) / 100 : undefined
}
