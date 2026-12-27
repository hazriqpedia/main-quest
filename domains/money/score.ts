/**
 * A score out of 100 for how one month went. Pure. Money is integer sen.
 *
 * It scores behaviour in the month (a flow), not where you stand (that is `health.ts`). Six parts with
 * fixed weights, each a smooth 0 to 100 curve, so a small change in the month is a small change in the
 * score. Parts the records cannot measure are left out and the rest are scaled up, with the coverage
 * said. The previous month's score is never an input; it is only used to say what changed.
 *
 * Changing any weight or curve means bumping FORMULA_VERSION and writing the reason in docs/decisions.md,
 * so every month is always scored by the same formula and months stay comparable.
 */
import { monthIndex } from '../../core/month.ts'
import type { Transfer } from './accounts.ts'
import { PUBLIC } from './benchmarks.ts'
import { isComplete } from './complete.ts'
import { reachAt } from './reach.ts'
import type { Account, ClosedMonth, DraftMonth } from './schemas.ts'
import { usualSpending } from './insights.ts'
import { rm } from './story.ts'
import { shopUsual, type MonthSpend } from './usual.ts'

export const FORMULA_VERSION = 4

export const PARTS = {
  saving: { title: 'Saving', weight: 25 },
  spending: { title: 'Spending', weight: 20 },
  bills: { title: 'Bills paid', weight: 15 },
  safety: { title: 'Emergency money', weight: 15 },
  debt: { title: 'Instalments', weight: 10 },
  goals: { title: 'Goals', weight: 15 },
} as const

export type PartId = keyof typeof PARTS

/** Fewer known parts would say more about what is missing than about the month. */
export const MINIMUM_PARTS = 3
/** A change smaller than this reads as "about the same". */
export const NOISE = 3
/** At or above this a month reads "Doing well". */
export const GOOD = 80
/** A month that went over never reads "Doing well". How far over is told by the saving and spending parts, not here. */
export const OVERSPENT_CAP = GOOD - 1

type Month = DraftMonth | ClosedMonth

/** What the month file cannot know by itself. Both are null when the savings records are missing. */
export interface ScoreContext {
  /** Months of usual spending that the money you could reach covered at the end of the month. */
  safety_months: number | null
  /** Usual money out in a month, to size a step of emergency money. */
  usual_month_sen: number | null
  /** What the shops usually get (`usual.ts`). Null or left out with too few complete months. */
  usual_shop?: { sen: number; months: number } | null
}

export interface ScorePart {
  id: PartId
  title: string
  weight: number
  /** 0 to 100, or null when the records cannot say. */
  value: number | null
  detail: string
}

export interface MonthScore {
  formula: number
  month: string
  /** The month is still open: it can change and should not be compared as final. */
  provisional: boolean
  score: number | null
  /** Before rounding and before the cap. */
  raw: number | null
  band: 'healthy' | 'coping' | 'vulnerable' | null
  label: string
  known: number
  total: number
  parts: ScorePart[]
  cap: { limit: number; lost: number; why: string } | null
}

const clamp = (value: number, low = 0, high = 100) => Math.min(Math.max(value, low), high)

/** Straight lines between the points, flat beyond the ends. Points are sorted by x. */
export function curve(x: number, points: [number, number][]): number {
  const first = points[0]!
  const last = points.at(-1)!
  if (x <= first[0]) return first[1]
  if (x >= last[0]) return last[1]
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i]!
    if (x <= x1) {
      const [x0, y0] = points[i - 1]!
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
    }
  }
  return last[1]
}

/** Saving: the share of pay really kept, against the goal. Reaching the goal is full marks. */
const savingCurve = (ratio: number) => clamp(ratio * 100)
/** Variable spending against usual: at or under usual is fine, 40% over scores nothing. */
const usualCurve = (ratio: number) => curve(ratio, [[1, 100], [1.4, 0]])
/** Spending against the plan for it: at or under is fine, 30% over scores nothing. */
const planCurve = (ratio: number) => curve(ratio, [[1, 100], [1.3, 0]])
/** Months of emergency cover: one month is not much, six is the usual aim. */
export const safetyCurve = (months: number) => curve(months, [[0, 0], [1, 40], [3, 75], [6, 100]])
/** Instalments as a share of pay: up to 10% is light, 35% or more is heavy. */
export const debtCurve = (pct: number) => curve(pct, [[10, 100], [35, 0]])

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const round1 = (value: number) => Math.round(value * 10) / 10

