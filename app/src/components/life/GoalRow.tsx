/**
 * One goal in a line: its tick, where it stands and how it moved. Opening it shows the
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
import { endPause, looksOf, takenUp } from '../../../../domains/life/looks.ts'
import type { GoalFit } from '../../../../domains/life/fit.ts'
import type { GoalView, LifeData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { field, quiet, secondary, shortMonth, today } from '../../form.ts'
import { shortDate, wholeRm } from '../../format.ts'
import { Questions } from '../about/Questions.tsx'
import { Firework } from '../AllPaid.tsx'
import { Check, TrashButton } from '../rows.tsx'
import { held } from '../savings/words.ts'
import { Tag } from '../ui.tsx'
import { AfterSlip, WhatHappened } from './AfterSlip.tsx'
import { EditGoal } from './GoalForm.tsx'
import { GoalLines, KeepAndWhy } from './GoalLines.tsx'
import { planSteps, tookPlan, type Advice, type GoalSaid } from './goalSaid.ts'
import { monthsNamed, planDetail, standing } from './goalWords.ts'
import { MonthByMonth } from './MonthByMonth.tsx'
import { SpendingMonths } from './SpendingMonths.tsx'
import { GoalLane, beside } from './Track.tsx'
import type { Write } from './useLife.ts'
import { ASK_ABOUT, VERDICT_WORDS, needsLook, saidWords } from './words.ts'

const link = `${quiet} underline underline-offset-4`
const bright = 'cursor-pointer py-1 text-xs text-zinc-300 underline underline-offset-4 hover:text-white disabled:opacity-40'

/** What is left of Claude's plan for a goal: nothing once it was taken. */
export function planLeft(goal: GoalView, item: Advice | undefined) {
  if (!item || goal.done || goal.let_go) return null
  // The name of a goal that follows a saving or a kind of spending says its amount, which only the user changes, in Edit.
  const title = goal.link && goal.link.kind !== 'hajj' ? undefined : item.title?.trim().slice(0, 200)
  if (tookPlan(goal, item)) return null
  const steps = planSteps(item)
  const wanted = {
    title: title && title !== goal.title && (steps.length > 0 || !goal.renamed_from) ? title : undefined,
    steps: steps.length ? steps : undefined,
    // A month the user set is moved only as part of a plan, and the row shows both.
    by: item.by?.startsWith(`${goal.year}-`) && item.by !== goal.by && !goal.link && (!goal.by || steps.length > 0) ? item.by : undefined,
  }
  return wanted.title || wanted.steps || wanted.by ? wanted : null
}

