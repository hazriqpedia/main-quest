/** Health: where your weight is, where it is going, and the small weekly things that move it. */
import { useState, type FormEvent } from 'react'
import type { LifeData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { Firework } from '../components/AllPaid.tsx'
import { Figure, WithAside } from '../components/Layout.tsx'
import { ImportCard, SleepAndMovement } from '../components/life/Activity.tsx'
import { GoalList, NewGoal } from '../components/life/GoalList.tsx'
import { Habits } from '../components/life/Habits.tsx'
import { LifeViewCard } from '../components/life/LifeViewCard.tsx'
import { useLife, type Write } from '../components/life/useLife.ts'
import { WeightChart } from '../components/life/WeightChart.tsx'
import { Form } from '../components/savings/forms.tsx'
import { Card, Section, XpBar } from '../components/ui.tsx'
import { field, quiet, required, secondary, today } from '../form.ts'
import { shortDate } from '../format.ts'

const STEP = { five: '5% lighter', ten: '10% lighter', screening: 'Below the Hajj check', goal: 'Your goal' } as const
const kg = (value: number) => `${value} kg`
type Plan = NonNullable<LifeData['weight']>

/** The one-line answer to "how am I doing?" */
function verdict(plan: Plan): string {
  if (plan.status === 'none') return 'Set a goal and the line gets somewhere to go.'
  if (plan.status === 'reached') return 'You reached your goal. Well done.'
  const pace = plan.needed_per_week_kg === null ? '' : ` You need about ${kg(plan.needed_per_week_kg)} a week.`
  if (plan.status === 'on_track') return `You are on track.${pace}`
  if (plan.status === 'behind') {
    return `${plan.recent_per_week_kg! > 0 ? `You are losing ${kg(plan.recent_per_week_kg!)} a week, slower than your date needs.` : 'The line is not moving down yet. That is normal at the start; keep going.'}${pace}`
  }
  return `Weigh in each week for two weeks and your pace will show.${pace}`
}

function Hero({ plan }: { plan: Plan }) {
  const justDone = plan.milestones.find((m) => m.id === plan.just_reached)
  return (
    <Card className="mb-4 p-5">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-4xl font-semibold tabular-nums">{plan.latest_kg}</span>
        <span className="text-sm text-zinc-500">kg</span>
        {plan.lost_kg !== 0 && (
          <span className="text-base text-zinc-200">
            {plan.lost_kg > 0 ? `${kg(plan.lost_kg)} lighter` : `${kg(-plan.lost_kg)} heavier`} {plan.status === 'none' ? 'than your first weigh-in' : 'than when you started'}
          </span>
        )}
      </div>
      {plan.percent !== null && (
        <>
          <XpBar percent={plan.percent} label="Progress to goal weight" />
          <p className="mt-1.5 text-xs tabular-nums text-zinc-500">
            {plan.percent}% of the way{plan.to_go_kg ? ` · ${kg(plan.to_go_kg)} to go` : ''}
            {plan.projected_date && ` · at this pace, around ${shortDate(plan.projected_date)}`}
          </p>
        </>
      )}
      <p className="mt-3 text-sm text-zinc-200">{verdict(plan)}</p>
      {justDone && (
        <p className="mt-2 flex items-center gap-2 text-sm text-zinc-100">
          Step reached: {STEP[justDone.id]} <Firework />
        </p>
      )}
      {plan.next && !justDone && (
        <p className="mt-1 text-sm text-zinc-400">
          Next step: {STEP[plan.next.id].toLowerCase()}, at {kg(plan.next.kg)}.
        </p>
      )}
      {plan.too_fast && <p className="mt-2 text-xs text-zinc-300">Your date asks for faster than usually advised (about 0.5 to 1 kg a week). Consider a later date, and ask a doctor.</p>}
    </Card>
  )
}

function WeighIn({ data, reload }: { data: LifeData; reload: () => void }) {
  const [value, setValue] = useState('')
  const [date, setDate] = useState(today())
  const [failed, setFailed] = useState<string>()
  const plan = data.weight

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const weight = Number(value)
    if (!(weight >= 30 && weight <= 300)) return setFailed('Type your weight in kg.')
    const before = data.profile ?? { schema_version: 1 as const, about: {}, career: [], skills: [], languages: [], certifications: [], education: [], weight: [] }
    try {
      await api('profile', {
        method: 'PUT',
        body: { value: { ...before, weight: [...before.weight.filter((w) => w.date !== date), { date, kg: weight }] }, version: data.profile_version },
      })
      setValue('')
      setFailed(undefined)
      reload()
    } catch (reason) {
      setFailed((reason as Error).message)
    }
  }

  return (
    <div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => void save(e)}>
        <label className="block text-xs text-zinc-500">
          Weight (kg)
          <input aria-label="Weight (kg)" inputMode="decimal" className={`${field} mt-1 block w-28`} value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <label className="block text-xs text-zinc-500">
          On
          <input type="date" max={today()} aria-label="Weighed on" className={`${field} mt-1 block`} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <button type="submit" disabled={demo || !value.trim()} className={secondary}>Add</button>
      </form>
      {plan && (
        <p className="mt-2 text-xs text-zinc-500">
          {plan.days_since === 0 ? 'Weighed in today.' : `Last weighed ${plan.days_since} day${plan.days_since === 1 ? '' : 's'} ago.`}
          {plan.weeks_in_a_row > 1 && ` ${plan.weeks_in_a_row} weeks in a row.`}
          {plan.days_since >= 7 && ' Once a week is enough.'}
        </p>
      )}
      {failed && <p role="alert" className="mt-1 text-xs text-zinc-300">{failed}</p>}
    </div>
  )
}

