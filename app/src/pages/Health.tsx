/** Health: what the years of weigh-ins say, the next small step, and the few weekly things that move it. */
import { useState } from 'react'
import type { LifeData } from '../../shared.ts'
import { FRESH_DAYS } from '../../../domains/life/weight.ts'
import { Fold } from '../components/Fold.tsx'
import { WithAside } from '../components/Layout.tsx'
import { ImportCard, SleepAndMovement } from '../components/life/Activity.tsx'
import { FourWeeks } from '../components/life/FourWeeks.tsx'
import { AreaGoals, yearToOpen } from '../components/life/GoalGroups.tsx'
import { Habits } from '../components/life/Habits.tsx'
import { EarlierLosses, HealthMarks, markName, nextMark } from '../components/life/HealthFolds.tsx'
import { HealthView } from '../components/life/HealthView.tsx'
import { NextStep } from '../components/life/NextStep.tsx'
import { LARGE } from '../components/life/Theme.tsx'
import { TipCard } from '../components/life/TipCard.tsx'
import { useLife } from '../components/life/useLife.ts'
import { WeightChart } from '../components/life/WeightChart.tsx'
import { WeightGoal } from '../components/life/WeightGoal.tsx'
import { hours } from '../components/life-year/words.ts'
import { PageFooter, PageHeader } from '../components/Page.tsx'
import { Card, Section } from '../components/ui.tsx'
import { toggleOff, toggleOn } from '../form.ts'
import { shortDate } from '../format.ts'

const ago = (days: number) => (days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`)

function Top({ data, reload }: { data: LifeData; reload: () => void }) {
  const plan = data.weight
  const goal = data.life.health.weight_goal
  const said = data.health_said
  return (
    <PageHeader>
      {plan && (
        <p className="mb-2 text-sm text-zinc-400">
          {said.large.startsWith(String(plan.latest_kg)) ? 'Your weight' : <span className="tabular-nums text-zinc-100">{plan.latest_kg} kg</span>} on {shortDate(plan.latest_date)},{' '}
          <span className={plan.days_since > FRESH_DAYS ? 'text-amber-400' : ''}>{ago(plan.days_since)}</span>
          {plan.to_go_kg ? ` · ${plan.to_go_kg} kg to go${goal?.by ? ` by ${shortDate(goal.by)}` : ''}` : ''}
        </p>
      )}
      <h1 aria-label={`Health: ${said.large}`} className={`${LARGE} text-balance`}>{said.large}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-400">{said.line}</p>
      <NextStep data={data} reload={reload} />
    </PageHeader>
  )
}

export function Health() {
  const { data, error, problem, write, load } = useLife()
  const [late, setLate] = useState(false)
  const [folds, setFolds] = useState<Record<string, boolean>>({})
  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const { weight: plan, activity, weight_history: history } = data
  const goal = data.life.health.weight_goal
  const year = yearToOpen(data)
  const others = data.years.find((y) => y.year === year)?.goals.some((g) => g.area === 'health') ?? false
  const mark = nextMark(plan)
  const fold = (id: string) => ({ id, open: folds[id] ?? false, onToggle: () => setFolds({ ...folds, [id]: !folds[id] }) })
  const addHabit = ({ title, per_week }: { title: string; per_week: number }) =>
    void write((l) => ({ ...l, health: { ...l.health, habits: [...l.health.habits, { id: crypto.randomUUID(), title, per_week, done: [] }] } })).catch(() => undefined)
  // An export asks for room only while one is due or waiting.
  const waits = Boolean(data.export_upkeep?.ready || data.export_upkeep?.due)
  const bring = activity && <ImportCard activity={activity} imported={data.export_upkeep} folder={data.export_folder} reload={load} />

  return (
    <>
      {problem && <p role="alert" className="mb-4 text-sm text-zinc-300">Not saved: {problem}</p>}
      <Top data={data} reload={load} />

      <WithAside
        flow
        slim
        aside={
          <>
            {waits && bring}
            <FourWeeks data={data} />
            <TipCard key={data.tips.map((t) => t.id).join()} tips={data.tips} onHabit={addHabit} />
            {!waits && bring && (
              <details>
                <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-200">Bring in newer health days</summary>
                <div className="mt-2">{bring}</div>
              </details>
            )}
          </>
        }
      >
        <Section first title={goal ? `The way to ${goal.target_kg} kg` : 'Your weight'} icon="trend" label="Weight">
          <WeightGoal data={data} write={write} />
          <WeightChart weighIns={data.weigh_ins} goal={goal} next={data.small_steps.next} today={data.today} />
          {(data.health_said.pace || history.longest_weeks !== null) && (
            <p className="mt-4 max-w-3xl text-sm leading-relaxed text-zinc-300">
              {data.health_said.pace}{' '}
              {history.run
                ? `This loss: ${history.run.lost_kg} kg over ${history.run.weeks} weeks so far${history.longest_weeks ? `. Your longest lasted ${history.longest_weeks}` : ''}.`
                : history.longest_weeks !== null && !history.held && `Your longest loss lasted ${history.longest_weeks} weeks.`}
            </p>
          )}
        </Section>

        <Section
          title="Habits"
          icon="todo"
          label="Habits"
          aside={data.habits.length > 0 && (
            <span className="flex gap-1.5">
              {([['This week', false], ['Last week', true]] as const).map(([text, value]) => (
                <button key={text} type="button" aria-pressed={late === value} className={late === value ? toggleOn : toggleOff} onClick={() => setLate(value)}>{text}</button>
              ))}
            </span>
          )}
        >
          <Habits data={data} write={write} late={late} />
        </Section>

        {others && (
          <Section title={`Health goals for ${year}`} icon="goals" label="Health goals" aside={<a href={`#/life/goals/${year}`} className="hover:text-zinc-200">All goals</a>}>
            <AreaGoals area="health" data={data} write={write} />
          </Section>
        )}

        {history.losses.length > 0 && (
          <Fold {...fold('earlier')} title="Earlier losses" icon="analysis" figure={{ value: history.losses.length, words: `longest ${history.longest_weeks} weeks` }}>
            <EarlierLosses losses={history.losses} />
          </Fold>
        )}
        {activity && (
          <Fold {...fold('sleep')} title="Sleep and movement" icon="clock" figure={activity.last?.sleep_hours != null ? { value: hours(activity.last.sleep_hours), words: `a night, 4 weeks to ${shortDate(activity.through)}` } : activity.last?.steps_per_day != null ? { value: activity.last.steps_per_day.toLocaleString('en-MY'), words: `steps a day, 4 weeks to ${shortDate(activity.through)}` } : { value: '–', words: 'nothing recorded lately' }}>
            <SleepAndMovement activity={activity} />
          </Fold>
        )}
        {plan && (
          <Fold {...fold('marks')} title="Marks for health" icon="flags" figure={mark ? { value: `${mark.kg} kg`, words: markName(mark.id).toLowerCase() } : { value: 'All', words: 'passed' }}>
            <HealthMarks data={data} />
          </Fold>
        )}
      </WithAside>

      <PageFooter>
        <HealthView data={data} reload={load} onHabit={addHabit} />
      </PageFooter>
    </>
  )
}
