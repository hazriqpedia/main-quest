/** Everything that waits for a tap and has no row of its own. */
import { Children, type ReactElement, type ReactNode } from 'react'
import { Icon } from '../icons.tsx'
import { Card } from '../ui.tsx'

export function ToDo({ children }: { children: ReactNode }) {
  // Keyed by its place among the children, not among those showing: one appearing must not restart the sync below it.
  const items = Children.toArray(children) as ReactElement[]
  if (items.length === 0) return null
  return (
    <section aria-label="To do" className="[&:not(:has(.todo-item:not(:empty)))]:hidden">
      <Card>
        <h2 className="mb-2 flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
          <Icon name="todo" size={13} />
          To do
        </h2>
        <div className="divide-y divide-zinc-800 text-sm">
          {items.map((item) => <div key={item.key} className="todo-item py-2.5 empty:hidden first:pt-0 last:pb-0">{item}</div>)}
        </div>
      </Card>
    </section>
  )
}