function Goal({ data, write }: { data: LifeData; write: Write }) {
  const goal = data.life.health.weight_goal
  const plan = data.weight
  const [editing, setEditing] = useState(false)
  const [target, setTarget] = useState('')
  const [by, setBy] = useState('')

  const save = async (kilos: number, date: string) => {
    if (!plan) throw new Error('Add a weigh-in first.')
    if (kilos < 30 || kilos > 300) throw new Error('A goal between 30 and 300 kg.')
    if (plan.healthy_floor_kg !== null && kilos < plan.healthy_floor_kg) throw new Error(`Below ${kg(plan.healthy_floor_kg)} would be underweight for your height.`)
    if (date && date <= data.today) throw new Error('Pick a date in the future.')
    // Changing the target keeps the starting point, so progress is not lost.
    const start = goal ? { start_kg: goal.start_kg, start_date: goal.start_date } : { start_kg: plan.latest_kg, start_date: data.today }
    await write((life) => ({ ...life, health: { ...life.health, weight_goal: { target_kg: kilos, ...(date ? { by: date } : {}), ...start } } }))
  }
  const open = () => {
    setTarget(goal ? String(goal.target_kg) : '')
    setBy(goal?.by ?? '')
    setEditing(true)
  }

  return (
    <div>
      {goal ? (
        <Figure large label="Goal" value={kg(goal.target_kg)} note={goal.by ? `by ${shortDate(goal.by)} · from ${kg(goal.start_kg)}` : `from ${kg(goal.start_kg)}`} />
      ) : (
        <p className="text-sm text-zinc-300">No weight goal yet.</p>
      )}
      {editing ? (
        <div className="mt-2">
          <Form onCancel={() => setEditing(false)} onSave={() => save(required(target, 'Goal weight'), by)}>
            <label className="block text-xs text-zinc-500">
              Goal weight (kg)
              <input aria-label="Goal weight (kg)" inputMode="decimal" className={`${field} mt-1 w-full`} value={target} onChange={(e) => setTarget(e.target.value)} />
            </label>
            <label className="block text-xs text-zinc-500">
              By
              <input type="date" aria-label="Goal date" min={data.today} className={`${field} mt-1 w-full`} value={by} onChange={(e) => setBy(e.target.value)} />
            </label>
          </Form>
        </div>
      ) : (
        !demo && (
          <div className="mt-1 flex flex-wrap gap-x-4">
            <button type="button" className={quiet} onClick={open}>{goal ? 'Change goal' : 'Set a goal'}</button>
            {!goal && plan && (
              <button type="button" className={quiet} onClick={() => void save(plan.suggested_first_kg, '').catch(() => undefined)}>
                Start with 5%: {kg(plan.suggested_first_kg)}
              </button>
            )}
            {goal && (
              <button
                type="button"
                className={quiet}
                onClick={() => {
                  if (window.confirm('Remove the weight goal? Your weigh-ins stay.')) {
                    void write((life) => ({ ...life, health: { habits: life.health.habits } })).catch(() => undefined)
                  }
                }}
              >
                Remove goal
              </button>
            )}
          </div>
        )
      )}
    </div>
  )
}

