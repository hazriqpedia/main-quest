/**
 * Your year: one year looked back on in one place. Money, goals, learning and wins, a few light
 * facts, and Claude's view. Answer first; the figures are worked out by the data service.
 */
import { useCallback, useEffect, useState } from 'react'
import type { YearData } from '../../shared.ts'
import { api } from '../api.ts'
import { FunFacts } from '../components/FunFact.tsx'
import { Figure } from '../components/Layout.tsx'
import { YearScoreCard } from '../components/ScoreCard.tsx'
import { Card, Section, Tag, XpBar } from '../components/ui.tsx'
import { YearReview } from '../components/YearReview.tsx'
import { quiet } from '../form.ts'
import { monthLabel, rm, shortDate } from '../format.ts'

const months = (n: number) => `${n} ${n === 1 ? 'month' : 'months'}`

function List({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-300">
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  )
}

function Money({ data }: { data: YearData }) {
  const { money, card } = data
  if (!money || !card) {
    return <p className="text-sm text-zinc-500">No month of {data.year} is closed yet, so there is no money to look back on.</p>
  }
  return (
    <Card className="space-y-4 p-5">
      <p className="text-sm leading-relaxed text-zinc-200">
        {months(card.months_closed)} closed: {rm(money.totals.income_sen)} came in and {rm(money.totals.saved_sen)} was kept
        {money.totals.saved_pct !== null && `, about ${money.totals.saved_pct}% of it`}.
      </p>
      <div className="grid grid-cols-2 gap-4 border-t border-zinc-800/50 pt-3">
        <Figure label="Spent" value={rm(money.totals.money_out_sen)} />
        {money.most_left && <Figure label="Most left over" value={rm(money.most_left.left_sen)} note={monthLabel(money.most_left.month)} />}
        {money.least_left && money.least_left.month !== money.most_left?.month && <Figure label="Least left over" value={rm(money.least_left.left_sen)} note={monthLabel(money.least_left.month)} />}
      </div>
      {money.top_places.length > 0 && (
        <div className="border-t border-zinc-800/50 pt-3">
          <p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Places you went most</p>
          <ul className="space-y-1 text-sm">
            {money.top_places.slice(0, 3).map((place) => (
              <li key={place.merchant} className="flex justify-between gap-3">
                <span className="text-zinc-300">{place.merchant}</span>
                <span className="tabular-nums text-zinc-400">{rm(place.total_sen)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  )
}

function Tax({ data }: { data: YearData }) {
  const { tax, year } = data
  const open = <a href={`#/tax/${year}`} className="text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100">Open Tax for {year}</a>
  if (!tax || tax.totals.entries === 0) {
    return <p className="text-sm text-zinc-500">Nothing recorded for tax in {year}. {open} to keep reliefs, gifts and zakat.</p>
  }
  return (
    <Card className="space-y-4 p-5">
      {tax.summary && <p className="text-sm leading-relaxed text-zinc-200">{tax.summary}</p>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Figure label="Reliefs counted" value={rm(tax.totals.reliefs_counted_sen)} note="Up to each cap" />
        <Figure label="Gifts" value={rm(tax.totals.gifts_sen)} />
        <Figure label="Zakat" value={rm(tax.totals.zakat_sen)} />
        <Figure label="No receipt" value={String(tax.totals.without_receipt)} note={tax.days_left !== null ? `${tax.days_left} days left` : undefined} />
      </div>
      <p className="border-t border-zinc-800/50 pt-3 text-sm">{open}</p>
    </Card>
  )
}

function CreditSection({ data }: { data: YearData }) {
  const { credit, year } = data
  const open = <a href="#/credit" className="text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100">Open Credit</a>
  if (!credit) return <p className="text-sm text-zinc-500">No credit report from {year}. {open} to keep one; about once a year is enough.</p>
  return (
    <Card className="space-y-4 p-5">
      {credit.summary && <p className="text-sm leading-relaxed text-zinc-200">{credit.summary}</p>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Figure label="CTOS score" value={String(credit.score)} note={credit.since ? `${credit.band} · ${credit.since.score >= 0 ? '+' : '−'}${Math.abs(credit.since.score)} since ${shortDate(credit.since.date)}` : credit.band} />
        <Figure label="Owed to lenders" value={rm(credit.outstanding_sen)} note={credit.since ? `${credit.since.outstanding_sen <= 0 ? '' : '+'}${rm(credit.since.outstanding_sen)} since` : undefined} />
        <Figure label="Card use" value={credit.card_use_pct === null ? '—' : `${credit.card_use_pct}%`} />
        <Figure label="Report" value={shortDate(credit.date)} />
      </div>
      <p className="border-t border-zinc-800/50 pt-3 text-sm">{open}</p>
    </Card>
  )
}

export function YearInReview({ year }: { year: number }) {
  const [data, setData] = useState<YearData>()
  const [error, setError] = useState<string>()
  const load = useCallback(() => {
    api<YearData>('year', { year })
      .then(setData)
      .catch((reason: Error) => setError(reason.message))
  }, [year])
  useEffect(load, [load])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const { recap, snapshot, card } = data
  const thisYear = Number(data.today.slice(0, 4))
  const goals = recap.goals
  const notes = data.goal_notes
  const nothingElse = goals.total === 0 && recap.wins.length === 0 && recap.learning_done.length === 0 && goals.happened.length === 0 && !recap.weight

  return (
    <div className="max-w-3xl">
      <header className="flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-semibold tabular-nums">Your {year}</h1>
          {recap.partial && recap.months_closed > 0 && <Tag>Based on {recap.months_closed} of 12 months</Tag>}
        </div>
        <nav aria-label="Other years" className="flex gap-4 text-sm">
          <a href={`#/year/${year - 1}`} className={quiet}>‹ {year - 1}</a>
          {year < thisYear && <a href={`#/year/${year + 1}`} className={quiet}>{year + 1} ›</a>}
        </nav>
      </header>
      {snapshot.age !== null && <p className="mt-1 text-sm text-zinc-500">The year you were {snapshot.age}.</p>}

      <Section title="Money" icon="income">
        <Money data={data} />
      </Section>

      <Section title="Tax" icon="income">
        <Tax data={data} />
      </Section>
      <Section title="Credit" icon="income">
        <CreditSection data={data} />
      </Section>

      {data.score && (
        <Section title="Your year in score" icon="analysis">
          <Card className="p-5">
            <YearScoreCard view={data.score} />
          </Card>
        </Section>
      )}

      {(goals.total > 0 || notes.theme || notes.set_aside > 0) && (
        <Section title="Goals" icon="goals" aside={goals.total > 0 ? `${goals.done} of ${goals.total} done` : undefined}>
          <Card className="space-y-3 p-5">
            {notes.theme && <p className="text-sm text-zinc-300"><span className="text-zinc-600">Theme:</span> {notes.theme}</p>}
            {goals.total > 0 && (
              <div>
                <p className="text-sm text-zinc-300">{goals.done} of {goals.total} goals done</p>
                <XpBar percent={Math.floor((goals.done / goals.total) * 100)} label="Goals done" />
              </div>
            )}
            {goals.reached.length > 0 && (
              <div className="border-t border-zinc-800/50 pt-3">
                <p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Reached</p>
                <List items={goals.reached} />
              </div>
            )}
            {notes.set_aside > 0 && <p className="text-sm text-zinc-500">{notes.set_aside} put in Someday.</p>}
          </Card>
        </Section>
      )}

      {(goals.happened.length > 0 || recap.wins.length > 0 || recap.learning_done.length > 0 || recap.weight) && (
        <Section title="Along the way" icon="work">
          <Card className="space-y-4 p-5">
            {goals.happened.length > 0 && <div><p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">What happened</p><List items={goals.happened} /></div>}
            {recap.wins.length > 0 && <div><p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Wins</p><List items={recap.wins.map((w) => w.text)} /></div>}
            {recap.learning_done.length > 0 && <div><p className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Learned</p><List items={recap.learning_done} /></div>}
            {recap.weight && (
              <Figure
                label="Weight"
                value={`${recap.weight.start_kg} → ${recap.weight.end_kg} kg`}
                note={recap.weight.change_kg === 0 ? 'No change' : `${recap.weight.change_kg > 0 ? '+' : '−'}${Math.abs(recap.weight.change_kg)} kg over the year`}
              />
            )}
          </Card>
        </Section>
      )}
      {nothingElse && !card && <p className="mt-6 text-sm text-zinc-500">Nothing is recorded for {year} yet.</p>}

      <FunFacts facts={recap.fun} />

      {card && <YearReview card={card} onRefreshed={load} />}
      {data.start_next !== null && (
        <p className="mt-8 text-sm text-zinc-400">
          Looked back? <a href="#/rollover" className="text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-zinc-100">Start {data.start_next}</a>
        </p>
      )}
      {data.problems.length > 0 && <p className="mt-6 text-xs text-zinc-500">{data.problems.join(' ')}</p>}
    </div>
  )
}
