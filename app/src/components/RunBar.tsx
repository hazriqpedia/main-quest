/** What Claude is doing, on every screen, with Stop; then that it is done, to someone who has moved on. */
import { useEffect, useState } from 'react'
import { dismiss, look, notices, useClaude } from '../claudeRun.ts'
import { quiet } from '../form.ts'

export function RunBar() {
  const { run, ended } = useClaude()
  const [answer, setAnswer] = useState(notices)
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    window.addEventListener('hashchange', look)
    return () => window.removeEventListener('hashchange', look)
  }, [])

  const told = ended?.seen ? null : ended
  if (!run && !told) return null
  return (
    <section aria-label="Claude at work" className="fixed inset-x-4 bottom-4 z-30 mx-auto w-fit max-w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs text-zinc-300">
      {run ? (
        <>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span role="status">{run.doing}…</span>
            {answer === 'default' && (
              <button
                type="button"
                className={quiet}
                onClick={() => {
                  setAsked(true)
                  void Notification.requestPermission().then(setAnswer)
                }}
              >
                Tell me when it is done
              </button>
            )}
            {run.stop && <button type="button" className={quiet} onClick={run.stop}>Stop</button>}
          </p>
          <p className="mt-1 text-[10px] text-zinc-500">
            {asked && answer === 'granted' && 'You will get a notification if you are looking elsewhere. '}
            {asked && answer === 'denied' && 'Notifications are off for this page in your browser’s settings; the tab’s title will say it instead. '}
            You can open other screens. Closing or reloading this tab stops it.
          </p>
        </>
      ) : (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span role="status">{told!.ok ? told!.done : told!.failed}</span>
          <a href={told!.href} className="text-zinc-100 underline underline-offset-4">Open</a>
          <button type="button" className={quiet} onClick={dismiss}>Dismiss</button>
        </p>
      )}
    </section>
  )
}
