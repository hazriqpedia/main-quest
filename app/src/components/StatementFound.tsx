/** What the statements just added show: the last bill, the next one, loans, and the few things to check. */
import type { StatementFound } from '../../shared.ts'
import { rm } from '../format.ts'
import { CheckFirst } from './CheckFirst.tsx'
import { link } from './planning/words.ts'

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

export function StatementFoundCard({ found, cards, month, onChanged }: {
  found: StatementFound
  cards: { id: string; name: string }[]
  month: string
  onChanged: () => Promise<unknown>
}) {
  if (!found.follows.length && !found.checks.length && !found.loans) return null
  return (
    <section aria-label="What your statements show" className="space-y-2 px-1 text-xs text-zinc-400">
      {found.follows.map(({ card_id, unpaid_sen, decided }) => {
        const parts = [
          unpaid_sen === 0 && 'Last bill paid in full ✓.',
          decided.sen > 0 && `Next bill: at least ${rm(decided.sen)} already decided (${[decided.instalments && count(decided.instalments, 'instalment'), decided.others && count(decided.others, 'subscription')].filter(Boolean).join(' and ')}).`,
        ].filter(Boolean)
        return parts.length ? <p key={card_id}><span className="text-zinc-300">{cards.find((c) => c.id === card_id)?.name}:</span> {parts.join(' ')}</p> : null
      })}
      {found.loans && <p>{found.loans} <a href="#/loans" className={link}>Open Loans</a></p>}
      <CheckFirst checks={found.checks} month={month} onChanged={onChanged} />
    </section>
  )
}
