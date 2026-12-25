/**
 * The line under a Claude view that says when it was written, and the button that writes it
 * again. It replaces the old "run this command in Claude Code" instructions. On Review it brings
 * in the latest from Belanja first.
 */
import { api, demo } from '../api.ts'
import { track, useClaude, useEnded } from '../claudeRun.ts'
import { primary, quiet, secondary } from '../form.ts'
import { shortDate } from '../format.ts'
import { useSyncFirst, type First, type SyncFirst } from '../syncFirst.ts'
import { SyncAsk } from './SyncAsk.tsx'

export type RefreshKind = 'money' | 'plan' | 'loans' | 'tax' | 'credit' | 'savings' | 'life' | 'year' | 'goals_year' | 'life_year'

/** Goals, Career and Health share one view, and so do all months of a year's tax: one key for each thing written. */
export function keyOf(kind: RefreshKind, month?: string): string {
  if (kind === 'money') return `money:${month}`
  return kind === 'tax' || kind === 'year' || kind === 'goals_year' || kind === 'life_year' ? `${kind}:${month?.slice(0, 4)}` : kind
}

/** Writing again is a word in the line, not a button; it shines while the view is behind the records. */
const again = 'cursor-pointer text-xs italic underline underline-offset-4 disabled:cursor-default disabled:opacity-40'

export function RefreshLine({ kind, month, exists, written, changed, subject, action, strong = false, sync, onDone }: {
  kind: RefreshKind
  /** For a month's advice; for the tax view, any month of its year. */
  month?: string
  /** Whether anything has been written yet. */
  exists: boolean
  /** When it was written, if that is known. */
  written?: string
  /** The records changed after it was written. */
  changed: boolean
  /** What the button writes, in a few words: "the plan". */
  subject: string
  /** The button's words before anything is written, when "Write <subject>" would read oddly. */
  action?: string
  /** Make the first write the main button of the page. */
  strong?: boolean
  /** Bring in the month from Belanja before writing. */
  sync?: SyncFirst
  onDone: () => void
}) {
  const key = keyOf(kind, month)
  const { run: going, ended } = useClaude()
  const own = going?.key === key ? going : null
  const failed = ended?.key === key ? ended.why : undefined
  const belanja = useSyncFirst(sync)
  useEnded(({ wrote }) => {
    if (wrote.includes(key)) onDone()
  })

  const run = (first: First = 'pull') =>
    track({ key, done: `Claude finished writing ${subject}.`, failed: `Claude could not write ${subject}.` }, async ({ signal, step, wrote }) => {
      if (sync && first !== 'skip') step('sync', 'Getting the latest from Belanja')
      if (!(await belanja.before(first, signal))) return `Belanja needs a look before Claude can write ${subject}.`
      step('writing', `Claude is writing ${subject}`)
      await api('refresh', { method: 'POST', body: { kind, month }, signal })
      wrote(key)
    })

  const label = exists ? 'Refresh' : (action ?? `Write ${subject}`)
  return (
    <div className="text-xs text-zinc-500">
      {belanja.waiting ? (
        <SyncAsk waiting={belanja.waiting} then={`write ${subject}`} onRun={(first) => void run(first)} onCancel={belanja.forget} />
      ) : own ? (
        <p role="status" className="flex flex-wrap items-center gap-3">
          <span>
            {own.step === 'sync'
              ? `Getting the latest from Belanja, then writing ${subject}. About two minutes in all.`
              : `${belanja.said ? `${belanja.said} ` : ''}Claude is reading your records and writing ${subject}. About a minute.`}
          </span>
          <button type="button" className={quiet} onClick={own.stop}>Stop</button>
        </p>
      ) : (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {exists ? (
            <span>
              {written ? `Written ${shortDate(written)}.` : 'Written earlier.'}
              {changed && ' Things have changed since.'}
              {belanja.said && ` ${belanja.said}`}
            </span>
          ) : (
            <span>Nothing written yet.</span>
          )}
          <button type="button" className={exists ? (changed ? `${again} shine` : `${again} text-zinc-500 hover:text-zinc-200`) : strong ? primary : secondary} disabled={demo || going !== null} title={demo ? 'Invented data cannot be changed.' : going ? 'Claude is still working on something else' : 'Uses your Claude plan'} onClick={() => void run()}>
            {label}
          </button>
        </p>
      )}
      {failed && <p role="alert" className="mt-2 text-zinc-300">{failed}</p>}
    </div>
  )
}
