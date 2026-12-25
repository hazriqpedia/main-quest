import type { ReactNode } from 'react'

/**
 * Main content with a summary that stays in view: a right column on wide screens,
 * a bar along the bottom on narrow ones.
 */
export function WithAside({ children, aside, bar, wide, flow, slim }: {
  children: ReactNode
  aside: ReactNode
  bar?: ReactNode
  /** A roomier column, for graphs. */
  wide?: boolean
  /** A long side column that scrolls with the page, and follows the content on narrow screens. */
  flow?: boolean
  /** With `flow`, a slimmer side column. */
  slim?: boolean
}) {
  if (flow) {
    return (
      <div className={`lg:grid lg:gap-8 ${slim ? 'lg:grid-cols-[minmax(0,1fr)_21rem]' : 'lg:grid-cols-[minmax(0,1fr)_28rem]'}`}>
        <div className="min-w-0">{children}</div>
        <aside className="mt-8 space-y-4 lg:mt-0">{aside}</aside>
      </div>
    )
  }
  return (
    <div className={`lg:grid lg:gap-8 ${wide ? 'lg:grid-cols-[minmax(0,1fr)_28rem]' : 'lg:grid-cols-[minmax(0,1fr)_21rem]'}`}>
      <div className="min-w-0 pb-24 lg:pb-0">{children}</div>
      <aside className="hidden lg:block">
        <div className="sticky top-[calc(var(--header,3.5rem)+1.5rem)] max-h-[calc(100vh-var(--header,3.5rem)-2.5rem)] space-y-4 overflow-y-auto">{aside}</div>
      </aside>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-800/60 bg-[#09090b]/90 px-4 py-2.5 backdrop-blur-md lg:hidden">
        {bar}
      </div>
    </div>
  )
}

export function Figure({ label, value, note, large }: { label: string; value: string; note?: string; large?: boolean }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-zinc-500">{label}</div>
      <div className={`${large ? 'text-2xl' : 'text-lg'} font-semibold tabular-nums`}>{value}</div>
      {note && <div className="text-xs text-zinc-500">{note}</div>}
    </div>
  )
}

/** Saving, Saved, or why not. Polite so screen readers hear it without interruption. */
export function SaveLine({ status }: { status: string }) {
  return (
    <p role="status" className="min-h-4 text-xs text-zinc-500">
      {status}
    </p>
  )
}
