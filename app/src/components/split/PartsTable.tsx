/**
 * Everything on a bill, one column for each person. The totals sit under the names and stay in view.
 * Up to eight people fit the page; more, or a narrow window, scrolls sideways with the item names in place.
 */
import { Fragment, useEffect, useRef, useState } from 'react'
import type { Split, SplitItem, SplitReceipt } from '../../../../domains/money/schemas.ts'
import { priceSen, shareSen, type BillSums, type ReceiptSums } from '../../../../domains/money/split.ts'
import { quiet } from '../../form.ts'
import { formatRm, rm } from '../../format.ts'
import { TrashButton } from '../rows.tsx'
import { evenly, hasAmounts, isBlank, MOST, newFriend, newItem, newReceipt, personName, receiptName, withItem, withoutFriend, withReceipt, withShare, type Edit } from './edit.ts'
import { EvenSplit } from './EvenSplit.tsx'
import { AmountInput, NameInput, PercentInput } from './inputs.tsx'

/** "1,250.40", "−2.00", or a dash for nothing. */
const cell = (sen: number) => (sen === 0 ? '–' : formatRm(sen / 100).replace('-', '−'))
const focusOn = (id: string | undefined) => document.querySelector<HTMLElement>(`[data-focus-id="${id}"]`)?.focus()
/** The item names stay in place while the rest scrolls sideways. */
const FIXED = 'sticky left-0 z-10 bg-[#09090b]'
/** The line under the totals, drawn inside the cells: a table's own border does not stay with a row that sticks. */
const RULE = '[&>*]:shadow-[inset_0_-1px_0_#3f3f46]'
const FIGURE = 'px-3 py-1.5 text-right text-sm tabular-nums'

/** What the receipt comes to, kept up to date until the paper's own total is typed; then whether the two match. */
function PrintedTotal({ name, sums, onSave }: { name: string; sums: ReceiptSums; onSave: (rm: number) => void }) {
  const off = sums.difference_sen
  /** Started again when the button empties it, and never while someone types in it. */
  const [emptied, setEmptied] = useState(0)
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-xs text-zinc-500">
      {sums.state === 'does_not' && off !== null && (
        <>
          <span className="text-zinc-300">
            <span className="font-medium text-red-400">{off > 0 ? `${rm(off)} short.` : `${rm(-off)} too much.`}</span>
            {off > 0 ? ' Missing an item or tax?' : ' Missing a discount? Type it with a minus.'}
          </span>
          {sums.total_sen > 0 && <button type="button" className={`${quiet} underline decoration-zinc-700 underline-offset-4`} onClick={() => { onSave(0); setEmptied((n) => n + 1) }}>Use {rm(sums.total_sen)}</button>}
        </>
      )}
      {sums.state === 'adds_up' && <span className="text-zinc-300">✓ Adds up{off ? `, ${Math.abs(off)} sen apart` : ''}</span>}
      {sums.state === 'not_checked' && <span>Added up for you. Type the printed total to check it.</span>}
      <span className="flex items-center gap-2">
        Total on the receipt
        <AmountInput key={emptied} boxed sen={sums.printed_sen ?? 0} placeholder={sums.total_sen === 0 ? '0.00' : cell(sums.total_sen)} className={sums.state === 'not_checked' ? 'placeholder:text-zinc-300!' : ''} label={`Total on the receipt, ${name}`} onSave={(sen) => onSave((sen ?? 0) / 100)} />
      </span>
    </div>
  )
}

