/** Ask Claude about your own records. It only reads; what it suggests is saved when you tap Save. */
import { Icon } from '../components/icons.tsx'
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { AskEvent, Conversation, Proposal } from '../../server/assist.ts'
import { api, demo } from '../api.ts'
import { notices, tell } from '../claudeRun.ts'
import { Words } from '../components/assist/Words.tsx'
import { AREA, ASK_ABOUT, ASK_NOW } from '../components/life/words.ts'
import { TrashButton } from '../components/rows.tsx'
import { Card } from '../components/ui.tsx'
import { field, primary, quiet, secondary } from '../form.ts'
import { shortDate } from '../format.ts'

const STARTERS = [
  'I stopped. What is the smallest way back?',
  'Am I ready if I got laid off?',
  'What would you question in my plan?',
  'What should I focus on next month?',
  'How is my health going?',
  'Can I afford a trip next year?',
]
type Summary = Pick<Conversation, 'id' | 'title' | 'updated'>

function describe(p: Proposal): { what: string; text: string; href: string } {
  if (p.kind === 'goal') return { what: `New goal for ${p.year} · ${AREA[p.area]}`, text: p.title, href: `#/life/goals/${p.year}` }
  if (p.kind === 'habit') return { what: `New habit · ${p.per_week} times a week`, text: p.title, href: '#/life/health' }
  if (p.kind === 'learning') return { what: 'New learning step', text: p.title, href: '#/life/career' }
  if (p.kind === 'win') return { what: `A win · ${shortDate(p.date)}`, text: p.text, href: '#/life/career' }
  if (p.kind === 'happened') return { what: `Something that happened in ${p.year}`, text: p.text, href: `#/life/goals/${p.year}` }
  if (p.kind === 'step') return { what: `Next step for ${p.goal_title ?? 'a goal'}`, text: p.text, href: '#/life/goals' }
  return { what: 'Remember about you', text: p.text, href: '#/setup' }
}

