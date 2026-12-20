/** Something Claude suggests, with why. It joins the records only when tapped. */
import type { ReactNode } from 'react'
import { demo } from '../../api.ts'
import { quiet } from '../../form.ts'

export function Suggestion({ title, why, firstStep, action, onAdd }: { title: ReactNode; why: string; firstStep?: string; action: string; onAdd: () => void }) {
  return (
    <li className="text-sm leading-relaxed">
      <span className="text-zinc-200">{title}</span>{' '}
      <button type="button" aria-label={action} disabled={demo} className={`${quiet} underline underline-offset-4`} onClick={onAdd}>
        {action.split(':')[0]}
      </button>
      <span className="block text-zinc-500">{why}</span>
      {firstStep && <span className="block text-zinc-500">First step: {firstStep}</span>}
    </li>
  )
}