export function AddStep({ goal, write, onDone, already = false }: { goal: GoalView; write: Write; onDone: () => void; /** It happened already: one dated line. */ already?: boolean }) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const label = already ? 'What you did' : 'Next step'
  return (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return onDone()
        write((life) => addStep(life, goal.id, text, already ? { done_on: today() } : { on: today() })).then(onDone, (reason: Error) => setError(reason.message))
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

/** What the user did answers it: a target changed after Claude wrote, or, for a goal with no saving behind it, the plan taken. */
export const answered = (goal: GoalView, said: GoalSaid | undefined) =>
  Boolean(said && (goal.link && goal.link.kind !== 'hajj' ? said.old && goal.link.was?.some((w: { until: string }) => w.until >= said.on) : said.taken))

/** What to do with a goal. More of a saving only while the app's own sums find room, which an older view cannot know. */
const callOf = (goal: GoalView, said: GoalSaid | undefined, suggested: GoalFit['suggested'] | undefined) => {
  const call = (said?.check ?? said?.advice)?.call
  return call === 'raise' && goal.link?.kind === 'account' && suggested?.direction !== 'raise' ? undefined : call
}
const CHANGES = ['shrink', 'raise', 'sharpen']

/** Claude's two answers about a goal, whether it can be done and what to do with it, one reason, and the ways to act on it. */
function Said({ goal, said, suggested, write, onTarget, onEdit, onKept }: {
  goal: GoalView
  said: GoalSaid
  /** The app's own figure for another target, from the plan. */
  suggested: GoalFit['suggested'] | undefined
  write: Write
  onTarget: (suggested_sen?: number) => void
  onEdit: () => void
  onKept: () => void
}) {
  const { check, advice } = said
  const { verdict, question } = (check ?? advice)!
  const call = callOf(goal, said, suggested)
  const plan = planLeft(goal, advice)
  const change = (next: Parameters<Write>[0]) => void write(next).catch(() => undefined)
  const offer = check?.next?.trim().slice(0, 200)
  const has = offer !== undefined && (goal.steps ?? []).some((s) => s.text === offer)
  const isOpen = !goal.done && !goal.let_go
  const asks = isOpen && verdict === 'unclear' ? question : undefined
  const acts = isOpen && !demo && call !== undefined && verdict !== 'unclear' && !answered(goal, said)
  const saving = goal.link?.kind === 'account'
  const changes = call !== undefined && CHANGES.includes(call)
  // The figure is offered only where it goes the way Claude says.
  const figure = suggested && suggested.direction === (call === 'shrink' ? 'lower' : call === 'raise' ? 'raise' : null) ? suggested.target_sen : undefined
  return (
    <div className="border-l border-zinc-800 pl-4 text-sm leading-relaxed">
      <h4 className="text-xs text-zinc-500">Claude</h4>
      <p className="mb-1 font-medium text-zinc-100">{saidWords({ verdict, call: isOpen ? call : undefined })}</p>
      {asks ? <Questions one questions={[`${goal.title}: ${asks}`]} /> : <p className="text-zinc-300">{check ? check.judgement : advice!.why}</p>}
      {said.old && isOpen && <p className="mt-1 text-xs text-zinc-500">Written before your last changes.</p>}
      {offer && !has && isOpen && !asks && (
        <p className="mt-1 text-zinc-400">
          Next: {offer}{' '}
          {!demo && openSteps(goal).length < MAX_OPEN_STEPS && (
            <button type="button" className={link} onClick={() => change((l) => addStep(l, goal.id, offer, { on: today(), from: 'claude' }))}>
              Make it a step
            </button>
          )}
        </p>
      )}
      {plan && !asks && (
        <div className="mt-2 rounded-lg border border-zinc-800 p-3">
          {plan.title && <p className="text-zinc-100">{plan.title}</p>}
          {plan.steps && <ol className="list-decimal space-y-0.5 pl-5 text-zinc-400">{plan.steps.map((s) => <li key={s}>{s}</li>)}</ol>}
          {plan.by && <p className="mt-1 text-xs text-zinc-500">Done by {shortMonth(plan.by)}{goal.by && `, was ${shortMonth(goal.by)}`}</p>}
          <button
            type="button"
            disabled={demo}
            className={`${secondary} mt-2`}
            onClick={() => change((l) => takePlan(l, goal.id, { ...(plan.title ? { title: plan.title } : {}), ...(plan.steps ? { steps: plan.steps } : {}), ...(plan.by ? { by: plan.by } : {}) }, undefined, today()))}
          >
            Use this plan
          </button>
        </div>
      )}
      {acts && (
        <div className="mt-1 flex flex-wrap items-center gap-x-4">
          {saving && changes && (
            <button type="button" className={bright} aria-label={`Change target${figure === undefined ? '' : ` to RM ${wholeRm(figure)}`}: ${goal.title}`} onClick={() => onTarget(figure)}>
              Change target{figure !== undefined && ` to RM ${wholeRm(figure)}`}
            </button>
          )}
          {!saving && changes && !plan && <button type="button" className={bright} aria-label={`Change this goal: ${goal.title}`} onClick={onEdit}>Change this goal</button>}
          {call === 'someday' && goal.year >= Number(today().slice(0, 4)) && (
            <button type="button" className={bright} onClick={() => change((l) => park(l, goal.id, today()))}>Put it in Someday</button>
          )}
          {changes && !goal.why && <KeepAndWhy goal={goal} write={write} look={bright} onSaved={onKept} />}
          {saving && changes && <a href="#/planning" className={bright}>Open Planning</a>}
        </div>
      )}
      {!asks && (
        <a href="#/ask" aria-label={`Ask about ${goal.title}`} className={`${quiet} mt-2 inline-block`} onClick={() => sessionStorage.setItem(ASK_ABOUT, `About “${goal.title}”: `)}>
          Ask about it →
        </a>
      )}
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

export function GoalRow({ goal, data, write, said, lanes = true, ask = false, area }: {
  goal: GoalView
  data: LifeData
  write: Write
  /** What Claude said of it, if anything. */
  said?: GoalSaid
  /** Draw its year beside it. */
  lanes?: boolean
  /** It slipped longest ago: offer a way back. */
  ask?: boolean
  /** Say its part of life, where rows are not grouped by it. */
  area?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState<'next' | 'done' | null>(null)
  const [editing, setEditing] = useState<false | 'all' | { suggested_sen?: number }>(false)
  const track = data.tracks[goal.id]
  const numbers = data.numbers[goal.id] ?? null
  const [ticked, setTicked] = useState(false)
  const [telling, setTelling] = useState(false)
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

  /** After the link that was used is gone, but never away from where the user went since. */
  const toRow = () => requestAnimationFrame(() => { if (document.activeElement === document.body) row.current?.focus() })
  const now = Number(data.today.slice(0, 4))
  const all = data.life.goals
  const change = (next: Parameters<Write>[0]) => void write(next).catch(() => undefined)
  const isOpen = !goal.done && !goal.let_go
  // Reached by the figures: there is nothing to untick.
  const byFigures = goal.reached !== undefined || goal.progress?.percent === 100
  const judged = said?.check ?? said?.advice
  const fit = data.fits[goal.id]
  const call = callOf(goal, said, fit?.suggested)
  // A stretch kept with a reason is settled; one at risk is still worth a look.
  const settled = answered(goal, said) || (judged?.verdict === 'stretch' && Boolean(goal.why))
  const look = judged?.verdict && isOpen && !settled && needsLook(judged.verdict, call) ? judged.verdict : null
  const plan = planLeft(goal, said?.advice)
  const next = said?.check?.next?.trim().slice(0, 200)
  const offer = next && !goal.steps?.some((s) => s.text === next) ? next : undefined
  const line = standing(goal, track, numbers, data.today, { fit, plan: data.plan_years[goal.year] })
  const details = planDetail(goal, track, numbers, fit)
  const account = goal.link?.kind === 'account' ? data.accounts.find((a) => a.id === (goal.link as { account: string }).account) : undefined
  const elsewhere = isOpen && goal.year >= now && account?.goal && account.goal.target !== goal.progress?.target ? account.goal : null
  const whyAsked = Boolean(isOpen && !demo && !goal.why && said && !answered(goal, said) && call && CHANGES.includes(call) && judged?.verdict !== 'unclear')
  const short = isOpen && track.to_go !== 0 && fit && numbers?.planned_monthly_sen ? (data.plan_years[goal.year]?.short ?? []) : []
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
                {look && !open && <span className="rounded border border-zinc-300 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-zinc-100">{VERDICT_WORDS[look]}</span>}
                {plan && !look && !open && <span className="text-xs text-zinc-300 underline decoration-zinc-600 underline-offset-4">Claude has a plan</span>}
                {goal.done && (ticked || reached) && <><Firework /><span role="status" className="text-xs text-zinc-300">Finished. Well done.</span></>}
              </span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`mt-1 shrink-0 text-zinc-500 group-hover:text-zinc-200 ${lanes ? 'sm:absolute sm:right-0 sm:top-3' : ''} ${open ? 'rotate-90' : ''}`}>
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
            {line && <p className="mt-0.5 text-xs leading-relaxed tabular-nums text-zinc-400">{line}</p>}
            {ask && isOpen && (
              <div className="mt-1.5">
                {track.quiet_since && <p className="text-xs text-zinc-300">{track.pause_ended ? `Your pause ended ${shortDate(track.pause_ended)}` : `Quiet since ${shortDate(track.quiet_since)}`}. Still want it?</p>}
                {track.spending && <p className="text-xs text-zinc-300">This month went past the limit. Each month stands on its own. What would help?</p>}
                <AfterSlip kind={track.kind} goal={goal.id} title={goal.title} idea={offer} last={looksOf(data.life, goal.id).at(-1)} write={write} onAnswered={() => setTelling(true)} />
                {track.quiet_since && (
                  <p className="mt-2 flex gap-3">
                    <button type="button" disabled={demo} className={link} onClick={() => change((l) => park(l, goal.id, today()))}>Someday</button>
                    <button type="button" disabled={demo} className={link} onClick={() => change((l) => letGo(l, goal.id, today()))}>Let go</button>
                  </p>
                )}
              </div>
            )}
            {telling && <WhatHappened goal={goal.id} title={goal.title} write={write} onDone={() => { setTelling(false); toRow() }} />}
            {track.paused_until && (
              <p className="mt-1 text-xs text-zinc-500">
                Paused until {shortDate(track.paused_until)}{' '}
                {!demo && <button type="button" aria-label={`Start again: ${goal.title}`} className={link} onClick={() => change((l) => endPause(l, goal.id, today()))}>Start again</button>}
              </p>
            )}
            {goal.year < now && isOpen && !demo && !hasCopy(all, goal) && (
              <button type="button" className={`${link} mt-1`} onClick={() => change((l) => carryGoal(l, goal.id, now, undefined, today()))}>Carry to {now}</button>
            )}
          </div>
        </div>
        {lanes && <div className="hidden pr-9 sm:block"><GoalLane goal={goal} track={track} today={data.today} /></div>}
      </div>

      {open && (
        <div id={panel} className="space-y-4 pb-5 pl-7">
          {editing ? (
            <EditGoal goal={all.find((g) => g.id === goal.id) ?? goal} data={data} write={write} unit={track.unit ?? 'RM'} toTarget={editing === 'all' ? undefined : editing} onClose={() => { setEditing(false); row.current?.focus() }} />
          ) : (
            <>
              {(details.length > 0 || short.length > 0 || elsewhere) && (
                <div className="space-y-0.5 text-xs leading-relaxed tabular-nums text-zinc-400">
                  {details.map((d) => <p key={d}>{d}</p>)}
                  {short.length > 0 && (
                    <p>
                      {monthsNamed(short.map((m) => m.month), goal.year)} {short.length === 1 ? 'costs' : 'cost'} more than your pay and what the months before leave. See <a href="#/planning" className="text-zinc-300 underline underline-offset-4">Planning</a>.
                    </p>
                  )}
                  {elsewhere && (
                    <p>
                      <a href="#/savings" className="text-zinc-300 underline underline-offset-4">Savings</a> has {held(elsewhere.target, account!.unit)} as its own target{elsewhere.by && `, by ${shortMonth(elsewhere.by)}`}.
                    </p>
                  )}
                </div>
              )}
              <MonthByMonth track={track} />
              {track.spending && <SpendingMonths track={track.spending} />}
              <div className="grid gap-x-8 gap-y-4 empty:hidden lg:grid-cols-2">
                {(isOpen || Boolean(goal.steps?.length)) && <Steps goal={goal} write={write} adding={adding} setAdding={setAdding} />}
                {said && <Said goal={goal} said={said} suggested={fit?.suggested} write={write} onTarget={(suggested_sen) => setEditing(suggested_sen === undefined ? {} : { suggested_sen })} onEdit={() => setEditing('all')} onKept={toRow} />}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {(isOpen || goal.why || goal.slipped) && <GoalLines goal={goal} write={write} editable={!demo} always asked={whyAsked} />}
                {!demo && (
                  <>
                    <button type="button" className={quiet} onClick={() => setEditing('all')}>Edit</button>
                    {isOpen && goal.year >= now && <button type="button" className={quiet} onClick={() => change((l) => park(l, goal.id, today()))}>Put in Someday</button>}
                    {isOpen && <button type="button" className={quiet} onClick={() => change((l) => letGo(l, goal.id, today()))}>Let go</button>}
                    {goal.let_go && (
                      <button type="button" disabled={full} title={full ? `${goal.year} already has ${MAX_OPEN_GOALS} open goals` : undefined} className={quiet} onClick={() => change((l) => takenUp(takeBack(l, goal.id), goal.id, today()))}>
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
