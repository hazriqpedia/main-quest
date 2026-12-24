/** What a card statement shows that your own records did not. */
import { NO_NOTE } from '../../../domains/money/columns.ts'
import type { CardStatement } from '../../shared.ts'
import { dayLabel, rm } from '../format.ts'
import { ReadStatement } from './ReadStatement.tsx'
import { Card, Fold } from './ui.tsx'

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
  const missing = attached.reduce((sum, s) => sum + (s.check?.not_recorded.length ?? 0), 0)
  const unread = attached.filter((s) => !s.check && !s.problem).length
  const absent = attached.flatMap((s) => s.check?.not_on_statement ?? []).sort((a, b) => a.date.localeCompare(b.date))
  // Something to do or to doubt stays in view; a clean check folds away.
  const needsYou = unread > 0 || attached.some((s) => s.problem || (s.check && (!s.check.read_ok || s.check.entered_differs_sen !== null)))
  return (
    <section aria-label="Statement check">
      <Fold title="Card statement check" found={unread > 0 ? `${unread} not read yet` : missing > 0 ? `${missing} not in Belanja` : 'everything is in Belanja'} open={needsYou}>
        {attached.map(({ card_id, card, check, problem }) => {
          const known = check?.shared.filter((l) => l.known) ?? []
          const short = check?.shared.filter((l) => !l.known) ?? []
          const parts = (rows: typeof short) => rows.map((l) => ({ ...l, right: rm(l.others_sen), note: `your part ${rm(l.yours_sen)} of ${rm(l.statement_sen)}` }))
          return (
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
                  <p className="text-sm text-zinc-300">{check.matched === 1 ? '1 payment matches' : `${check.matched} payments match`} what you recorded.</p>
                  {check.entered_differs_sen !== null && (
                    <p className="text-sm text-zinc-200">
                      The amount you typed is {rm(Math.abs(check.entered_differs_sen))} {check.entered_differs_sen > 0 ? 'more' : 'less'} than the statement’s total.
                    </p>
                  )}
                  {check.before_records > 0 && check.records_from && (
                    <p className="text-xs text-zinc-500">
                      {check.before_records} line{check.before_records === 1 ? '' : 's'} from before your records start ({dayLabel(check.records_from)} {check.records_from.slice(0, 4)}) could not be checked.
                    </p>
                  )}
                  <List title="Not in Belanja" why="Online payments and swiped cards are easy to miss. Add what is yours." rows={check.not_recorded.map((l) => ({ ...l, right: rm(l.amount_sen) }))} />
                  <List title="Higher than you recorded" why="Likely someone else’s part. If not, correct it in Belanja." rows={parts(short)} />
                  <List title="Same amount, different name" why="Matched by amount and date only. If one is wrong, the payment listed here is not in Belanja yet." rows={check.by_amount.map((l) => ({ ...l, right: rm(l.amount_sen), note: l.name === NO_NOTE ? 'you recorded no name' : `you recorded “${l.name}”` }))} />
                  <List title="Fees and charges" why="Worth asking the bank about if you paid on time." rows={check.fees.map((l) => ({ ...l, right: rm(l.amount_sen) }))} />
                  <List title="Refunds" why="Money back on the card." rows={check.refunds.map((l) => ({ ...l, right: rm(Math.abs(l.amount_sen)) }))} />
                  <List title="Pay later" why="One repayment covers many plans, so it is compared with Loans and not with Belanja." rows={check.pay_later.map((l) => ({ ...l, right: rm(l.amount_sen) }))} />
                  <List title="Paid for others" why="Belanja already has their part. Nothing to do here." rows={parts(known)} />
                  <List title="Bills in your plan" why="Recognised, nothing to do." rows={check.bills.map((l) => ({ ...l, right: rm(l.amount_sen), note: l.name }))} />
                </>
              )}
            </Card>
          )
        })}
        {absent.length > 0 && (
          <Card>
            <List title="In Belanja, not on any statement" why={unread > 0 ? 'They may be on the statement that is not read yet, or on the next one.' : 'Usually these land on the next statement, or were paid another way.'} rows={absent.map((l) => ({ ...l, right: rm(l.amount_sen) }))} />
          </Card>
        )}
      </Fold>
    </section>
  )
}
