/** The one card at the top of Health: the next small step, and the weigh-in that moves it. */
import { useEffect, useState, type FormEvent } from 'react'
import type { LifeData } from '../../../shared.ts'
import { api, demo } from '../../api.ts'
import { field, primary, quiet, secondary, today } from '../../form.ts'
import { shortDate } from '../../format.ts'
import { Firework } from '../AllPaid.tsx'
import { CardLabel } from '../CardLabel.tsx'

/** Once a week is enough, so inside a week the form does not ask. */
const WEEK = 7

function WeighIn({ data, reload }: { data: LifeData; reload: () => void }) {
  const [value, setValue] = useState('')
  const [date, setDate] = useState(today())
  const [other, setOther] = useState(false)
  const [failed, setFailed] = useState<string>()
  const [saved, setSaved] = useState(false)
  const asks = !data.weight || data.weight.days_since >= WEEK

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const weight = Number(value.trim().replace(',', '.'))
    if (!(weight >= 30 && weight <= 300)) return setFailed('Type your weight in kg.')
    const before = data.profile ?? { schema_version: 1 as const, about: {}, career: [], skills: [], languages: [], certifications: [], education: [], weight: [] }
    try {
      await api('profile', {
        method: 'PUT',
        body: { value: { ...before, weight: [...before.weight.filter((w) => w.date !== date), { date, kg: weight }] }, version: data.profile_version },
      })
      setValue('')
      setFailed(undefined)
      setSaved(true)
      reload()
    } catch (reason) {
      setFailed(`Not saved: ${(reason as Error).message}`)
    }
  }

  return (
    <div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => void save(e)}>
        <label className="block text-xs text-zinc-500">
          Weigh in (kg)
          <input aria-label="Weigh in (kg)" inputMode="decimal" className={`${field} mt-1 block w-28`} value={value} onChange={(e) => { setValue(e.target.value); setSaved(false) }} />
        </label>
        {other && (
          <label className="block text-xs text-zinc-500">
            On
            <input autoFocus type="date" max={today()} aria-label="Weighed on" className={`${field} mt-1 block`} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        )}
        <button type="submit" disabled={demo || !value.trim()} className={asks ? primary : secondary}>Add</button>
      </form>
      {!other && <button type="button" className={`${quiet} mt-1.5`} onClick={() => setOther(true)}>Today · another day?</button>}
      <p role="status" className="text-xs text-zinc-400">
        {saved && (data.body_track.weight && !data.body_track.weight.pace && !data.body_track.weight.reached ? 'Saved. Three weigh-ins over two weeks will show your pace.' : 'Saved.')}
      </p>
      {failed && <p role="alert" className="mt-1 text-xs text-zinc-300">{failed}</p>}
    </div>
  )
}

/** Each step is celebrated once on this Mac, never again on a later visit. */
function StepFirework({ step }: { step: string }) {
  const key = `main-quest-step-${step}`
  const [fresh] = useState(() => {
    try {
      return !demo && localStorage.getItem(key) === null
    } catch {
      return false
    }
  })
  useEffect(() => {
    if (!fresh) return
    try {
      localStorage.setItem(key, today())
    } catch {
      // Private windows may refuse; it is only shown again.
    }
  }, [fresh, key])
  return fresh ? <Firework /> : null
}

function Words({ data }: { data: LifeData }) {
  const { next, hold } = data.small_steps
  const plan = data.weight
  const goal = data.life.health.weight_goal
  const line = 'text-2xl font-semibold tabular-nums text-zinc-100 sm:text-3xl'
  if (!plan) return <p className="text-sm text-zinc-300">Your first weigh-in starts the line.</p>
  if (plan.status === 'reached') return <p className={`${line} flex items-center gap-2`}>Hold it here {goal && <StepFirework key={`${goal.start_date}-${goal.target_kg}`} step={`${goal.start_date}-${goal.target_kg}`} />}</p>
  if (!next) return <p className="max-w-sm text-sm text-zinc-300">{plan.status === 'none' ? 'Set a goal below and it is split into steps small enough to see.' : 'Weigh in to move the line.'}</p>
  if (hold) {
    return (
      <>
        <p className={`${line} flex items-center gap-2`}>Stay around {hold.kg} kg {goal && <StepFirework key={`${goal.start_date}-${hold.kg}`} step={`${goal.start_date}-${hold.kg}`} />}</p>
        <p className="mt-1 text-sm text-zinc-400">A few weeks here makes it yours. After that, {next.kg} kg{next.by && `, by about ${shortDate(next.by)}`}.</p>
      </>
    )
  }
  return (
    <>
      <p className={line}>{next.kg} kg{next.by && <span className="ml-2 text-base font-normal text-zinc-400">by about {shortDate(next.by)}</span>}</p>
      <p className="mt-1 text-sm text-zinc-400">
        {next.by ? 'That keeps you on the date you chose.' : data.life.health.weight_goal?.by && !plan.too_fast ? 'Weigh in and it gets a date.' : 'One step at a time, at a pace you can keep.'}
      </p>
    </>
  )
}

export function NextStep({ data, reload }: { data: LifeData; reload: () => void }) {
  return (
    <section aria-label="Next small step" className="mt-6 rounded-xl border border-zinc-700 bg-zinc-900/60 px-5 py-4">
      <CardLabel icon="goals">{data.small_steps.hold || data.weight?.status === 'reached' ? 'Step reached' : 'Next small step'}</CardLabel>
      <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4">
        <div className="min-w-0">
          <Words data={data} />
        </div>
        <WeighIn data={data} reload={reload} />
      </div>
    </section>
  )
}
