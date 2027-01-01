/** Goals year by year, what happened, learning and wins. */
import { z } from 'zod'
import { idSchema } from '../../core/schemas.ts'
import { CATEGORIES } from '../money/categories.ts'

export const AREAS = ['career', 'money', 'health', 'travel', 'home', 'people', 'faith', 'other'] as const

const year = z.number().int().min(1950).max(2100)
const text = z.string().trim().min(1)
/** One line the user types: a sentence or two at most. */
const line = z.string().trim().min(1).max(200)
const id = z.string().min(1)
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)

/** A goal that follows a figure the app already knows. */
const linkSchema = z.discriminatedUnion('kind', [
  /** An account reaching an amount, in ringgit or grams. */
  z.strictObject({
    kind: z.literal('account'),
    account: idSchema,
    target: z.number().positive(),
    /** Targets it had before, and the day each was changed. */
    was: z.array(z.strictObject({ until: z.iso.date(), target: z.number().positive() })).optional(),
  }),
  z.strictObject({ kind: z.literal('hajj') }),
  /** One kind of spending kept under a limit each month (`domains/money/spending-goal.ts`). */
  z.strictObject({
    kind: z.literal('spending'),
    category: z.enum(CATEGORIES),
    limit_rm: z.number().positive(),
    /** The day it began to be followed. */
    since: z.iso.date().optional(),
    /** Limits it had before, and the day each was changed. */
    was: z.array(z.strictObject({ until: z.iso.date(), limit_rm: z.number().positive() })).optional(),
    /** What was usual when it began, kept as it was. */
    before: z.strictObject({ usual_rm: z.number().positive(), months: z.number().int().positive(), from: month, to: month }).optional(),
  }),
])

export const lifeGoalSchema = z.strictObject({
  id,
  year,
  title: text,
  area: z.enum(AREAS),
  done: z.boolean(),
  done_on: z.iso.date().optional(),
  link: linkSchema.optional(),
  carried_from: year.optional(),
  /** Why it matters. Optional, one line. */
  why: line.optional(),
  /** The first thing to do towards it. Optional, one line. */
  first_step: line.optional(),
  /** Parked in Someday: kept, but not one of the year's open goals. */
  someday: z.literal(true).optional(),
  /** The day it was parked. Left out before this was kept, and on a goal that began in Someday. */
  parked_on: z.iso.date().optional(),
  /** The name it first had, kept when it is reworded so it is still known as the same goal. */
  renamed_from: text.optional(),
  /** Given up on purpose when the year was closed. Stays in its year's record, no longer open. */
  let_go: z.literal(true).optional(),
  let_go_on: z.iso.date().optional(),
  /** On a goal carried from an earlier year: why it slipped, in the user's words. */
  slipped: line.optional(),
  /** What to do, in order, and what was done: a step with a date is history and stays. */
  steps: z.array(z.strictObject({ id, text: line, /** The day it was written down. */ set_on: z.iso.date().optional(), done_on: z.iso.date().optional(), /** Taken from Claude's plan. */ from: z.literal('claude').optional() })).optional(),
  /** The month it should be done by, for a goal that follows no figure. */
  by: month.optional(),
  /** Months it was to be done by before, and the day each was changed. */
  was_by: z.array(z.strictObject({ until: z.iso.date(), by: month })).optional(),
  /** The day it was written down. Left out on goals from before this was kept. */
  set_on: z.iso.date().optional(),
})

const timesAWeek = z.number().int().min(1).max(7)
const kilograms = z.number().min(30).max(300)

export const healthSchema = z.strictObject({
  /** Where the weight is headed, and where it started when the goal was set. */
  weight_goal: z
    .strictObject({
      target_kg: kilograms,
      by: z.iso.date().optional(),
      start_kg: kilograms,
      start_date: z.iso.date(),
      /** Targets it had before, and the day each was changed. */
      was: z.array(z.strictObject({ until: z.iso.date(), target_kg: kilograms, by: z.iso.date().optional() })).optional(),
    })
    .optional(),
  /** Things done a few times a week, ticked day by day. */
  habits: z
    .array(z.strictObject({ id, title: text, per_week: timesAWeek, done: z.array(z.iso.date()), /** Times a week it had before, and the day each was changed. */ was: z.array(z.strictObject({ until: z.iso.date(), per_week: timesAWeek })).optional() }))
    .default([]),
})

/** The parts of life rated once a year, in the order they are asked. */
export const FELT_PARTS = ['work', 'money', 'health', 'people', 'faith', 'growth', 'rest', 'home'] as const

/** How a year felt, in the user's own taps. Never added up into a score. */
const feltSchema = z.strictObject({ year, on: z.iso.date(), parts: z.partialRecord(z.enum(FELT_PARTS), z.number().int().min(1).max(5)) })

