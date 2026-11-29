/** The score out of 100: what to work on, the quick questions it still needs, and what is fine. */
import { useState } from 'react'
import { SCORE_QUESTIONS } from '../../../../domains/money/health.ts'
import type { Health, ScoreQuestion } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, toggleOff, toggleOn } from '../../form.ts'
import { useAbout } from '../about/useAbout.ts'
import { XpBar } from '../ui.tsx'

type Factor = Health['factors'][number]

function Ask({ id, value, onPick }: { id: ScoreQuestion; value: number | null; onPick: (value: number) => void }) {
  const { question, options } = SCORE_QUESTIONS[id]
  return (
    <div role="group" aria-label={question}>
      <p className="text-sm text-zinc-300">{question}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {options.map(([label, points]) => (
          <button key={label} type="button" disabled={demo} aria-pressed={value === points} className={value === points ? toggleOn : toggleOff} onClick={() => onPick(points)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

function Part({ factor, onPick }: { factor: Factor; onPick: (id: ScoreQuestion, value: number) => void }) {
  const [changing, setChanging] = useState(false)
  const value = factor.value!
  const low = value < 75
  const asked = factor.id in SCORE_QUESTIONS ? (factor.id as ScoreQuestion) : null
  const answer = asked && SCORE_QUESTIONS[asked].options.find(([, points]) => points === value)?.[0]

  return (
    <li className="text-xs leading-relaxed">
      <div className="flex gap-2">
        <span aria-hidden className={`w-3 shrink-0 text-center ${low ? 'font-bold text-zinc-100' : 'text-zinc-500'}`}>{low ? '!' : '✓'}</span>
        <span className="min-w-0">
          <span className={low ? 'text-zinc-100' : 'text-zinc-400'}>{factor.title}</span>
          <span className="sr-only">{low ? ', to work on' : ', fine'}</span>
          <span className="tabular-nums text-zinc-600"> {value}</span>
          <span className="block text-zinc-500">
            {answer && `You said: ${answer.toLowerCase()}. `}
            {factor.detail}
            {asked && (
              <button type="button" className={`${quiet} ml-1 underline underline-offset-4`} onClick={() => setChanging(!changing)}>Change</button>
            )}
          </span>
        </span>
      </div>
      {changing && asked && <div className="mt-2 pl-5"><Ask id={asked} value={value} onPick={(next) => { setChanging(false); onPick(asked, next) }} /></div>}
    </li>
  )
}

export function Score({ health, worry, onSaved }: { health: Health; worry: string | undefined; onSaved: () => void }) {
  const { about, save, error } = useAbout(onSaved)
  const pick = (id: ScoreQuestion, value: number) => {
    void save((before) => ({ ...before, score: { ...before.score, [id]: value } })).catch(() => undefined)
  }
  const known = health.factors.filter((f) => f.value !== null)
  const low = known.filter((f) => f.value! < 75)
  const fine = known.filter((f) => f.value! >= 75)
  const waiting = health.factors.filter((f) => f.value === null && f.id in SCORE_QUESTIONS)
  const list = (factors: Factor[]) => (
    <ul className="mt-3 grid gap-x-5 gap-y-2 sm:grid-cols-2">
      {factors.map((f) => <Part key={f.id} factor={f} onPick={pick} />)}
    </ul>
  )

  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-3xl font-semibold tabular-nums">{health.score ?? '–'}</span>
        <span className="text-xs text-zinc-500">out of 100</span>
        <span className="text-base font-medium text-zinc-100">{health.label}</span>
      </div>
      <XpBar percent={health.score ?? 0} label="Money health score" />
      {health.answered < health.factors.length && (
        <p className="mt-1 text-xs text-zinc-500">Based on {health.answered} of {health.factors.length} parts so far.</p>
      )}
      {(health.worried || worry) && (
        <p className="mt-3 text-sm leading-relaxed text-zinc-200">
          {health.worried && <span className="font-medium">Should you worry? {health.worried}. </span>}
          {worry && <span className="text-zinc-300">{worry}</span>}
        </p>
      )}

      {waiting.length > 0 && about && (
        <details className="mt-3 rounded-lg border border-zinc-700 p-3">
          <summary className="cursor-pointer text-sm text-zinc-200">
            Answer {waiting.length} quick question{waiting.length === 1 ? '' : 's'} to complete your score
          </summary>
          <div className="mt-3 space-y-3">
            {waiting.map((f) => <Ask key={f.id} id={f.id as ScoreQuestion} value={null} onPick={(value) => pick(f.id as ScoreQuestion, value)} />)}
          </div>
        </details>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-zinc-300">Not saved: {error}</p>}

      {/* What needs work stays in view; what is fine folds away. */}
      {low.length > 0 && list(low)}
      {fine.length > 0 && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-200">What is fine · {fine.length}</summary>
          {list(fine)}
        </details>
      )}
      <p className="mt-2 text-[10px] text-zinc-600">
        Parts and bands follow the Financial Health Network’s FinHealth Score; spread is our own addition.
      </p>
    </div>
  )
}
