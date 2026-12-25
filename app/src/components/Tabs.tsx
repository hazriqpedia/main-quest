/**
 * Tabs for a few groups of equal weight that are read one at a time. Every panel keeps its place, so
 * changing tab never moves the page. Not for figures that explain each other: those stay in view.
 */
import { useId, useRef, useState, type ReactNode } from 'react'

export interface Tab {
  id: string
  title: string
  count?: number
  content: ReactNode
}

export function Tabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  const base = useId()
  const [chosen, setChosen] = useState(tabs[0]?.id)
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({})
  const at = Math.max(0, tabs.findIndex((t) => t.id === chosen))
  const go = (index: number) => {
    const next = tabs[(index + tabs.length) % tabs.length]!
    setChosen(next.id)
    buttons.current[next.id]?.focus()
  }
  const KEYS: Record<string, () => void> = { ArrowRight: () => go(at + 1), ArrowLeft: () => go(at - 1), Home: () => go(0), End: () => go(tabs.length - 1) }
  if (tabs.length === 0) return null
  return (
    <div>
      <div role="tablist" aria-label={label} className="flex gap-6 border-b border-zinc-800/50">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => { buttons.current[t.id] = el }}
            type="button"
            role="tab"
            id={`${base}-${t.id}`}
            aria-selected={i === at}
            aria-controls={`${base}-${t.id}-panel`}
            tabIndex={i === at ? 0 : -1}
            className={`-mb-px cursor-pointer border-b py-2.5 text-sm outline-none focus-visible:text-white focus-visible:ring-1 focus-visible:ring-zinc-500 ${i === at ? 'border-zinc-100 text-zinc-100' : 'border-transparent text-zinc-500 hover:text-zinc-200'}`}
            onClick={() => setChosen(t.id)}
            onKeyDown={(e) => {
              const act = KEYS[e.key]
              if (!act) return
              e.preventDefault()
              act()
            }}
          >
            {t.title}
            {t.count !== undefined && <span className="ml-1.5 text-xs text-zinc-500">{t.count}</span>}
          </button>
        ))}
      </div>
      <div className="grid pt-5">
        {tabs.map((t, i) => (
          <div key={t.id} role="tabpanel" id={`${base}-${t.id}-panel`} aria-labelledby={`${base}-${t.id}`} inert={i !== at} aria-hidden={i !== at} className={`col-start-1 row-start-1 min-w-0 ${i === at ? '' : 'invisible'}`}>
            {t.content}
          </div>
        ))}
      </div>
    </div>
  )
}
