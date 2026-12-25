/** Four weeks of sleep and movement in a sentence or two: what was usual, and the one thing that changed most. It describes; it does not judge. Pure. */
import { sinceSix, type ActivityPeriod, type ActivitySummary } from './activity.ts'
import { NIGHTS_FROM } from './life-year.ts'

/** Changes smaller than these are not told. Our own judgement; no published limit exists. */
const TOLD = { minutes: 30, steps: 1000 }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const BEFORE = 'than the 4 weeks before'

/** "23:40" -> "11.40 pm" */
export function bedtime(bed: string): string {
  const hour = Number(bed.slice(0, 2))
  return `${hour % 12 || 12}.${bed.slice(3)} ${hour < 12 ? 'am' : 'pm'}`
}

const nearest = (value: number, step: number) => Math.round(value / step) * step
/** To the nearest five minutes, since "around" promises no more. */
function around(time: string): string {
  const minutes = nearest(Number(time.slice(0, 2)) * 60 + Number(time.slice(3)), 5) % 1440
  return bedtime(`${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`)
}
const length = (minutes: number) => minutes % 60 === 0 ? `${minutes / 60} ${minutes === 60 ? 'hour' : 'hours'}` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
const span = (minutes: number) => (minutes < 60 ? `${minutes} minutes` : length(minutes))
const count = (steps: number) => nearest(steps, 100).toLocaleString('en-MY')

type Part = 'bed' | 'wake' | 'slept' | 'steps'

/** The largest change worth telling, in words, and which figure it belongs to. */
function changed({ last, before, same_devices }: ActivitySummary): { part: Part; words: string } | null {
  if (!last || !before || !same_devices) return null
  const same = same_devices.before
  const enough = (key: 'nights' | 'bed_nights' | 'wake_nights' | 'step_days') => last[key] >= NIGHTS_FROM && before[key] >= NIGHTS_FROM
  const found: { part: Part; by: number; size: number }[] = []
  const add = (part: Part, by: number, told: number) => found.push({ part, by, size: Math.abs(by) / told })
  if (same.sleep && enough('bed_nights')) add('bed', sinceSix(last.usual_bed!) - sinceSix(before.usual_bed!), TOLD.minutes)
  if (same.sleep && enough('wake_nights')) add('wake', sinceSix(last.usual_wake!) - sinceSix(before.usual_wake!), TOLD.minutes)
  if (same.sleep && enough('nights')) add('slept', (last.sleep_hours! - before.sleep_hours!) * 60, TOLD.minutes)
  if (same.steps && enough('step_days')) add('steps', last.steps_per_day! - before.steps_per_day!, TOLD.steps)
  const top = found.filter((f) => f.size >= 1).sort((a, b) => b.size - a.size)[0]
  if (!top) return null
  const by = Math.abs(top.by)
  if (top.part === 'steps') return { part: top.part, words: `${count(by)} ${top.by > 0 ? 'more' : 'fewer'} ${BEFORE}` }
  const way = top.part === 'slept' ? (top.by > 0 ? 'more' : 'less') : top.by > 0 ? 'later' : 'earlier'
  return { part: top.part, words: `${span(nearest(by, 5))} ${way} ${BEFORE}` }
}

function sleepSaid(last: ActivityPeriod, when: string, note: (part: Part, last?: boolean) => string): string {
  const slept = `about ${length(nearest(last.sleep_hours! * 60, 5))} of sleep a night${note('slept', true)}`
  if (last.bed_nights < NIGHTS_FROM) return `In ${when} you had ${slept}.`
  const awake = last.wake_nights >= NIGHTS_FROM ? ` and awake around ${around(last.usual_wake!)}${note('wake')}` : ''
  return `In ${when} you were usually asleep around ${around(last.usual_bed!)}${note('bed')}${awake}${awake && note('wake') ? '' : ','} with ${slept}.`
}

export function activityStory(summary: ActivitySummary): string {
  const { last, through, same_devices } = summary
  const end = new Date(Date.parse(through) - 86_400_000).toISOString()
  const when = `the 4 weeks to ${Number(end.slice(8, 10))} ${MONTHS[Number(end.slice(5, 7)) - 1]}`
  const change = changed(summary)
  const note = (part: Part, closing = false) => (change?.part === part ? `, ${change.words}${closing ? '' : ','}` : '')
  // A file from before steps were kept is missing them; it did not find none.
  const older = same_devices === null

  const said: string[] = []
  if (!last || (last.nights === 0 && last.step_days === 0)) said.push(`No sleep ${older ? 'was' : 'or steps were'} recorded in ${when}.`)
  else {
    const opening = last.nights === 0
    const steps =
      last.step_days >= NIGHTS_FROM
        ? `You took about ${count(last.steps_per_day!)} steps a day${opening ? ` in ${when}` : ''}${note('steps', true)}.`
        : last.step_days > 0
          ? `Steps were recorded on only ${last.step_days} ${last.step_days === 1 ? 'day' : 'days'}${opening ? ` in ${when}` : ''}, too few to say what is usual.`
          : older ? null : 'No steps were recorded.'
    if (opening) said.push(steps!, 'No sleep was recorded.')
    else {
      said.push(last.nights >= NIGHTS_FROM ? sleepSaid(last, when, note) : `Only ${last.nights} ${last.nights === 1 ? 'night was' : 'nights were'} recorded in ${when}, too few to say what is usual.`)
      if (steps) said.push(steps)
    }
  }
  if (older) said.push('Your next import adds when you wake and your steps.')
  return said.join(' ')
}
