/** Every figure behind the answer, for when you want to look. */
import type { MonthView } from '../../shared.ts'
import { quantity, rm } from '../format.ts'
import { HOW_COUNTED } from './Flags.tsx'
import { CategoryTable } from './Categories.tsx'
import { SpendChart } from './SpendChart.tsx'
import { Card, Section, XpBar } from './ui.tsx'

function Row({ left, right }: { left: string; right: string }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <span className="text-zinc-300">{left}</span>
      <span className="text-right tabular-nums text-zinc-500">{right}</span>
    </div>
  )
}

/** What was paid, by payment and by card. */
export function Paid({ month }: { month: MonthView }) {
  const owed = new Set(month.owed.map((o) => o.id))
  const counted = month.flags.filter((flag) => HOW_COUNTED.includes(flag.code))
  return (
    <>
      <div className="grid gap-x-6 md:grid-cols-2">
        <Section title="Payments" icon="bills">
          <Card>
            {month.commitments.map((c) => (
              <Row key={c.id} left={c.name} right={`${owed.has(c.id) ? 'to pay · ' : ''}${rm(c.paid_sen ?? c.expected_sen)}`} />
            ))}
          </Card>
        </Section>
        {month.cards.length > 0 && (
          <Section title="Card statements" icon="cards">
            <Card>
              {month.cards.map((card) => (
                <Row key={card.id} left={card.name} right={`${owed.has(card.id) ? 'to pay · ' : ''}${rm(card.statement_sen)}`} />
              ))}
            </Card>
          </Section>
        )}
      </div>
      {counted.length > 0 && (
        <Section title="How it was counted" icon="notes">
          <ul className="space-y-1.5 text-sm text-zinc-400">
            {counted.map((flag, i) => <li key={i}>{flag.message}</li>)}
          </ul>
        </Section>
      )}
    </>
  )
}

/** `history` is the selected month and up to five before it, oldest first. */
export function Months({ month, history }: { month: MonthView; history: MonthView[] }) {
  // Money goals live on Savings; anything else has no other home yet.
  const goals = month.goals.filter((g) => g.domain !== 'money')
  return (
    <>
      <Section title="Money out by month" icon="analysis" aside="From bank and cards" first>
        <SpendChart months={history} selected={month.month} />
      </Section>
      <Section title="Month by month" icon="transactions">
        <CategoryTable months={history} />
      </Section>
      {month.top_merchants.length > 0 && (
        <Section title="Top shops" icon="transactions">
          <Card>
            {month.top_merchants.map((m) => (
              <Row key={m.merchant} left={m.merchant} right={`${m.count}× · ${rm(m.total_sen)}`} />
            ))}
          </Card>
        </Section>
      )}
      {goals.length > 0 && (
        <Section title="Other goals" icon="goals">
          <Card className="space-y-4">
            {goals.map((goal) => (
              <div key={goal.id}>
                <Row left={goal.name} right={`${quantity(goal.current, goal.unit)} of ${quantity(goal.target, goal.unit)} · ${goal.percent}%`} />
                <XpBar percent={goal.percent} label={goal.name} />
              </div>
            ))}
          </Card>
        </Section>
      )}
    </>
  )
}
