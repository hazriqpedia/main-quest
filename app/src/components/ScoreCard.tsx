/** How the month went out of 100: the number, what changed since last month and why, and what would raise it. */
import type { DashboardData, ScoreView, YearScoreView } from '../../shared.ts'
import { monthLabel } from '../format.ts'
import { LineChart } from './LineChart.tsx'
import { Card, Tag, XpBar } from './ui.tsx'

type Run = NonNullable<DashboardData['score_run']>

const plain = (value: number) => String(Math.round(value))
/** Whole points, with the sign shown by an arrow elsewhere. */
const points = (value: number) => Math.abs(Math.round(value * 10) / 10)

function Change({ delta }: { delta: NonNullable<ScoreView['delta']> }) {
  const before = monthLabel(delta.before_month).split(' ')[0]
  if (delta.delta === null) return null
  const said = delta.about_same ? `About the same as ${before}` : `${delta.delta > 0 ? '▲' : '▼'} ${Math.abs(delta.delta)} ${delta.delta > 0 ? 'up' : 'down'} from ${before}`
  return (
    <p className="mt-1 text-sm text-zinc-300">
      {said}
      {delta.provisional && <span className="text-zinc-500"> · not final</span>}
    </p>
  )
}

function Why({ delta }: { delta: NonNullable<ScoreView['delta']> }) {
  const shown = delta.drivers.filter((d) => Math.abs(d.points) >= 0.5).slice(0, 3)
  if (delta.about_same || shown.length === 0) return null
  return (
    <>
      <h3 className="mt-5 text-xs uppercase tracking-wider text-zinc-500">What changed the score</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {shown.map((d) => (
          <li key={d.id} className="flex gap-2">
            <span aria-hidden className="w-3 shrink-0 text-zinc-400">{d.points > 0 ? '▲' : '▼'}</span>
            <span>
              <span className="text-zinc-100">{d.title}</span>
              <span className="tabular-nums text-zinc-500"> {d.points > 0 ? '+' : '−'}{points(d.points)}</span>
              <span className="sr-only">{d.points > 0 ? ', helped' : ', held it back'}</span>
              <span className="block text-xs text-zinc-400">{d.now_detail} <span className="text-zinc-500">Before: {d.before_detail}</span></span>
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

function AllParts({ view, before }: { view: ScoreView; before: ScoreView | undefined }) {
  const was = before?.score.parts
  return (
    <table className="mt-3 w-full text-left text-xs">
      <thead className="text-zinc-500">
        <tr>
          <th className="py-1 font-normal">Part</th>
          <th className="py-1 text-right font-normal">This month</th>
          <th className="py-1 text-right font-normal">Before</th>
          <th className="py-1 text-right font-normal">Counts for</th>
        </tr>
      </thead>
      <tbody>
        {view.score.parts.map((p, i) => (
          <tr key={p.id} className="border-t border-zinc-800/50 align-top">
            <td className="py-1.5 pr-2">
              <span className="text-zinc-200">{p.title}</span>
              <span className="block text-zinc-500">{p.detail}</span>
            </td>
            <td className="py-1.5 text-right tabular-nums text-zinc-200">{p.value === null ? '–' : plain(p.value)}</td>
            <td className="py-1.5 text-right tabular-nums text-zinc-500">{was?.[i]?.value == null ? '–' : plain(was[i]!.value!)}</td>
            <td className="py-1.5 text-right tabular-nums text-zinc-500">{p.weight}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The number, its band, the bar and the change since last month: the part both Review and the Month teaser show. */
export function ScoreHead({ view, heading = 'Month score' }: { view: ScoreView; heading?: string }) {
  const { score, delta } = view
  return (
    <>
      <h2 className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
        {heading}
        {score.provisional && <Tag>so far</Tag>}
      </h2>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
        <span className="text-3xl font-semibold tabular-nums text-zinc-100">{score.score}</span>
        <span className="text-xs text-zinc-500">out of 100</span>
        <span className="text-base font-medium text-zinc-100">{score.label}</span>
      </div>
      <XpBar percent={score.score!} label={heading} />
      {delta ? <Change delta={delta} /> : <p className="mt-1 text-sm text-zinc-500">The first month with a score, so there is nothing to compare with yet.</p>}
    </>
  )
}

/** One thin bar for each part of the score, so the points can be read at a glance. Greys only; the numbers carry the meaning. */
function PartBars({ view }: { view: ScoreView }) {
  return (
    <>
      <h3 className="mt-5 text-xs uppercase tracking-wider text-zinc-500">Where the points came from</h3>
      <ul className="mt-2 space-y-2.5">
        {view.score.parts.map((p) => (
          <li key={p.id}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-zinc-200">{p.title}</span>
              <span className="tabular-nums text-zinc-400">
                {p.value === null ? 'not measured' : plain(p.value)}
                <span className="text-xs text-zinc-600"> · counts {p.weight}%</span>
              </span>
            </div>
            <div className="mt-1 h-1 rounded bg-zinc-800" aria-hidden>
              <div className="h-1 rounded bg-zinc-500" style={{ width: `${Math.max(0, Math.min(100, p.value ?? 0))}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

/** The first side card on Review: the score and what would raise it. */
export function ScoreCard({ view }: { view: ScoreView }) {
  const { score, delta, improve } = view

  if (score.score === null) {
    return (
      <Card>
        <section aria-label="Month score">
          <h2 className="text-xs uppercase tracking-wider text-zinc-500">Month score</h2>
          <p className="mt-1 text-sm text-zinc-400">Not enough to score this month yet: it needs income and at least two more things, such as bills, savings or purchases.</p>
        </section>
      </Card>
    )
  }

  return (
    <Card className="p-5">
      <section aria-label="Month score">
        <ScoreHead view={view} />
        {score.cap && <p className="mt-1 text-xs text-zinc-400">Held at {score.cap.limit}: {score.cap.why.charAt(0).toLowerCase()}{score.cap.why.slice(1)}</p>}
        {score.known < score.total && <p className="mt-1 text-xs text-zinc-500">Based on {score.known} of {score.total} parts; the rest cannot be measured yet.</p>}
        {delta?.coverage_changed && <p className="mt-1 text-xs text-zinc-500">Different parts were measured than last month, so only the shared ones are compared.</p>}

        {improve.length > 0 && (
          <>
            <h3 className="mt-5 text-xs uppercase tracking-wider text-zinc-500">What would raise it</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-zinc-200">
              {improve.map((i) => (
                <li key={`${i.id}-${i.text}`} className="flex gap-2">
                  <span className="tabular-nums text-zinc-500">+{i.points}</span>
                  <span>{i.text}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </Card>
  )
}

/** Further down: why the score moved, where its points came from, and the trend. */
export function ScoreParts({ view, before, run }: { view: ScoreView; before: ScoreView | undefined; run: Run | null }) {
  const { delta } = view
  const trend = (run?.points ?? []).filter((p) => p.score !== null).map((p) => ({ month: p.month, value: p.score! }))
  if (view.score.score === null) return null
  return (
    <Card className="p-5">
      <section aria-label="Behind the score" className="[&>h3:first-child]:mt-0">
        {delta && <Why delta={delta} />}
        <PartBars view={view} />

        {trend.length > 1 && (
          <>
            <h3 className="mt-5 text-xs uppercase tracking-wider text-zinc-500">Score over time</h3>
            <div className="mt-2"><LineChart label="Month score" points={trend} format={plain} short={plain} /></div>
          </>
        )}

        <details className="mt-4">
          <summary className="cursor-pointer text-xs text-zinc-400 hover:text-zinc-100">How this score works</summary>
          <div className="pt-2 text-xs leading-relaxed text-zinc-400">
            <p>This scores how the month went, from saving, spending, bills, emergency money, instalments and goals. Saving counts what you really kept, so money moved to savings and then overspent does not count, and a month that went over never reads “Doing well”. Money health on the Savings page shows where you stand now instead. Last month’s score is never counted in this one; it is only used to say what changed.</p>
            <AllParts view={view} before={before} />
            {run && (run.rolling !== null || run.streak > 0 || run.best) && (
              <p className="mt-3 text-zinc-400">
                {run.rolling !== null && <>Average of your last closed months: {run.rolling}. </>}
                {run.streak > 1 && <>{run.streak} months in a row doing well. </>}
                {run.best && run.worst && <>Best so far: {monthLabel(run.best.month)} ({run.best.score}). Lowest: {monthLabel(run.worst.month)} ({run.worst.score}).</>}
              </p>
            )}
          </div>
        </details>
      </section>
    </Card>
  )
}

/** The year out of 100: the average of its months, what held it back, and how it compares with the year before. */
export function YearScoreCard({ view }: { view: YearScoreView }) {
  const { score, delta } = view
  if (score.score === null) return null
  const weakest = [...score.parts].filter((p) => p.value !== null && p.value < 75).sort((a, b) => a.value! - b.value!).slice(0, 2)
  const drivers = (delta?.drivers ?? []).filter((d) => Math.abs(d.points) >= 0.5).slice(0, 3)

  return (
    <div className="space-y-4" role="region" aria-label="Year score">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-3xl font-semibold tabular-nums text-zinc-100">{score.score}</span>
          <span className="text-xs text-zinc-500">out of 100</span>
          <span className="text-base font-medium text-zinc-100">{score.label}</span>
        </div>
        <XpBar percent={score.score} label="Year score" />
        <p className="mt-2 text-sm text-zinc-300">
          {score.good_months} of {score.months_scored} {score.months_scored === 1 ? 'month' : 'months'} doing well.
          {delta && (
            <> {delta.about_same ? `About the same as ${delta.before_year}.` : `${delta.delta! > 0 ? '▲ Up' : '▼ Down'} ${Math.abs(delta.delta!)} from ${delta.before_year}.`}</>
          )}
        </p>
        <p className="mt-1 text-xs text-zinc-500">
          The average of the months, so one odd month does not decide it.
          {score.partial && ` Based on ${score.months_scored} of 12 months.`}
          {!delta && ' This is the first year with a score, so there is nothing to compare with yet.'}
        </p>
      </div>

      {score.best && (
        <p className="border-t border-zinc-800/50 pt-3 text-sm text-zinc-300">
          Best month: {monthLabel(score.best.month)} ({score.best.score}).
          {score.worst && <> Lowest: {monthLabel(score.worst.month)} ({score.worst.score}).</>}
        </p>
      )}

      {weakest.length > 0 && (
        <div>
          <h3 className="text-xs uppercase tracking-wider text-zinc-500">What held it back most</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {weakest.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span className="text-zinc-200">{p.title}</span>
                <span className="tabular-nums text-zinc-400">{Math.round(p.value!)} <span className="text-zinc-600">average</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {drivers.length > 0 && !delta!.about_same && (
        <div>
          <h3 className="text-xs uppercase tracking-wider text-zinc-500">What changed since {delta!.before_year}</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {drivers.map((d) => (
              <li key={d.id} className="flex gap-2">
                <span aria-hidden className="w-3 shrink-0 text-zinc-400">{d.points > 0 ? '▲' : '▼'}</span>
                <span className="text-zinc-200">{d.title}</span>
                <span className="tabular-nums text-zinc-500">{d.points > 0 ? '+' : '−'}{points(d.points)}</span>
                <span className="sr-only">{d.points > 0 ? ', helped' : ', held it back'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {score.months.length > 1 && <LineChart label="Month score" points={score.months.map((m) => ({ month: m.month, value: m.score }))} format={plain} short={plain} />}
    </div>
  )
}
