/** Beside the form: what is missing, and a card about you. */
import type { SetupTodo, YouCard as You } from '../../../../domains/home/setup.ts'
import { CardLabel } from '../CardLabel.tsx'
import { Card, XpBar } from '../ui.tsx'

export function ToDo({ items, onOpen }: { items: SetupTodo[]; onOpen: (section: SetupTodo['section']) => void }) {
  if (items.length === 0) return null
  return (
    <section aria-label="To do">
      <Card>
        <CardLabel icon="todo">To do</CardLabel>
        <ul className="divide-y divide-zinc-800">
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" className="w-full cursor-pointer py-1.5 text-left text-sm text-zinc-300 hover:text-zinc-100" onClick={() => onOpen(item.section)}>
                {item.text}
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  )
}

export function YourCard({ you }: { you: You }) {
  const missing = [you.level === null ? 'your birthday' : '', you.employer === null ? 'your current job' : ''].filter(Boolean)
  return (
    <section aria-label="Your card">
      <Card>
        <CardLabel icon="badge">Your card</CardLabel>
        <div className="flex items-baseline gap-4">
          {you.level !== null && (
            <p className="shrink-0 text-3xl font-semibold tabular-nums tracking-tight">
              <span className="text-base text-zinc-500">LV </span>{you.level}
            </p>
          )}
          {you.employer !== null && (
            <p className="min-w-0 text-sm text-zinc-300">
              {you.role ?? 'Working'}
              <span className="block text-xs text-zinc-500">{you.employer} · {you.tenure}</span>
            </p>
          )}
        </div>
        {you.xp !== null && (
          <>
            <XpBar percent={you.xp} label="Way to your next birthday" />
            <p className="mt-1.5 text-xs text-zinc-500">LV {you.level! + 1} in {you.next}</p>
          </>
        )}
        {missing.length > 0 && <p className="mt-2 text-xs text-zinc-500">Add {missing.join(' and ')} to fill this in.</p>}
      </Card>
    </section>
  )
}