function Suggestion({ proposal, decide }: { proposal: Proposal; decide: (action: 'save' | 'dismiss') => void }) {
  const { what, text, href } = describe(proposal)
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[10px] uppercase tracking-wider text-zinc-500">{what}</p>
        <p className={`text-sm ${proposal.status === 'dismissed' ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>{text}</p>
      </div>
      {proposal.status === 'saved' ? (
        <a href={href} className={quiet}>Saved ✓</a>
      ) : proposal.status === 'dismissed' ? (
        <span className="text-xs text-zinc-600">Not saved</span>
      ) : (
        <div className="flex items-center gap-3">
          <button type="button" aria-label={`Save: ${text}`} className={secondary} onClick={() => decide('save')}>Save</button>
          <button type="button" aria-label={`Not now: ${text}`} className={quiet} onClick={() => decide('dismiss')}>Not now</button>
        </div>
      )}
    </Card>
  )
}

/** Reads the answer as it arrives, one event on each line. */
async function stream(body: unknown, signal: AbortSignal, on: (event: AskEvent) => void) {
  const response = await fetch('/api/assist?', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
  if (!response.ok || !response.body) throw new Error((await response.json().catch(() => ({}))).error ?? `Request failed (${response.status}).`)
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let held = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    const lines = (held + value).split('\n')
    held = lines.pop()!
    for (const line of lines) if (line) on(JSON.parse(line) as AskEvent)
  }
}

export function Assist() {
  const [list, setList] = useState<Summary[]>([])
  const [open, setOpen] = useState<Conversation>()
  // A question started from a goal elsewhere waits here to be finished and sent.
  const [message, setMessage] = useState(() => sessionStorage.getItem(ASK_ABOUT) ?? '')
  const [asked, setAsked] = useState<string>()
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState<string>()
  const stop = useRef<AbortController>(null)
  const end = useRef<HTMLDivElement>(null)
  const busy = asked !== undefined
  const [permission, setPermission] = useState(notices)

  const refresh = useCallback(() => {
    api<{ conversations: Summary[] }>('assist').then((r) => setList(r.conversations)).catch(() => undefined)
  }, [])
  useEffect(refresh, [refresh])
  useEffect(() => sessionStorage.removeItem(ASK_ABOUT), [])
  // Leaving the page stops the answer.
  useEffect(() => () => stop.current?.abort(), [])
  // Braces matter: Chrome's scrollIntoView returns a promise, which an effect must not return.
  useEffect(() => {
    if (answer || open) end.current?.scrollIntoView?.({ block: 'nearest' })
  }, [answer, open])

  const send = async (text: string) => {
    if (!text.trim() || busy || demo) return
    const controller = new AbortController()
    stop.current = controller
    setAsked(text.trim())
    setMessage('')
    setAnswer('')
    setError(undefined)
    let id = open?.id
    let finished = false
    let failed = false
    try {
      await stream({ id, message: text.trim() }, controller.signal, (event) => {
        if (event.type === 'start') id = event.id
        else if (event.type === 'text') setAnswer((before) => before + event.text)
        else if (event.type === 'reading') setAnswer('')
        else if (event.type === 'error') {
          failed = true
          setError(event.error)
        }
        else {
          finished = true
          setOpen(event.conversation)
        }
      })
    } catch (reason) {
      if (!controller.signal.aborted) {
        failed = true
        setError((reason as Error).message)
      }
    }
    // Never the question or the answer: a notification can show on a locked screen.
    if ((finished || failed) && !controller.signal.aborted) tell({ ok: !failed, done: 'Claude has answered.', failed: 'Claude could not answer.', href: '#/ask' })
    // Stopped or failed: show what was kept.
    if (!finished && id) {
      await new Promise((r) => setTimeout(r, 300))
      await api<Conversation>(`assist/${id}`).then(setOpen).catch(() => undefined)
    }
    setAsked(undefined)
    setAnswer('')
    refresh()
  }

  // Waits a tick: React's development check mounts the page twice, and leaving it stops an answer.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const question = sessionStorage.getItem(ASK_NOW)
      if (!question) return
      sessionStorage.removeItem(ASK_NOW)
      // Nothing can be sent with invented data, so it is left in the box.
      if (demo) setMessage(question)
      else void send(question)
    })
    return () => window.clearTimeout(timer)
    // Once, on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const decide = async (message: number, index: number, action: 'save' | 'dismiss') => {
    setError(undefined)
    try {
      setOpen(await api<Conversation>('assist-proposal', { method: 'POST', body: { id: open!.id, message, index, action } }))
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void send(message)
  }
  const keys = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void send(message)
    }
  }

  // While answering, a save block is not shown until it has become a card.
  const showing = answer.split('```')[0]!

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-8">
      <div className="min-w-0">
        <h1 className="mb-4 flex items-center gap-2 text-base font-medium text-zinc-300">
          <Icon name="ai" /> Ask Claude
        </h1>

        {!open && !busy && (
          <div className="mb-4">
            <p className="mb-3 text-sm text-zinc-400">Ask about your money, goals, work or health. Claude reads your records to answer.</p>
            <div className="flex flex-wrap gap-2">
              {STARTERS.map((starter) => (
                <button key={starter} type="button" disabled={demo} className={secondary} onClick={() => void send(starter)}>{starter}</button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-4" aria-live="polite">
          {open?.messages.map((m, i) =>
            // While an answer is coming, the message just sent is shown below instead.
            busy && i === open.messages.length - 1 && m.from === 'you' ? null : m.from === 'you' ? (
              <p key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-xl [overflow-wrap:anywhere] bg-zinc-800 px-4 py-2 text-sm text-zinc-100">{m.text}</p>
            ) : (
              <div key={i} className="space-y-3">
                <Words text={m.text} />
                {m.stopped && <p className="text-xs text-zinc-500">Stopped here.</p>}
                {m.proposals?.map((p, j) => <Suggestion key={j} proposal={p} decide={(action) => void decide(i, j, action)} />)}
              </div>
            ),
          )}
          {busy && (
            <>
              <p className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-xl [overflow-wrap:anywhere] bg-zinc-800 px-4 py-2 text-sm text-zinc-100">{asked}</p>
              {showing ? <Words text={showing} /> : <p role="status" className="animate-pulse text-sm text-zinc-500">Reading your records…</p>}
            </>
          )}
          {error && <p role="alert" className="text-sm text-zinc-200">{error}</p>}
          <div ref={end} />
        </div>

        <form className="sticky bottom-0 mt-6 bg-[#09090b] pb-3 pt-2" onSubmit={submit}>
          <div className="flex items-end gap-2">
            <textarea aria-label="Your message" rows={message.length > 150 ? 6 : 2} maxLength={4000} placeholder="Ask anything about your life review" className={`${field} flex-1 resize-none`} value={message} disabled={demo} onChange={(e) => setMessage(e.target.value)} onKeyDown={keys} />
            {busy ? (
              <button type="button" className={secondary} onClick={() => stop.current?.abort()}>Stop</button>
            ) : (
              <button type="submit" className={primary} disabled={demo || !message.trim()}>Send</button>
            )}
          </div>
          {busy && permission === 'default' && (
            <button type="button" className={`${quiet} mt-2`} onClick={() => void Notification.requestPermission().then(setPermission)}>
              Tell me when it is done
            </button>
          )}
          <p className="mt-2 text-xs text-zinc-600">
            {demo ? 'Not available with invented data.' : 'What Claude reads is sent to Anthropic and counts against your Claude plan. It cannot change anything unless you tap Save.'}
          </p>
        </form>
      </div>

      <aside className="mt-8 lg:mt-0">
        {(open || list.length > 0) && (
          <Card className="space-y-2">
            {open && !busy && (
              <button type="button" className={quiet} onClick={() => { setOpen(undefined); setError(undefined) }}>+ New conversation</button>
            )}
            <ul className="divide-y divide-zinc-800/40">
              {list.map((c) => (
                <li key={c.id} className="group flex items-center gap-2 py-1.5">
                  <button type="button" disabled={busy} aria-current={open?.id === c.id} className="min-w-0 flex-1 cursor-pointer text-left disabled:cursor-default" onClick={() => void api<Conversation>(`assist/${c.id}`).then((found) => { setOpen(found); setError(undefined) }).catch((e: Error) => setError(e.message))}>
                    <span className={`block truncate text-sm ${open?.id === c.id ? 'text-zinc-100' : 'text-zinc-400'}`}>{c.title}</span>
                    <span className="block text-[10px] text-zinc-600">{shortDate(c.updated.slice(0, 10))}</span>
                  </button>
                  {!busy && !demo && (
                    <TrashButton
                      label={`Delete conversation ${c.title}`}
                      onClick={() => {
                        if (!window.confirm(`Delete “${c.title}”?`)) return
                        void api<{ conversations: Summary[] }>('assist-delete', { method: 'POST', body: { id: c.id } }).then((r) => {
                          setList(r.conversations)
                          if (open?.id === c.id) setOpen(undefined)
                        }).catch((e: Error) => setError(e.message))
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </aside>
    </div>
  )
}
