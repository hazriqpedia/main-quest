/**
 * One goal in a line: its tick, where it stands and its year on the calendar. Opening it shows the
 * steps, what Claude thinks and everything that can be changed. The same row on Goals, Career and Health.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  MAX_OPEN_GOALS,
  MAX_OPEN_STEPS,
  addStep,
  carryGoal,
  changeGoal,
  doneSteps,
  hasCopy,
  letGo,
  openSteps,
  park,
  removeStep,
  takeBack,
  takePlan,
  tickStep,
} from '../../../../domains/life/goals.ts'
import type { GoalView, LifeData, LifeView } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { field, quiet, secondary, shortMonth, today } from '../../form.ts'
import { shortDate } from '../../format.ts'
import { Firework } from '../AllPaid.tsx'
import { Check, TrashButton } from '../rows.tsx'
import { Tag } from '../ui.tsx'
import { EditGoal } from './GoalForm.tsx'
import { GoalLines } from './GoalLines.tsx'
import { standing } from './goalWords.ts'
import { MonthByMonth } from './MonthByMonth.tsx'
import { GoalLane, beside } from './Track.tsx'
import type { Write } from './useLife.ts'
import { ASK_ABOUT, NEEDS_LOOK, VERDICT_WORDS } from './words.ts'

type Verdict = LifeView['goals']['checks'][number]
type Advice = NonNullable<LifeData['year_views'][string]['view']>['advice'][number]

const link = `${quiet} underline underline-offset-4`
const CALL = { keep: 'Keep it', sharpen: 'Make it clearer', shrink: 'Make it smaller', someday: 'It could wait' }

/** What is left of Claude's plan for a goal: nothing once it was taken. */
export function planLeft(goal: GoalView, item: Advice | undefined) {
  if (!item || goal.done || goal.let_go) return null
  const title = item.title?.trim().slice(0, 200)
  const steps = (item.steps?.length ? item.steps : item.first_step ? [item.first_step] : []).map((s) => s.trim().slice(0, 200)).filter(Boolean)
  // One of its steps is here already: it was taken, and what changed since is the user's own.
  if (steps.some((s) => s === goal.first_step || goal.steps?.some((own) => own.text === s))) return null
  const wanted = {
    title: title && title !== goal.title && (steps.length > 0 || !goal.renamed_from) ? title : undefined,
    steps: steps.length ? steps : undefined,
    by: item.by?.startsWith(`${goal.year}-`) && !goal.by && !goal.link ? item.by : undefined,
  }
  return wanted.title || wanted.steps || wanted.by ? wanted : null
}

function AddStep({ goal, write, onDone, already = false }: { goal: GoalView; write: Write; onDone: () => void; /** It happened already: one dated line. */ already?: boolean }) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const label = already ? 'What you did' : 'Next step'
  return (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return onDone()
        write((life) => addStep(life, goal.id, text, already ? { done_on: today() } : {})).then(onDone, (reason: Error) => setError(reason.message))
      }}
    >
      <span className="flex gap-2">
        <input
          autoFocus
          aria-label={`${label}: ${goal.title}`}
          placeholder={already ? 'What did you do?' : 'Small enough for a week'}
          maxLength={200}
          className={`${field} flex-1`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') onDone() }}
        />
        <button type="submit" className={secondary}>Add</button>
      </span>
      {error && <span role="alert" className="mt-1 block text-xs text-zinc-300">Not saved: {error}</span>}
    </form>
  )
}

function Steps({ goal, write, adding, setAdding }: { goal: GoalView; write: Write; adding: 'next' | 'done' | null; setAdding: (what: 'next' | 'done' | null) => void }) {
  const open = openSteps(goal)
  const done = doneSteps(goal).toSorted((a, b) => a.done_on!.localeCompare(b.done_on!))
  const change = (next: Parameters<Write>[0]) => void write(next).catch(() => undefined)
  const live = !demo && !goal.done && !goal.let_go
  return (
    <div>
      <h4 className="mb-1 text-xs text-zinc-500">Steps</h4>
      {open.length + done.length === 0 && <p className="text-sm text-zinc-500">None yet. One small one is enough to begin.</p>}
      <ul>
        {/* One list, so a step keeps the keyboard when it is ticked. */}
        {[...done, ...open.map((s) => ({ ...s, done_on: undefined }))].map((s) => (
          <li key={s.id ?? 'first'} className="group flex items-center gap-3 py-1 text-sm">
            <Check
              label={`${s.text} done`}
              checked={s.done_on !== undefined}
              onChange={(s.done_on ? !demo : live) ? () => change((l) => tickStep(l, goal.id, s.id, s.done_on ? null : today())) : undefined}
            />
            <span className={`min-w-0 flex-1 ${s.done_on ? 'text-zinc-500' : 'text-zinc-200'}`}>
              {s.text}
              {s.done_on && <span className="text-xs text-zinc-600"> {shortDate(s.done_on)}</span>}
            </span>
            {!demo && <TrashButton label={`Remove step: ${s.text}`} onClick={() => change((l) => removeStep(l, goal.id, s.id))} />}
          </li>
        ))}
      </ul>
      {adding ? (
        <AddStep key={adding} goal={goal} write={write} already={adding === 'done'} onDone={() => setAdding(null)} />
      ) : (
        live && (
          <p className="mt-1 flex gap-4">
            {open.length < MAX_OPEN_STEPS && <button type="button" className={quiet} onClick={() => setAdding('next')}>+ Next step</button>}
            {today().startsWith(`${goal.year}-`) && <button type="button" className={quiet} onClick={() => setAdding('done')}>+ Something you did</button>}
          </p>
        )
      )}
    </div>
  )
}

