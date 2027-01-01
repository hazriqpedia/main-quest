/**
 * Life › Year: one whole year, life and money together. The answer first, then the year month by month, what it
 * says, and how it sits in the longer story. What a year was spent on, in detail, is on Finance › Year.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { YearData } from '../../shared.ts'
import { api } from '../api.ts'
import { Fold } from '../components/Fold.tsx'
import { Figure } from '../components/Layout.tsx'
import { Felt, hasFelt } from '../components/life-year/Felt.tsx'
import { Journey } from '../components/life-year/Journey.tsx'
import { Lanes } from '../components/life-year/Lanes.tsx'
import { Nights } from '../components/life-year/Nights.tsx'
import { OwnWords } from '../components/life-year/OwnWords.tsx'
import { hours } from '../components/life-year/words.ts'
import { standing } from '../components/life/goalWords.ts'
import { Years } from '../components/life-year/Years.tsx'
import { RefreshLine } from '../components/RefreshLine.tsx'
import { YearScoreCard } from '../components/ScoreCard.tsx'
import { Card, Section, Tag, XpBar } from '../components/ui.tsx'
import { pointsTab, stepsTab, Verdict } from '../components/Verdict.tsx'
import { AboutYou } from '../components/year/AboutYou.tsx'
import { YearPicker } from '../components/YearPicker.tsx'
import { rm, shortDate } from '../format.ts'

const link = 'text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'
type YearFigure = YearData['figures'][number]

/** How each figure of the year is named, shown, and set beside the year before. */
const FIGURES: Record<YearFigure['id'], { label: string; show: (value: number) => string }> = {
  pay: { label: 'Take-home pay', show: rm },
  put_by: { label: 'Put by', show: rm },
  sleep: { label: 'Average sleep', show: hours },
  walking: { label: 'Walks a month', show: (v) => `${v.toLocaleString('en-MY')} min` },
  weight: { label: 'Weight', show: (v) => `${v} kg` },
}

function Answer({ data }: { data: YearData }) {
  const { year, age, figures, recap, put_by_stale } = data
  const note = (f: YearFigure) => {
    if (f.id === 'put_by' && put_by_stale) return 'Mostly not checked this year'
    if (f.before === null) return undefined
    const said = `${FIGURES[f.id].show(f.before)} in ${year - 1}`
    return f.id === 'put_by' && f.way === null ? `${said}, partly an older figure` : f.way === 'up' ? `▲ from ${said}` : f.way === 'down' ? `▼ from ${said}` : said
  }
  return (
    <header>
      <h1 className="flex items-center gap-3 text-sm text-zinc-400">
        Your {year}{age !== null && `, the year you ${year === data.now ? 'turn' : 'turned'} ${age}`}
        {year === data.now && <Tag>so far</Tag>}
      </h1>
      <p className="mt-2 max-w-4xl text-2xl font-semibold leading-snug text-zinc-100">{data.answer}</p>
      {data.fresh && <p className="mt-2 text-sm text-zinc-400">It fills in as the months close. Until then, <a href={`#/life/${year - 1}`} className={link}>look back on {year - 1}</a> or <a href={`#/life/goals/${year}`} className={link}>open the goals of {year}</a>.</p>}
      <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
        {recap.goals.total > 0 && <Figure label="Goals done" value={`${recap.goals.done} of ${recap.goals.total}`} />}
        {figures.map((f) => <Figure key={f.id} label={FIGURES[f.id].label} value={FIGURES[f.id].show(f.value)} note={note(f)} />)}
      </div>
    </header>
  )
}

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div className="border-t border-zinc-800/50 pt-3 first:border-0 first:pt-0">
      <h3 className="mb-1.5 text-xs uppercase tracking-wider text-zinc-500">{title}</h3>
      <ul className="space-y-1 text-sm text-zinc-300">{items.map((item, i) => <li key={`${i}${item}`}>{item}</li>)}</ul>
    </div>
  )
}

function Done({ data }: { data: YearData }) {
  const { recap, goal_notes, year } = data
  const { goals } = recap
  return (
    <Card className="space-y-4 p-5">
      {goal_notes.theme && <p className="text-sm text-zinc-300"><span className="text-zinc-500">Theme:</span> {goal_notes.theme}</p>}
      {goals.total > 0 && (
        <div>
          <p className="text-sm text-zinc-300">{goals.done} of {goals.total} goals done</p>
          <XpBar percent={Math.floor((goals.done / goals.total) * 100)} label="Goals done" />
        </div>
      )}
      <List title="Finished" items={goal_notes.finished.map(({ goal, track }) => [goal.title, standing(goal, track, null, `${year}-12-31`)].filter(Boolean).join(' · '))} />
      <List title="What happened" items={recap.happened} />
      <List title="Wins" items={recap.wins.map((w) => w.text)} />
      <List title="Learned" items={recap.learning_done} />
      {goal_notes.set_aside > 0 && <p className="text-sm text-zinc-500">{goal_notes.set_aside} put in Someday.</p>}
      <p className="border-t border-zinc-800/50 pt-3 text-sm"><a href={`#/life/goals/${year}`} className={link}>Open the goals of {year}</a></p>
    </Card>
  )
}

