/** Claude's judgement of one thing that is not a goal row: the weight goal, a habit, a loose learning step. */
import type { LifeView } from '../../../shared.ts'
import { VERDICT_WORDS } from './words.ts'

type Check = LifeView['health']['checks'][number]

export function CheckLine({ checks, about }: { checks: Check[] | undefined; about: string }) {
  const check = checks?.find((c) => c.ref === about)
  if (!check) return null
  return (
    <span className="block text-xs leading-relaxed text-zinc-500">
      Claude: <span className="text-zinc-300">{VERDICT_WORDS[check.verdict]}.</span> {check.judgement}
    </span>
  )
}
