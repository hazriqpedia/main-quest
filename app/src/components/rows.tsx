import type { ReactNode } from 'react'

/** Delete: hidden until the row is hovered or focused. Always shown on touch. */
export function TrashButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="shrink-0 cursor-pointer rounded-md p-1.5 text-zinc-500 opacity-0 transition-opacity hover:bg-zinc-800 hover:text-red-400 focus-visible:opacity-100 group-hover:opacity-100 disabled:hidden [@media(hover:none)]:opacity-100"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" />
      </svg>
    </button>
  )
}

/** Ticked means paid. */
export function Check({ checked, onChange, label, disabled, settled, draw }: { checked: boolean; onChange?: (on: boolean) => void; label: string; disabled?: boolean; /** Done, and not by hand: bright, though it cannot be changed. */ settled?: boolean; /** Ticked just now: the tick strokes in. */ draw?: boolean }) {
  if (settled) {
    return (
      <span className="relative block size-4">
        <input type="checkbox" aria-label={label} title={label} checked disabled readOnly className="block size-4 appearance-none rounded-[3px] bg-zinc-100" />
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden className="pointer-events-none absolute inset-0 text-zinc-900"><path d="m3.5 8.5 3 3 6-7" /></svg>
      </span>
    )
  }
  // A tick that can draw itself keeps the same elements ticked or not, so keyboard focus stays on it.
  if (draw) {
    return (
      <span className="relative block size-4">
        <input
          type="checkbox"
          aria-label={label}
          title={label}
          checked={checked}
          disabled={disabled || !onChange}
          onChange={(e) => onChange?.(e.target.checked)}
          className={`block size-4 cursor-pointer disabled:cursor-default disabled:opacity-40 ${checked ? 'appearance-none rounded-[3px] bg-zinc-100' : 'accent-zinc-100'}`}
        />
        {checked && <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.25" aria-hidden className="pointer-events-none absolute inset-0 text-zinc-900"><path className="draw" d="m3.5 8.5 3 3 6-7" /></svg>}
      </span>
    )
  }
  return (
    <input
      type="checkbox"
      aria-label={label}
      title={label}
      checked={checked}
      disabled={disabled || !onChange}
      onChange={(e) => onChange?.(e.target.checked)}
      className="size-4 cursor-pointer accent-zinc-100 disabled:cursor-default disabled:opacity-40"
    />
  )
}

/**
 * One grid for every line on a screen, so ticks, names, amounts and delete buttons line up:
 * [tick] [name] [amount] [delete]
 */
export function Row({
  check,
  children,
  amount,
  trash,
  id,
}: {
  check?: ReactNode
  children: ReactNode
  amount?: ReactNode
  trash?: ReactNode
  id?: string
}) {
  return (
    <div id={id} className="group grid min-h-10 scroll-mt-[calc(var(--header,3.5rem)+2.5rem)] grid-cols-[1.25rem_minmax(0,1fr)_9rem_1.75rem] items-center gap-x-3">
      <span className="flex justify-center">{check}</span>
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-zinc-300">{children}</span>
      <span className="flex justify-end">{amount}</span>
      <span>{trash}</span>
    </div>
  )
}