function Money({ data }: { data: YearData }) {
  const { money, score, tax, credit, bought, things, year } = data
  const rows: { name: string; text: ReactNode; href: string }[] = []
  const partial = data.months.filter((m) => m.bought_sen !== null && m.cover !== 'full').length
  if (bought) rows.push({ name: 'Bought', text: `${rm(bought.total_sen)}${partial ? `, ${partial} ${partial === 1 ? 'month' : 'months'} not in full` : ''}`, href: `#/money-year/${year}` })
  if (money) rows.push({ name: `Kept, over ${money.months_closed} closed ${money.months_closed === 1 ? 'month' : 'months'}`, text: `${rm(money.totals.saved_sen)} of ${rm(money.totals.income_sen)}`, href: `#/money-year/${year}` })
  if (tax && tax.totals.entries > 0) rows.push({ name: 'Tax reliefs', text: `${rm(tax.totals.reliefs_counted_sen)}${tax.totals.without_receipt ? `, ${tax.totals.without_receipt} without a receipt` : ''}${tax.days_left !== null ? `, ${tax.days_left} days left` : ''}`, href: `#/tax/${year}` })
  if (credit) rows.push({ name: 'Credit score', text: `${credit.score}, ${credit.band}${credit.since ? ` (${credit.since.score >= 0 ? '+' : '−'}${Math.abs(credit.since.score)} since ${shortDate(credit.since.date)})` : ''}`, href: '#/credit' })
  if (things) rows.push({ name: 'Things', text: [things.bought ? `${things.bought} bought` : '', things.to_buy ? `${things.to_buy} still to buy` : ''].filter(Boolean).join(', '), href: '#/life/things' })
  return (
    <Card className="space-y-5 p-5">
      {score && <div><h3 className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Year score</h3><YearScoreCard view={score} /></div>}
      <ul className={score ? 'border-t border-zinc-800/50 pt-2' : ''}>
        {rows.map((row) => (
          <li key={row.name} className="border-b border-zinc-800/40 last:border-0">
            <a href={row.href} className="group flex items-baseline justify-between gap-4 py-2.5 text-sm">
              <span className="text-zinc-400 group-hover:text-zinc-100">{row.name}</span>
              <span className="text-right tabular-nums text-zinc-200">{row.text} <span aria-hidden className="text-zinc-600">›</span></span>
            </a>
          </li>
        ))}
      </ul>
      <p className="border-t border-zinc-800/50 pt-3 text-sm"><a href={`#/money-year/${year}`} className={link}>See what {year} was spent on</a></p>
    </Card>
  )
}

const ASKS: Record<string, { title: string; text: (have: number, need: number) => string }> = {
  'sleep-spending': {
    title: 'Do you buy more after a short night?',
    text: (have, need) => `${have} of the ${need} days needed have both sleep and purchases on record. Before that, any pattern could be luck.`,
  },
}

