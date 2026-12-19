import { useEffect, useState } from 'react'
import { suggestBill } from '../../../domains/money/receipts-match.ts'
import type { Commitment, Receipt, ReceiptsData } from '../../shared.ts'
import { api } from '../api.ts'
import { field, quiet, secondary } from '../form.ts'
import { dayLabel, formatRm, monthLabel } from '../format.ts'
import { Card, Tag } from './ui.tsx'

/**
 * Bills and receipts the email scan found, waiting up to this month. Nothing is counted until the user
 * puts one into a bill here: that only fills in the bill's amount (and ticks it, for a payment made),
 * and This month saves it as if typed. It is marked filed only after that save worked, so a refused
 * save never loses a receipt. A payment made in an earlier month is filed on that month.
 */
export function ReceiptsInbox({
  month,
  bills,
  locked,
  amounts,
  onFile,
}: {
  month: string
  /** The bills due this month, to file a receipt into. */
  bills: Commitment[]
  locked: boolean
  /** What is already entered, by bill, so replacing it is asked first. */
  amounts: Record<string, string>
  /** Puts the amount into the month and saves it now. False when the save was refused. */
  onFile: (receipt: Receipt, bill: Commitment) => Promise<boolean>
}) {
  const [data, setData] = useState<ReceiptsData>()
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<ReceiptsData>('receipts', { month })
      .then(setData)
      .catch((reason: Error) => setError(reason.message))
  }, [month])

  if (!data) return null
  if (data.problem) return <Card className="mb-3 whitespace-pre-wrap text-xs text-zinc-400">The receipts inbox could not be read: {data.problem}</Card>
  if (data.waiting.length === 0) return null

  async function decide(receipt: Receipt, decision: Record<string, string>) {
    const result = await api<{ version: string }>('receipt', { method: 'PUT', body: { id: receipt.id, decision, version: data!.version } })
    setData({ ...data!, version: result.version, waiting: data!.waiting.filter((r) => r.id !== receipt.id) })
    setError(undefined)
  }

  async function file(receipt: Receipt) {
    const bill = bills.find((b) => b.id === (chosen[receipt.id] ?? suggestBill(receipt, bills)))
    if (!bill) return setError('Choose the bill it belongs to first.')
    const before = amounts[bill.id]?.trim()
    if (before && Number(before) !== receipt.amount_rm && !window.confirm(`${bill.name} already has ${before}. Replace it with ${formatRm(receipt.amount_rm)}?`)) return
    setBusy(true)
    try {
      if (!(await onFile(receipt, bill))) return setError('Not filed: the month was not saved. It is still waiting here.')
      await decide(receipt, { status: 'filed', month, commitment_id: bill.id })
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function dismiss(receipt: Receipt) {
    try {
      await decide(receipt, { status: 'dismissed' })
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  return (
    <Card className="mb-3 py-2">
      <h3 className="pb-1 pl-8 pt-1 text-[10px] uppercase tracking-wider text-zinc-500">From your email · {data.waiting.length}</h3>
      {data.waiting.map((receipt) => {
        const value = chosen[receipt.id] ?? suggestBill(receipt, bills) ?? ''
        // Money leaves in the month it is paid, so an earlier payment belongs there, not here.
        const paidIn = receipt.kind === 'paid' && receipt.date.slice(0, 7) < month ? receipt.date.slice(0, 7) : null
        return (
          <div key={receipt.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-zinc-800/40 py-2 pl-8 last:border-0">
            <span className="min-w-0 flex-1 text-sm text-zinc-300">
              <span className="block truncate">{receipt.merchant}{receipt.what && <span className="text-zinc-500"> · {receipt.what}</span>}</span>
              <span className="block text-xs text-zinc-500">
                {receipt.kind === 'paid' ? `paid ${dayLabel(receipt.date)}` : `bill ${dayLabel(receipt.date)}${receipt.due ? `, due ${dayLabel(receipt.due)}` : ''}`}
              </span>
            </span>
            <span className="shrink-0 text-sm tabular-nums text-zinc-300">{formatRm(receipt.amount_rm)}</span>
            {receipt.kind === 'paid' && <Tag>paid</Tag>}
            {paidIn ? (
              <a href={`#/month/${paidIn}`} className="text-xs text-zinc-300 underline">File it on {monthLabel(paidIn)}</a>
            ) : (
              <>
                <select aria-label={`Bill for ${receipt.merchant}`} className={`${field} w-40`} value={value} disabled={locked} onChange={(e) => setChosen({ ...chosen, [receipt.id]: e.target.value })}>
                  <option value="">Choose a bill</option>
                  {bills.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
                <button type="button" className={secondary} disabled={locked || busy || !value} onClick={() => void file(receipt)}>Use</button>
              </>
            )}
            <button type="button" className={quiet} disabled={locked || busy} onClick={() => void dismiss(receipt)}>Not a bill</button>
          </div>
        )
      })}
      {error && <p className="pl-8 pt-1 text-xs text-zinc-300">{error}</p>}
      <p className="pl-8 pt-1 text-xs text-zinc-500">Use puts the amount into that bill{bills.length > 0 ? '' : ' once you add bills in Planning'}. A payment is ticked as paid too.</p>
    </Card>
  )
}
