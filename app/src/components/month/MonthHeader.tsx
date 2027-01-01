/** The answer first: what is left, in large words, with how much is done in the corner. */
import type { Countdown } from '../../../../domains/money/next.ts'
import { quiet } from '../../form.ts'
import { dayLabel, monthLabel } from '../../format.ts'
import { OnceFirework } from '../AllPaid.tsx'
import { LARGE } from '../life/Theme.tsx'
import { PageHeader, type PageScore } from '../Page.tsx'
import { countdownText, type Head } from './words.ts'

const TONE = { plain: '', red: '!text-red-400', green: '!text-green-400' }

export function MonthHeader({ month, head, countdown, score, status, onRetry }: {
  month: string
  head: Head
  countdown: Countdown | null
  score: PageScore | undefined
  /** Saving, saved, or why not. */
  status: string
  onRetry: () => void
}) {
  const failed = status.startsWith('Not saved')
  return (
    <PageHeader score={score}>
      <h1 className="mb-2 text-sm text-zinc-400">
        {monthLabel(month)}
        {countdown && <> · <span title={dayLabel(countdown.date)}>{countdownText(countdown)}</span></>}
      </h1>
      <p className={`${LARGE} ${TONE[head.tone]}`}>
        <span key={head.words} className="greet inline-block">{head.words}</span>
        {head.words === 'All paid' && <span className="ml-3 inline-block align-middle"><OnceFirework id={`allpaid-${month}`} size={40} /></span>}
      </p>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-400">
        {head.sentence}
        {head.over && <span className="text-red-400"> {head.over}</span>}
      </p>
      <p role="status" className={`mt-2 min-h-4 text-xs ${failed ? 'text-zinc-100' : 'text-zinc-500'}`}>
        {status}
        {failed && <button type="button" className={`${quiet} ml-2 underline`} onClick={onRetry}>Try again</button>}
      </p>
    </PageHeader>
  )
}
