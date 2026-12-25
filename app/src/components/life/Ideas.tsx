/** Goals Claude suggests, beside the free places: the title first, the reason and steps on a tap. */
import { addSuggested } from '../../../../domains/life/goals.ts'
import type { LifeData, LifeView } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, shortMonth, today } from '../../form.ts'
import { Tag } from '../ui.tsx'
import type { Write } from './useLife.ts'
import { AREA } from './words.ts'

export type Idea = LifeView['goals']['suggested'][number]
const MAX_IDEAS = 3

/** Ideas for one year that are not among its goals already, by any name they have had. */
export function ideasFor(data: LifeData, year: number): Idea[] {
  const now = Number(data.today.slice(0, 4))
  const own = data.year_views[year]?.view
  // One source at a time: the year's own draft while it is planned, the life review once it runs.
  const from = year > now ? (own?.suggested ?? data.view?.goals.suggested) : (data.view?.goals.suggested ?? own?.suggested)
  const key = (title: string) => title.trim().toLowerCase()
  const taken = new Set(data.life.goals.filter((g) => g.year === year).flatMap((g) => [key(g.title), ...(g.renamed_from ? [key(g.renamed_from)] : [])]))
  return (from ?? []).filter((s) => s.year === year && !taken.has(key(s.title))).slice(0, MAX_IDEAS)
}

export function Ideas({ ideas, year, full, write }: { ideas: Idea[]; year: number; /** No free place: it goes to Someday. */ full: boolean; write: Write }) {
  const action = full ? '+ Add to Someday' : `+ Add to ${year}`
  return (
    <ul className="divide-y divide-zinc-800/50">
      {ideas.map((s) => {
        const steps = s.steps?.length ? s.steps : s.first_step ? [s.first_step] : []
        return (
          <li key={s.title} className="py-2 text-sm">
            <div className="flex items-start justify-between gap-4">
              <details className="min-w-0 flex-1">
                <summary className="cursor-pointer text-zinc-200 hover:text-zinc-100">{s.title} <Tag>{AREA[s.area]}</Tag></summary>
                <div className="mt-1 space-y-1 pl-4 leading-relaxed text-zinc-400">
                  <p>{s.why}</p>
                  {steps.length > 0 && <ol className="list-decimal pl-5">{steps.map((step) => <li key={step}>{step}</li>)}</ol>}
                  {s.by && <p className="text-xs text-zinc-500">Done by {shortMonth(s.by)}</p>}
                </div>
              </details>
              <button
                type="button"
                aria-label={`${action}: ${s.title}`}
                disabled={demo}
                className={`${quiet} shrink-0 pt-0.5 underline underline-offset-4`}
                onClick={() => void write((life) => addSuggested(life, s, crypto.randomUUID(), { setOn: today(), full }).life).catch(() => undefined)}
              >
                {action}
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
