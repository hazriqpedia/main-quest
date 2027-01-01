/**
 * General advice about weight from public sources, chosen by script to fit what the records show. The
 * advice in each was read on the page it links to (docs/reference/weight.md, docs/reference/activity.md).
 * Never written by Claude, never put in its facts, and not medical advice. Pure.
 */
import { bedtime } from './activity-story.ts'
import type { ActivityPeriod } from './activity.ts'
import type { FoodDays } from './food-days.ts'
import type { WeightHistory } from './weight-history.ts'
import { FRESH_DAYS, type WeighIn, type WeightPlan } from './weight.ts'

export interface Tip {
  id: string
  title: string
  text: string
  /** What in the user's own records brought it up. */
  because: string
  source: { name: string; url: string }
  /** A habit it can become, ticked by hand unless its name follows Apple Health. */
  habit?: { title: string; per_week: number }
}

const CDC_KEEP = { name: 'CDC, keeping it off', url: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/keeping-it-off.html' }
const CDC_ACTIVE = { name: 'CDC, physical activity', url: 'https://www.cdc.gov/healthy-weight-growth/physical-activity/index.html' }
const WHO_ACTIVE = { name: 'WHO, physical activity', url: 'https://www.who.int/europe/publications/i/item/9789240014886' }
const CDC_STEPS = { name: 'CDC, losing weight', url: 'https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html' }
const NHS_TIPS = { name: 'NHS, tips to lose weight', url: 'https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/tips-to-help-you-lose-weight/' }
const NHS_DOCTOR = { name: 'NHS, overweight and obesity', url: 'https://www.nhs.uk/conditions/obesity/treatment/' }
const NIDDK = { name: 'NIDDK, eating and activity', url: 'https://www.niddk.nih.gov/health-information/weight-management/adult-overweight-obesity/eating-physical-activity' }
const SLEEP = { name: 'AASM, how much sleep', url: 'https://www.aasm.org/resources/pdf/adultsleepdurationconsensus.pdf' }
const PLATE = { name: 'Ministry of Health, quoted by CodeBlue', url: 'https://codeblue.galencentre.org/2025/09/moh-warns-suku-suku-separuh-risks-becoming-privilege-for-the-few/' }
const HOLIDAYS = { name: '2027 holidays, Human Resources Online', url: 'https://www.humanresourcesonline.net/malaysia-s-2027-public-holidays-full-list-of-federal-and-state-holidays' }

/** Expected, and settled only when the moon is sighted. A year not listed says nothing. */
const FASTING = [{ from: '2027-02-08', to: '2027-03-09' }]
/** The month before is when a routine can still be moved. */
const AHEAD_DAYS = 21

export const TIPS_SHOWN = 3
const ACTIVE_MINUTES = 150
const STRENGTH_DAYS = 2
const SLEEP_HOURS = 7
const NIGHTS = 15
const OVERDUE_DAYS = 14
const FOOD_DAYS = 4
/** Purchases come in all the time, so an older count is a sync that stopped. */
const FOOD_FRESH_DAYS = 10
const DOCTOR_BMI = 30
const RISE_KG = 0.5

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
const shift = (date: string, days: number) => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10)

