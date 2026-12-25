/** Shapes shared by every domain: goals, events, narrative, combined review. */
import { z } from 'zod'
import { isMonth } from './month.ts'

export const SCHEMA_VERSION = 1

export const monthSchema = z.string().refine(isMonth, 'expected YYYY-MM')
export const idSchema = z.string().regex(/^[a-z0-9-]+$/, 'use lowercase letters, digits and dashes')

export const goalSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1),
  domain: z.enum(['money', 'health', 'career']),
  /** "RM" for money; anything else (kg, books, certs) is passed through. */
  unit: z.string().min(1),
  target: z.number().positive(),
  current: z.number().nonnegative(),
  deadline: z.iso.date().optional(),
  monthly_contribution: z.number().nonnegative().optional(),
})

export const eventSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1),
  date: z.iso.date(),
  estimated_cost_rm: z.number().nonnegative().optional(),
  saved_rm: z.number().nonnegative().optional(),
  yearly: z.boolean().optional(),
  notes: z.string().optional(),
})

export const goalsFileSchema = z.strictObject({
  schema_version: z.literal(1),
  goals: z.array(goalSchema),
  events: z.array(eventSchema),
})

const looseRows = z.array(z.record(z.string(), z.unknown())).optional()

/** About you. Background for the coach; the only calculation that reads it is the age at which EPF opens (the birthday). */
export const profileSchema = z.strictObject({
  schema_version: z.literal(SCHEMA_VERSION),
  about: z.strictObject({
    /** What the app calls you. */
    name: z.string().trim().min(1).optional(),
    birthday: z.iso.date().optional(),
    height_cm: z.number().positive().max(300).optional(),
  }),
  /** Jobs, any order. One without `to` is current. */
  career: z
    .array(
      z.strictObject({
        from: monthSchema,
        to: monthSchema.optional(),
        employer: z.string().trim().min(1),
        role: z.string().optional(),
        /** What was achieved or learned: material for the coach. */
        highlights: z.array(z.string().min(1)).optional(),
        check_month: z.boolean().optional(),
      }),
    )
    .default([]),
  /** One item per line on the Setup screen. For the coach: what to build on. */
  skills: z.array(z.string().min(1)).default([]),
  languages: z.array(z.string().min(1)).default([]),
  certifications: z.array(z.string().min(1)).default([]),
  education: z.array(z.string().min(1)).default([]),
  /** One entry per day weighed, oldest first. */
  weight: z.array(z.strictObject({ date: z.iso.date(), kg: z.number().positive().max(500) })),
  salary_history: looseRows,
  bonuses: looseRows,
  balances: looseRows,
})

/** A point of advice: a line of text, or a headline with why it matters. */
const point = z.union([z.string().min(1), z.strictObject({ title: z.string().min(1), detail: z.string().min(1) })])
const points = z.array(point)

/** The only part of a month that Claude writes. Everything else comes from scripts. */
export const narrativeSchema = z.strictObject({
  month: monthSchema,
  /** `fingerprint` of the draft this text was written against. */
  based_on: z.string(),
  summary: z.string().min(1),
  going_well: points,
  improve: points,
  /** Decisions and opportunities worth thinking about. */
  consider: points.default([]),
  watch: points,
  coming_up: points,
  /** What Claude needs to know to advise better. */
  questions: z.array(z.string().min(1)).default([]),
  /**
   * The one thing that matters most this month. `ref` names an item in the habits file's
   * opportunities; the app prints its size per year from there, never from this text.
   */
  top: z.strictObject({ title: z.string().min(1), detail: z.string().min(1), ref: z.string().min(1).optional() }).optional(),
  /**
   * Light facts Claude chose from the habits file, by id, each with a short friendly line. The
   * figures come from the facts, never from here.
   */
  fun: z.array(z.strictObject({ id: z.string().min(1), quip: z.string().trim().max(160).optional() })).max(6).default([]),
  /** Suggested categories for shops that have none; saved only when the user agrees. */
  shops: z.array(z.strictObject({ merchant: z.string().min(1), category: z.string().min(1).nullable() })).default([]),
})

export const reviewSchema = z.strictObject({
  schema_version: z.literal(SCHEMA_VERSION),
  month: monthSchema,
  generated_at: z.iso.datetime(),
  domains: z.strictObject({
    money: z.strictObject({
      month_file: z.string(),
      revision: z.number().int().positive(),
      summary: z.string(),
      warnings: z.number().int().nonnegative(),
    }),
  }),
})

export type Goal = z.infer<typeof goalSchema>
export type PlannedEvent = z.infer<typeof eventSchema>
export type Narrative = z.infer<typeof narrativeSchema>
export type Point = Narrative['improve'][number]
export type Review = z.infer<typeof reviewSchema>
