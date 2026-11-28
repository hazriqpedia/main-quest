import { z } from 'zod'
import {
  SCHEMA_VERSION,
  eventSchema,
  goalSchema,
  idSchema,
  monthSchema,
  narrativeSchema,
} from '../../core/schemas.ts'
import { CATEGORIES } from './categories.ts'

const rm = z.number().nonnegative()
const sen = z.number().int()
const version = z.literal(SCHEMA_VERSION)

export const merchantRuleSchema = z.strictObject({
  /** Case-insensitive text contained in the merchant name. */
  match: z.string().trim().min(1),
  category: z.enum(CATEGORIES),
  /** This merchant is a fixed commitment already tracked in Notion. */
  commitment_id: idSchema.optional(),
})

export const merchantRulesSchema = z.strictObject({
  schema_version: version,
  rules: z.array(merchantRuleSchema),
})

export const commitmentSchema = z
  .strictObject({
    id: idSchema,
    name: z.string().min(1),
    kind: z.enum(['bill', 'installment', 'subscription', 'annual']),
    amount_rm: rm,
    /** 1-12, for annual renewals. */
    due_month: z.number().int().min(1).max(12).optional(),
  })
  .refine((c) => c.kind !== 'annual' || c.due_month !== undefined, {
    message: 'annual commitments need due_month',
  })

/** What Claude pulls from Notion. Amounts stay in RM; scripts convert them. */
export const snapshotSchema = z.strictObject({
  schema_version: version,
  month: monthSchema,
  pulled_at: z.iso.datetime({ offset: true }),
  profile: z.strictObject({
    commitments: z.array(commitmentSchema),
  }),
  log: z.strictObject({
    /** One entry per time money arrived in the month. */
    income: z.array(
      z.strictObject({
        date: z.iso.date(),
        /** Net: what reached the bank. Totals use this. */
        amount_rm: rm,
        gross_rm: rm.optional(),
        note: z.string().optional(),
      }),
    ),
    /** `amount_rm` only when it differed from the usual amount. */
    paid: z.array(z.strictObject({ commitment_id: idSchema, amount_rm: rm.optional() })),
    savings: z.array(
      z.strictObject({ name: z.string().min(1), amount_rm: rm, goal_id: idSchema.optional() }),
    ),
    notes: z.string().optional(),
  }),
  goals: z.array(goalSchema),
  events: z.array(eventSchema),
})

const named = z.strictObject({ name: z.string(), amount_sen: sen })
const merchantTotal = z.strictObject({ merchant: z.string(), total_sen: sen, count: z.number().int() })
const byCategory = z.record(z.string(), sen)
const source = z.strictObject({ file: z.string(), sha256: z.string() })

export const flagSchema = z.strictObject({
  code: z.string(),
  severity: z.enum(['info', 'warn']),
  message: z.string(),
})

const monthShape = {
  schema_version: version,
  kind: z.literal('money-month'),
  month: monthSchema,
  generated_at: z.iso.datetime(),
  /** Hash of everything below that came from inputs. Ties a narrative to its numbers. */
  fingerprint: z.string(),
  sources: z.strictObject({ csv: source, snapshot: source, rules: source.nullable() }),
  totals: z.strictObject({
    income_sen: sen.nullable(),
    fixed_sen: sen,
    variable_sen: sen,
    spend_sen: sen,
    savings_sen: sen,
    left_over_sen: sen.nullable(),
    transaction_count: z.number().int().nonnegative(),
  }),
  variable_by_category_sen: byCategory,
  top_merchants: z.array(merchantTotal),
  unmatched_merchants: z.array(merchantTotal),
  excluded_as_commitment: z.array(merchantTotal),
  income: z.array(
    z.strictObject({
      date: z.iso.date(),
      amount_sen: sen,
      gross_sen: sen.nullable(),
      note: z.string().nullable(),
    }),
  ),
  savings: z.array(named),
  commitments: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      kind: z.string(),
      status: z.enum(['paid', 'unpaid', 'not_due']),
      expected_sen: sen,
      paid_sen: sen.nullable(),
    }),
  ),
  goals: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      domain: z.string(),
      /** "sen" for money goals. */
      unit: z.string(),
      target: z.number(),
      current: z.number(),
      percent: z.number().int().min(0).max(100),
      deadline: z.string().nullable(),
      months_left: z.number().int().nullable(),
      required_per_month: z.number().nullable(),
      monthly_contribution: z.number().nullable(),
      on_track: z.boolean().nullable(),
    }),
  ),
  trend: z.strictObject({
    months_used: z.array(monthSchema),
    average_spend_sen: sen.nullable(),
    average_variable_sen: sen.nullable(),
    average_by_category_sen: byCategory,
  }),
  upcoming_events: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      month: monthSchema,
      estimated_cost_sen: sen.nullable(),
      set_aside_per_month_sen: sen.nullable(),
    }),
  ),
  flags: z.array(flagSchema),
}

export const draftMonthSchema = z.strictObject({
  ...monthShape,
  status: z.literal('draft'),
})

export const closedMonthSchema = z.strictObject({
  ...monthShape,
  status: z.literal('closed'),
  revision: z.number().int().positive(),
  revision_reason: z.string().nullable(),
  narrative: narrativeSchema,
})

export const stateSchema = z.strictObject({
  schema_version: version,
  updated_at: z.iso.datetime(),
  /** Closed months, oldest first. The index a dashboard reads. */
  months: z.array(monthSchema),
  latest_month: monthSchema.nullable(),
  rolling: closedMonthSchema.shape.trend.nullable(),
  commitments: closedMonthSchema.shape.commitments,
  goals: closedMonthSchema.shape.goals,
})

export type MerchantRule = z.infer<typeof merchantRuleSchema>
export type Snapshot = z.infer<typeof snapshotSchema>
export type DraftMonth = z.infer<typeof draftMonthSchema>
export type ClosedMonth = z.infer<typeof closedMonthSchema>
export type Flag = z.infer<typeof flagSchema>
