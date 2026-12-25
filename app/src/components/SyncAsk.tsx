/** Shown when Refresh or Close cannot go on by itself: Belanja changes something already saved, or could not be reached. */
import { primary, quiet, secondary } from '../form.ts'
import type { First, Waiting } from '../syncFirst.ts'
import { BelanjaFound } from './BelanjaFound.tsx'

export function SyncAsk({ waiting, then, onRun, onCancel }: {
  waiting: Waiting
  /** What happens next, as the buttons say it: "write advice". */
  then: string
  onRun: (first: First) => void
  onCancel: () => void
}) {
  const found = 'found' in waiting
  return (
    <div role="group" aria-label="Before going on" className="space-y-3 rounded-lg border border-zinc-800 p-4 text-sm">
      {found ? (
        <>
          <BelanjaFound found={waiting.found} />
          <p className="text-zinc-400">Nothing is saved until you choose.</p>
        </>
      ) : (
        <p role="alert" className="text-zinc-200">Could not bring in the latest from Belanja. {waiting.why}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={primary} onClick={() => onRun(found ? 'save' : 'pull')}>{found ? `Save and ${then}` : 'Try again'}</button>
        <button type="button" className={secondary} onClick={() => onRun('skip')}>{`${then[0]!.toUpperCase()}${then.slice(1)} with what is saved`}</button>
        <button type="button" className={`${quiet} ml-2`} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}