export function LifeYear({ year }: { year: number }) {
  const [data, setData] = useState<YearData>()
  const [error, setError] = useState<string>()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const load = useCallback(() => {
    api<YearData>('year', { year }).then(setData).catch((reason: Error) => setError(reason.message))
  }, [year])
  useEffect(load, [load])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const { recap, view, now } = data
  const fold = (id: string) => ({ id, open: open[id] ?? false, onToggle: () => setOpen({ ...open, [id]: !open[id] }) })
  const did = recap.goals.total > 0 || recap.happened.length > 0 || recap.wins.length > 0 || recap.learning_done.length > 0 || data.goal_notes.theme !== null || data.goal_notes.set_aside > 0
  const money = data.bought !== null || data.money !== null || (data.tax?.totals.entries ?? 0) > 0 || data.credit !== null || data.things !== null
  const empty = !did && !money && data.figures.length === 0
  const felt = hasFelt(data)

  return (
    <>
      <YearPicker year={year} now={now} choices={data.years.map((y) => ({ year: y, done: 0, total: 0 }))} onChange={(next) => { window.location.hash = next === now ? '#/life' : `#/life/${next}` }} />
      {empty ? (
        <>
          <h1 className="text-sm text-zinc-400">Your {year}{data.age !== null && `, the year you turned ${data.age}`}</h1>
          <p className="mt-2 text-sm text-zinc-400">Nothing is recorded for {year} yet. <a href={`#/life/goals/${year}`} className={link}>Add what happened</a>.</p>
        </>
      ) : (
        <>
          <Answer data={data} />
          <div className="mt-6"><Lanes months={data.months} turns={view?.turns ?? []} year={year} /></div>
          {data.can_write && (
            <Verdict
              summary={view?.summary}
              tabs={view ? [pointsTab('well', 'What went well', view.went_well), pointsTab('change', 'Worth changing', view.to_change), pointsTab('touch', 'How it connects', view.touch), stepsTab('next', 'What’s next', view.next)] : []}
              check={(view?.questions ?? []).map((q) => ({ key: q, text: q }))}
            >
              <RefreshLine kind="life_year" month={`${year}-12`} exists={view !== null} written={view?.written_on} changed={data.view_outdated} subject={`a look back on ${year}`} onDone={load} />
            </Verdict>
          )}
          <div className={did && money ? 'items-start lg:grid lg:grid-cols-2 lg:gap-8' : ''}>
            {did && <Section title="What you did" icon="goals" label="What you did"><Done data={data} /></Section>}
            {money && <Section title="Money" icon="income" label="Money"><Money data={data} /></Section>}
          </div>
          {data.night_records && (
            <Section title="The year in nights" icon="calendar" label="The year in nights" aside={data.health_through && data.health_through.startsWith(`${year}-`) && year === now ? `Recorded to ${shortDate(data.health_through)}` : undefined}>
              <Nights data={data} />
            </Section>
          )}
          {data.portrait.length > 0 && (
            <Section title="What it says about you" icon="about" label="What it says about you"><AboutYou lenses={data.portrait} /></Section>
          )}
        </>
      )}
      {data.chapters.length > 0 && <Section title="Your journey" icon="work" label="Your journey" aside={`${data.chapters.length} ${data.chapters.length === 1 ? 'chapter' : 'chapters'}`}><Journey data={data} /></Section>}
      {data.table && <Section title="Your years side by side" icon="budget" label="Your years side by side"><Years table={data.table} year={year} now={now} /></Section>}
      {!empty && (
        <div className={felt ? 'items-start lg:grid lg:grid-cols-2 lg:gap-8' : ''}>
          {felt && <Section title={`How ${year} felt`} icon="notes" label={`How ${year} felt`}><Felt data={data} /></Section>}
          <Section title={data.own_words ? 'In your own words' : 'A line for the year'} icon="notes" label="In your own words"><OwnWords data={data} /></Section>
        </div>
      )}

      {data.start_next !== null && (
        <p className="mt-8 text-sm text-zinc-400">
          Looked back? <a href="#/rollover" className="text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-zinc-100">Start {data.start_next}</a>
        </p>
      )}
      {data.not_yet.length > 0 && (
        <Fold {...fold('not-yet')} title="Not known yet" icon="flags" summary={`${data.not_yet.length} question${data.not_yet.length === 1 ? '' : 's'} your records are still growing towards`}>
          <Card className="space-y-4 p-5">
            {data.not_yet.map((q) => (
              <div key={q.id}>
                <p className="text-sm text-zinc-200">{ASKS[q.id]!.title}</p>
                <XpBar percent={Math.floor((q.have / q.need) * 100)} label={ASKS[q.id]!.title} />
                <p className="mt-1.5 text-sm text-zinc-500">{ASKS[q.id]!.text(q.have, q.need)}</p>
              </div>
            ))}
          </Card>
        </Fold>
      )}
      {!empty && (
        <Fold {...fold('how')} title="How this is counted">
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-400">
            <li>Sleep, walks and weight come from your last Apple Health import. A day with nothing on it is “not recorded”, never zero.</li>
            <li>A walk counts when it was started on a device, so a quiet month may only be a month of not pressing start.</li>
            <li>A month needs 15 nights before its sleep is compared. Whether a year went up or down is judged only on months recorded in both.</li>
            <li>Bedtimes leave out sleep begun between six in the morning and six in the evening.</li>
            <li>“Later to bed, less sleep” is shown only when it held in the earlier nights and again in the later ones, beyond what shuffled weeks give. It says the two go together, not why.</li>
            <li>Put by is the ringgit accounts on Savings. When most of it was last checked in an earlier year, the page says so and does not compare it.</li>
            <li>Goals are counted, never turned into a success rate: goals typed in later are mostly the ones that got done.</li>
            <li>In the journey, a year is placed with the job that held most of it.</li>
          </ul>
        </Fold>
      )}
      {data.problems.length > 0 && <p className="mt-6 text-xs text-zinc-500">{data.problems.join(' ')}</p>}
    </>
  )
}
