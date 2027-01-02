/** Beside the list: what is missing, where pay goes, and a few facts the rows do not say. */
import { useState } from 'react'
import { outOfPay, type LoanTask } from '../../../../domains/money/loans-words.ts'
import type { Loans } from '../../../../domains/money/loans.ts'
import type { Commitment, LoanCheck, LoanFix } from '../../../shared.ts'
import { quiet } from '../../form.ts'
import { rm } from '../../format.ts'
import { CardLabel } from '../CardLabel.tsx'
import { KeyRow, MORE, Pie, REST, SLICES, type Part } from '../Pie.tsx'
import { link } from '../planning/words.ts'
import { Card } from '../ui.tsx'

const named = (names: string[]) => (names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.join(', '))

export function ToDoCard({ tasks, fixes, onOpen, onUpdate, onFine, updated, onUndo }: {
  tasks: LoanTask[]
  /** Loans the card statements have another way, or can fill in. */
  fixes: LoanCheck[]
  onOpen: (id: string) => void
  onUpdate: (fixes: LoanFix[]) => void
  onFine: ((check: LoanCheck) => void) | undefined
  /** Names just updated from the statements. */
  updated: string[] | undefined
  onUndo: () => void
}) {
  const wrong = fixes.filter((c) => c.verdict === 'differs')
  const fills = fixes.flatMap((c) => (c.fix!.fills ? [c.fix!] : []))
  if (!tasks.length && !fixes.length && !updated) return null
  return (
    <Card>
      <section aria-label="To do">
        <CardLabel icon="todo">To do</CardLabel>
        <ul className="divide-y divide-zinc-800/50 text-sm text-zinc-300 [&>li]:py-2 [&>li:first-child]:pt-0 [&>li:last-child]:pb-0">
          {updated && (
            <li className="flex items-baseline justify-between gap-3 text-xs text-zinc-400">
              <span role="status">✓ Updated: {named(updated)}</span>
              <button type="button" className={quiet} onClick={onUndo}>Undo</button>
            </li>
          )}
          {wrong.map((check) => (
            <li key={check.id}>
              <p>{check.fix!.name}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{check.why}</p>
              <p className="mt-1 flex gap-4">
                <button type="button" className={`${link} text-xs`} aria-label={`Update ${check.fix!.name}`} onClick={() => onUpdate([check.fix!])}>Update</button>
                {onFine && <button type="button" className={quiet} aria-label={`It’s fine: ${check.fix!.name}`} onClick={() => onFine(check)}>It’s fine</button>}
              </p>
            </li>
          ))}
          {fills.length > 0 && (
            <li>
              <button type="button" className={`${link} text-left`} onClick={() => onUpdate(fills)}>Fill in what your card statement knows: {named(fills.map((f) => f.name))}</button>
            </li>
          )}
          {tasks.map((task) => (
            <li key={task.code}>
              {task.id ? (
                <button type="button" className={`${link} text-left`} onClick={() => onOpen(task.id!)}>{task.words}</button>
              ) : (
                <a href="#/setup" className={link}>{task.words}</a>
              )}
            </li>
          ))}
        </ul>
      </section>
    </Card>
  )
}

export function OutOfPay({ loans, cards, saved }: {
  loans: Loans
  cards: { id: string; name: string }[]
  /** Every loan line in the order it was added, so a payee keeps its colour. */
  saved: Commitment[]
}) {
  const [at, setAt] = useState<string>()
  const split = outOfPay(loans, cards, saved)
  if (!split) return null
  const parts: Part[] = split.lenders.map((l) => ({ key: l.key, name: l.label, size: l.sen, pct: l.pct, colour: l.slot === null ? MORE : SLICES[l.slot]! }))
  const rest: Part = { key: 'rest', name: 'Everything else', size: split.rest_sen, pct: split.rest_pct, colour: REST }
  // Too thin to draw: then the rows are a plain sum, not a key to nothing.
  const keyed = split.pie ? { at, onAt: setAt } : {}
  return (
    <Card>
      <section aria-label="Out of your pay">
        <CardLabel icon="budget">Out of your pay</CardLabel>
        {split.pie && (
          <Pie label="Loans out of take-home" parts={[...parts, rest]} at={at} onAt={setAt}>
            {loans.share_pct !== null && <><span className="text-2xl font-semibold tabular-nums text-zinc-100">{loans.share_pct}%</span>to loans</>}
          </Pie>
        )}
        <dl className="text-sm text-zinc-400" onPointerLeave={() => setAt(undefined)}>
          <KeyRow name="Take-home" value={rm(split.pay_sen)} {...keyed} />
          {parts.map((part) => <KeyRow key={part.key} name={part.name} value={rm(part.size)} part={split.pie ? part : undefined} {...keyed} />)}
          <div className="mt-1 border-t border-zinc-800 pt-1">
            <KeyRow name="For everything else" value={rm(split.rest_sen)} part={split.pie ? rest : undefined} {...keyed} className="text-zinc-100" />
          </div>
        </dl>
      </section>
    </Card>
  )
}

export function Facts({ facts }: { facts: string[] }) {
  if (!facts.length) return null
  return (
    <Card>
      <section aria-label="Worth knowing">
        <CardLabel icon="idea">Worth knowing</CardLabel>
        <ul className="space-y-2 text-sm text-zinc-300">{facts.map((fact) => <li key={fact}>{fact}</li>)}</ul>
      </section>
    </Card>
  )
}
