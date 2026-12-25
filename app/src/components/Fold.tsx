/**
 * A section folded to one line: its title and a short summary stay in view, the lines open on a tap.
 * Open state is held by the page, so something else (a check) can open it.
 */
import type { ReactNode } from 'react'
import { Icon, type IconName } from './icons.tsx'

export function Fold({ id, title, icon, summary, figure, open, onToggle, children }: {
  id: string
  title: string
  icon?: IconName
  /** What is inside, in a few words: a count and a monthly total. */
  summary?: ReactNode
  /** The answer to the title, shown large on the folded line. */
  figure?: { value: ReactNode; words?: ReactNode | undefined } | undefined
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section id={id} aria-label={title} className="mt-6 scroll-mt-[calc(var(--header,3.5rem)+1rem)]">
      <button
        type="button"
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-4 border-b border-zinc-800/50 pb-2.5 text-left hover:text-zinc-100"
        onClick={onToggle}
      >
        <span className="flex items-center gap-2 text-base font-medium text-zinc-300">
          {icon && <Icon name={icon} />}
          {title}
        </span>
        <span className="flex items-center gap-2 text-xs text-zinc-500">
          {summary}
          {figure && (
            <span className="text-right">
              <span className="block text-2xl font-semibold tabular-nums text-zinc-100 sm:text-3xl">{figure.value}</span>
              {figure.words && <span className="block">{figure.words}</span>}
            </span>
          )}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={open ? 'rotate-180' : ''}>
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>
      {open && <div className="mt-3">{children}</div>}
    </section>
  )
}
