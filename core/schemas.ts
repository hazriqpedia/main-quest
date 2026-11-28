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
})

const points = z.array(z.string().min(1))

/** The only part of a month that Claude writes. Everything else comes from scripts. */
export const narrativeSchema = z.strictObject({
  month: monthSchema,
  /** `fingerprint` of the draft this text was written against. */
  based_on: z.string(),
  summary: z.string().min(1),
  going_well: points,
  improve: points,
  watch: points,
  coming_up: points,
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
export type Review = z.infer<typeof reviewSchema>
