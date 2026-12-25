import type { ReactNode } from 'react'
import { Icon, type IconName } from './icons.tsx'

export function Section({
  title,
  icon,
  aside,
  children,
  first,
  label,
  id,
}: {
  title: string
  icon?: IconName
  aside?: ReactNode
  children: ReactNode
  first?: boolean
  /** Names the section as a landmark, for a page with only a few. */
  label?: string
  id?: string
}) {
  return (
    <section id={id} aria-label={label} className={first ? '' : 'mt-8'}>
      <div className="mb-3 flex items-end justify-between gap-4 border-b border-zinc-800/50 pb-2.5">
        <h2 className="flex items-center gap-2 text-base font-medium text-zinc-300">
          {icon && <Icon name={icon} />}
          {title}
        </h2>
        {aside && <div className="text-xs text-zinc-500">{aside}</div>}
      </div>
      {children}
    </section>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-zinc-800/50 bg-zinc-900/50 p-4 ${className}`}>{children}</div>
}

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-zinc-400">
      {children}
    </span>
  )
}

/** A check that needs no action: one line with what it found, open on a tap. */
export function Fold({ title, icon, found, open, children }: { title: string; icon?: IconName; found: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="border-b border-zinc-800/50 py-3">
      <summary className="cursor-pointer text-sm text-zinc-300 hover:text-zinc-100">
        {icon && <Icon name={icon} size={13} className="mr-2 inline text-zinc-400" />}
        {title} <span className="text-zinc-500">· {found}</span>
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  )
}

/** Money went past a limit. One word in red, always beside the figure it is about. */
export function OverTag({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded border border-red-400/50 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-red-400">
      {children}
    </span>
  )
}

/** Colour for the saved share only. The words carry the same meaning without it. */
export const SAVED_TARGET = {
  met: { colour: 'text-green-400', words: 'meets' },
  near: { colour: 'text-amber-400', words: 'close to' },
  far: { colour: 'text-red-400', words: 'below' },
}

/** Ten square segments, rounded down so progress is never overstated. */
export function XpBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div
      className="mt-1.5 flex gap-[3px]"
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className={`h-2.5 flex-1 ${i < Math.floor(percent / 10) ? 'bg-zinc-100' : 'bg-zinc-800'}`} />
      ))}
    </div>
  )
}