export function PartsTable({ bill, sums, you, edit }: { bill: Split; sums: BillSums; you: number | null; edit: Edit }) {
  const [folded, setFolded] = useState<string[]>([])
  /** The item whose price is open. `chain`: reached with Enter from its name, so the next item follows. */
  const [splitting, setSplitting] = useState<{ item: string; chain: boolean }>()
  const focusNext = useRef<string>(undefined)
  const { friends, receipts } = bill
  const columns = friends.length + 3
  const width = Math.round(Math.min(160, Math.max(84, 660 / friends.length)))

  // A new row is focused once it is on the page.
  useEffect(() => {
    if (!focusNext.current) return
    focusOn(focusNext.current)
    focusNext.current = undefined
  })

  const addPerson = () => {
    const friend = newFriend()
    focusNext.current = friend.id
    edit((b) => ({ ...b, friends: [...b.friends, friend] }))
  }
  const addReceipt = () => {
    const receipt = newReceipt()
    focusNext.current = receipt.id
    edit((b) => ({ ...b, receipts: [...b.receipts, receipt] }))
  }
  const addItem = (receipt: SplitReceipt) => {
    if (receipt.items.length >= MOST.items) return
    const item = newItem()
    focusNext.current = item.id
    edit((b) => withReceipt(b, receipt.id, (r) => ({ ...r, items: [...r.items, item] })))
  }
  /** On to the next item's name, or a new one after the last. */
  const nextItem = (receipt: SplitReceipt, index: number) => {
    const next = receipt.items[index + 1]
    if (!next) return addItem(receipt)
    focusOn(next.id)
  }
  const removePerson = (index: number) => {
    const friend = friends[index]!
    if (hasAmounts(bill, friend.id) && !window.confirm(`Remove ${personName(friend, index)} and their amounts?`)) return
    edit((b) => withoutFriend(b, friend.id))
  }
  const removeReceipt = (receipt: SplitReceipt, index: number) => {
    if (receipt.items.some((i) => !isBlank(i)) && !window.confirm(`Remove ${receiptName(receipt, index)} and its items?`)) return
    edit((b) => ({ ...b, receipts: b.receipts.filter((r) => r.id !== receipt.id) }))
  }

  const itemRow = (receipt: SplitReceipt, item: SplitItem, index: number) => {
    const name = item.name.trim() || `Item ${index + 1}`
    const price = priceSen(item)
    const open = splitting?.item === item.id
    /** On to the next item, or back to the price it was opened from. */
    const close = (onwards: boolean) => {
      setSplitting(undefined)
      if (onwards) nextItem(receipt, index)
      else focusNext.current = `price-${item.id}`
    }
    const remove = () => {
      if (!isBlank(item) && !window.confirm(`Remove ${name}?`)) return
      edit((b) => withReceipt(b, receipt.id, (r) => ({ ...r, items: r.items.filter((i) => i.id !== item.id) })))
    }
    return (
      <Fragment key={item.id}>
        <tr className="group border-b border-zinc-800/50">
          <td className={`${FIXED} py-0.5 pl-5`}>
            <NameInput
              value={item.name}
              label={`Name of item ${index + 1}`}
              placeholder="Item"
              focusId={item.id}
              onSave={(next) => edit((b) => withItem(b, receipt.id, item.id, (i) => ({ ...i, name: next })))}
              onEnter={() => (price === 0 ? setSplitting({ item: item.id, chain: true }) : nextItem(receipt, index))}
            />
          </td>
          <td className="py-0.5 text-right">
            <button
              type="button"
              data-focus-id={`price-${item.id}`}
              aria-expanded={open}
              aria-label={price === 0 ? `Price of ${name}` : `Price of ${name}, ${rm(price)}. Split it evenly`}
              title="Type the price and split it evenly"
              className={`w-full cursor-pointer rounded-md border border-transparent px-[11px] py-1 text-right text-sm tabular-nums hover:border-zinc-800 hover:text-zinc-100 ${price === 0 ? 'text-zinc-500' : 'text-zinc-300'}`}
              onClick={() => setSplitting(open ? undefined : { item: item.id, chain: false })}
            >
              {price === 0 ? 'Price' : cell(price)}
            </button>
          </td>
          {friends.map((f, i) => (
            <td key={f.id} className="py-0.5 pl-1">
              <AmountInput
                sen={shareSen(item, f.id)}
                label={`${name}, ${personName(f, i)}`}
                className="pr-[11px]"
                onSave={(sen) => edit((b) => withItem(b, receipt.id, item.id, (it) => withShare(it, f.id, sen)))}
                onTab={() => {
                  // Only after an item with something in it, or Tab could never leave the table.
                  if (i !== friends.length - 1 || index !== receipt.items.length - 1 || isBlank(item)) return false
                  addItem(receipt)
                  return true
                }}
              />
            </td>
          ))}
          <td className="py-0.5 text-right">
            <TrashButton label={`Remove ${name}`} onClick={remove} />
          </td>
        </tr>
        {open && (
          <tr className="border-b border-zinc-800/50 bg-zinc-900/50">
            <td colSpan={columns} className="py-3 pl-6 pr-3">
              <EvenSplit
                friends={friends}
                item={item}
                onApply={(sen, people) => {
                  edit((b) => withItem(b, receipt.id, item.id, (i) => evenly(i, sen, people)))
                  close(splitting.chain)
                }}
                onSkip={() => close(splitting.chain)}
                onCancel={() => close(false)}
              />
            </td>
          </tr>
        )}
      </Fragment>
    )
  }

  // Inside a box that scrolls, the names can only stay in view within that box, so it is no taller than the window.
  const box = friends.length <= 7 ? 'max-lg:overflow-auto max-lg:max-h-[calc(100vh-5rem)]' : friends.length === 8 ? 'max-xl:overflow-auto max-xl:max-h-[calc(100vh-5rem)]' : 'overflow-auto max-h-[calc(100vh-5rem)]'
  const top = friends.length <= 7 ? 'top-0 lg:top-[var(--header)]' : friends.length === 8 ? 'top-0 xl:top-[var(--header)]' : 'top-0'

  return (
    <>
      <div className={box}>
        <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: 200 + 88 + 72 + friends.length * width }}>
          <colgroup>
            <col />
            <col style={{ width: 88 }} />
            {friends.map((f) => <col key={f.id} style={{ width }} />)}
            <col style={{ width: 72 }} />
          </colgroup>
          <thead className={`sticky z-[15] bg-[#09090b] ${top}`}>
            <tr>
              <td className={FIXED} />
              <th scope="col" className="px-3 pt-1 text-right text-xs font-normal text-zinc-500">Price</th>
              {friends.map((f, i) => (
                <th key={f.id} scope="col" className="group relative pl-1 pt-1 font-medium">
                  <NameInput
                    value={f.name}
                    resting={i !== you ? f.name : width < 120 ? 'You' : `${f.name} (you)`}
                    label={`Name of person ${i + 1}`}
                    placeholder={`Person ${i + 1}`}
                    focusId={f.id}
                    className="truncate pr-[11px] text-right"
                    onSave={(name) => edit((b) => ({ ...b, friends: b.friends.map((x) => (x.id === f.id ? { ...x, name } : x)) }))}
                  />
                  {friends.length > 1 && <span className="absolute -top-3 right-0"><TrashButton label={`Remove ${personName(f, i)}`} onClick={() => removePerson(i)} /></span>}
                </th>
              ))}
              <td className="pt-1 text-right">
                {friends.length < MOST.people && <button type="button" className={quiet} onClick={addPerson}>+ Person</button>}
              </td>
            </tr>
            <tr className={RULE}>
              <th scope="row" className={`${FIXED} pb-2.5 pt-1 text-sm font-medium text-zinc-300`}>Total (RM)</th>
              <td className="px-3 pb-2.5 pt-1 text-right text-sm font-medium tabular-nums text-zinc-100">{cell(sums.total_sen)}</td>
              {friends.map((f, i) => <td key={f.id} data-testid={`total-${i}`} className="px-3 pb-2.5 pt-1 text-right text-base font-semibold tabular-nums text-zinc-100">{cell(sums.parts_sen[i]!)}</td>)}
              <td />
            </tr>
          </thead>
          <tbody>
            {receipts.map((receipt, n) => {
              const own = sums.receipts[n]!
              const name = receiptName(receipt, n)
              const open = !folded.includes(receipt.id)
              return (
                <Fragment key={receipt.id}>
                  <tr className="group border-b border-zinc-800">
                    <td colSpan={columns} className="pb-1.5 pt-6">
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" aria-expanded={open} aria-label={`${open ? 'Fold' : 'Open'} ${name}`} className="cursor-pointer p-1 text-zinc-500 hover:text-zinc-200" onClick={() => setFolded(open ? [...folded, receipt.id] : folded.filter((id) => id !== receipt.id))}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={open ? '' : '-rotate-90'}><path d="m6 9 6 6 6-6" /></svg>
                        </button>
                        <span className="min-w-40 flex-1 font-medium">
                          <NameInput value={receipt.name} label={`Name of receipt ${n + 1}`} placeholder={`Receipt ${n + 1}, e.g. Dinner`} focusId={receipt.id} onSave={(next) => edit((b) => withReceipt(b, receipt.id, (r) => ({ ...r, name: next })))} onEnter={() => focusOn(receipt.items[0]?.id)} />
                        </span>
                        <PrintedTotal name={name} sums={own} onSave={(expectedTotal) => edit((b) => withReceipt(b, receipt.id, (r) => ({ ...r, expectedTotal })))} />
                        <TrashButton label={`Remove ${name}`} onClick={() => removeReceipt(receipt, n)} />
                      </div>
                    </td>
                  </tr>
                  {open && (
                    <>
                      {receipt.items.map((item, index) => itemRow(receipt, item, index))}
                      <tr className="border-b border-zinc-800/50">
                        <td colSpan={columns} className="py-1.5 pl-[1.65rem]">
                          <button type="button" className={quiet} onClick={() => addItem(receipt)}>+ Item</button>
                        </td>
                      </tr>
                      <tr className="border-b border-zinc-800/50 text-zinc-400">
                        <td className={`${FIXED} py-1.5 pl-[1.65rem] text-sm`}>
                          <span className="flex flex-wrap items-center gap-x-2">
                            Tax and service
                            <span className="whitespace-nowrap"><PercentInput value={receipt.taxPercentage} label={`Tax and service on ${name}, percent`} onSave={(taxPercentage) => edit((b) => withReceipt(b, receipt.id, (r) => ({ ...r, taxPercentage })))} /> %</span>
                            {receipt.taxPercentage === 0 && <span className="text-xs text-zinc-500">Two lines? Add them: 10 + 6 = 16</span>}
                          </span>
                        </td>
                        <td className={FIGURE}>{cell(own.tax_sen)}</td>
                        {own.taxes_sen.map((sen, i) => <td key={friends[i]!.id} className={FIGURE}>{cell(sen)}</td>)}
                        <td />
                      </tr>
                    </>
                  )}
                  {(receipts.length > 1 || !open) && (
                    <tr className="border-b border-zinc-800 text-zinc-300">
                      <th scope="row" className={`${FIXED} py-1.5 pl-[1.65rem] text-sm font-normal`}>This receipt</th>
                      <td className={FIGURE}>{cell(own.total_sen)}</td>
                      {own.parts_sen.map((sen, i) => <td key={friends[i]!.id} className={FIGURE}>{cell(sen)}</td>)}
                      <td />
                    </tr>
                  )}
                </Fragment>
              )
            })}
          </tbody>
        </table>
      </div>
      {receipts.length < MOST.receipts && <button type="button" className={`${quiet} mt-4`} onClick={addReceipt}>+ Receipt</button>}
    </>
  )
}