/** What was spent on things that vary, and what is usual for it, with a known event this month allowed for. */
function variable(month: Month, context: ScoreContext) {
  const spent = sum(Object.values(month.variable_by_category_sen))
  const shop = context.usual_shop
  const events = month.events_sen ?? 0
  if (month.totals.transaction_count === 0 || !shop || shop.sen <= 0) return null
  return { spent, usual: shop.sen + events, over: spent - (shop.sen + events), events, months: shop.months }
}

function planned(month: Month) {
  const bucket = month.budget?.find((b) => b.bucket === 'spending')
  return bucket && bucket.target_pct > 0 ? { actual: bucket.actual_pct, target: bucket.target_pct } : null
}

/** What was left at the end of the month. Below zero when it went over. */
const leftOf = (month: Month) => (month.spending ? month.spending.left_sen : month.totals.left_over_sen)

/**
 * What was moved to savings and not spent again: never more than what bills and shopping left of the
 * pay. Without this, moving money to savings while overspending would raise the score.
 */
export function keptSen(month: Month): number {
  const moved = month.totals.savings_sen
  const left = leftOf(month)
  if (left === null) return moved
  const room = left + (month.spending ? month.spending.savings_sen : moved)
  return Math.max(Math.min(moved, room), 0)
}

function savingPart(month: Month): { value: number | null; detail: string } {
  const { shares, totals } = month
  if (!shares || !totals.income_sen) return { value: null, detail: 'No income entered for this month.' }
  if (shares.saved_target_pct <= 0) return { value: null, detail: 'No saving goal set.' }
  const share = (sen: number) => Math.round((sen / totals.income_sen!) * 1000) / 10
  const kept = keptSen(month)
  const pct = share(kept)
  const goal = `your goal is ${shares.saved_target_pct}%.`
  return {
    value: savingCurve(pct / shares.saved_target_pct),
    detail:
      kept === totals.savings_sen
        ? `Saved ${pct}% of pay; ${goal}`
        : `Moved ${share(totals.savings_sen)}% of pay to savings but overspent, so ${kept > 0 ? `only ${pct}%` : 'nothing'} was really kept; ${goal}`,
  }
}