function Said({ goal, check, advice, write }: { goal: GoalView; check: Verdict | undefined; advice: Advice | undefined; write: Write }) {
  const plan = planLeft(goal, advice)
  const change = (next: Parameters<Write>[0]) => void write(next).catch(() => undefined)
  const offer = check?.next?.trim().slice(0, 200)
  const has = offer !== undefined && (goal.steps ?? []).some((s) => s.text === offer)
  if (!check && !advice) return null
  return (
    <div className="border-l border-zinc-800 pl-4 text-sm leading-relaxed">
      <h4 className="mb-1 text-xs text-zinc-500">
        Claude: <span className="text-zinc-200">{check ? VERDICT_WORDS[check.verdict] : CALL[advice!.call]}</span>
      </h4>
      <p className="text-zinc-300">{check ? check.judgement : advice!.why}</p>
      {offer && !has && !goal.done && !goal.let_go && (
        <p className="mt-1 text-zinc-400">
          Next: {offer}{' '}
          {!demo && openSteps(goal).length < MAX_OPEN_STEPS && (
            <button type="button" className={link} onClick={() => change((l) => addStep(l, goal.id, offer, { from: 'claude' }))}>
              Make it a step
            </button>
          )}
        </p>
      )}
      {plan && (
        <div className="mt-2 rounded-lg border border-zinc-800 p-3">
          {plan.title && <p className="text-zinc-100">{plan.title}</p>}
          {plan.steps && <ol className="list-decimal space-y-0.5 pl-5 text-zinc-400">{plan.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
          {plan.by && <p className="mt-1 text-xs text-zinc-500">Done by {shortMonth(plan.by)}</p>}
          <button
            type="button"
            disabled={demo}
            className={`${secondary} mt-2`}
            onClick={() => change((l) => takePlan(l, goal.id, { ...(plan.title ? { title: plan.title } : {}), ...(plan.steps ? { steps: plan.steps } : {}), ...(plan.by ? { by: plan.by } : {}) }))}
          >
            Use this plan
          </button>
        </div>
      )}
      <a href="#/ask" aria-label={`Ask about ${goal.title}`} className={`${quiet} mt-2 inline-block`} onClick={() => sessionStorage.setItem(ASK_ABOUT, `About “${goal.title}”: `)}>
        Ask about it →
      </a>
    </div>
  )
}

/** The moment a balance gets there is celebrated once on this Mac. */
const seenKey = (goal: GoalView) => `main-quest-reached-${goal.id}`
function newlyReached(goal: GoalView, met: boolean) {
  if (demo || met || !goal.reached || goal.reached !== today().slice(0, 7)) return false
  try {
    return localStorage.getItem(seenKey(goal)) === null
  } catch {
    return false
  }
}

export function GoalRow({ goal, data, write, check, advice, lanes = true, ask = false, area }: {
  goal: GoalView
  data: LifeData
  write: Write
  /** Claude's judgement of it, from its own year's view. */
  check?: Verdict
  /** Claude's plan for it, drafted before its year. */
  advice?: Advice
  /** Draw its year beside it. */
  lanes?: boolean
  /** It has been quiet longest: ask about this one. */
  ask?: boolean
  /** Say its part of life, where rows are not grouped by it. */
  area?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState<'next' | 'done' | null>(null)
  const [editing, setEditing] = useState(false)
  const track = data.tracks[goal.id]
  const numbers = data.numbers[goal.id] ?? null
  const [ticked, setTicked] = useState(false)
  const [reached] = useState(() => newlyReached(goal, track?.met_before_year ?? false))
  useEffect(() => {
    if (!reached) return
    try {
      localStorage.setItem(seenKey(goal), today())
    } catch {
      // Private windows may refuse; it is only shown again.
    }
  }, [reached, goal])
  const panel = useId()
  const row = useRef<HTMLButtonElement>(null)
  if (!track) return null

  const now = Number(data.today.slice(0, 4))
  const all = data.life.goals
  const change = (next: Parameters<Write>[0]) => void write(next).catch(() => undefined)
  const isOpen = !goal.done && !goal.let_go
  // Reached by the figures: there is nothing to untick.
  const byFigures = goal.reached !== undefined || goal.progress?.percent === 100
  const look = check && isOpen && NEEDS_LOOK.includes(check.verdict)
  const plan = planLeft(goal, advice)
  const line = standing(goal, track, numbers, data.today)
  const full = (data.years.find((y) => y.year === goal.year)?.goals ?? []).filter((g) => !g.done && !g.let_go).length >= MAX_OPEN_GOALS

  return (
    <li className="border-b border-zinc-800/50 last:border-0">
      <div className={lanes ? `relative ${beside(goal.year, data.today)}` : ''}>
        <div className="flex items-start gap-3 py-3">
          <span className="mt-0.5">
            <Check
              label={`${goal.title} done`}
              checked={goal.done}
              settled={goal.done && byFigures}
              onChange={demo || byFigures ? undefined : (done) => {
                setTicked(done)
                change((l) => changeGoal(l, goal.id, (g) => {
                  const rest = { ...g }
                  delete rest.done_on
                  if (done) delete rest.let_go
                  return { ...rest, done, ...(done ? { done_on: today() } : {}) }
                }))
              }}
            />
          </span>
          <div className="min-w-0 flex-1">
            <button ref={row} type="button" aria-expanded={open} aria-controls={panel} className="group flex w-full cursor-pointer items-start justify-between gap-3 text-left" onClick={() => setOpen(!open)}>
              <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`text-sm font-medium ${goal.let_go ? 'text-zinc-500' : 'text-zinc-100'} group-hover:text-white`}>{goal.title}</span>
                {area && <Tag>{area}</Tag>}
                {goal.carried_from && <span className="text-xs text-zinc-500">since {goal.carried_from}</span>}
                {look && <span className="rounded border border-zinc-300 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-zinc-100">{VERDICT_WORDS[check.verdict]}</span>}
                {plan && !open && <span className="text-xs text-zinc-300 underline decoration-zinc-600 underline-offset-4">Claude has a plan</span>}
                {goal.done && (ticked || reached) && <><Firework /><span role="status" className="text-xs text-zinc-300">Finished. Well done.</span></>}
              </span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`mt-1 shrink-0 text-zinc-500 group-hover:text-zinc-200 ${lanes ? 'sm:absolute sm:right-0 sm:top-3' : ''} ${open ? 'rotate-90' : ''}`}>
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
            {line && <p className="mt-0.5 text-xs leading-relaxed tabular-nums text-zinc-400">{line}</p>}
            {ask && isOpen && track.quiet_since && (
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-300">
                Quiet since {shortDate(track.quiet_since)}. Still want it?
                <button type="button" disabled={demo} className={link} onClick={() => { setOpen(true); setAdding('next') }}>Smaller step</button>
                <button type="button" disabled={demo} className={link} onClick={() => change((l) => park(l, goal.id))}>Someday</button>
                <button type="button" disabled={demo} className={link} onClick={() => change((l) => letGo(l, goal.id))}>Let go</button>
              </p>
            )}
            {goal.year < now && isOpen && !demo && !hasCopy(all, goal) && (
              <button type="button" className={`${link} mt-1`} onClick={() => change((l) => carryGoal(l, goal.id, now))}>Carry to {now}</button>
            )}
          </div>
        </div>
        {lanes && <div className="hidden pr-9 sm:block"><GoalLane goal={goal} track={track} today={data.today} /></div>}
      </div>

      {open && (
        <div id={panel} className="space-y-4 pb-5 pl-7">
          {editing ? (
            <EditGoal goal={all.find((g) => g.id === goal.id) ?? goal} write={write} onClose={() => { setEditing(false); row.current?.focus() }} />
          ) : (
            <>
              <MonthByMonth track={track} />
              <div className="grid gap-x-8 gap-y-4 empty:hidden lg:grid-cols-2">
                {(isOpen || Boolean(goal.steps?.length)) && <Steps goal={goal} write={write} adding={adding} setAdding={setAdding} />}
                <Said goal={goal} check={check} advice={advice} write={write} />
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {(isOpen || goal.why || goal.slipped) && <GoalLines goal={goal} write={write} editable={!demo} always />}
                {!demo && (
                  <>
                    <button type="button" className={quiet} onClick={() => setEditing(true)}>Edit</button>
                    {isOpen && goal.year >= now && <button type="button" className={quiet} onClick={() => change((l) => park(l, goal.id))}>Put in Someday</button>}
                    {isOpen && <button type="button" className={quiet} onClick={() => change((l) => letGo(l, goal.id))}>Let go</button>}
                    {goal.let_go && (
                      <button type="button" disabled={full} title={full ? `${goal.year} already has ${MAX_OPEN_GOALS} open goals` : undefined} className={quiet} onClick={() => change((l) => takeBack(l, goal.id))}>
                        Take it back
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${goal.title}`}
                      className={quiet}
                      onClick={() => {
                        if (window.confirm(`Remove “${goal.title}”?`)) change((l) => ({ ...l, goals: l.goals.filter((g) => g.id !== goal.id) }))
                      }}
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </li>
  )
}
