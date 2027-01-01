/** If the pay stopped: how long the money lasts, and whether the groundwork is done. Pure. */
import { learningDone } from './goals.ts'
import type { Life } from './schemas.ts'

export const COMFORTABLE_MONTHS = 6
const CV_DAYS = 183
const RECENT_DAYS = 90

export interface Readiness {
  /** Money you could reach: see reach.ts. Locked retirement money, gold and crypto are left out. */
  reachable_sen: number
  months_usual: number | null
  /** If only the regular payments were made: food and daily needs are not in this. */
  months_regular: number | null
  checks: { id: 'money' | 'cv' | 'wins' | 'learning'; label: string; done: boolean; detail: string }[]
  /** Instalments with an end, soonest first. */
  ending: { name: string; ends: string }[]
}

const day = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const months = (money: number, monthly: number | null) => (monthly && monthly > 0 ? Math.round((money / monthly) * 10) / 10 : null)

export function readiness(input: {
  reachable_sen: number
  usual_sen: number | null
  regular_sen: number
  installments: { name: string; ends: string | null }[]
  life: Life
  today: string
}): Readiness {
  const { life, today } = input
  const within = (date: string | undefined, days: number) => Boolean(date) && (Date.parse(today) - Date.parse(date!)) / 86_400_000 <= days
  const usual = months(input.reachable_sen, input.usual_sen)
  const lastWin = life.wins.map((w) => w.date).sort().at(-1)
  const lastStep = learningDone(life).map((l) => l.done_on).sort().at(-1)

  return {
    reachable_sen: input.reachable_sen,
    months_usual: usual,
    months_regular: months(input.reachable_sen, input.regular_sen),
    checks: [
      { id: 'money', label: `${COMFORTABLE_MONTHS} months of money you can reach`, done: usual !== null && usual >= COMFORTABLE_MONTHS, detail: usual === null ? 'Usual spending is not known yet.' : `${usual} months at your usual spending.` },
      { id: 'cv', label: 'CV up to date', done: within(life.cv_updated, CV_DAYS), detail: life.cv_updated ? `Last updated ${day(life.cv_updated)}.` : 'Not marked yet.' },
      { id: 'wins', label: 'A recent win written down', done: within(lastWin, RECENT_DAYS), detail: lastWin ? `Latest on ${day(lastWin)}.` : 'None yet.' },
      { id: 'learning', label: 'A learning or career step finished lately', done: within(lastStep, RECENT_DAYS), detail: lastStep ? `Latest on ${day(lastStep)}.` : 'None yet.' },
    ],
    ending: input.installments
      .flatMap((i) => (i.ends && i.ends >= today.slice(0, 7) ? [{ name: i.name, ends: i.ends }] : []))
      .sort((a, b) => a.ends.localeCompare(b.ends)),
  }
}
