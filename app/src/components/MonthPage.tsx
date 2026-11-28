import type { MonthView } from '../../shared.ts'
import { dayLabel, monthLabel, quantity, rm } from '../format.ts'
import { CategoryBars, CategoryTable } from './Categories.tsx'
import { SpendChart } from './SpendChart.tsx'
import { Card, Section, Tag, XpBar } from './ui.tsx'

const NARRATIVE = [
  ['going_well', 'Going well'],
  ['improve', 'To improve'],
  ['watch', 'Watch'],
  ['coming_up', 'Coming up'],
] as const

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card>
      <div className="text-[10px] uppercase tracking-wider text-zinc-500">{label}</div>
      <div className="text-xl font-semibold tabular-nums">{value}</div>
      {note && <div className="text-xs text-zinc-500">{note}</div>}
    </Card>
  )
}

function Row({ left, right }: { left: string; right: string }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <span className="text-zinc-300">{left}</span>
      <span className="text-right tabular-nums text-zinc-500">{right}</span>
    </div>
  )
}

/** `history` is the selected month and up to five before it, oldest first. */
export function MonthPage({ month, history }: { month: MonthView; history: MonthView[] }) {
  const { totals, trend } = month
  const narrative = month.status === 'closed' ? month.narrative : null
  const basis = `${trend.months_used.length}-month average`

  return (
    <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Income"
          value={rm(totals.income_sen)}
          note={
            month.income.length === 0
              ? 'Nothing received yet'
              : `Received ${month.income.map((entry) => dayLabel(entry.date)).join(', ')}`
          }
        />
        <Stat
          label="Spend"
          value={rm(totals.spend_sen)}
          note={trend.average_spend_sen === null ? 'No earlier month' : `${basis} ${rm(trend.average_spend_sen)}`}
        />
        <Stat label="Savings" value={rm(totals.savings_sen)} />
        <Stat label="Left over" value={rm(totals.left_over_sen)} />
      </div>

      {month.status === 'draft' && (
        <p className="mt-4 text-sm text-zinc-400">
          <Tag>draft</Tag> Preview only. Run <code className="text-zinc-200">/money-close {month.month}</code> in
          Claude Code after the month ends.
        </p>
      )}

      {narrative && (
        <Section title="Analysis">
          <p className="text-sm leading-relaxed text-zinc-300">{narrative.summary}</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {NARRATIVE.filter(([key]) => narrative[key].length > 0).map(([key, title]) => (
              <Card key={key}>
                <h3 className="mb-2 text-[10px] uppercase tracking-wider text-zinc-500">{title}</h3>
                <ul className="space-y-1.5 text-sm text-zinc-300">
                  {narrative[key].map((point) => <li key={point}>{point}</li>)}
                </ul>
              </Card>
            ))}
          </div>
        </Section>
      )}

      {month.flags.length > 0 && (
        <Section title="Flags">
          <ul className="space-y-2">
            {month.flags.map((flag, i) => (
              <li key={i} className="flex items-baseline gap-2 text-sm text-zinc-300">
                <Tag>{flag.severity}</Tag>
                {flag.message}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {month.goals.length > 0 && (
        <Section title="Goals">
          <Card className="space-y-4">
            {month.goals.map((goal) => (
              <div key={goal.id}>
                <Row
                  left={goal.name}
                  right={`${quantity(goal.current, goal.unit)} of ${quantity(goal.target, goal.unit)} · ${goal.percent}%`}
                />
                <XpBar percent={goal.percent} label={goal.name} />
              </div>
            ))}
          </Card>
        </Section>
      )}

      <Section title="Spend by month" aside="Fixed and variable">
        <SpendChart months={history} selected={month.month} />
      </Section>

      <Section
        title="Variable spend by category"
        aside={trend.months_used.length > 0 ? `White line: ${basis}` : undefined}
      >
        <CategoryBars month={month} />
      </Section>

      <Section title="Category trend">
        <CategoryTable months={history} />
      </Section>

      <div className="grid gap-x-6 md:grid-cols-2">
        <Section title="Commitments" aside={`Fixed ${rm(totals.fixed_sen)}`}>
          <Card>
            {month.commitments.map((c) => (
              <Row key={c.id} left={c.name} right={`${c.status.replace('_', ' ')} · ${rm(c.paid_sen ?? c.expected_sen)}`} />
            ))}
          </Card>
        </Section>
        <Section title="Top merchants">
          <Card>
            {month.top_merchants.map((m) => (
              <Row key={m.merchant} left={m.merchant} right={`${m.count}× · ${rm(m.total_sen)}`} />
            ))}
          </Card>
        </Section>
      </div>

      {month.upcoming_events.length > 0 && (
        <Section title="Coming up" aside="Next three months">
          <Card>
            {month.upcoming_events.map((event) => (
              <Row
                key={`${event.id}-${event.month}`}
                left={`${event.name} · ${monthLabel(event.month)}`}
                right={
                  event.set_aside_per_month_sen === null
                    ? 'no estimate'
                    : `set aside ${rm(event.set_aside_per_month_sen)} / month`
                }
              />
            ))}
          </Card>
        </Section>
      )}
    </>
  )
}
