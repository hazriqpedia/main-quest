/** What has not been updated for a while, and when it last was. Pure. */

/** A month between health exports and reviews. */
export const DUE_DAYS = 30

export interface UpkeepInput {
  today: string
  /** Null when Apple Health was never imported. `newer`: an export is waiting in the folder. */
  health: { through: string; imported_on: string; newer: boolean } | null
  lifeReview: string | null
  savingsReview: string | null
  /** Absent before there is anything to plan. */
  planReview?: string | null
  /** Absent until a credit report is confirmed: its date, and whether a year has nearly passed. */
  credit?: { last: string; due: boolean }
  /** Last month: whether it was entered and closed, and when any money review last ran. */
  money: { month: string; entered: boolean; closed: boolean; reviewed: string | null } | null
  balances: { stale: number; checked: string | null } | null
}

export interface Upkeep {
  id: 'health_export' | 'life_review' | 'plan_review' | 'credit_report' | 'savings_review' | 'money_review' | 'balances'
  title: string
  /** The date it last happened, if ever. */
  last: string | null
  due: boolean
  /** Something is waiting that the app can do by itself. */
  ready?: boolean
  how: string
}

const since = (date: string, today: string) => (Date.parse(today) - Date.parse(date)) / 86_400_000
const old = (date: string | null, today: string) => date === null || since(date, today) >= DUE_DAYS

export function upkeep({ today, health, lifeReview, savingsReview, planReview, credit, money, balances }: UpkeepInput): Upkeep[] {
  const list: Upkeep[] = []
  if (health) {
    list.push({
      id: 'health_export',
      title: 'Apple Health',
      last: health.imported_on,
      due: health.newer || old(health.through, today),
      ...(health.newer ? { ready: true } : {}),
      how: health.newer
        ? 'A newer export is in your folder.'
        : 'On your iPhone: Health, your picture, Export All Health Data. Save it to the same folder.',
    })
  }
  list.push(
    { id: 'life_review', title: 'Life review', last: lifeReview, due: old(lifeReview, today), how: 'Ask Claude Code for /life-review.' },
    { id: 'savings_review', title: 'Savings review', last: savingsReview, due: old(savingsReview, today), how: 'Ask Claude Code for /savings-review.' },
  )
  if (planReview !== undefined) {
    list.push({ id: 'plan_review', title: 'Plan review', last: planReview, due: old(planReview, today), how: 'Ask Claude Code for /plan-review.' })
  }
  if (credit) {
    list.push({ id: 'credit_report', title: 'Credit report', last: credit.last, due: credit.due, how: 'Buy a new MyCTOS Score Report, then attach it on the Credit screen.' })
  }
  if (money) {
    list.push({
      id: 'money_review',
      title: 'Money review',
      last: money.reviewed,
      due: money.entered && !money.closed,
      how: `Ask Claude Code for /money-close ${money.month}.`,
    })
  }
  if (balances) {
    list.push({
      id: 'balances',
      title: 'Savings balances',
      last: balances.checked,
      due: balances.stale > 0,
      how: `${balances.stale === 1 ? '1 balance is' : `${balances.stale} balances are`} over a month old. Open Savings and tap Update all balances.`,
    })
  }
  return list
}
