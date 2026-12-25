import type { ReactNode } from 'react'
import { quiet } from '../form.ts'
import { TrashButton } from './rows.tsx'

/** One readable line with delete on hover, and its editor underneath when open. */
export function Entry({ title, detail, end, open, onToggle, onRemove, removeLabel, children }: {
  title: string
  detail: string
  end?: ReactNode
  open: boolean
  onToggle: () => void
  onRemove: () => void
  removeLabel: string
  children: ReactNode
}) {
  return (
    <div className={`rounded-lg ${open ? 'bg-zinc-900' : ''}`}>
      <div className="group flex items-center gap-1 rounded-lg hover:bg-zinc-900">
        <button type="button" aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 py-1.5 text-left" onClick={onToggle}>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-zinc-200">{title}</span>
            {detail && <span className="block truncate text-xs text-zinc-500">{detail}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-zinc-500">{end}</span>
        </button>
        <TrashButton label={removeLabel} onClick={onRemove} />
      </div>
      {open && (
        <div className="space-y-3 px-2 pb-3 pt-1">
          {children}
          <div className="text-right">
            <button type="button" className={quiet} onClick={onToggle}>Done</button>
          </div>
        </div>
      )}
    </div>
  )
}
