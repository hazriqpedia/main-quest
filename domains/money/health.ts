/**
 * A score out of 100 for the state of one person's money. Pure.
 *
 * Eight equally weighted parts and the 80 / 40 bands follow the Financial Health Network's
 * FinHealth Score (© Financial Health Network; the wording here is our own, for private use).
 * Where the records can measure a part they do, with thresholds of our own; the rest are asked.
 * A ninth part, spread, is ours: the original does not measure it.
 */
export const SCORE_QUESTIONS = {
  bills: {
    question: 'Over the last year, did you pay your bills on time?',
    options: [['All of them', 100], ['Nearly all', 60], ['Most', 40], ['Some', 20], ['Very few', 0]],
  },
  goals: {
    question: 'How sure are you that you are doing what your longer goals need (home, Hajj, retirement)?',
    options: [['Very', 100], ['Moderately', 75], ['Somewhat', 50], ['Slightly', 25], ['Not at all', 0]],
  },
  debt: {
    question: 'How manageable are your debts and instalments today?',
    options: [['I have none', 100], ['Manageable', 85], ['A bit more than I can manage', 40], ['Far more than I can manage', 0]],
  },
  credit: {
    question: 'How is your credit score (for example on CTOS)?',
    options: [['Excellent', 100], ['Very good', 80], ['Good', 60], ['Fair', 40], ['Poor', 0], ['I don’t know', 0]],
  },
  insurance: {
    question: 'How sure are you that your insurance or takaful would be enough in an emergency?',
    options: [['Very', 100], ['Moderately', 75], ['Somewhat', 50], ['Slightly', 25], ['Not at all', 10], ['I have none', 0]],
  },
  plans: {
    question: '“I plan ahead with money.” Do you agree?',
    options: [['Strongly', 100], ['Somewhat', 65], ['Neither', 35], ['Not really', 15], ['Not at all', 0]],
  },
} as const

export type ScoreQuestion = keyof typeof SCORE_QUESTIONS

export interface HealthInput {
  /** Spending (not savings) as a share of income. */
  spending_pct: number | null
  /** Months of usual spending the money you could reach would cover. */
  liquid_months: number | null
  /** Instalments as a share of take-home pay, shown beside the debt question. */
  debt_pct: number | null
  month_after_sen: number | null
  spread: { largest_pct: number; largest_name: string } | null
  /** The latest confirmed CTOS report, shown beside the credit question. It never changes the score: the person's own answer does. */
  credit_ctos?: { score: number; band: string; date: string } | null
  answers: Partial<Record<ScoreQuestion, number>>
}

export interface Factor {
  id: ScoreQuestion | 'spend' | 'liquid' | 'spread'
  group: 'Spending' | 'Saving' | 'Borrowing' | 'Planning' | 'Spread'
  title: string
  /** 0 to 100, or null when not known yet. */
  value: number | null
  /** Worked out from the records, or the user's own answer. */
  from: 'records' | 'you'
  detail: string
}

export interface Health {
  score: number | null
  band: 'healthy' | 'coping' | 'vulnerable' | null
  label: string
  worried: 'No' | 'A little' | 'Yes' | null
  answered: number
  factors: Factor[]
}

const MINIMUM_PARTS = 3

/** The first step whose limit the value is within. */
const step = (value: number, steps: [number, number][], otherwise: number) => steps.find(([limit]) => value <= limit)?.[1] ?? otherwise

export function healthScore(input: HealthInput): Health {
  const { spending_pct: spending, liquid_months: months, spread, answers } = input
  const asked = (id: ScoreQuestion, group: Factor['group'], title: string, detail = ''): Factor => ({
    id,
    group,
    title,
    value: answers[id] ?? null,
    from: 'you',
    detail,
  })

  const factors: Factor[] = [
    {
      id: 'spend',
      group: 'Spending',
      title: 'Spending against income',
      from: 'records',
      // Much less under 90%, a little less under 98%, about equal to 102%, a little more to 110%.
      value: spending === null ? null : step(spending, [[89, 100], [97, 75], [102, 50], [110, 25]], 0),
      detail: spending === null ? 'No month with income yet.' : `Spending is ${spending}% of income, before savings.`,
    },
    asked('bills', 'Spending', 'Paying bills on time'),
    {
      id: 'liquid',
      group: 'Saving',
      title: 'Money you could reach',
      from: 'records',
      value: months === null ? null : months >= 6 ? 100 : months >= 3 ? 75 : months >= 1 ? 50 : months >= 0.25 ? 25 : 0,
      detail: months === null ? 'Usual spending is not known yet.' : `Emergency and growing money, EPF you can already take out, and Tabung Haji above what you keep for the queue would cover ${months} months.`,
    },
    asked('goals', 'Saving', 'On track for your goals'),
    asked('debt', 'Borrowing', 'Debts you can manage', input.debt_pct === null ? '' : `Instalments take ${input.debt_pct}% of take-home pay.`),
    asked('credit', 'Borrowing', 'Credit score', input.credit_ctos ? `Your CTOS report of ${input.credit_ctos.date}: ${input.credit_ctos.score}, ${input.credit_ctos.band}. It sees banks, not your habits or goals.` : ''),
    asked('insurance', 'Planning', 'Protection'),
    asked('plans', 'Planning', 'Planning ahead'),
    {
      id: 'spread',
      group: 'Spread',
      title: 'Not all in one place',
      from: 'records',
      value: spread === null ? null : step(spread.largest_pct, [[40, 100], [60, 75], [75, 50], [90, 25]], 0),
      detail: spread === null ? 'Nothing outside retirement yet.' : `Outside retirement, ${spread.largest_pct}% is in ${spread.largest_name}.`,
    },
  ]

  const known = factors.filter((f) => f.value !== null)
  // One or two parts would say more about what is missing than about the money.
  const score = known.length >= MINIMUM_PARTS ? Math.round(known.reduce((sum, f) => sum + f.value!, 0) / known.length) : null
  const band = score === null ? null : score >= 80 ? 'healthy' : score >= 40 ? 'coping' : 'vulnerable'
  const label = band === null ? 'Not enough to say' : { healthy: 'Doing well', coping: 'Getting by', vulnerable: 'Needs care' }[band]
  const overspent = input.month_after_sen !== null && input.month_after_sen < 0
  const worried = band === null ? null : band === 'vulnerable' ? 'Yes' : band === 'coping' || overspent ? 'A little' : 'No'

  return { score, band, label, worried, answered: known.length, factors }
}
