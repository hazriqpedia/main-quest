import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { quiet } from '../form.ts'

export interface YearChoice {
  year: number
  done: number
  total: number
}

const note = (choice: YearChoice, now: number) =>
  choice.year === now ? 'Now' : choice.year > now ? 'Planning' : choice.total ? `${choice.done} of ${choice.total}` : '·'

/** ‹ year ›, a list of years on click, and [ ] on the keyboard. The same shape as the month picker. */
export function YearPicker({ year, now, choices, onChange }: {
  year: number
  now: number
  /** Every year worth showing, oldest first. */
  choices: YearChoice[]
  onChange: (year: number) => void
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const first = choices[0]?.year ?? now
  const last = choices.at(-1)?.year ?? now

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('input, textarea, select, [contenteditable]') || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === '[' && year > first) onChange(year - 1)
      if (event.key === ']' && year < last) onChange(year + 1)
      if (event.key === 'Escape') setOpen(false)
    }
    const away = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', key)
    document.addEventListener('mousedown', away)
    return () => {
      window.removeEventListener('keydown', key)
      document.removeEventListener('mousedown', away)
    }
  }, [year, first, last, onChange])

  const current = choices.find((c) => c.year === year)
  const picker = (
    <div ref={box} className="relative flex items-center sm:gap-1.5">
      <button type="button" className={`${quiet} px-1.5 py-1 text-base sm:px-2`} aria-label="Previous year" title="Previous year ( [ )" disabled={year <= first} onClick={() => onChange(year - 1)}>
        ‹
      </button>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg px-1 py-1 text-sm font-medium hover:bg-zinc-900 sm:min-w-28 sm:px-2"
        onClick={() => setOpen(!open)}
      >
        <span>{year}</span>
        {year >= now && <span className="hidden text-[10px] font-normal uppercase tracking-wider text-zinc-500 sm:inline">{year === now ? 'Now' : 'Planning'}</span>}
      </button>
      <button type="button" className={`${quiet} px-1.5 py-1 text-base sm:px-2`} aria-label="Next year" title="Next year ( ] )" disabled={year >= last} onClick={() => onChange(year + 1)}>
        ›
      </button>
      {open && (
        <div role="dialog" aria-label="Choose a year" className="absolute right-0 top-10 z-30 w-56 rounded-xl border border-zinc-800 bg-zinc-950 p-2 shadow-lg shadow-black/40">
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {[...choices].reverse().map((c) => (
              <li key={c.year}>
                <button
                  type="button"
                  aria-current={c.year === year ? 'date' : undefined}
                  onClick={() => {
                    onChange(c.year)
                    setOpen(false)
                  }}
                  className={`flex w-full cursor-pointer items-baseline justify-between rounded-lg border px-3 py-1.5 text-sm ${
                    c.year === year ? 'border-zinc-500 text-zinc-100' : 'border-zinc-800/60 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  {c.year}
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500">{note(c, now)}</span>
                </button>
              </li>
            ))}
          </ul>
          {year !== now && current && (
            <button type="button" className="mt-2 w-full cursor-pointer text-xs text-zinc-400 hover:text-zinc-100" onClick={() => { onChange(now); setOpen(false) }}>
              Back to {now}
            </button>
          )}
        </div>
      )}
    </div>
  )

  // Beside the tabs when the page has the slot for it, as the month picker is; otherwise above the content.
  const slot = document.getElementById('picker-slot')
  return slot ? createPortal(picker, slot) : <div className="mb-4 flex justify-end">{picker}</div>
}
