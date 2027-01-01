/**
 * What the records say about the person's body, work and goals, up to the end of a year. Every line is worked
 * out, says the figures it stands on, and is left out when there is too little to go on. What happened is
 * told as what happened, never as the cause. Pure.
 */
import { PUBLIC_SLEEP_HOURS } from './activity.ts'
import { lengthOf, staysOf, type Chapter } from './chapters.ts'
import type { YearGoals } from './goals.ts'
import { lateNights } from './late-nights.ts'
import { nightsOf, type Pay } from './life-year.ts'
import type { ActivityDay } from './activity.ts'
import type { Area } from './schemas.ts'
import type { Lens, Trait } from '../money/year-portrait.ts'
import type { WeighIn } from './weight.ts'

export type LifeLens = Lens<'body' | 'work' | 'goals'>

export interface LifePortraitInput {
  year: number
  /** The year has ended, so nothing is said about what comes after it. */
  over: boolean
  days: ActivityDay[]
  weigh_ins: WeighIn[]
  /** As they stood at the end of the year, or now. */
  chapters: Chapter[]
  pay: Pay[]
  goals: YearGoals[]
}

const NIGHTS_FROM = 60
const NIGHTS_A_YEAR = 100
const STRETCHES_FROM = 3
const STRETCH = { weigh_ins: 5, days: 27, gap: 45 }
const GOALS_FROM = 5
const RISES = 3
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)
const one = (value: number) => Math.round(value * 10) / 10
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
const listed = (words: string[], last: string) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`)
const said = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`
const clock = (min: number) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`

/** Stretches of weighing often enough to see a line, with the first weigh-in after each. */
export function stretches(weighIns: WeighIn[]): { from: string; to: string; change_kg: number; after_kg: number | null }[] {
  const runs: WeighIn[][] = []
  for (const w of [...weighIns].sort((a, b) => a.date.localeCompare(b.date))) {
    const last = runs.at(-1)
    if (last && daysBetween(last.at(-1)!.date, w.date) <= STRETCH.gap) last.push(w)
    else runs.push([w])
  }
  return runs.flatMap((run, i) => {
    const [first, last] = [run[0]!, run.at(-1)!]
    if (run.length < STRETCH.weigh_ins || daysBetween(first.date, last.date) < STRETCH.days) return []
    const next = runs[i + 1]?.[0]
    return [{ from: first.date, to: last.date, change_kg: one(last.kg - first.kg), after_kg: next ? one(next.kg - last.kg) : null }]
  })
}

function onBody({ year, days, weigh_ins }: LifePortraitInput): Trait[] {
  const traits: Trait[] = []
  const nights = nightsOf(days.filter((d) => d.date <= `${year}-12-31`))
  const own = nights.filter((n) => n.date.startsWith(`${year}-`))
  if (own.length >= NIGHTS_FROM) {
    const short = own.filter((n) => n.min < PUBLIC_SLEEP_HOURS * 60).length
    const share = pct(short, own.length)
    const usual = own.map((n) => n.min).sort((a, b) => a - b)[own.length >> 1]!
    traits.push({
      id: 'you-sleep',
      title: share >= 67 ? 'Short nights are your normal' : share <= 33 ? 'You sleep enough most nights' : 'Your nights go both ways',
      text: `${short} of ${own.length} recorded nights were under ${PUBLIC_SLEEP_HOURS} hours, the least advised for adults. A usual night was ${clock(usual)}.`,
      share_pct: share,
    })
    const late = lateNights(nights)
    if (late) {
      traits.push({ id: 'you-late', title: 'A late night is a short night', text: `Each hour later to bed goes with about ${late.minutes} minutes less sleep, over ${late.nights.toLocaleString('en-MY')} nights. The rest you make up in the morning.` })
    }
    const after = (list: typeof nights) => {
      const timed = list.filter((n) => n.bed !== null)
      return timed.length >= NIGHTS_A_YEAR ? pct(timed.filter((n) => n.bed! >= 0).length, timed.length) : null
    }
    const now = after(own)
    const before = after(nights.filter((n) => !n.date.startsWith(`${year}-`)))
    if (now !== null && before !== null && Math.abs(now - before) >= 10) {
      const top = [...new Set(nights.map((n) => n.date.slice(0, 4)))].filter((y) => y !== String(year)).map((y) => ({ y, share: after(nights.filter((n) => n.date.startsWith(y))) })).sort((a, b) => ((b.share ?? 0) - (a.share ?? 0)) * (now < before ? 1 : -1)).find((x) => x.share !== null)
      traits.push({
        id: 'you-bed',
        title: now < before ? 'Earlier to bed than you used to be' : 'Later to bed than you used to be',
        text: `You fell asleep after midnight on ${now}% of nights. In the years before it was ${before}%${top ? `, and ${top.share}% in ${top.y}` : ''}. A new device may explain part of it.`,
        share_pct: now,
      })
    }
  }
  const runs = stretches(weigh_ins.filter((w) => w.date <= `${year}-12-31`))
  const fell = runs.filter((r) => r.change_kg < 0)
  if (runs.length >= STRETCHES_FROM && fell.length === runs.length) {
    const drops = fell.map((r) => -r.change_kg).sort((a, b) => a - b)
    const followed = runs.filter((r) => r.after_kg !== null)
    const rose = followed.filter((r) => r.after_kg! > 0)
    traits.push({
      id: 'you-weigh',
      title: 'The scale goes down while you watch it',
      text: `In all ${runs.length} stretches of about a month or more when you kept weighing yourself, your weight fell, by ${drops[0]} to ${drops.at(-1)} kg. ${followed.length > 0 && rose.length === followed.length ? `After ${followed.length === runs.length ? 'every one' : `${followed.length} of them`}, it was higher at the next weigh-in.` : ''}`.trim(),
    })
  }
  return traits
}

function onWork({ year, over, chapters, pay }: LifePortraitInput): Trait[] {
  const traits: Trait[] = []
  const stays = staysOf(chapters)
  if (stays.now && stays.longest) {
    const { now, longest, shortest, passes } = stays
    traits.push({
      id: 'you-stay',
      title: now.months >= longest.months ? 'This is your longest stay' : `${opened(lengthOf(now.months))} ${over ? `at ${now.employer} by then` : 'in this job'}`,
      text: `Your longest stay${over ? ' before it' : ''} was ${lengthOf(longest.months)} at ${longest.employer}${shortest ? `, your shortest ${lengthOf(shortest.months)} at ${shortest.employer}` : ''}.${passes && !over ? ` In ${said(passes.on)} this one would pass ${passes.employer}.` : ''}`,
      share_pct: Math.min(100, pct(now.months, longest.months)),
    })
  }
  const known = [...pay].filter((p) => p.from <= `${year}-12`).sort((a, b) => a.from.localeCompare(b.from))
  const steps = known.slice(1).map((p, i) => ({ ...p, pct: ((p.net_rm - known[i]!.net_rm) / known[i]!.net_rm) * 100 }))
  const rises = steps.filter((s) => s.pct > 0).sort((a, b) => b.pct - a.pct)
  if (rises.length > RISES) {
    const moved = rises.slice(0, RISES).filter((s) => s.reason === 'joined').length
    const cuts = steps.filter((s) => s.reason === 'joined' && s.pct < 0).sort((a, b) => a.pct - b.pct)
    traits.push({
      id: 'you-moves',
      title: moved >= 2 ? 'Your big rises often came with a move' : 'Your big rises came where you were',
      text: `${moved || 'None'} of your ${RISES} largest pay rises came with a new employer.${cuts.length ? ` Moving is no promise: ${cuts.length === 1 ? 'one move' : `${cuts.length} moves`} paid less, by ${one(-cuts[0]!.pct)}%${cuts.length > 1 ? ' at most' : ''}.` : ''}`,
      share_pct: pct(moved, RISES),
    })
  }
  if (known.length > RISES) {
    const [first, last] = [known[0]!, known.at(-1)!]
    const times = one(last.net_rm / first.net_rm)
    if (times >= 1.2) traits.push({ id: 'you-pay', title: `Your pay is ${times} times your first`, text: `Take-home in ${last.from.slice(0, 4)} against ${first.from.slice(0, 4)}. Prices rose too, and that is not taken out.` })
  }
  return traits
}

const AREA_WORDS: Record<Area, string> = { career: 'work', money: 'money', health: 'health', travel: 'travel', home: 'home', people: 'people', faith: 'faith', other: 'other things' }

function onGoals({ year, goals }: LifePortraitInput): Trait[] {
  const traits: Trait[] = []
  const set = goals.filter((g) => g.year <= year && g.total > 0).sort((a, b) => a.year - b.year)
  const own = set.find((g) => g.year === year)
  if (own && own.total >= 3) {
    traits.push({
      id: 'you-done',
      title: own.done === own.total ? `You finished all you set for ${year}` : `${own.done} of ${own.total} done in ${year}`,
      text: `${own.done} of ${own.total} goals. This counts only what was written down.`,
      share_pct: pct(own.done, own.total),
    })
  }
  const all = set.flatMap((g) => g.goals)
  if (all.length >= GOALS_FROM * 2) {
    const count = (area: Area) => all.filter((g) => g.area === area).length
    const areas = (Object.keys(AREA_WORDS) as Area[]).filter((a) => a !== 'other').sort((a, b) => count(b) - count(a))
    const top = areas.slice(0, 2).filter((a) => count(a) > 0)
    // People could not be chosen before 2027, so it is not named as left out.
    const missing = areas.filter((a) => a !== 'people' && count(a) === 0)
    const share = pct(top.reduce((total, a) => total + count(a), 0), all.length)
    if (share >= 50) {
      traits.push({
        id: 'you-areas',
        title: `Your goals are mostly about ${listed(top.map((a) => AREA_WORDS[a]), 'and')}`,
        text: `${top.map((a) => count(a)).reduce((a, b) => a + b, 0)} of ${all.length} so far.${missing.length ? ` None was about ${listed(missing.map((a) => AREA_WORDS[a]), 'or')}.` : ''}`,
        share_pct: share,
      })
    }
  }
  // The latest year that set many of the same goals as the one before.
  const same = set.map((g, i) => {
    const before = new Set((set[i - 1]?.goals ?? []).map((x) => x.title.trim().toLowerCase()))
    return { year: g.year, before: set[i - 1]?.year, total: g.total, again: g.goals.filter((x) => before.has(x.title.trim().toLowerCase())).length }
  }).filter((x) => x.again >= GOALS_FROM && x.again * 2 >= x.total).at(-1)
  if (same) traits.push({ id: 'you-again', title: 'You set the same goals again', text: `${same.again} of your ${same.total} goals for ${same.year} were also goals in ${same.before}.`, share_pct: pct(same.again, same.total) })
  return traits
}

const opened = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Only the lenses with something to say. */
export function lifePortrait(input: LifePortraitInput): LifeLens[] {
  return ([['body', onBody], ['work', onWork], ['goals', onGoals]] as const).map(([id, of]) => ({ id, traits: of(input) })).filter((lens) => lens.traits.length > 0)
}
