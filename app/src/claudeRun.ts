/**
 * The one run of Claude that is going, kept outside any screen: leaving the page that started it neither
 * stops it nor loses sight of it. When it ends, the page that shows its view reloads, and someone looking
 * elsewhere is told by a notification (if they asked for one) and by the tab's title. Nothing leaves the
 * Mac, and a notification never holds a figure or a reason, since it can show on a locked screen.
 */
import { useEffect, useEffectEvent, useSyncExternalStore } from 'react'

const TITLE = 'main-quest'

export interface Job {
  /** Which button it belongs to, so that button shows it on every visit. */
  key: string
  /** Said when it ends, with no figures: "Claude finished writing the plan." */
  done: string
  failed: string
}
export interface Run extends Job {
  /** What it is doing now, for the button's own line and for the bar. */
  step: string
  doing: string
  /** Absent while it does something that must not be cut short. */
  stop?: () => void
}
export interface Ended extends Job {
  id: number
  ok: boolean
  /** Why it failed. Shown in the app only. */
  why?: string
  /** The views written, also by a run that failed later on. */
  wrote: string[]
  /** The screen it was started from. */
  href: string
  /** The person stopped it, or has been on its screen since: the bar need not say it. */
  seen: boolean
}
export interface Tools {
  signal: AbortSignal
  step: (step: string, doing: string, more?: { stoppable: boolean }) => void
  wrote: (key: string) => void
}

let state: { run: Run | null; ended: Ended | null } = { run: null, ended: null }
let runs = 0
/** Held so the browser does not drop it, and its click with it, before it is used. */
let notice: Notification | undefined
const listeners = new Set<() => void>()

function set(next: Partial<typeof state>) {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const useClaude = () => useSyncExternalStore(subscribe, () => state)
export const dismiss = () => set({ ended: null })

export const here = () => window.location.hash || '#/'
/** On the screen a run was started from, the screen itself says how it ended. */
export function look() {
  if (state.ended && !state.ended.seen && state.ended.href === here()) set({ ended: { ...state.ended, seen: true } })
}

/** For tests: as if the page had just been opened. */
export function forgetRuns() {
  state.run?.stop?.()
  set({ run: null, ended: null })
}

const inView = () => !document.hidden && document.hasFocus()

/** Whether asking for permission makes sense: 'default' has not been asked yet. */
export const notices = (): NotificationPermission | null => (typeof Notification === 'undefined' ? null : Notification.permission)

/** Tells someone who is looking elsewhere. Also used by the chat, whose answer is not a run. */
export function tell({ ok, done, failed, href }: Pick<Ended, 'ok' | 'done' | 'failed' | 'href'>) {
  if (inView()) return
  document.title = ok ? `✓ Ready · ${TITLE}` : `! Not written · ${TITLE}`
  const seen = () => {
    if (!inView()) return
    document.title = TITLE
    window.removeEventListener('focus', seen)
    document.removeEventListener('visibilitychange', seen)
  }
  window.addEventListener('focus', seen)
  document.addEventListener('visibilitychange', seen)
  if (notices() !== 'granted') return
  try {
    notice = new Notification(ok ? done : failed, { tag: TITLE })
    notice.onclick = () => {
      window.focus()
      window.location.hash = href
      notice?.close()
    }
  } catch {
    // Some browsers only allow this elsewhere; the title and the bar still say it.
  }
}

/** Runs one job. The work ends early by returning a sentence when it needs the person before it can go on. */
export async function track(job: Job, work: (tools: Tools) => Promise<string | void>): Promise<void> {
  if (state.run) return
  const stop = new AbortController()
  const href = here()
  const wrote: string[] = []
  set({ run: { ...job, step: '', doing: '', stop: () => stop.abort() }, ended: null })
  const tools: Tools = {
    signal: stop.signal,
    step: (step, doing, more) => set({ run: { ...job, step, doing, ...(more?.stoppable === false ? {} : { stop: () => stop.abort() }) } }),
    wrote: (key) => wrote.push(key),
  }
  const end = (how: { ok: boolean; why?: string }, words = job) => {
    const ended = { ...words, ...how, id: ++runs, wrote, href, seen: href === here() }
    set({ run: null, ended })
    tell(ended)
  }
  try {
    const needs = await work(tools)
    // Waiting for an answer is no failure, so the page asks and nothing else is said there.
    if (needs) end({ ok: false }, { ...job, failed: needs })
    else end({ ok: true })
  } catch (reason) {
    if (!stop.signal.aborted) return end({ ok: false, why: (reason as Error).message })
    // Stopped on purpose: nothing to tell, but what was written before is worth showing.
    set({ run: null, ended: { ...job, id: ++runs, ok: true, wrote, href, seen: true } })
  }
}

/** Calls back when a run ends while this is on screen, whoever started it. */
export function useEnded(then: (ended: Ended) => void) {
  const tellIt = useEffectEvent(then)
  useEffect(() => {
    let last = state.ended?.id
    return subscribe(() => {
      if (!state.ended || state.ended.id === last) return
      last = state.ended.id
      tellIt(state.ended)
    })
  }, [])
}
