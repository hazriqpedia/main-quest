/** What a pull from Belanja would change, in words, before it is saved. */
import type { BelanjaSyncResult } from '../../shared.ts'
import { dayLabel, monthLabel, rm } from '../format.ts'

export function BelanjaFound({ found }: { found: BelanjaSyncResult }) {
  const { diff } = found
  const name = monthLabel(found.month)
  return (
    <>
      <p className="text-zinc-100">Belanja has {found.entries} entries for {name}, counted through {dayLabel(found.through)}.</p>
      <ul className="space-y-1 text-zinc-400">
        <li>
          {found.total_matches
            ? 'The total matches Belanja’s own figure.'
            : `The entries add up to ${rm(found.spending_sen)}; Belanja’s own figure is ${rm(found.belanja_spending_sen)}.`}
          {found.refunds_sen > 0 && ` ${rm(found.refunds_sen)} of refunds are not counted, as with your exports.`}
        </li>
        {found.shared.count > 0 && (
          <li>
            {found.shared.count === 1 ? '1 bill is shared' : `${found.shared.count} bills are shared`}: {rm(found.shared.others_sen)} that others paid or still owe comes off, so you are counted only your part.
            <ul className="mt-1 space-y-0.5 text-zinc-500">
              {found.shared.bills.map((bill) => (
                <li key={`${bill.date}-${bill.note}-${bill.paid_sen}`}>
                  {bill.note.replace(/^apple pay\s*-\s*/i, '') || 'No note'}: you paid {rm(bill.paid_sen)}, your part is {rm(bill.mine_sen)}
                </li>
              ))}
            </ul>
          </li>
        )}
        {!found.shared.ious_checked && <li>Belanja could not say who owes you, so a bill others still owe is counted in full for now.</li>}
        {found.shared.ious_incomplete && <li>Some of what others owe was not listed, so a shared bill may still show in full.</li>}
        {found.shared.unmatched_repayments > 0 && (
          <li>{found.shared.unmatched_repayments === 1 ? 'A repayment names a bill' : `${found.shared.unmatched_repayments} repayments name a bill`} that could not be matched with certainty, so it is not taken off.</li>
        )}
        {found.shared.ambiguous > 0 && <li>{found.shared.ambiguous === 1 ? 'Something owed to you fits' : `${found.shared.ambiguous} things owed to you fit`} more than one bill, so nothing was taken off for it.</li>}
        <li>
          {found.had_export
            ? `Against your export: ${diff.added} to add, ${diff.removed} to drop, ${diff.unchanged} the same.`
            : `${found.purchases} purchases to add.`}
        </li>
        {found.had_export && <li className="text-zinc-500">The old file is kept in history.</li>}
      </ul>
    </>
  )
}
