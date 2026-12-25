/** The year's theme, the largest words on the page. Tap to change it; Enter keeps it, Escape does not. */
import { useEffect, useRef, useState } from 'react'
import { themeOf, withTheme } from '../../../../domains/life/goals.ts'
import type { Life } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, toggleOff } from '../../form.ts'
import type { Write } from './useLife.ts'

/** The largest words of a page. Room is kept at the right for the count. */
export const LARGE = 'text-3xl font-semibold leading-tight tracking-tight text-zinc-100 sm:pr-52 sm:text-5xl'

export function Theme({ year, life, write, editable, prompt = false, ideas = [] }: {
  year: number
  life: Life
  write: Write
  editable: boolean
  /** Choosing one is the point of the page now, so the invitation is large. */
  prompt?: boolean
  /** Themes Claude offers, while none is chosen. */
  ideas?: { title: string; why: string }[]
}) {
  const theme = themeOf(life, year)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false
      trigger.current?.focus()
    }
  }, [editing])
  const save = (next: string) => void write((l) => withTheme(l, year, next.trim().slice(0, 200))).catch(() => undefined)
  const close = (keep: boolean, keyboard = false) => {
    refocus.current = keyboard
    setEditing(false)
    if (keep && text.trim() !== (theme ?? '')) save(text)
  }

  if (!editable || demo) return theme ? <p className={LARGE}>{theme}</p> : null
  if (editing) {
    return (
      <input
        autoFocus
        aria-label={`Theme for ${year}`}
        placeholder="A few words for the year"
        maxLength={200}
        className={`${LARGE} w-full border-b border-zinc-700 bg-transparent pb-1 placeholder:text-zinc-700 focus:border-zinc-400 focus:outline-none`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => close(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') close(true, true)
          if (e.key === 'Escape') close(false, true)
        }}
      />
    )
  }
  const open = () => { setText(theme ?? ''); setEditing(true) }
  return (
    <div>
      <button ref={trigger} type="button" aria-label={theme && `Change the theme: ${theme}`} className={theme ? `${LARGE} block cursor-pointer text-left` : prompt ? 'block cursor-pointer text-left text-3xl font-semibold tracking-tight text-zinc-600 hover:text-zinc-400 sm:text-5xl' : `${quiet} underline underline-offset-4`} onClick={open}>
        {theme ?? `Give ${year} a theme`}
      </button>
      {!theme && ideas.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-xs text-zinc-500">Or take one of Claude’s</p>
          <ul className="grid gap-3 sm:grid-cols-3">
            {ideas.map((t) => (
              <li key={t.title}>
                <button type="button" aria-label={`Use theme: ${t.title}`} className="flex size-full cursor-pointer flex-col items-start rounded-xl border border-zinc-800 p-4 text-left hover:border-zinc-500" onClick={() => save(t.title)}>
                  <span className="block text-base font-medium text-zinc-100">{t.title}</span>
                  <span className="mt-1.5 block text-xs leading-relaxed text-zinc-500">{t.why}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {theme && ideas.length > 0 && (
        <details className="mt-2">
          <summary className={quiet}>Other themes from Claude</summary>
          <ul className="mt-2 flex flex-wrap gap-2">
            {ideas.filter((t) => t.title.trim() !== theme).map((t) => (
              <li key={t.title}><button type="button" title={t.why} aria-label={`Use theme: ${t.title}`} className={toggleOff} onClick={() => save(t.title)}>{t.title}</button></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
