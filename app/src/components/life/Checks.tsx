/** Claude's judgement of each goal: verdict, where it stands, whether it makes sense, the next step. */
import type { Life, LifeView } from '../../../shared.ts'
import { Tag } from '../ui.tsx'
import { ASK_ABOUT, NEEDS_LOOK, VERDICT_WORDS } from './words.ts'

type Check = LifeView['goals']['checks'][number]

/** The name comes from your records, never from what was written about it. */
function nameOf(ref: string, life: Life): string | null {
  const goal = life.goals.find((g) => g.id === ref)
  if (goal) return goal.title
  if (ref === 'weight_goal') return life.health.weight_goal ? `Weight goal: ${life.health.weight_goal.target_kg} kg` : null
  return life.health.habits.find((h) => h.id === ref)?.title ?? life.learning.find((l) => l.id === ref)?.title ?? null
}

export const known = (checks: Check[], life: Life) => checks.filter((c) => nameOf(c.ref, life) !== null)

export function Checks({ checks, life }: { checks: Check[]; life: Life }) {
  return (
    <ul className="divide-y divide-zinc-800/50">
      {known(checks, life).map((check) => {
        const name = nameOf(check.ref, life)!
        return (
          <li key={check.ref} className="space-y-1 py-3 text-sm leading-relaxed first:pt-0 last:pb-0">
            <p className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-zinc-100">{name}</span>
              <span className={NEEDS_LOOK.includes(check.verdict) ? 'rounded border border-zinc-300 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-zinc-100' : ''}>
                {NEEDS_LOOK.includes(check.verdict) ? VERDICT_WORDS[check.verdict] : <Tag>{VERDICT_WORDS[check.verdict]}</Tag>}
              </span>
            </p>
            <p className="text-zinc-500">{check.now}</p>
            <p className="text-zinc-300">{check.judgement}</p>
            <p className="flex items-baseline justify-between gap-4 text-zinc-200">
              <span>{check.next && <><span className="text-zinc-500">Next: </span>{check.next}</>}</span>
              <a
                href="#/ask"
                aria-label={`Ask about ${name}`}
                className="shrink-0 text-xs text-zinc-500 hover:text-zinc-200"
                onClick={() => sessionStorage.setItem(ASK_ABOUT, `About “${name}”: `)}
              >
                Ask →
              </a>
            </p>
          </li>
        )
      })}
    </ul>
  )
}