export function tipsFor({ today, plan, history, last: recorded, through, food: counted, bmi, weighIns, habits }: {
  today: string
  plan: WeightPlan | null
  history: WeightHistory
  /** The last four weeks from Apple Health. */
  last: ActivityPeriod | null
  /** The day Apple Health's records reach. */
  through: string | null
  food: FoodDays | null
  bmi: number | null
  weighIns: WeighIn[]
  /** Names of the habits already kept. */
  habits: string[]
}): Tip[] {
  const tips: Tip[] = []
  // Advice about how someone lives now does not rest on records from another season.
  const fresh = (date: string) => daysBetween(date, today) <= FRESH_DAYS
  const last = through !== null && fresh(through) ? recorded : null
  const food = counted && daysBetween(counted.through, today) <= FOOD_FRESH_DAYS ? counted : null
  const add = (when: boolean | null | undefined, tip: () => Tip) => { if (when) tips.push(tip()) }
  const goal = plan !== null && plan.status !== 'none' && plan.status !== 'reached'
  const walk = last?.walk_min_per_week ?? null
  const strength = last?.strength_per_week ?? null
  const fasting = FASTING.some((f) => today >= f.from && today <= f.to)
  const [before, latest] = weighIns.slice(-2)
  const up = before && latest && plan && plan.days_since <= OVERDUE_DAYS && daysBetween(before.date, latest.date) <= 35 ? Math.round((latest.kg - before.kg) * 10) / 10 : 0

  add(up >= RISE_KG, () => ({ id: 'setback', title: 'A setback is normal', text: 'It does not mean you have failed. What helps is getting back on track as soon as you can.', because: `the last weigh-in was up ${up} kg.`, source: NIDDK }))
  add(plan && plan.days_since >= OVERDUE_DAYS, () => ({ id: 'weekly', title: 'Write your weight down once a week', text: 'It is one of the ways advised to keep weight off, and once is enough.', because: `the last weigh-in was ${plan!.days_since} days ago.`, source: CDC_KEEP }))
  add(goal && FASTING.some((f) => today >= shift(f.from, -AHEAD_DAYS) && today < f.from), () => ({ id: 'fasting', title: 'Choose your Ramadan walk and weigh-in day now', text: 'Meals and sleep may shift for a month. The dates come from the page below; choosing early is our own suggestion.', because: 'Ramadan is expected around 8 February, once the moon is sighted.', source: HOLIDAYS }))
  add(last && last.sleep_hours !== null && last.nights >= NIGHTS && last.sleep_hours < SLEEP_HOURS, () => ({ id: 'sleep', title: 'Protect your sleep', text: 'Adults are advised 7 hours or more. Regularly less is linked with weight gain.', because: `you had about ${last!.sleep_hours} hours a night${last!.usual_bed && last!.bed_nights >= NIGHTS ? `, asleep around ${bedtime(last!.usual_bed)}` : ''}.`, source: SLEEP }))
  add(goal && walk !== null && walk >= ACTIVE_MINUTES && plan!.recent_per_week_kg !== null && plan!.recent_per_week_kg <= 0, () => ({ id: 'food_first', title: 'Your walking is there. Look at food next', text: 'Most weight loss comes from eating less. Regular activity is what keeps it off afterwards.', because: `you walked about ${walk} minutes a week and the weight is not going down yet.`, source: CDC_ACTIVE }))
  add(strength !== null && strength < STRENGTH_DAYS, () => ({ id: 'strength', title: 'Add strength work, two days a week', text: 'It is advised for every adult, on top of walking.', because: strength === 0 ? 'none in the last 4 weeks recorded.' : `you did about ${strength} a week.`, source: WHO_ACTIVE, habit: { title: 'Strength training', per_week: 2 } }))
  add(walk !== null && walk < ACTIVE_MINUTES, () => ({ id: 'short_walks', title: 'Split the walk', text: 'The advice is 150 minutes a week, and shorter sessions add up to the same thing.', because: walk === 0 ? 'no walk in the last 4 weeks recorded.' : `you walked about ${walk} minutes a week.`, source: NHS_TIPS, habit: { title: 'Walk 30 minutes', per_week: 3 } }))
  add(!fasting && food && food.last.days_a_week >= FOOD_DAYS, () => ({ id: 'plate', title: 'Suku-suku separuh, also when eating out', text: 'A quarter rice or noodles, a quarter protein, half vegetables and fruit.', because: `food was bought out on about ${food!.last.days_a_week} days a week.`, source: PLATE }))
  add(goal && history.returned !== null, () => ({ id: 'keep_moving', title: 'Plan for keeping it off from the start', text: 'Regular activity is what holds a loss, and it may take more than the usual 150 minutes a week.', because: 'earlier losses came back.', source: CDC_ACTIVE }))
  add(goal, () => ({ id: 'water', title: 'Swap one sweet drink for water', text: 'It is one of the changes the NHS suggests for losing weight.', because: 'you have a weight goal.', source: NHS_TIPS, habit: { title: 'Water instead of a sweet drink', per_week: 5 } }))
  add(goal && plan!.milestones.some((m) => m.id === 'five' && !m.reached), () => ({ id: 'five', title: 'The first 5% already counts', text: 'Even a modest loss can improve blood pressure, cholesterol and blood sugar.', because: `for you that is ${plan!.milestones.find((m) => m.id === 'five')!.kg} kg.`, source: CDC_STEPS }))
  add(goal, () => ({ id: 'share', title: 'Tell one person you trust', text: 'Someone who knows the plan can help on a bad day.', because: 'you have a weight goal.', source: NHS_TIPS }))

  // A habit already kept is not advised again.
  const kept = new Set(habits.map((h) => h.toLowerCase()))
  const shown = tips.filter((t) => !t.habit || !kept.has(t.habit.title.toLowerCase())).slice(0, TIPS_SHOWN)
  // Worth saying however many others there are.
  if (goal && bmi !== null && bmi >= DOCTOR_BMI) {
    shown.splice(TIPS_SHOWN - 1, 1, { id: 'doctor', title: 'Ask a doctor to help', text: 'A doctor can set a target that suits you, and help you lose weight if you want it.', because: `your body-mass index is ${bmi}.`, source: NHS_DOCTOR })
  }
  return shown
}
