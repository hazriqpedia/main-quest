/** Short lines the user adds one at a time, with trash on hover. */
import { useState, type ReactNode } from 'react'
import { demo } from '../../api.ts'
import { field, quiet, secondary } from '../../form.ts'
import { TrashButton } from '../rows.tsx'

export function TextList({ items, label, addText, onAdd, onRemove }: {
  items: { id: string; text: ReactNode; plain: string; /** Comes from elsewhere, so it cannot be removed here. */ fixed?: boolean }[]
  label: string
  addText: string
  onAdd: (text: string) => Promise<void>
  onRemove: (id: string) => void
}) {
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  return (
    <div>
      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.id} className="group flex items-center gap-2 text-sm text-zinc-300">
            <span className="min-w-0 flex-1">{item.text}</span>
            {!demo && !item.fixed && <TrashButton label={`Remove ${item.plain}`} onClick={() => onRemove(item.id)} />}
          </li>
        ))}
      </ul>
      {adding ? (
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim()) return setAdding(false)
            onAdd(text.trim()).then(() => setText(''), () => undefined)
          }}
        >
          <input autoFocus aria-label={label} className={`${field} flex-1`} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className={secondary}>Add</button>
          <button type="button" className={quiet} onClick={() => setAdding(false)}>Done</button>
        </form>
      ) : (
        <button type="button" disabled={demo} className={`${quiet} mt-1`} onClick={() => setAdding(true)}>{addText}</button>
      )}
    </div>
  )
}
