/** When a loan is paid: how many payments, and when the first is due. The last month is worked out. */
import { useState } from 'react'
import { addMonths, monthIndex } from '../../../../core/month.ts'
import { parseDue, shortMonth, showDue, toggleOff, toggleOn, type Due } from '../../form.ts'
import { monthLabel } from '../../format.ts'
import type { Row } from '../../useSetupForm.ts'
import { TypedInput } from '../TypedInput.tsx'
import { DayInput } from './DayInput.tsx'

const COUNTS = [1, 3, 6, 12]
type Choice = number | 'other'
const labelled = 'block text-xs text-zinc-500'

/** How many payments the months already come to, when that is one of the choices. */
function choiceOf(row: Row): Choice | undefined {
  if (!row.started && !row.ends) return undefined
  const count = row.started && row.ends ? monthIndex(row.ends) - monthIndex(row.started) + 1 : 0
  return COUNTS.includes(count) ? count : 'other'
}

export function LoanMonths({ row, onChange }: { row: Row; onChange: (next: Partial<Row>) => void }) {
  const [picked, setPicked] = useState<Choice>()
  /** A loan known only by its last month counts back from it; otherwise on from the first. */
  const [fromLast, setFromLast] = useState(Boolean(row.ends && !row.started))
  const known = choiceOf(row)
  // Months changed from outside (a scan's correction) win over what was picked here.
  const choice = typeof picked === 'number' && typeof known === 'number' ? known : (picked ?? known)
  const count = typeof choice === 'number' ? choice : undefined

  const pick = (next: Choice) => {
    setPicked(next)
    if (next === 'other') return
    const once = next === 1 ? { months: [] } : {}
    if (fromLast && row.ends) onChange({ started: addMonths(row.ends, 1 - next), ...once })
    else if (row.started) onChange({ ends: addMonths(row.started, next - 1), ...once })
    else onChange(once)
  }
  const setDue = ({ month, day }: Due) => {
    setFromLast(false)
    onChange({ started: month, ...(count ? { ends: addMonths(month, count - 1) } : {}), ...(day ? { dueDay: String(day) } : {}) })
  }

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Payments" className={labelled}>
        Payments
        <div className="mt-1 flex flex-wrap gap-1.5">
          {[...COUNTS, 'other' as const].map((option) => (
            <button key={option} type="button" aria-pressed={choice === option} className={choice === option ? toggleOn : toggleOff} onClick={() => pick(option)}>
              {option === 1 ? 'Next bill' : option === 'other' ? 'Other' : option}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className={`${labelled} col-span-2`}>
          {count === 1 ? 'Due' : 'First due'}
          <span className="mt-1 block">
            <TypedInput
              label={count === 1 ? 'Due' : 'First due'}
              shown={row.started ? showDue(row.started, row.dueDay) : ''}
              read={parseDue}
              onRead={setDue}
              onClear={() => onChange({ started: '', ...(count ? { ends: '' } : {}) })}
              hint="Like 5 Mar 2027, or Mar 2027"
              placeholder="5 Mar 2027"
            />
          </span>
          <span className="mt-1 block text-zinc-600">
            {count === 1 ? 'The day the money leaves, not the name of the bill.' : choice === 'other' ? 'Optional. Shows how far along it is.' : 'The day the first payment leaves, not the name of the bill.'}
          </span>
        </label>
        {choice === 'other' && (
          <>
            <label className={labelled}>
              Last payment
              <span className="mt-1 block">
                <TypedInput label="Last payment" shown={row.ends ? shortMonth(row.ends) : ''} read={parseDue} onRead={(due) => onChange({ ends: due.month })} onClear={() => onChange({ ends: '' })} hint="Like Sep 2027" placeholder="Sep 2027" />
              </span>
            </label>
            <label className={labelled}>
              Due day
              <span className="mt-1 block"><DayInput value={row.dueDay} onChange={(dueDay) => onChange({ dueDay })} /></span>
            </label>
          </>
        )}
        {count !== undefined && count > 1 && row.ends && (
          <p className={`${labelled} col-span-2`}>
            Last payment
            <span className="mt-1 block py-1.5 text-sm text-zinc-300">{monthLabel(row.ends)}</span>
          </p>
        )}
      </div>
      {row.started && row.ends && row.started > row.ends && (
        <p role="alert" className="text-xs text-zinc-200">The first payment comes after the last. Change one of them to save this loan.</p>
      )}
    </div>
  )
}
