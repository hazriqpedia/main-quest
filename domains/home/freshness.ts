/** What has not been updated for a while, and when it last was. Pure. */
import { DRILL_EVERY_MONTHS, dueAfter } from '../../core/backup-due.ts'
import { startYear } from '../../core/month.ts'

/** A month between health exports and reviews. */
export const DUE_DAYS = 30
/** In December and January the year is being looked back on, so its health records should reach its end. */
const YEAR_END_DAYS = 14

/** A folder as Finder names it, not as the disk does. */
export function folderName(path: string): string {
  const [, inCloud] = path.split('/com~apple~CloudDocs')
  const parts = (inCloud ?? path).split('/').filter(Boolean)
  return (inCloud === undefined ? parts.slice(-2) : ['iCloud Drive', ...parts]).join(' › ')
}

export interface UpkeepInput {
  today: string
  /** Null when Apple Health was never imported. `newer`: an export is waiting in `folder`, the one used last time. */
  health: { through: string; imported_on: string; newer: boolean; folder: string } | null
  lifeReview: string | null
  savingsReview: string | null
  /** Absent before there is anything to plan. */
  planReview?: string | null
  /** Absent until a credit report is confirmed: its date, and whether a year has nearly passed. */
  credit?: { last: string; due: boolean }
  /** Last month: whether it was entered and closed, and when any money review last ran. */
  money: { month: string; entered: boolean; closed: boolean; reviewed: string | null } | null
  balances: { stale: number; checked: string | null } | null
  /** The newest backup and the last passed restore drill, as days (`core/backup-place.ts`), and the months between backups (`backupEvery`). Absent when the folder could not be read. */
  backup?: { last: string | null; drill: string | null; every_months: number }
}

export interface Upkeep {
  id: 'health_export' | 'life_review' | 'plan_review' | 'credit_report' | 'savings_review' | 'money_review' | 'balances' | 'backup' | 'restore_drill'
  title: string
  /** The date it last happened, if ever. */
  last: string | null
  /** When it is next due, for what runs on a schedule (backups). */
  next?: string | null
  due: boolean
  /** Something is waiting that the app can do by itself. */
  ready?: boolean
  how: string
}

const since = (date: string, today: string) => (Date.parse(today) - Date.parse(date)) / 86_400_000
const old = (date: string | null, today: string, days = DUE_DAYS) => date === null || since(date, today) >= days

export function upkeep({ today, health, lifeReview, savingsReview, planReview, credit, money, balances, backup }: UpkeepInput): Upkeep[] {
  const list: Upkeep[] = []
  if (health) {
    list.push({
      id: 'health_export',
      title: 'Apple Health',
      last: health.imported_on,
      due: health.newer || old(health.through, today, startYear(today) === null ? DUE_DAYS : YEAR_END_DAYS),
      ...(health.newer ? { ready: true } : {}),
      how: health.newer
        ? 'A newer export is in your folder.'
        : `On your iPhone: Health, your picture, Export All Health Data. Save it to ${folderName(health.folder)}.`,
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
  if (backup) {
    // Every two months by default (the user's choice, a setting), and asked for from the start: there is nothing to go back to until there is one.
    const made = dueAfter(backup.last, backup.every_months, today)
    list.push({
      id: 'backup',
      title: 'Backup',
      ...made,
      how: made.last
        ? `Every ${backup.every_months === 1 ? 'month' : `${backup.every_months} months`}. In Terminal, in the main-quest folder: npm run backup`
        : 'Not backed up yet. In Terminal, in the main-quest folder: npm run backup -- --set-key once, then npm run backup',
    })
    // A drill only means something once there is a backup to open.
    if (made.last) {
      const drilled = dueAfter(backup.drill, DRILL_EVERY_MONTHS, today)
      list.push({ id: 'restore_drill', title: 'Restore drill', ...drilled, how: 'Twice a year. In Terminal: npm run restore -- --drill (it opens the newest backup in a temp folder, checks it, then deletes the copy)' })
    }
  }
  return list
}
