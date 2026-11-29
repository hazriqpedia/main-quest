import { useEffect, useRef, useState } from 'react'
import { addMonths } from '../../../core/month.ts'
import type { MonthStates } from '../../shared.ts'
import { monthLabel } from '../format.ts'
import { quiet, secondary } from '../form.ts'

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function stateLabel(month: string, states: MonthStates, thisMonth: string) {
  if (states[month] === 'closed') return 'Closed'
  if (month > thisMonth) return 'Upcoming'
  if (states[month] === 'open') return 'Open'
  return month === thisMonth ? 'Open' : ''
}

/** ‹ month ›, a year grid on click, and [ ] on the keyboard. */
export function MonthPicker({
  month,
  thisMonth,
  states,
  onChange,
}: {
  month: string
  thisMonth: string
  states: MonthStates
  onChange: (month: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(Number(month.slice(0, 4)))
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      const typing = target?.closest('input, textarea, select, [contenteditable]')
      if (typing || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === '[') onChange(addMonths(month, -1))
      if (event.key === ']') onChange(addMonths(month, 1))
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
  }, [month, onChange])

  const label = stateLabel(month, states, thisMonth)

  return (
    <div ref={box} className="relative flex items-center sm:gap-1.5">
      <button type="button" className={`${quiet} px-1.5 py-1 text-base sm:px-2`} aria-label="Previous month" title="Previous month ( [ )" onClick={() => onChange(addMonths(month, -1))}>
        ‹
      </button>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="flex cursor-pointer whitespace-nowrap sm:min-w-36 items-center justify-center gap-2 rounded-lg px-1 py-1 sm:px-2 text-sm font-medium hover:bg-zinc-900"
        onClick={() => {
          setYear(Number(month.slice(0, 4)))
          setOpen(!open)
        }}
      >
        <span className="sm:hidden">{monthLabel(month, 'short')}</span>
        <span className="hidden sm:inline">{monthLabel(month)}</span>
        {label && <span className="hidden text-[10px] font-normal uppercase tracking-wider text-zinc-500 sm:inline">{label}</span>}
      </button>
      <button type="button" className={`${quiet} px-1.5 py-1 text-base sm:px-2`} aria-label="Next month" title="Next month ( ] )" onClick={() => onChange(addMonths(month, 1))}>
        ›
      </button>

      {open && (
        <div role="dialog" aria-label="Choose a month" className="absolute right-0 top-10 z-30 w-72 rounded-xl border border-zinc-800 bg-zinc-950 p-3 shadow-lg shadow-black/40">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" className={`${secondary} px-2.5`} aria-label="Previous year" onClick={() => setYear(year - 1)}>‹</button>
            <span className="text-sm text-zinc-300">{year}</span>
            <button type="button" className={`${secondary} px-2.5`} aria-label="Next year" onClick={() => setYear(year + 1)}>›</button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {NAMES.map((name, i) => {
              const value = `${year}-${String(i + 1).padStart(2, '0')}`
              const state = stateLabel(value, states, thisMonth)
              return (
                <button
                  key={value}
                  type="button"
                  aria-current={value === month ? 'date' : undefined}
                  onClick={() => {
                    onChange(value)
                    setOpen(false)
                  }}
                  className={`cursor-pointer rounded-lg border px-2 py-1.5 text-left text-sm ${
                    value === month ? 'border-zinc-500 text-zinc-100' : 'border-zinc-800/60 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  {name}
                  <span className="block text-[10px] uppercase tracking-wider text-zinc-500">
                    {value === thisMonth ? 'Now' : state === 'Upcoming' ? '' : state || '·'}
                  </span>
                </button>
              )
            })}
          </div>
          {month !== thisMonth && (
            <button type="button" className="mt-2 w-full cursor-pointer text-xs text-zinc-400 hover:text-zinc-100" onClick={() => { onChange(thisMonth); setOpen(false) }}>
              Back to {monthLabel(thisMonth)}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
