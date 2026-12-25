/** How things stand: one row for each part of life, each opening its own page. */
import type { ReactNode } from 'react'
import type { HomeData } from '../../../shared.ts'
import { monthLabel, rm } from '../../format.ts'
import { moved, shortRm } from '../savings/words.ts'
import { Card, Tag } from '../ui.tsx'

type AreaName = NonNullable<HomeData['view']>['overall']['areas'][number]['name']

function Row({ label, href, care, notes = [], children }: { label: string; href: string; care?: boolean; notes?: (string | false | null | undefined)[]; children: ReactNode }) {
  return (
    <li>
      <a href={href} aria-label={label} className="group block py-2.5">
        <span className="flex items-baseline justify-between gap-3 text-sm">
          <span className="flex items-center gap-2 text-zinc-400 group-hover:text-zinc-200">{label}{care && <Tag>Needs care</Tag>}</span>
          <span className="text-right font-medium tabular-nums text-zinc-100">{children}</span>
        </span>
        {notes.filter((n) => typeof n === 'string').map((note) => <span key={note} className="block text-xs tabular-nums text-zinc-500">{note}</span>)}
      </a>
    </li>
  )
}

/** The only green on the page: something finished, never something merely on track. */
const Good = ({ children }: { children: ReactNode }) => <span className="text-green-400">✓ {children}</span>

export function Stand({ data }: { data: HomeData }) {
  const { savings, month_score: score, goals, health, cushion, good, hajj_turn: turn } = data
  const thisYear = Number(data.today.slice(0, 4))
  const care = (name: AreaName) => data.view?.overall.areas.some((a) => a.name === name && a.status === 'needs_care') ?? false
  const milestone = savings?.headline.milestone
  const stale = savings?.headline.stale
  const scoreText = score && `${score.score} / 100`
  return (
    <section aria-label="How you stand">
      <Card className="pb-1">
        <h2 className="mb-1 text-xs uppercase tracking-wider text-zinc-500">How you stand</h2>
        <ul className="divide-y divide-zinc-800/40">
          {savings && (
            <Row
              label="Savings"
              href={stale ? '#/savings/update' : '#/savings'}
              care={care('Money')}
              notes={[
                savings.headline.this_year_sen !== null && `${moved(savings.headline.this_year_sen)} so far in ${savings.headline.year}`,
                milestone && `${rm(milestone.to_go_sen)} to RM ${shortRm(milestone.target_sen)}${milestone.months !== null ? `, about ${milestone.months} month${milestone.months === 1 ? '' : 's'} at your recent pace` : ''}`,
                stale && `${stale.count} balance${stale.count === 1 ? ' is' : 's are'} out of date${stale.since ? `, the oldest last checked in ${monthLabel(stale.since)}` : ', one never checked'}`,
              ]}
            >
              {rm(savings.total_sen)}
            </Row>
          )}
          {score && (
            <Row
              label={`${monthLabel(score.month).split(' ')[0]} score`}
              href={`#/review/${score.month}`}
              notes={[
                `${score.label}${good?.about === 'score' ? ', your best month so far' : ''}`,
                score.delta !== null && score.before_month && `${score.about_same ? 'About the same as' : `${score.delta > 0 ? '▲ up' : '▼ down'} ${Math.abs(score.delta)} from`} ${monthLabel(score.before_month).split(' ')[0]}`,
              ]}
            >
              {good?.about === 'score' ? <Good>{scoreText}</Good> : scoreText}
            </Row>
          )}
          {goals.map((g) => (
            <Row
              key={g.year}
              label={`Goals ${g.year}`}
              href={`#/life/goals/${g.year}`}
              care={g.year === thisYear && g.done < g.total && care('Goals')}
              notes={[g.year === thisYear && g.done < g.total && `${g.year_gone_pct}% of the year gone`, g.starts_in !== null && `starts in ${g.starts_in} ${g.starts_in === 1 ? 'day' : 'days'}`]}
            >
              {good?.about === 'goals' && good.year === g.year ? <Good>All {g.total} done</Good> : g.starts_in !== null ? `${g.total} ${g.total === 1 ? 'goal' : 'goals'}` : `${g.done} of ${g.total} done`}
            </Row>
          ))}
          {health && health.weight_kg !== null && (
            <Row
              label="Health"
              href="#/life/health"
              care={care('Health')}
              notes={[health.trend && `${health.trend.change_kg === 0 ? 'No change' : `${health.trend.change_kg > 0 ? '+' : '−'}${Math.abs(health.trend.change_kg)} kg`} in ${health.trend.weeks} weeks`]}
            >
              {good?.about === 'health' ? <Good>{health.weight_kg} kg, goal reached</Good> : <>{health.weight_kg} kg{health.goal_kg !== null && <span className="font-normal text-zinc-500"> → {health.goal_kg} kg</span>}</>}
            </Row>
          )}
          {cushion && (
            <Row label="If pay stopped" href="#/life/career" notes={[cushion.regular_only && 'counting regular payments only']}>
              {cushion.months} months
            </Row>
          )}
          {savings?.hajj && (
            <Row label="Hajj cost saved" href="#/savings" notes={[turn && `Your turn: ${turn.hijri}H, about ${turn.year}`]}>
              {savings.hajj.percent}%
            </Row>
          )}
        </ul>
      </Card>
    </section>
  )
}
