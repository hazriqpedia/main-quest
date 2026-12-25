/** A small chart of columns, one reading at a time in its heading: hover, tap, or one tab stop and the arrow keys. */
import { useState, type ReactNode } from 'react'

const STEP: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 }

export function Columns<Item extends { key: string }>({ title, items, read, behind, below, children }: {
  title: string
  items: Item[]
  /** What the column picked says: when, and how much. */
  read: (item: Item) => { when: string; what: string }
  /** Drawn behind the columns, over the same area. */
  behind?: ReactNode
  below?: ReactNode
  children: (item: Item, picked: boolean) => ReactNode
}) {
  const [over, setOver] = useState<number>()
  const [kept, setKept] = useState(items.length - 1)
  const at = Math.min(over ?? kept, items.length - 1)
  const { when, what } = read(items[at]!)
  return (
    <div>
      <p className="flex justify-between gap-3 text-xs">
        <span className="text-zinc-400">{title}</span>
        <span className="text-zinc-500">{when}</span>
      </p>
      <p role="status" className="mb-2 text-sm tabular-nums text-zinc-100">{what}</p>
      <div
        role="group"
        tabIndex={0}
        aria-label={`${title}. Use the arrow keys to read each one.`}
        className="relative flex h-32 gap-0.5 rounded outline-none focus-visible:ring-1 focus-visible:ring-zinc-500 focus-visible:ring-offset-4 focus-visible:ring-offset-zinc-950"
        onPointerLeave={() => setOver(undefined)}
        onKeyDown={(e) => {
          const by = STEP[e.key]
          if (by === undefined) return
          e.preventDefault()
          setOver(undefined)
          setKept(Math.max(0, Math.min(items.length - 1, at + by)))
        }}
      >
        {behind}
        {items.map((item, i) => (
          <span key={item.key} className="relative h-full flex-1 cursor-pointer" onPointerEnter={() => setOver(i)} onClick={() => setKept(i)}>
            {children(item, i === at)}
          </span>
        ))}
      </div>
      {below}
    </div>
  )
}
