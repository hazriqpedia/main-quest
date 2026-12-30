/** Every shared bill, and your part of this year's. */
import { useRef, useState } from 'react'
import type { Split } from '../../../../domains/money/schemas.ts'
import { newestFirst, splitTotals, workOut } from '../../../../domains/money/split.ts'
import { demo } from '../../api.ts'
import { field, primary, quiet } from '../../form.ts'
import { dayLabel, rm, shortDate } from '../../format.ts'
import { ASK_ABOUT } from '../life/words.ts'
import { LARGE } from '../life/Theme.tsx'
import { PageFooter, PageHeader } from '../Page.tsx'
import { Section } from '../ui.tsx'
import { saveCopy } from './copies.ts'
import { MOST, personName } from './edit.ts'

const GRID = 'grid grid-cols-[minmax(0,1fr)_6rem_7.5rem_7.5rem] items-baseline gap-x-4'

export function BillList({ bills, unreadable, name, today, onStart, onFile, message }: {
  bills: Split[]
  unreadable: string[]
  name: string | null
  today: string
  onStart: (name: string, day: string) => void
  onFile: (file: File) => void
  message?: string | undefined
}) {
  const [what, setWhat] = useState('')
  const [day, setDay] = useState(today)
  const chooser = useRef<HTMLInputElement>(null)
  const year = today.slice(0, 4)
  const worked = newestFirst(bills.map((bill) => workOut(bill, name)))
  const totals = splitTotals(worked.filter((w) => w.day.startsWith(`${year}-`)))
  const wrong = worked.filter((w) => w.sums.state === 'does_not')
  const answer = totals.bills > 1 ? totals.your_part_sen : null
  const known = totals.bills - totals.you_unknown

  return (
    <>
      <PageHeader>
        <p className="mb-1 text-sm text-zinc-400">{answer === null ? 'Shared bills' : `Your part of shared bills · ${year}`}</p>
        <h1 className={`${LARGE} tabular-nums`}>{answer === null ? 'Split a bill' : rm(answer)}</h1>
        <p className="mt-3 max-w-3xl text-sm text-zinc-400">
          {answer === null
            ? 'Each person’s part to the sen, checked against the receipt, with a picture to send.'
            : `Your part of ${known === 1 ? '1 bill' : `${known} bills`} split here, whoever paid. Your spending comes from Belanja, so this is not added to it.`}
          {answer !== null && totals.not_adding_up > 0 && ` ${totals.not_adding_up} ${totals.not_adding_up === 1 ? 'does' : 'do'} not add up yet, so this may change.`}
          {answer !== null && totals.you_unknown > 0 && ` ${totals.you_unknown} more ${totals.you_unknown === 1 ? 'does' : 'do'} not say which person is you.`}
        </p>
      </PageHeader>

      {demo ? (
        <p className="mb-6 text-sm text-zinc-500">Open your own data to start a bill.</p>
      ) : (
        <form
          aria-label="New bill"
          className="mb-6 flex flex-wrap gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (what.trim()) onStart(what, day || today)
          }}
        >
          <input aria-label="What was it?" placeholder="What was it? e.g. Ipoh dinner" maxLength={MOST.name} autoComplete="off" className={`${field} min-w-60 flex-1`} value={what} onChange={(e) => setWhat(e.target.value)} />
          <input type="date" aria-label="When" min="2000-01-01" max="2099-12-31" className={field} value={day} onChange={(e) => setDay(e.target.value)} />
          <button type="submit" className={primary} disabled={!what.trim()}>Start</button>
        </form>
      )}
      {message && <p role="alert" className="mb-5 text-sm text-zinc-300">{message}</p>}

      {wrong.length > 0 && (
        <p className="mb-5 text-sm text-amber-400">
          Does not add up yet: {wrong.map((w, i) => <span key={w.bill.id}>{i > 0 && ', '}<a href={`#/split/${w.bill.id}`} className="underline decoration-amber-400/40 underline-offset-4">{w.bill.name}</a></span>)}
        </p>
      )}
      {unreadable.length > 0 && <p className="mb-5 text-sm text-zinc-300">{unreadable.length === 1 ? 'One saved bill' : `${unreadable.length} saved bills`} could not be read, and nothing was changed in {unreadable.length === 1 ? 'it' : 'them'}: {unreadable.join(', ')}</p>}

      {worked.length > 0 && (
        <Section first title="Shared bills" icon="split">
          <div className={`${GRID} pb-1 text-right text-xs text-zinc-500`} aria-hidden><span /><span /><span>Total</span><span>Your part</span></div>
          <ul className="divide-y divide-zinc-800">
            {worked.map(({ bill, day: on, sums, you }) => {
              const others = bill.friends.flatMap((f, i) => (i === you ? [] : [personName(f, i)])).join(', ')
              return (
                <li key={bill.id}>
                  <a href={`#/split/${bill.id}`} className={`${GRID} py-3 text-sm hover:bg-zinc-900/50`}>
                    <span className="min-w-0">
                      <span className="mr-3 text-zinc-100">{bill.name}</span>
                      <span className="text-xs text-zinc-400">{others}{bill.tags?.length ? ` · ${bill.tags.join(', ')}` : ''}</span>
                    </span>
                    <span className="text-right text-xs text-zinc-400">{on.startsWith(year) ? dayLabel(on) : shortDate(on)}</span>
                    <span className="text-right tabular-nums text-zinc-400"><span className="sr-only">Total </span>{sums.state === 'empty' ? '—' : rm(sums.total_sen)}</span>
                    <span className="text-right tabular-nums text-zinc-100"><span className="sr-only">Your part </span>{you === null || sums.state === 'empty' ? '—' : rm(sums.parts_sen[you]!)}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      <PageFooter>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <span className="flex gap-5">
            {bills.length > 0 && <button type="button" className={quiet} onClick={() => saveCopy('Shared bills', bills)}>Save all to a file</button>}
            {!demo && (
              <>
                <button type="button" className={quiet} onClick={() => chooser.current?.click()}>Bring in a file</button>
                <input
                  ref={chooser}
                  type="file"
                  accept=".json,application/json"
                  aria-label="File of shared bills"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = '' // the same file can be chosen again
                    if (file) onFile(file)
                  }}
                />
              </>
            )}
          </span>
          {bills.length > 0 && <a href="#/ask" className={quiet} onClick={() => sessionStorage.setItem(ASK_ABOUT, `Looking at my shared bills in ${year}: `)}>Ask Claude about your splits</a>}
        </div>
      </PageFooter>
    </>
  )
}