export function Health() {
  const { data, error, problem, write, load } = useLife()
  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const now = Number(data.today.slice(0, 4))
  const plan = data.weight
  const goals = data.years.flatMap((y) => (y.year >= now ? y.goals.filter((g) => g.area === 'health') : []))

  return (
    <WithAside
      aside={
        <>
          <Card className="space-y-4 p-5">
            <Goal data={data} write={write} />
            {data.body.bmi !== null && (
              <div className="border-t border-zinc-800/50 pt-3">
                <Figure label="Body-mass index" value={String(data.body.bmi)} />
                <p className="mt-1 text-xs text-zinc-500">
                  The Hajj health check looks more closely above {data.bmi_limit}
                  {plan?.screening_kg != null && `, which is ${kg(plan.screening_kg)} for your height`}. It is not a refusal.
                </p>
              </div>
            )}
            <p className="border-t border-zinc-800/50 pt-3 text-xs text-zinc-600">
              Losing 5 to 10% already tends to help blood pressure, cholesterol and sugar. General guidance, not medical advice.
            </p>
          </Card>
          {data.activity && <ImportCard activity={data.activity} imported={data.export_upkeep} folder={data.export_folder} reload={load} />}
        </>
      }
      bar={
        <div className="flex justify-between text-sm">
          <span className="text-xs text-zinc-500">Weight</span>
          <span className="tabular-nums">{plan ? kg(plan.latest_kg) : '–'}{data.life.health.weight_goal && ` → ${kg(data.life.health.weight_goal.target_kg)}`}</span>
        </div>
      }
    >
      {problem && <p role="alert" className="mb-4 text-sm text-zinc-300">Not saved: {problem}</p>}
      {plan && <Hero plan={plan} />}
      <LifeViewCard tab="health" data={data} write={write} onSaved={load} first />
      {/* On a phone the side column is hidden, so the goal sits here. */}
      <Card className="my-4 lg:hidden"><Goal data={data} write={write} /></Card>
      {data.activity && <div className="mb-4 lg:hidden"><ImportCard activity={data.activity} imported={data.export_upkeep} folder={data.export_folder} reload={load} /></div>}

      <Section title="Your line" icon="analysis">
        <Card className="space-y-4">
          <WeighIn data={data} reload={load} />
          <WeightChart weighIns={data.weigh_ins} goal={data.life.health.weight_goal} screening={plan?.screening_kg ?? null} today={data.today} />
        </Card>
      </Section>

      {data.activity && <SleepAndMovement activity={data.activity} />}

      {plan && plan.milestones.length > 0 && (
        <Section title="On the way to your goal" icon="goals">
          <Card>
            <ul className="space-y-2">
              {plan.milestones.map((m) => (
                <li key={m.id} className="flex items-center gap-3 text-sm">
                  <span aria-hidden className={`w-4 text-center ${m.reached ? 'text-zinc-100' : 'text-zinc-600'}`}>{m.reached ? '✓' : '○'}</span>
                  <span className={`flex-1 ${m.reached ? 'text-zinc-500' : plan.next?.id === m.id ? 'text-zinc-100' : 'text-zinc-400'}`}>
                    {STEP[m.id]}
                    <span className="sr-only">{m.reached ? ', reached' : ''}</span>
                  </span>
                  <span className="tabular-nums text-zinc-400">{kg(m.kg)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}

      <Section title="This week" icon="calendar" aside="Tap a day when you have done it">
        <Card className="py-3">
          <Habits data={data} write={write} />
        </Card>
      </Section>

      <Section title={`Health goals for ${now}`} icon="flags">
        <Card className="py-3">
          <GoalList goals={goals} all={data.life.goals} write={write} />
          <div className="mt-1"><NewGoal year={now} accounts={data.accounts} write={write} area="health" /></div>
        </Card>
      </Section>
    </WithAside>
  )
}
