/** What a card statement shows that your own records did not. */
import type { CardStatement } from '../../shared.ts'
import { dayLabel, monthLabel, rm } from '../format.ts'
import { ReadStatement } from './ReadStatement.tsx'
import { Card } from './ui.tsx'

type Row = { date: string; description: string; right: string; note?: string }

function List({ title, why, rows }: { title: string; why: string; rows: Row[] }) {
  if (!rows.length) return null
  return (
    <details className="border-t border-zinc-800/50 pt-3">
      <summary className="cursor-pointer text-sm text-zinc-200 hover:text-zinc-100">{title} · {rows.length}</summary>
      <p className="mt-1 text-xs text-zinc-500">{why}</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map((row, i) => (
          <li key={i} className="flex justify-between gap-3 text-sm">
            <span className="min-w-0 text-zinc-300 [overflow-wrap:anywhere]">
              {row.description}
              <span className="block text-xs text-zinc-500">{dayLabel(row.date)}{row.note && ` · ${row.note}`}</span>
            </span>
            <span className="shrink-0 tabular-nums text-zinc-200">{row.right}</span>
          </li>
        ))}
      </ul>
    </details>
  )
}

export function StatementCheck({ statements, month, onRead }: { statements: CardStatement[]; month: string; onRead: () => void }) {
  const attached = statements.filter((s) => s.attached)
  if (!attached.length) return null
  return (
    <section aria-label="Statement check" className="mt-6">
      <h2 className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Card statement check</h2>
      {attached.map(({ card_id, card, check, problem }) => (
        <Card key={card_id} className="mb-2 space-y-3">
          <p className="text-sm text-zinc-100">
            {card}
            {check && <span className="text-zinc-500"> · {rm(check.total_sen)}</span>}
          </p>
          {problem && <p className="text-xs text-zinc-300">{problem}</p>}
          {!check && !problem && <p className="text-sm text-zinc-500">Attached, not read yet. <ReadStatement month={month} card={card_id} onDone={onRead} /></p>}
          {check && (
            <>
              {!check.read_ok && <p className="text-sm text-zinc-200">The lines read do not add up to the total, so treat this with care. <ReadStatement month={month} card={card_id} label="Read it again" onDone={onRead} /></p>}
              <p className="text-sm text-zinc-300">
                {check.matched === 1 ? '1 purchase matches' : `${check.matched} purchases match`} what you recorded.
                {check.shared.length > 0 && ` ${rm(check.others_sen)} more was paid than you recorded, likely other people’s share.`}
                {check.not_recorded.length > 0 && ` ${rm(check.not_recorded_sen)} is not in Belanja.`}
              </p>
              {check.entered_differs_sen !== null && (
                <p className="text-sm text-zinc-200">
                  The amount you typed is {rm(Math.abs(check.entered_differs_sen))} {check.entered_differs_sen > 0 ? 'more' : 'less'} than the statement’s total.
                </p>
              )}
              {check.before_records > 0 && check.records_from && (
                <p className="text-xs text-zinc-500">
                  {check.before_records} line{check.before_records === 1 ? '' : 's'} from before your records start ({dayLabel(check.records_from)} {monthLabel(check.records_from.slice(0, 7))}) could not be checked.
                </p>
              )}
              <List title="Not in Belanja" why="Online payments and swiped cards are easy to miss. Add what is yours." rows={check.not_recorded.map((l) => ({ ...l, right: rm(l.amount_sen) }))} />
              <List title="Paid for others, or recorded short" why="The statement is higher than what you recorded. If it was not a shared bill, correct it in Belanja." rows={check.shared.map((l) => ({ ...l, right: rm(l.others_sen), note: `you recorded ${rm(l.yours_sen)} of ${rm(l.statement_sen)}` }))} />
              <List title="Fees and charges" why="Worth asking the bank about if you paid on time." rows={check.fees.map((l) => ({ ...l, right: rm(l.amount_sen) }))} />
              <List title="Refunds" why="Money back on the card." rows={check.refunds.map((l) => ({ ...l, right: rm(Math.abs(l.amount_sen)) }))} />
              <List title="Bills from Setup" why="Recognised, nothing to do." rows={check.bills.map((l) => ({ ...l, right: rm(l.amount_sen), note: l.name }))} />
              <List title="In Belanja, not on this statement" why="Usually these land on the next statement, or were paid another way." rows={check.not_on_statement.map((l) => ({ ...l, right: rm(l.amount_sen) }))} />
            </>
          )}
        </Card>
      ))}
    </section>
  )
}