const minutes = z.number().int().min(1).max(1440).optional()
const clock = z.string().regex(/^\d\d:\d\d$/).optional()
/** A source counting more than this in a day is faulty. */
export const MOST_STEPS = 100_000
const inUse = z.array(z.strictObject({ from: z.iso.date(), to: z.iso.date(), days: z.number().int().positive() }))

/** `data/health.json`: daily totals from an Apple Health export. The export itself is not kept. */
export const activitySchema = z.strictObject({
  schema_version: z.literal(1),
  /** The folder the export came from, so the next one can be found. */
  source_folder: z.string(),
  /** When the imported zip was last changed, to notice a newer one. */
  source_modified: z.number().optional(),
  imported_on: z.iso.date(),
  through: z.iso.date(),
  days: z.array(
    z.strictObject({
      date: z.iso.date(),
      walk_min: minutes,
      strength_min: minutes,
      other_min: minutes,
      sleep_min: minutes,
      bed: clock,
      /** When the main sleep ended. */
      wake: clock,
      /** From the one source that counted most. Not walks, and never added together. */
      steps: z.number().int().min(1).max(MOST_STEPS).optional(),
    }),
  ),
  weigh_ins: z.array(z.strictObject({ date: z.iso.date(), kg: kilograms })),
  /** When each device was in use, never its name, so that only like is compared with like. */
  sources: z.strictObject({ steps: inUse, sleep: inUse }).optional(),
})

export const lifeSchema = z.strictObject({
  schema_version: z.literal(1),
  goals: z.array(lifeGoalSchema),
  happened: z.array(z.strictObject({ id, year, text })),
  /** Steps towards the next role or skill. */
  learning: z.array(z.strictObject({ id, title: text, done: z.boolean(), done_on: z.iso.date().optional() })).default([]),
  /** What was shipped or achieved, for reviews and the CV. */
  wins: z.array(z.strictObject({ id, date: z.iso.date(), text })).default([]),
  cv_updated: z.iso.date().optional(),
  health: healthSchema.default({ habits: [] }),
  /** A word or a line for each year, set when the year starts. */
  themes: z.array(z.strictObject({ year, text: line })).default([]),
  /** Left out until the first answer, so a file without one reads and hashes as it did. */
  felt: z.array(feltSchema).refine((list) => new Set(list.map((f) => f.year)).size === list.length, 'a year is answered twice').optional(),
  /** What was answered when a goal had slipped. `goal` is its id, or `weight_goal`. Left out until the first answer. */
  looks: z
    .array(z.strictObject({
      goal: id,
      on: z.iso.date(),
      /** `back` was not asked: a goal taken up again after Someday or being let go. */
      answer: z.enum(['smaller', 'keep', 'pause', 'back']),
      /** The day a pause ends. */
      until: z.iso.date().optional(),
      got_in_way: line.optional(),
      /** What to do if it happens again. */
      plan: line.optional(),
    }))
    .optional(),
})

const point = z.strictObject({ title: text, detail: text })

const headline = text
const points = z.array(point).max(3).default([])

/** What Claude would do with a goal, in words the app shows (`CALL_WORDS`). `shrink` is ease, `sharpen` is change. */
export const CALLS = ['keep', 'shrink', 'raise', 'sharpen', 'someday'] as const
/** Before its year a goal has no pace, so only these can be said of it. */
const AHEAD_VERDICTS = ['doable', 'stretch', 'rethink', 'unclear'] as const

export const VERDICTS = ['done', 'on_track', 'doable', 'stretch', 'at_risk', 'rethink', 'unclear'] as const

/** Claude's judgement of one goal, habit or learning step. */
const check = z.strictObject({
  /** The id of a goal, habit or learning step, or "weight_goal". The app shows its real name. */
  ref: text,
  verdict: z.enum(VERDICTS),
  /** Where it stands. The row shows the figures, so this is left out for a goal. */
  now: text.optional(),
  /** Whether it makes sense, can be done and is healthy. */
  judgement: text,
  /** What to do with it. Left out when it cannot be told yet, or in a view from before calls. */
  call: z.enum(CALLS).optional(),
  next: text.optional(),
  /** The one thing Claude needs to know, when it cannot tell yet. */
  question: text.optional(),
})

const steps = z.array(text).max(3).default([])
/** What to do, by how soon. */
const horizons = z.strictObject({ week: steps, month: steps, later: steps }).default({ week: [], month: [], later: [] })

/** What every tab's view can say beyond the headline. */
const depth = {
  cheer: text.optional(),
  /** What has changed lately. */
  moved: z.array(point).max(4).default([]),
  checks: z.array(check).max(12).default([]),
  next: horizons,
  watch: points,
}

