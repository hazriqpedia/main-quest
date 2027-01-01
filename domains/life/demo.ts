/** Invented life records for the demo, beside its invented money. Never written to the real data folder. */
import { readJson, writeJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { setupSchema } from '../money/schemas.ts'
import type { Activity, Life } from './schemas.ts'

const FROM = Date.UTC(2024, 8, 1)
const THROUGH = '2026-10-28'
const SECOND_FROM = '2026-06-01'
const DAY = 86_400_000

/** Minutes after midnight, below zero before it, as HH:MM. */
function clock(minutes: number): string {
  const at = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(at / 60)).padStart(2, '0')}:${String(at % 60).padStart(2, '0')}`
}

/** Two years of nights with a weekly rhythm, a few gaps, and later bedtimes that cost some sleep. */
function days(): Activity['days'] {
  const out: Activity['days'] = []
  for (let i = 0; ; i++) {
    const date = new Date(FROM + i * DAY).toISOString().slice(0, 10)
    if (date > THROUGH) return out
    const wave = (i * 37) % 11
    // One device all along, and a second that counts more once it is in use.
    const steps = 3870 + ((i * 617) % 3410) + (date >= SECOND_FROM ? 930 : 0)
    if (wave === 7 || (i > 300 && i < 326)) {
      if (i % 3 > 0) out.push({ date, steps })
      continue
    }
    const late = ((i * 29) % 17) * 9 - 50
    const slept = 425 - Math.round(late / 3) + ((i * 53) % 41) - 20
    out.push({
      date,
      sleep_min: slept,
      bed: clock(late),
      wake: clock(late + slept + 12 + (i % 23)),
      ...(i % 13 === 0 ? {} : { steps }),
      ...(i % (i > 480 ? 4 : 11) === 0 ? { walk_min: 31 + (i % 23) } : {}),
      ...(i % 19 === 0 ? { strength_min: 26 } : {}),
    })
  }
}

const weighed = (from: string, kg: number, count: number, step: number) =>
  Array.from({ length: count }, (_, i) => ({ date: new Date(Date.parse(from) + i * 7 * DAY).toISOString().slice(0, 10), kg: Math.round((kg - i * step) * 10) / 10 }))

const goal = (id: string, year: number, title: string, area: Life['goals'][number]['area'], done: boolean, why?: string): Life['goals'][number] => ({ id, year, title, area, done, ...(why ? { why } : {}) })

export function writeDemoLife(paths: DataPaths) {
  const life: Life = {
    schema_version: 1,
    goals: [
      ...['Learn to swim', 'Fill the emergency fund', 'Repaint the kitchen', 'Visit the islands', 'Read a book a month', 'Fix the bicycle'].map((t, i) => goal(`a${i}`, 2025, t, (['health', 'money', 'home', 'travel', 'other', 'home'] as const)[i]!, i !== 0)),
      // One of every kind of row: steps with dates, a balance to follow, a month to be done by.
      {
        ...goal('b6', 2026, 'Bind one book by hand', 'career', false),
        set_on: '2026-01-04',
        by: '2026-11',
        steps: [
          { id: 's1', text: 'Buy waxed thread', done_on: '2026-02-08' },
          { id: 's2', text: 'Sew a practice notebook', done_on: '2026-05-17', from: 'claude' },
          { id: 's3', text: 'Choose the paper', from: 'claude' },
          { id: 's4', text: 'Sew and glue the real one', from: 'claude' },
        ],
      },
      { ...goal('b7', 2026, 'Rainy day jar to RM 5,200', 'money', false), link: { kind: 'account', account: 'demo-jar', target: 5200 } },
      { ...goal('c1', 2027, 'Hang the prints in a small show', 'career', false), set_on: '2026-10-20' },
      { ...goal('c2', 2027, 'Rainy day jar to RM 6,900', 'money', false), link: { kind: 'account', account: 'demo-jar', target: 6900 } },
      ...['Fill the emergency fund', 'Repaint the kitchen', 'Visit the islands', 'Read a book a month', 'Fix the bicycle', 'Give a talk at work'].map((t, i) => goal(`b${i}`, 2026, t, (['money', 'home', 'travel', 'other', 'home', 'career'] as const)[i]!, i < 4, i === 2 ? 'I want to remember what quiet sounds like.' : undefined)),
    ],
    happened: [
      { id: 'h1', year: 2025, text: 'Moved to a flat with a balcony' },
      { id: 'h2', year: 2026, text: 'A week on the islands' },
      { id: 'h3', year: 2026, text: 'New bicycle' },
    ],
    learning: [{ id: 'l1', title: 'Finish the statistics course', done: true, done_on: '2026-05-14' }],
    wins: [{ id: 'w1', date: '2026-08-20', text: 'Ran the team’s first open day' }],
    health: { weight_goal: { target_kg: 74, by: '2027-06-30', start_kg: 83.2, start_date: '2026-06-07' }, habits: [{ id: 'w1', title: 'Walk 30 minutes', per_week: 2, done: [] }] },
    themes: [{ year: 2026, text: 'Fewer things, done well' }],
    felt: [{ year: 2025, on: '2025-12-28', parts: { work: 3, money: 2, health: 3, people: 4, faith: 4, growth: 2, rest: 3, home: 5 } }],
  }
  writeJson(paths.life, life)
  writeJson(paths.accounts, {
    schema_version: 1,
    accounts: [{
      id: 'demo-jar',
      name: 'Rainy day jar',
      unit: 'RM',
      purpose: 'emergency',
      entries: [['2025-12-29', 2137], ['2026-02-27', 2719], ['2026-05-30', 3391], ['2026-08-29', 4027], ['2026-10-26', 4483]].map(([date, amount], i) => ({ id: `j${i}`, date, type: 'check', amount })),
    }],
  })
  writeJson(paths.lifeYearView(2027), {
    schema_version: 1,
    written_on: '2026-10-27',
    based_on: 'demo',
    year: 2027,
    summary: 'You finish what has a first step and drop what does not. Two goals leave room for something with other people in it.',
    themes: [{ title: 'Made by hand', why: 'What you were proudest of this year, you made yourself.' }, { title: 'Open the door', why: 'Your wins came from inviting people in.' }],
    history: [{ title: 'Small and dated gets done', detail: 'The kitchen and the islands both had a month beside them.' }],
    advice: [{ ref: 'c2', verdict: 'stretch', call: 'shrink', why: 'At RM 100 a month the jar ends the year well short of this. A smaller jar you fill beats a bigger one you do not.' }, { ref: 'c1', verdict: 'doable', call: 'sharpen', why: 'It has no place or date yet.', title: 'Hang six prints in a small show by June', steps: ['Pick the six prints', 'Ask two cafés for a wall', 'Hang them and invite five friends'], by: '2027-06' }],
    suggested: [{ title: 'Cook for friends once a month', area: 'home', year: 2027, why: 'You wrote that the best evenings were at your own table.', steps: ['Choose the first four guests', 'Pick a date in January'] }],
    watch: [{ title: 'August is always full', detail: 'Two goals stopped there in both years.' }],
    questions: ['Which would you miss more next year: the bicycle or the talk?'],
  })
  const activity: Activity = {
    schema_version: 1,
    source_folder: '/invented',
    imported_on: THROUGH,
    through: THROUGH,
    days: days(),
    // Two losses that came back, and one under way.
    weigh_ins: [...weighed('2024-10-06', 83.4, 18, 0.35), ...weighed('2025-07-06', 83.1, 11, 0.45), ...weighed('2026-06-07', 83.2, 9, 0.2)],
    sources: {
      steps: [{ from: '2024-09-01', to: THROUGH, days: 720 }, { from: SECOND_FROM, to: THROUGH, days: 140 }],
      sleep: [{ from: '2024-09-01', to: THROUGH, days: 690 }],
    },
  }
  writeJson(paths.activity, activity)
  writeJson(paths.profile, {
    schema_version: 1,
    about: { name: 'Sam', birthday: '1994-04-11', height_cm: 168 },
    career: [
      { from: '2017-02', to: '2017-06', employer: 'Lantern Library', role: 'Archive Intern' },
      { from: '2017-09', to: '2020-03', employer: 'Papaya Press', role: 'Junior Editor' },
      { from: '2020-03', to: '2022-11', employer: 'Papaya Press', role: 'Editor' },
      { from: '2023-02', to: '2024-01', employer: 'Harbour Radio', role: 'Producer' },
      { from: '2024-02', employer: 'Small Boat Studio', role: 'Senior Editor' },
    ],
    skills: ['Editing', 'Interviewing'],
    weight: [],
  })
  const setup = readJson(paths.setup, setupSchema)
  writeJson(paths.setup, {
    ...setup,
    pay: [
      { from: '2017-09', net_rm: 1900, reason: 'joined' },
      { from: '2020-03', net_rm: 2450, reason: 'promotion' },
      { from: '2021-01', net_rm: 2560, reason: 'increment' },
      { from: '2023-02', net_rm: 3300, reason: 'joined' },
      { from: '2024-02', net_rm: 3150, reason: 'joined' },
      { from: '2025-01', net_rm: 3500, reason: 'increment' },
      ...setup.pay,
    ],
  })
}