/** Why spending is not judged yet: the month is still running, or it has ended and records stop short. */
function notAllIn(month: Month): string {
  const running = month.belanja_sync?.month_ended === false
  const reach = month.belanja_sync?.through ?? month.spending?.recorded_to
  if (running || !reach) return 'Too early to say: not all of this month’s spending is in yet.'
  const day = new Date(`${reach}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })
  return `Purchases are recorded to ${day}. Add the rest to judge spending.`
}

function spendingPart(month: Month, context: ScoreContext): { value: number | null; detail: string } {
  const usual = variable(month, context)
  const plan = planned(month)
  const values: number[] = []
  const said: string[] = []
  // Until every purchase is in, only being over can be told: more spending cannot undo it.
  const complete = isComplete(month)
  if (usual && (complete || usual.over > 0)) {
    values.push(usualCurve(usual.spent / usual.usual))
    const gap = usual.over
    const size = Math.abs(gap) <= usual.usual * 0.05 ? 'about' : `${rm(gap)} ${gap > 0 ? 'above' : 'below'}`
    // The allowance is shown, since an event paid some other way would otherwise hide spending unseen.
    said.push(
      usual.events > 0
        ? `Shop spending was ${size} usual: usual is ${rm(usual.usual - usual.events)} (going by ${usual.months} months), plus ${rm(usual.events)} for a planned event.`
        : `Shop spending was ${size} usual (going by ${usual.months} months).`,
    )
  }
  const past = plan !== null && plan.actual > plan.target
  if (plan && (complete || past)) {
    values.push(planCurve(plan.actual / plan.target))
    said.push(`${plan.actual}% of pay went on spending; the plan says ${plan.target}%.`)
  }
  if (!values.length) {
    const unfinished = !complete && (usual || plan)
    return { value: null, detail: unfinished ? notAllIn(month) : 'Nothing to compare spending with yet.' }
  }
  // Past the plan, the worse of the two counts: a high usual must not soften a broken plan.
  return { value: past ? Math.min(...values) : sum(values) / values.length, detail: said.join(' ') }
}

function billsPart(month: Month): { value: number | null; detail: string } {
  const due = month.commitments.filter((c) => c.status !== 'not_due')
  if (!due.length) return { value: null, detail: 'No bills were due.' }
  const paid = due.filter((c) => c.status === 'paid').length
  return { value: (paid / due.length) * 100, detail: paid === due.length ? `All ${due.length} bills paid.` : `${paid} of ${due.length} bills paid.` }
}

function safetyPart(context: ScoreContext): { value: number | null; detail: string } {
  if (context.safety_months === null) return { value: null, detail: 'Savings balances are not known for this month.' }
  const months = Math.round(context.safety_months * 10) / 10
  return { value: safetyCurve(months), detail: `Money you could reach covered ${months} months of spending.` }
}

function debtPart(month: Month): { value: number | null; detail: string } {
  const income = month.totals.income_sen
  if (!income) return { value: null, detail: 'No income entered for this month.' }
  const installments = sum(month.commitments.filter((c) => c.kind === 'installment').map((c) => c.expected_sen))
  const pct = Math.round((installments / income) * 100)
  return { value: debtCurve(pct), detail: installments === 0 ? 'No instalments.' : `Instalments took ${pct}% of pay.` }
}

function goalsPart(month: Month): { value: number | null; detail: string } {
  const goals = month.goals.filter((g) => g.domain === 'money' && g.on_track !== null)
  if (!goals.length) return { value: null, detail: 'No money goal has a pace to check.' }
  const on = goals.filter((g) => g.on_track).length
  return { value: (on / goals.length) * 100, detail: `${on} of ${goals.length} money goals on pace.` }
}

const BANDS = { healthy: 'Doing well', coping: 'Getting by', vulnerable: 'Needs care' } as const

export function monthScore(month: Month, context: ScoreContext = { safety_months: null, usual_month_sen: null }): MonthScore {
  const made: Record<PartId, { value: number | null; detail: string }> = {
    saving: savingPart(month),
    spending: spendingPart(month, context),
    bills: billsPart(month),
    safety: safetyPart(context),
    debt: debtPart(month),
    goals: goalsPart(month),
  }
  const parts = (Object.keys(PARTS) as PartId[]).map((id): ScorePart => ({ id, ...PARTS[id], ...made[id] }))
  const known = parts.filter((p) => p.value !== null)
  const weight = sum(known.map((p) => p.weight))
  const raw = known.length >= MINIMUM_PARTS ? sum(known.map((p) => p.weight * p.value!)) / weight : null

  const left = leftOf(month)
  const over = left !== null && left < 0
  const cap =
    raw !== null && over && raw > OVERSPENT_CAP
      ? { limit: OVERSPENT_CAP, lost: raw - OVERSPENT_CAP, why: 'You used more than you had this month.' }
      : null
  const final = raw === null ? null : cap ? cap.limit : raw
  const score = final === null ? null : Math.round(final)
  const band = score === null ? null : score >= GOOD ? 'healthy' : score >= 40 ? 'coping' : 'vulnerable'

  return {
    formula: FORMULA_VERSION,
    month: month.month,
    provisional: month.status === 'draft',
    score,
    raw,
    band,
    label: band === null ? 'Not enough to say' : BANDS[band],
    known: known.length,
    total: parts.length,
    parts,
    cap,
  }
}

/** What each part added or took away compared with the month before. */
export interface Driver {
  id: PartId
  title: string
  /** Points of the total score: positive helped this month. */
  points: number
  before: number
  now: number
  before_detail: string
  now_detail: string
}

export interface ScoreDelta {
  /** The shown scores subtracted, so it matches what the user sees. */
  delta: number | null
  /** Unrounded, after the cap. The drivers and `rest` add up to exactly this. */
  delta_raw: number | null
  about_same: boolean
  /** Parts known in both months, biggest change first. Only these can be compared. */
  drivers: Driver[]
  /** What the drivers do not explain: parts known in only one month, and the overspent cap. */
  rest: number
  coverage_changed: boolean
  cap_changed: boolean
  /** Either month was still open. */
  provisional: boolean
}

export function scoreDelta(now: MonthScore, before: MonthScore): ScoreDelta {
  const both = now.parts.filter((p, i) => p.value !== null && before.parts[i]!.value !== null)
  const weight = sum(both.map((p) => p.weight))
  const drivers = both
    .map((p): Driver => {
      const was = before.parts.find((b) => b.id === p.id)!
      return {
        id: p.id,
        title: p.title,
        // Fixed weights over the parts both months share: the shares add up to the like-for-like change.
        points: (p.weight / weight) * (p.value! - was.value!),
        before: was.value!,
        now: p.value!,
        before_detail: was.detail,
        now_detail: p.detail,
      }
    })
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))

  const final = (s: MonthScore) => (s.raw === null ? null : s.cap ? s.cap.limit : s.raw)
  const a = final(now)
  const b = final(before)
  const comparable = a !== null && b !== null && both.length > 0
  const deltaRaw = comparable ? a - b : null
  const delta = now.score !== null && before.score !== null ? now.score - before.score : null

  return {
    delta,
    delta_raw: deltaRaw,
    about_same: delta !== null && Math.abs(delta) < NOISE,
    drivers: comparable ? drivers : [],
    rest: comparable ? deltaRaw! - sum(drivers.map((d) => d.points)) : 0,
    coverage_changed: now.known !== before.known || now.parts.some((p, i) => (p.value === null) !== (before.parts[i]!.value === null)),
    cap_changed: (now.cap !== null) !== (before.cap !== null),
    provisional: now.provisional || before.provisional,
  }
}

export interface Improvement {
  id: PartId
  /** What to do, in plain words. */
  text: string
  /** Points of the total score it would add, if it fully worked. */
  points: number
  /** Money it needs, when it is a matter of money. */
  effort_sen: number | null
}

/**
 * Up to three small things that would raise this month's score, with the points each is worth, by the same
 * curves and weights as the score itself. Biggest gain first; the cheaper one first when gains are close.
 */
export function improvements(month: Month, score: MonthScore, context: ScoreContext, limit = 3): Improvement[] {
  const known = score.parts.filter((p) => p.value !== null)
  const weight = sum(known.map((p) => p.weight))
  if (score.raw === null || weight === 0) return []
  const worth = (id: PartId, to: number) => {
    const part = score.parts.find((p) => p.id === id)!
    return (part.weight / weight) * (to - part.value!)
  }
  const value = (id: PartId) => score.parts.find((p) => p.id === id)!.value
  const list: Improvement[] = []

  const income = month.totals.income_sen
  const target = month.shares?.saved_target_pct
  const left = leftOf(month)
  const over = left !== null && left < 0
  /** Points that keeping more of what was moved would bring, once this much less is spent. */
  const keeping = (less: number) => {
    if (!over || value('saving') === null || !income || !target) return 0
    const room = left + (month.spending ? month.spending.savings_sen : month.totals.savings_sen) + less
    const kept = Math.max(Math.min(month.totals.savings_sen, room), 0)
    return worth('saving', Math.max(savingCurve(((kept / income) * 100) / target), value('saving')!))
  }
  // Moving more to savings is no help in a month that is already over.
  if (!over && value('saving') !== null && value('saving')! < 100 && income && target) {
    const short = Math.max(Math.round((income * target) / 100) - month.totals.savings_sen, 0)
    if (short > 0) list.push({ id: 'saving', text: `Put ${rm(short)} more into savings to reach your ${target}% goal.`, points: worth('saving', 100), effort_sen: short })
  }

  const usual = variable(month, context)
  if (value('spending') !== null && value('spending')! < 100 && usual && usual.over > 0) {
    // Back at usual lifts that one signal to full marks; the other (the plan) stays as it is.
    const plan = planned(month)
    const mended = plan ? (100 + planCurve(plan.actual / plan.target)) / 2 : 100
    list.push({
      id: 'spending',
      text: `Spend ${rm(usual.over)} less in shops to be back at your usual.`,
      points: worth('spending', mended) + keeping(usual.over),
      effort_sen: usual.over,
    })
  }

  // One thing to do about overspending, not two that are the same.
  if (over && !list.some((i) => i.id === 'spending')) {
    list.push({ id: 'spending', text: `Spend ${rm(left)} less to stay within your pay.`, points: keeping(-left), effort_sen: -left })
  }

  const unpaid = month.commitments.filter((c) => c.status === 'unpaid')
  if (value('bills') !== null && value('bills')! < 100 && unpaid.length) {
    list.push({
      id: 'bills',
      text: `Pay the ${unpaid.length === 1 ? 'bill' : `${unpaid.length} bills`} still unpaid: ${unpaid.map((c) => c.name).join(', ')}.`,
      points: worth('bills', 100),
      effort_sen: sum(unpaid.map((c) => c.expected_sen)),
    })
  }

  const cover = context.safety_months
  if (value('safety') !== null && cover !== null && cover < 6 && context.usual_month_sen) {
    const step = Math.min(1, 6 - cover)
    const gain = (PARTS.safety.weight / weight) * (safetyCurve(cover + step) - safetyCurve(cover))
    list.push({
      id: 'safety',
      text: `Add ${rm(Math.round(context.usual_month_sen * step))} to emergency money for ${step === 1 ? 'one more month' : 'the rest'} of cover.`,
      points: gain,
      effort_sen: Math.round(context.usual_month_sen * step),
    })
  }

  const behind = month.goals.filter((g) => g.domain === 'money' && g.on_track === false)
  const all = month.goals.filter((g) => g.domain === 'money' && g.on_track !== null)
  for (const goal of behind) {
    const need = Math.max(Math.round((goal.required_per_month ?? 0) - (goal.monthly_contribution ?? 0)), 0)
    list.push({
      id: 'goals',
      text: need > 0 ? `Put ${rm(need)} more a month towards ${goal.name} to be on pace.` : `Check the pace of ${goal.name}.`,
      points: (PARTS.goals.weight / weight) * (100 / all.length),
      effort_sen: need > 0 ? need : null,
    })
  }

  return list
    .filter((i) => i.points >= 0.5)
    .sort((a, b) => b.points - a.points || (a.effort_sen ?? Infinity) - (b.effort_sen ?? Infinity))
    .slice(0, limit)
    .map((i) => ({ ...i, points: round1(i.points) }))
}

/**
 * What you could reach at the end of `month`, in sen: emergency and growing money, EPF that can
 * already be taken out, and Tabung Haji above the amount kept for the Hajj queue. See reach.ts.
 */
export function reachableAt(accounts: Account[], transfers: Transfer[], month: string, options: { keep_sen?: number; birthday?: string | null } = {}): number {
  return reachAt(accounts, transfers, month, { keep_sen: options.keep_sen ?? Math.round(PUBLIC.hajj.queue_balance_rm * 100), birthday: options.birthday ?? null }).with_hajj_sen
}

export interface ScoreRun {
  month: string
  score: number | null
  provisional: boolean
}

/** The scores over time with the memory the user asked for: a rolling average, a streak and the best month. */
export function scoreRun(scores: MonthScore[]) {
  const ordered = [...scores].sort((a, b) => monthIndex(a.month) - monthIndex(b.month))
  const final = ordered.filter((s) => !s.provisional && s.score !== null)
  const last3 = final.slice(-3).map((s) => s.score!)
  let streak = 0
  for (let i = final.length - 1; i >= 0 && final[i]!.score! >= GOOD; i--) streak++
  const best = [...final].sort((a, b) => b.score! - a.score!)[0]
  const worst = [...final].sort((a, b) => a.score! - b.score!)[0]
  return {
    points: ordered.map((s): ScoreRun => ({ month: s.month, score: s.score, provisional: s.provisional })),
    /** Smooths a single odd month. Null until there are two closed months to average. */
    rolling: last3.length >= 2 ? Math.round(sum(last3) / last3.length) : null,
    /** Closed months in a row, ending at the latest, that were "Doing well". */
    streak,
    best: best ? { month: best.month, score: best.score! } : null,
    worst: worst && final.length > 1 ? { month: worst.month, score: worst.score! } : null,
  }
}

/** Everything a screen needs about one month's score. */
export interface ScoreView {
  score: MonthScore
  /** Against the month before it that has a score. Null for the first. */
  delta: (ScoreDelta & { before_month: string }) | null
  improve: Improvement[]
}

/**
 * Scores for a run of months, oldest first, each against the one before. The month's own emergency
 * money and usual spending are worked out here, from the savings records, as they stood at its end.
 */
export function scoreMonths(months: Month[], accounts: Account[], transfers: Transfer[], options: { keep_rm?: number; birthday?: string | null; full?: MonthSpend[] } = {}) {
  const views: Record<string, ScoreView> = {}
  const scored: MonthScore[] = []
  let previous: MonthScore | null = null
  const ordered = [...months].sort((a, b) => a.month.localeCompare(b.month))

  for (const month of ordered) {
    const closedBefore = ordered.filter((m): m is ClosedMonth => m.status === 'closed' && m.month < month.month)
    const usual = usualSpending(closedBefore, month).usual_monthly_sen
    const reachable = accounts.length ? reachableAt(accounts, transfers, month.month, { ...(options.keep_rm !== undefined ? { keep_sen: Math.round(options.keep_rm * 100) } : {}), birthday: options.birthday ?? null }) : null
    const context: ScoreContext = {
      safety_months: reachable !== null && usual > 0 ? reachable / usual : null,
      usual_month_sen: usual > 0 ? usual : null,
      usual_shop: shopUsual(month.month, options.full ?? []),
    }
    const score = monthScore(month, context)
    views[month.month] = {
      score,
      delta: previous && previous.score !== null && score.score !== null ? { ...scoreDelta(score, previous), before_month: previous.month } : null,
      improve: improvements(month, score, context),
    }
    scored.push(score)
    if (score.score !== null) previous = score
  }
  return { views, run: scoreRun(scored) }
}

export interface YearScore extends Omit<MonthScore, 'provisional'> {
  year: number
  /** Closed months with a score. */
  months_scored: number
  /** Fewer than twelve months scored, so this covers only part of the year. */
  partial: boolean
  /** Months that read "Doing well". */
  good_months: number
  months: { month: string; score: number }[]
  best: { month: string; score: number } | null
  worst: { month: string; score: number } | null
  provisional: false
}

export interface YearScoreView {
  score: YearScore
  /** Against the year before, when that has a score too. */
  delta: (ScoreDelta & { before_year: number }) | null
}

/**
 * A year's score is the average of its closed months' scores: how steady the year was, not one month.
 * Each part is averaged over the months that could measure it, so the same drivers explain a change
 * from the year before. Months still open are left out.
 */
export function yearScore(year: number, scores: MonthScore[]): YearScore {
  const final = scores
    .filter((s) => !s.provisional && s.score !== null && s.month.startsWith(`${year}-`))
    .sort((a, b) => a.month.localeCompare(b.month))
  const parts = (Object.keys(PARTS) as PartId[]).map((id): ScorePart => {
    const values = final.map((s) => s.parts.find((p) => p.id === id)!.value).filter((v): v is number => v !== null)
    return {
      id,
      ...PARTS[id],
      value: values.length ? sum(values) / values.length : null,
      detail: values.length ? `Average over ${values.length} of ${final.length} ${final.length === 1 ? 'month' : 'months'}.` : 'Not measured in any month.',
    }
  })
  const raw = final.length ? sum(final.map((s) => (s.cap ? s.cap.limit : s.raw!))) / final.length : null
  const score = raw === null ? null : Math.round(raw)
  const band = score === null ? null : score >= GOOD ? 'healthy' : score >= 40 ? 'coping' : 'vulnerable'
  const ranked = [...final].sort((a, b) => b.score! - a.score!)
  return {
    formula: FORMULA_VERSION,
    year,
    month: String(year),
    provisional: false,
    score,
    raw,
    band,
    label: band === null ? 'Not enough to say' : BANDS[band],
    known: parts.filter((p) => p.value !== null).length,
    total: parts.length,
    parts,
    cap: null,
    months_scored: final.length,
    partial: final.length < 12,
    good_months: final.filter((s) => s.score! >= GOOD).length,
    months: final.map((s) => ({ month: s.month, score: s.score! })),
    best: ranked[0] ? { month: ranked[0].month, score: ranked[0].score! } : null,
    worst: final.length > 1 ? { month: ranked.at(-1)!.month, score: ranked.at(-1)!.score! } : null,
  }
}

/** The year's score, and what changed since the year before when both can be compared. */
export function yearScoreView(year: number, scores: MonthScore[]): YearScoreView | null {
  const now = yearScore(year, scores)
  if (now.score === null) return null
  const before = yearScore(year - 1, scores)
  return { score: now, delta: before.score === null ? null : { ...scoreDelta({ ...now, provisional: false }, { ...before, provisional: false }), before_year: year - 1 } }
}

const round = (value: number) => Math.round(value * 10) / 10

/**
 * The score as written for Claude: figures and reasons only, so it can explain them and never work them out.
 * Claude must quote these as they are; the drivers already add up to the change.
 */
export function scoreFacts(view: ScoreView, run: ReturnType<typeof scoreRun>) {
  const { score, delta, improve } = view
  return {
    formula: score.formula,
    month: score.month,
    provisional: score.provisional,
    score: score.score,
    label: score.label,
    parts_measured: `${score.known} of ${score.total}`,
    parts: score.parts.map((p) => ({ part: p.title, counts_for_pct: p.weight, value: p.value === null ? null : Math.round(p.value), said: p.detail })),
    held_at: score.cap ? { limit: score.cap.limit, why: score.cap.why } : null,
    change: delta
      ? {
          since: delta.before_month,
          points: delta.delta,
          about_same: delta.about_same,
          not_final: delta.provisional,
          parts_compared_differ: delta.coverage_changed,
          drivers: delta.drivers
            .filter((d) => Math.abs(d.points) >= 0.5)
            .slice(0, 3)
            .map((d) => ({ part: d.title, points: round(d.points), now: d.now_detail, before: d.before_detail })),
          not_explained_by_parts: round(delta.rest),
        }
      : null,
    to_raise: improve.map((i) => ({ do: i.text, points: i.points })),
    run: { average_of_last_closed: run.rolling, months_in_a_row_doing_well: run.streak, best: run.best, lowest: run.worst },
  }
}

/** The year's score as written for Claude. */
export function yearScoreFacts(view: YearScoreView) {
  const { score, delta } = view
  return {
    formula: score.formula,
    year: score.year,
    score: score.score,
    label: score.label,
    months_scored: score.months_scored,
    partial: score.partial,
    months_doing_well: score.good_months,
    best: score.best,
    lowest: score.worst,
    parts: score.parts.map((p) => ({ part: p.title, average: p.value === null ? null : Math.round(p.value) })),
    change: delta
      ? {
          since: delta.before_year,
          points: delta.delta,
          about_same: delta.about_same,
          drivers: delta.drivers.filter((d) => Math.abs(d.points) >= 0.5).slice(0, 3).map((d) => ({ part: d.title, points: round(d.points) })),
        }
      : null,
  }
}