/** Everything taken together, shown on the Dashboard. */
const overall = z.strictObject({
  summary: text,
  story: text.optional(),
  areas: z
    .array(z.strictObject({ name: z.enum(['Money', 'Career', 'Health', 'Goals', 'Faith']), status: z.enum(['strong', 'steady', 'needs_care']), line: text }))
    .max(5)
    .default([]),
  /** Whether all the goals fit the time and money there is. */
  together: text.optional(),
  /** How one part of life bears on another. */
  connections: z.array(point).max(4).default([]),
  focus: point.optional(),
  next: horizons,
  cheer: text.optional(),
})

/** What Claude proposes for a goal: a few steps in order, the last being what done looks like, and a month. */
const plan = { steps: z.array(text).max(5).optional(), by: month.optional() }

/** What Claude thinks of the goals, on the Goals tab. */
const goalsPart = z.strictObject({
  summary: headline,
  ...depth,
  points,
  suggested: z.array(z.strictObject({ title: text, area: z.enum(AREAS), year, why: text, first_step: text.optional(), ...plan })).max(4).default([]),
})

/**
 * What Claude thinks of the goals of one year other than this one: a look back on a past year, or
 * a look at next year's plan. This year's is the Goals part of the life view.
 */
export const goalsYearViewSchema = z.strictObject({
  schema_version: z.literal(1),
  written_on: z.iso.date(),
  based_on: z.string(),
  year,
  ...goalsPart.shape,
  // The rest is for a year being planned. Every part is shown only; nothing changes without a tap.
  /** What the earlier years say, taken together. */
  history: z.array(point).max(4).default([]),
  /** Themes the year could carry. */
  themes: z.array(z.strictObject({ title: text, why: text })).max(3).default([]),
  /** What to do with each goal the year already has. */
  advice: z
    .array(z.strictObject({ ref: text, /** Left out in a draft from before verdicts. */ verdict: z.enum(AHEAD_VERDICTS).optional(), call: z.enum(CALLS).optional(), why: text, question: text.optional(), title: text.optional(), first_step: text.optional(), ...plan }))
    .max(8)
    .default([]),
  /** Asked when the answer would change the draft. Answers are kept under Setup and read next time. */
  questions: z.array(text).max(3).default([]),
})

/**
 * What Claude thinks, tab by tab, shown at the top of each Life tab. Suggestions are added to
 * the user's records only when they tap them.
 */
export const lifeViewSchema = z.strictObject({
  schema_version: z.literal(1),
  written_on: z.iso.date(),
  based_on: z.string(),
  overall: overall.optional(),
  goals: goalsPart,
  career: z.strictObject({
    summary: headline,
    ...depth,
    points,
    doing_well: points,
    /** Learning steps, in order. */
    learning: z.array(z.strictObject({ title: text, why: text })).max(5).default([]),
  }),
  health: z.strictObject({
    summary: headline,
    ...depth,
    points,
    habits: z.array(z.strictObject({ title: text, per_week: z.number().int().min(1).max(7), why: text })).max(3).default([]),
  }),
  /** Each is asked on the tab it belongs to. */
  questions: z.array(z.strictObject({ tab: z.enum(['overall', 'goals', 'career', 'health']), text })).max(8).default([]),
})

/**
 * What Claude makes of a whole year, life and money together. The same shape as the money review of a
 * year, with how the parts bear on each other.
 */
export const lifeYearViewSchema = z.strictObject({
  schema_version: z.literal(1),
  written_on: z.iso.date(),
  based_on: z.string(),
  year,
  summary: text,
  went_well: points,
  to_change: points,
  /** Small things to do next. */
  next: z.array(text).max(3).default([]),
  /** How one part of the year bore on another. */
  touch: points,
  /** What happened in a month that stands out. */
  turns: z.array(z.strictObject({ month, text: line })).max(3).default([]),
  /** Lines from the facts it has something to add to. */
  fun: z.array(z.strictObject({ id, quip: z.string().trim().min(1).max(160), /** The line's own words then. Filled in by the app. */ about: z.string().optional() })).max(6).default([]),
  /** Which of the user's own lines to show, by its id. The words always come from the records. */
  words: id.optional(),
  questions: z.array(text).max(3).default([]),
})

export type Felt = z.infer<typeof feltSchema>
export type LifeYearView = z.infer<typeof lifeYearViewSchema>
export type Life = z.infer<typeof lifeSchema>
export type Activity = z.infer<typeof activitySchema>
export type LifeGoal = z.infer<typeof lifeGoalSchema>
export type LifeView = z.infer<typeof lifeViewSchema>
export type GoalsYearView = z.infer<typeof goalsYearViewSchema>
export type Area = (typeof AREAS)[number]
