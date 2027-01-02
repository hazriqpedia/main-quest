import { z } from 'zod'
import { SOURCES, type SourceName } from './benchmarks.ts'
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
  /** This merchant is a commitment already listed in Setup. */
  commitment_id: idSchema.optional(),
})

export const merchantRulesSchema = z.strictObject({
  schema_version: version,
  rules: z.array(merchantRuleSchema),
})

const calendarMonths = z
  .array(z.number().int().min(1).max(12))
  .min(1)
  .refine((months) => new Set(months).size === months.length, 'a month is listed twice')

export const COMMITMENT_KINDS = ['bill', 'installment', 'subscription', 'insurance'] as const
/** Where a planned line falls in the budget split. Savings are their own lines. */
export const SHARES = ['need', 'want'] as const

export const commitmentSchema = z.strictObject({
  id: idSchema,
  name: z.string().trim().min(1),
  kind: z.enum(COMMITMENT_KINDS),
  amount_rm: rm,
  /** Months of the year it is due. Absent means every month. */
  due_months: calendarMonths.optional(),
  /** Day of the month it is due, for the "to pay" list. */
  due_day: z.number().int().min(1).max(31).optional(),
  /** The card it is paid with. Absent means bank or cash. */
  card_id: idSchema.optional(),
  /** Charged to the card by itself, so there is nothing to go and pay. See `isAuto`. */
  auto: z.boolean().optional(),
  /** Last month an installment is paid. */
  ends: monthSchema.optional(),
  /** Installments: the month of the first payment. Nothing is counted before it. With `ends` it gives how far along the plan is; the same month as `ends` means one payment. */
  started: monthSchema.optional(),
  /** Installments: what it cost at the shop, or was borrowed. With `started` and `ends` it gives what the plan costs on top. */
  price_rm: rm.optional(),
  /** Who it is owed to, when that matters (a buy now, pay later provider such as SPayLater). A label, not a link to anything. */
  lender: z.string().trim().min(1).optional(),
  /** A bill that is not a utility (a rotating savings group, say) says false. See `isUtility`. */
  utility: z.boolean().optional(),
  active: z.boolean(),
  /** The amount changes monthly: counted only once entered. `amount_rm` is just the usual figure. */
  variable: z.boolean().default(false),
  /** Need or want in the plan's split, when the user says so. Absent means the default for its kind (`plan.ts`). */
  share: z.enum(SHARES).optional(),
  /**
   * Paid for someone else (a relative's purchase, say): who, and how much of each payment they usually give back.
   * The lender is still owed in full, so This month, Loans and the debt score keep the full amount; only the plan counts your part.
   */
  for_someone: z.strictObject({ who: z.string().trim().min(1), back_rm: rm.default(0) }).optional(),
  /**
   * Installments paid off early: the day, the last month it was meant to run to, and what was paid if said.
   * `ends` is then the last instalment really paid. The lump sum is a record only and enters no total.
   */
  settled: z.strictObject({ on: z.iso.date(), planned_ends: monthSchema.optional(), paid_rm: rm.optional() }).optional(),
  /** Earlier usual amounts: each held up to and including `until`. `on` is the day it was changed. See `amountFor`. */
  was: z.array(z.strictObject({ amount_rm: rm, until: monthSchema, on: z.iso.date() })).optional(),
})

/** A change in pay, effective from a month until the next change. */
export const payChangeSchema = z.strictObject({
  from: monthSchema,
  /** Take-home: what reaches the bank. */
  net_rm: rm,
  gross_rm: rm.optional(),
  reason: z.enum(['joined', 'increment', 'promotion', 'other']).optional(),
  note: z.string().optional(),
  /** Imported with a guessed month. */
  check_month: z.boolean().optional(),
})

const dayOfMonth = z.number().int().min(1).max(31)
/** What each account is for. The Savings screen is sectioned by this. */
export const PURPOSES = ['emergency', 'hajj', 'growing', 'retirement', 'other'] as const
/** Gold is held three ways, each with its own price. */
export const GOLD_KINDS = ['gap', 'physical', 'card'] as const

/** What the money is actually in, for how spread out it is. */
export const HOLDS = ['cash', 'savings_fund', 'retirement_fund', 'epf', 'invest_fund', 'crypto', 'gold', 'other'] as const

export const accountEntrySchema = z.strictObject({
  id: z.string().min(1),
  date: z.iso.date(),
  /**
   * check: what the account showed. in, dividend, out: money (or gold) added, paid out by the
   * provider, taken out or sold. price: what a gram of one kind of gold would sell for.
   */
  type: z.enum(['check', 'in', 'dividend', 'out', 'price']),
  /** In the account's unit (RM or grams); for a price, RM per gram. */
  amount: z.number().nonnegative(),
  note: z.string().optional(),
  /** When it was recorded, set by the server. Orders it against ticks on the same day. */
  at: z.iso.datetime().optional(),
  /** From old records: it draws the history, and is never asked about. */
  imported: z.boolean().optional(),
  /**
   * On a check that differed from what was expected: how much of the difference was your own
   * money (negative if you took it out). The rest was earned or lost. Absent means not said.
   */
  added: z.number().optional(),
  kind: z.enum(GOLD_KINDS).optional(),
  /** Gold only: RM paid when buying, or received when selling. */
  paid_rm: z.number().nonnegative().optional(),
  /** EPF only, on a check: what i-Akaun showed in each of its three accounts. */
  split: z
    .strictObject({ persaraan: z.number().nonnegative(), sejahtera: z.number().nonnegative(), fleksibel: z.number().nonnegative() })
    .optional(),
})

export const accountSchema = z
  .strictObject({
    id: idSchema,
    name: z.string().trim().min(1),
    unit: z.enum(['RM', 'g']),
    purpose: z.enum(PURPOSES).default('other'),
    holds: z.enum(HOLDS).optional(),
    /** Where the user logs in to see it, so one provider's accounts add up. */
    provider: z.string().trim().min(1).max(60).optional(),
    goal: z.strictObject({ target: z.number().positive(), by: monthSchema.optional() }).optional(),
    entries: z.array(accountEntrySchema),
  })
  .refine((a) => a.unit === 'g' || a.entries.every((e) => e.type !== 'price' && !e.kind), {
    message: 'gold prices and kinds belong to an account kept in grams',
  })
  .refine((a) => a.unit === 'RM' || a.entries.every((e) => e.type === 'check' || e.kind), {
    message: 'say which kind of gold',
  })
  .refine((a) => a.entries.every((e) => !e.split || (a.unit === 'RM' && e.type === 'check')), {
    message: 'an EPF split belongs on a balance check of a ringgit account',
  })
  .refine((a) => a.entries.every((e) => !e.split || Math.abs(e.split.persaraan + e.split.sejahtera + e.split.fleksibel - e.amount) <= 1), {
    message: 'the three EPF accounts must add up to the balance',
  })

export const accountsFileSchema = z
  .strictObject({
    schema_version: version,
    accounts: z.array(accountSchema),
    /** The safety cushion the emergency accounts should add up to. */
    cushion_rm: z.number().positive().optional(),
    /** Tabung Haji money kept for the Hajj queue. Above it counts as money you could reach. Default: the queue minimum. */
    hajj_keep_rm: z.number().nonnegative().optional(),
  })
  .refine((v) => new Set(v.accounts.map((a) => a.id)).size === v.accounts.length, { message: 'two accounts share an id' })

export const VERDICTS = ['keep', 'add', 'hold', 'look'] as const

/** What Claude thinks about the savings. Shown on Savings; the user decides. */
export const savingsViewSchema = z.strictObject({
  schema_version: version,
  written_on: z.iso.date(),
  /** `based_on` of the facts it was written from. */
  based_on: z.string(),
  summary: z.string().min(1),
  points: z.array(z.strictObject({ title: z.string().min(1), detail: z.string().min(1) })).default([]),
  /** The few things that matter most right now, set large. */
  spotlights: z.array(z.strictObject({ title: z.string().min(1), detail: z.string().min(1) })).max(3).default([]),
  well: z.array(z.strictObject({ title: z.string().min(1), detail: z.string().min(1) })).max(3).default([]),
  /** Plain to see and left undone: what it costs, and one small step. */
  ignored: z.array(z.strictObject({ title: z.string().min(1), detail: z.string().min(1) })).max(3).default([]),
  accounts: z.array(
    z.strictObject({ id: idSchema, verdict: z.enum(VERDICTS), why: z.string().min(1), step: z.string().min(1).optional() }),
  ),
  questions: z.array(z.string().min(1)).default([]),
  /** The answer, in words, to "should I be worried?". The score itself comes from the scripts. */
  worry: z.string().min(1).optional(),
  /** How this compares for someone of the user's age, from public figures. */
  for_your_age: z.string().min(1).optional(),
  /** Choices to think about for new money. Never an instruction to buy. */
  options: z
    .array(
      z.strictObject({
        name: z.string().min(1),
        why: z.string().min(1),
        good: z.string().min(1),
        watch_out: z.string().min(1),
        /** A name from `SOURCES` in benchmarks.ts. */
        source: z.enum(Object.keys(SOURCES) as [SourceName, ...SourceName[]]).optional(),
      }),
    )
    .max(4)
    .default([]),
})

/** What Claude thinks of a year. Shown on Review in the last months of the year. */
export const yearViewSchema = z.strictObject({
  schema_version: version,
  written_on: z.iso.date(),
  /** `based_on` of the facts it was written from. */
  based_on: z.string(),
  year: z.number().int(),
  summary: z.string().min(1),
  went_well: z.array(z.strictObject({ title: z.string().min(1), detail: z.string().min(1) })).max(3).default([]),
  to_change: z.array(z.strictObject({ title: z.string().min(1), detail: z.string().min(1) })).max(3).default([]),
  /** Small things to do in the first weeks of the new year. */
  for_january: z.array(z.string().min(1)).max(3).default([]),
  /** Reliefs worth checking, from the public figures only. */
  tax: z.array(z.strictObject({ title: z.string().min(1), detail: z.string().min(1) })).max(3).default([]),
  questions: z.array(z.string().min(1)).max(3).default([]),
  /** What happened in a month that stands out, shown under the year's graph. */
  turns: z.array(z.strictObject({ month: monthSchema, text: z.string().trim().min(1).max(200) })).max(3).default([]),
  /** Awards from the facts it has something to add to. */
  fun: z.array(z.strictObject({ id: z.string().min(1), quip: z.string().trim().min(1).max(160), /** The award's own words then. Filled in by the app. */ about: z.string().optional() })).max(8).default([]),
  /** Suggested categories for shops that have none; saved only when the user agrees. */
  shops: z.array(z.strictObject({ merchant: z.string().min(1), category: z.string().min(1).nullable() })).default([]),
})

/** The user's own words on a year. The note is for them alone: it is never put in the facts Claude reads. */
export const yearAnswersSchema = z.strictObject({
  schema_version: version,
  year: z.number().int().min(2000).max(2100),
  worth: z
    .array(
      z.strictObject({
        key: z.string().min(1),
        date: z.iso.date(),
        merchant: z.string().min(1),
        amount_sen: sen,
        worth_it: z.boolean(),
        on: z.iso.date(),
      }),
    )
    .refine((list) => new Set(list.map((w) => w.key)).size === list.length, 'a purchase is answered twice')
    .default([]),
  note: z.strictObject({ text: z.string().trim().min(1).max(600), written_on: z.iso.date() }).optional(),
})
export type YearAnswers = z.infer<typeof yearAnswersSchema>

const planPoints = z.array(z.strictObject({ title: z.string().min(1), detail: z.string().min(1) }))

/** What Claude thinks about the plan. Shown on Planning; it may disagree with the user. */
export const planViewSchema = z.strictObject({
  schema_version: version,
  written_on: z.iso.date(),
  /** `based_on` of the facts it was written from. */
  based_on: z.string(),
  summary: z.string().min(1),
  working: planPoints.max(2).default([]),
  questioning: planPoints.max(3).default([]),
  /** Small changes to try, each with what it gives and what it costs. */
  tries: z.array(z.strictObject({ title: z.string().min(1), gives: z.string().min(1), costs: z.string().min(1) })).max(3).default([]),
  /** What the plan is building toward. */
  keep_going: z.string().min(1).optional(),
  /** What was suggested before, and whether it happened. */
  since_last: z.string().min(1).optional(),
  questions: z.array(z.string().min(1)).max(3).default([]),
})

/** What Claude thinks about the loans. Same shape as the plan's view; shown on Loans. */
export const loansViewSchema = planViewSchema

/** What Claude thinks about a year's tax records. Same shape as the plan's view; shown on Tax. */
export const taxViewSchema = planViewSchema.extend({ year: z.number().int() })

/** One thing that may lower tax: a payment, a gift or a zakat paid, in a year. */
export const taxEntrySchema = z.strictObject({
  id: z.string().min(1),
  date: z.iso.date(),
  /** A relief id from that year's list (`tax-catalog.ts`). An id the list no longer has is kept and shown as unlisted. */
  relief: z.string().regex(/^[a-z0-9_]+$/, 'use lowercase letters, digits and underscores'),
  /** What it was, or who it was paid to. */
  item: z.string().trim().min(1),
  amount_rm: z.number().positive(),
  /** Whether the receipt or statement is kept: LHDN can ask for it. */
  receipt: z.boolean().default(false),
  note: z.string().trim().min(1).optional(),
  /** The record it was taken from, so it is not offered twice (`tax.ts`, `foundIn`). */
  from: z.string().min(1).optional(),
})

/**
 * The year's whole total for a relief, read off a payslip or statement. It stands in place of the sum
 * of the entries (never on top of it), which stay as the record of what was paid.
 */
export const taxFigureSchema = z.strictObject({
  relief: z.string().regex(/^[a-z0-9_]+$/, 'use lowercase letters, digits and underscores'),
  amount_rm: z.number().nonnegative(),
  /** The day it was entered. */
  on: z.iso.date(),
})

/** One file per year: the tax records of that calendar year. */
export const taxFileSchema = z
  .strictObject({
    schema_version: version,
    year: z.number().int().min(2000).max(2100),
    entries: z.array(taxEntrySchema),
    /** An older copy of the app refuses a file with these two: update every Mac first. */
    figures: z.array(taxFigureSchema).optional(),
    /** Keys of records offered and set aside as not for tax. */
    dismissed: z.array(z.string().min(1)).optional(),
    /** The day the return for this year was sent. Left out until then. */
    filed_on: z.iso.date().optional(),
  })
  .refine((f) => f.filed_on === undefined || f.filed_on > `${f.year}-12-31`, { message: 'filed before the year had ended' })
  .refine((f) => new Set((f.figures ?? []).map((x) => x.relief)).size === (f.figures ?? []).length, { message: 'two totals for one relief' })
  .refine((f) => new Set(f.entries.map((e) => e.id)).size === f.entries.length, { message: 'two entries share an id' })
  .refine((f) => f.entries.every((e) => e.date.startsWith(`${f.year}-`)), { message: 'an entry is dated outside the year' })

/**
 * What Claude thinks about the credit reports, read as one journey. The plan's shape, with room for what
 * improved across the reports, and one line for each report that the Credit screen shows beside its row.
 */
export const creditViewSchema = planViewSchema.extend({
  working: planPoints.max(4).default([]),
  journey: z.array(z.strictObject({ date: z.iso.date(), point: z.string().min(1) })).max(6).default([]),
})

export const CREDIT_KINDS = ['card', 'car_loan', 'other'] as const

/**
 * Short words copied from a credit report (a lender, a reason). A run of twelve digits is an IC number,
 * which is never kept: the identity block of a report has no place in the records.
 */
const reportText = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((text) => !/\d{12}/.test(text.replace(/[\s-]/g, '')), 'that looks like an IC number, which is not kept')

/** One credit facility as the report lists it. No account numbers. */
export const creditFacilitySchema = z.strictObject({
  id: idSchema,
  lender: reportText,
  kind: z.enum(CREDIT_KINDS),
  secured: z.boolean(),
  /** When the facility began, as the report dates it. */
  opened: z.iso.date(),
  limit_rm: rm,
  outstanding_rm: rm,
  /** The date the lender last gave the balance. */
  balance_on: z.iso.date(),
  /** What the report shows as paid back each month; 0 when it shows none. */
  instalment_rm: rm,
  /** Months of the last twelve in the repayment grid that show anything but 0. */
  late_months: z.number().int().min(0).max(12),
})

/** What was read from one MyCTOS Score Report. Deliberately without name, IC, birth date, address or any report or account number. */
export const creditReportSchema = z.strictObject({
  id: idSchema,
  report_date: z.iso.date(),
  /** sha256 of the PDF it was read from, which is kept under `money/raw/credit`. */
  source_sha: z.string().regex(/^[a-f0-9]{64}$/, 'expected a sha256 of the file'),
  /** The user looked the figures over against the report. Facts and advice use only confirmed reports. */
  confirmed: z.boolean(),
  score: z.number().int().min(300).max(850),
  /** The reasons the report gives for the score, in its words. */
  factors: z.array(reportText).max(6),
  bankruptcy: z.boolean(),
  /** Legal records in the last 24 months, personal and otherwise. */
  legal_cases: z.number().int().min(0),
  special_attention: z.boolean(),
  /** Any instalment in arrears in the last 12 months, as the snapshot says. */
  arrears_12m: z.boolean(),
  applications_12m: z.strictObject({ total: z.number().int().min(0), approved: z.number().int().min(0), pending: z.number().int().min(0) }),
  trade_referee: z.boolean(),
  /** As the report's summary gives them. They are checked against the facilities below. */
  outstanding_rm: rm,
  limit_rm: rm,
  facilities: z.array(creditFacilitySchema),
  secured_pct: z.number().min(0).max(1000).nullable(),
  unsecured_pct: z.number().min(0).max(1000).nullable(),
  /** Average card use over the last six months, as the report's derived figures say. */
  card_use_6m_pct: z.number().min(0).max(1000).nullable(),
  local_lenders: z.number().int().min(0),
  foreign_lenders: z.number().int().min(0),
  earliest_facility: z.iso.date().nullable(),
})

/** Every report the user has bought, oldest to newest. One file: the trend across years is the point. */
export const creditFileSchema = z
  .strictObject({
    schema_version: version,
    reports: z.array(creditReportSchema),
  })
  .refine((f) => new Set(f.reports.map((r) => r.id)).size === f.reports.length, { message: 'two reports share an id' })
  .refine((f) => new Set(f.reports.map((r) => r.report_date)).size === f.reports.length, { message: 'two reports share a date' })
  .refine((f) => f.reports.every((r) => new Set(r.facilities.map((x) => x.id)).size === r.facilities.length), { message: 'two facilities in a report share an id' })

/** What the user has told us about themselves: answers, wishes, and the score questions. */
export const aboutSchema = z.strictObject({
  schema_version: version,
  notes: z.array(
    z.strictObject({
      id: z.string().min(1),
      /** What was asked, when this answers a question. */
      question: z.string().min(1).optional(),
      text: z.string().trim().min(1),
      updated: z.iso.date(),
      /** When the user last said an older note still holds. Apart from `updated`, which places it in a year. */
      checked: z.iso.date().optional(),
    }),
  ),
  /** The user's own answers to the score questions, as points out of 100. */
  score: z.partialRecord(z.enum(['bills', 'goals', 'debt', 'credit', 'insurance', 'plans']), z.number().min(0).max(100)).default({}),
  /** Registration for Hajj, as Tabung Haji shows it. */
  hajj: z.strictObject({ registered: z.boolean(), turn_hijri: z.number().int().min(1440).max(1600).optional() }).optional(),
})

/** How take-home pay is meant to be split, in percent. */
export const budgetSchema = z
  .strictObject({ needs: z.number().min(0).max(100), wants: z.number().min(0).max(100), savings: z.number().min(0).max(100) })
  .refine((b) => b.needs + b.wants + b.savings === 100, { message: 'the budget split must add up to 100' })

export const DEFAULT_BUDGET = { needs: 50, wants: 30, savings: 20 }

export const cardSchema = z.strictObject({
  id: idSchema,
  name: z.string().trim().min(1),
  /** Day the statement is issued. It covers the usage of the month before. */
  statement_day: dayOfMonth.optional(),
  /** Day the statement must be paid. */
  due_day: dayOfMonth.optional(),
})

const unique = (ids: string[]) => new Set(ids).size === ids.length

/** Planned everyday spending in a usual month. A plan only: never counted as money spent. */
export const everydaySchema = z.strictObject({
  id: idSchema,
  name: z.string().trim().min(1),
  amount_rm: rm,
  category: z.enum(CATEGORIES),
  /** The card it is bought with. Absent means bank or cash. */
  card_id: idSchema.optional(),
  /** Need or want in the plan's split, when the user says so. Absent means the default for its category (`plan.ts`). */
  share: z.enum(SHARES).optional(),
})

/** Ways of getting to the office, priced for a usual month. A plan only, except a monthly part the user made a bill (`bill_id`). */
export const commuteSchema = z.strictObject({
  days_per_week: z.number().int().min(0).max(7),
  options: z.array(
    z.strictObject({
      id: idSchema,
      name: z.string().trim().min(1),
      /** Paid once a month whatever the days, such as season parking or a travel pass. */
      monthly_rm: rm.default(0),
      /** Each office day: fares both ways, or parking, petrol and toll. */
      per_day_rm: rm.default(0),
      /** The card it is paid with. Absent means bank or cash. */
      card_id: idSchema.optional(),
      /** The payment that carries its monthly part, so it is paid and ticked on This month. That payment holds the price; `monthly_rm` follows it. */
      bill_id: idSchema.optional(),
    }),
  ),
  /** The option counted in the plan. Absent means none yet. */
  chosen: idSchema.optional(),
  chosen_on: z.iso.date().optional(),
})

/** What rarely changes. Edited on the Setup and Planning screens. */
export const setupSchema = z
  .strictObject({
    schema_version: version,
    /** Pay history. The latest change on or before a month is that month's salary. */
    pay: z.array(payChangeSchema).default([]),
    payday: z.number().int().min(1).max(31).optional(),
    /** What is normally put aside each month. */
    savings_plan: z
      .array(z.strictObject({ name: z.string().trim().min(1), amount_rm: rm, account_id: idSchema.optional() }))
      .default([]),
    cards: z.array(cardSchema),
    commitments: z.array(commitmentSchema),
    budget: budgetSchema.default(DEFAULT_BUDGET),
    everyday: z.array(everydaySchema).default([]),
    commute: commuteSchema.optional(),
  })
  .refine((v) => unique(v.pay.map((p) => p.from)), { message: 'two pay changes start in the same month' })
  .refine((v) => unique(v.cards.map((c) => c.id)), { message: 'two cards share an id' })
  .refine((v) => unique(v.commitments.map((c) => c.id)), { message: 'two commitments share an id' })
  .refine((v) => v.commitments.every((c) => !c.card_id || v.cards.some((card) => card.id === c.card_id)), {
    message: 'a commitment uses a card that is not listed',
  })
  .refine((v) => unique(v.everyday.map((e) => e.id)), { message: 'two everyday lines share an id' })
  .refine((v) => v.everyday.every((e) => !e.card_id || v.cards.some((card) => card.id === e.card_id)), {
    message: 'an everyday line uses a card that is not listed',
  })
  .refine((v) => !v.commute || unique(v.commute.options.map((o) => o.id)), { message: 'two ways to the office share an id' })
  .refine((v) => !v.commute?.chosen || v.commute.options.some((o) => o.id === v.commute!.chosen), {
    message: 'the chosen way to the office is not listed',
  })
  .refine((v) => !v.commute || v.commute.options.every((o) => !o.card_id || v.cards.some((card) => card.id === o.card_id)), {
    message: 'a way to the office uses a card that is not listed',
  })

const incomeEntry = z.strictObject({
  date: z.iso.date(),
  /** Net: what reached the bank. Totals use this. */
  amount_rm: rm,
  gross_rm: rm.optional(),
  note: z.string().optional(),
})
const savingEntry = z.strictObject({ name: z.string().trim().min(1), amount_rm: rm, account_id: idSchema.optional() })
const cardStatement = z.strictObject({ card_id: idSchema, amount_rm: rm })

/** One month on the This month screen: variable amounts and anything that differed from Setup. */
export const logSchema = z.strictObject({
  schema_version: version,
  month: monthSchema,
  /** Absent means the usual salary on payday. */
  salary: z
    .strictObject({
      net_rm: rm.optional(),
      gross_rm: rm.optional(),
      date: z.iso.date().optional(),
      received: z.boolean().optional(),
    })
    .optional(),
  /** Money other than the salary. */
  income: z.array(incomeEntry).default([]),
  /** Variable bills, and fixed payments that differed. */
  amounts: z.record(idSchema, rm).default({}),
  /** Removed for this month: not counted. */
  skipped: z.array(idSchema).default([]),
  /** Ticked as paid: bank payments and card statements. Counted but not here means still owed. */
  settled: z.array(idSchema).default([]),
  /** Absent means the savings plan. */
  savings: z.array(savingEntry).optional(),
  card_statements: z.array(cardStatement).default([]),
  /** When each thing was ticked, set by the server. For a saving it decides whether a balance check already included it. */
  ticked_at: z.record(idSchema, z.iso.datetime()).default({}),
  notes: z.string().optional(),
})

/** Setup, log and goals joined for one month. Saved at close so the month can be explained later. */
export const snapshotSchema = z.strictObject({
  schema_version: version,
  month: monthSchema,
  commitments: z.array(commitmentSchema),
  cards: z.array(cardSchema),
  income: z.array(incomeEntry),
  paid: z.array(z.strictObject({ commitment_id: idSchema, amount_rm: rm.optional() })),
  savings: z.array(savingEntry),
  card_statements: z.array(cardStatement),
  /** Still to pay or transfer. No amount means it has not been entered yet. */
  owed: z.array(z.strictObject({ id: idSchema, amount_rm: rm.optional() })),
  /** Bills due with no amount yet. Absent in older snapshots. */
  pending: z.array(idSchema).optional(),
  /** A pay change starts this month. */
  new_pay: z.boolean(),
  budget: budgetSchema,
  /** What was planned for everyday spending. Absent when nothing was, and in older snapshots. */
  everyday: z.array(everydaySchema).optional(),
  notes: z.string().optional(),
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

const spending = z.strictObject({
  income_sen: sen,
  bills_sen: sen,
  estimated_bills: z.number().int().nonnegative(),
  savings_sen: sen,
  spent_sen: sen.nullable(),
  left_sen: sen,
  recorded_to: z.iso.date().nullable(),
})

/** One of Belanja's bills for a month, as kept: only what is needed to say it looks paid. */
export const belanjaBillSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string(),
  paid_sen: sen,
  left_sen: sen,
})
export type BelanjaBill = z.infer<typeof belanjaBillSchema>

/** What the sync button wrote the last time it pulled a month from Belanja (stored under money/belanja-sync/). */
export const belanjaSyncFileSchema = z.strictObject({
  schema_version: version,
  month: monthSchema,
  synced_on: z.iso.datetime(),
  /** The last day Belanja counted: today for a month still running, else the month's last day. */
  through: z.iso.date(),
  entries: z.number().int().nonnegative(),
  /** Belanja's own spending figure for the month, as it said it. */
  belanja_spending_sen: sen,
  /** How many bills were shared, and how much of them others paid or owe, so spending counts only the user's part. */
  shared_bills: z.number().int().nonnegative().default(0),
  others_sen: sen.default(0),
  /** Per expense id: what others' part was, kept so it stays off after an IOU is closed. */
  shared: z.record(z.string(), sen).default({}),
  /** The month's bills, as a hint beside This month's ticks. Never counted. Absent until Belanja has answered for them. */
  bills: z.array(belanjaBillSchema).optional(),
  /** The day a file added by hand took the place of what was synced: how far it went is no longer true, the shared bills are. */
  file_replaced_on: z.iso.date().optional(),
})

/** The same, read into a preview with what the scripts add: is the month over, and how many days are left. */
export const belanjaSyncSchema = belanjaSyncFileSchema.omit({ schema_version: true, month: true, shared: true, bills: true, file_replaced_on: true }).extend({
  month_ended: z.boolean(),
  days_left: z.number().int().nonnegative(),
})

const monthShape = {
  /** Take-home less bills, savings and purchases. Absent in months closed before it existed. */
  spending: spending.nullable().optional(),
  /** When Belanja was last synced, if the sync button was used. Absent in closed months and without a sync. */
  belanja_sync: belanjaSyncSchema.nullable().optional(),
  schema_version: version,
  kind: z.literal('money-month'),
  month: monthSchema,
  generated_at: z.iso.datetime(),
  /** Hash of everything below that came from inputs. Ties a narrative to its numbers. */
  fingerprint: z.string(),
  sources: z.strictObject({
    setup: source,
    log: source.nullable(),
    accounts: source.nullable(),
    goals: source.nullable(),
    csv: source.nullable(),
    rules: source.nullable(),
  }),
  totals: z.strictObject({
    income_sen: sen.nullable(),
    /** Payments made from the bank this month. */
    bank_sen: sen,
    /** Card statements paid this month: last month's card usage. */
    card_sen: sen,
    /** Payments put on a card this month. Not in `spend_sen`: they arrive with the next statement. */
    on_card_sen: sen,
    /** bank_sen + card_sen. */
    spend_sen: sen,
    savings_sen: sen,
    /** Income less what has actually been paid and transferred (ticked). */
    left_over_sen: sen.nullable(),
    /** What will be left once everything entered is paid too. */
    left_after_sen: sen.nullable(),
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
  /** `done` once ticked as transferred. */
  savings: z.array(named.extend({ done: z.boolean() })),
  owed: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      /** Null until the amount is entered. */
      amount_sen: sen.nullable(),
      /** YYYY-MM-DD, when a due day is known. */
      due: z.string().nullable(),
    }),
  ),
  cards: z.array(z.strictObject({ id: z.string(), name: z.string(), statement_sen: sen })),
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
  /** Where this month's income went, in percent of income. Null without income. */
  shares: z
    .strictObject({
      bills_pct: z.number().int(),
      cards_pct: z.number().int(),
      saved_pct: z.number().int(),
      left_pct: z.number().int(),
      /** The savings target, and how this month's saved share compares with it. */
      saved_target_pct: z.number(),
      saved_status: z.enum(['met', 'near', 'far']),
    })
    .nullable(),
  /** Spending (needs and wants together) and savings against the budget split. */
  budget: z
    .array(
      z.strictObject({
        bucket: z.enum(['spending', 'savings']),
        target_pct: z.number(),
        actual_pct: z.number().int(),
        target_sen: sen,
        actual_sen: sen,
      }),
    )
    .nullable(),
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
  /** Usual spending by kind (`usual.ts`). Missing on months closed before it was worked out. */
  category_usual: z
    .strictObject({ months: z.array(monthSchema), categories: z.record(z.string(), z.strictObject({ usual_sen: sen, above: z.boolean(), excess_sen: sen })) })
    .optional(),
  /** What the events dated in this month were expected to cost. Left out when there are none. */
  events_sen: sen.optional(),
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

export type BelanjaSyncFile = z.infer<typeof belanjaSyncFileSchema>
export type BelanjaSync = z.infer<typeof belanjaSyncSchema>
/**
 * A bill or receipt found in the user's email, waiting in the receipts inbox until the user files it on This month.
 * The receipts scan only adds these (`npm run money:scan`); it never changes a log.
 */
export const receiptFoundSchema = z.strictObject({
  /** Where it came from, such as `gmail:<message id>`, so the same mail is never added twice. */
  from: z.string().trim().min(1),
  /** The day on the bill, or the day it was paid. */
  date: z.iso.date(),
  merchant: z.string().trim().min(1),
  amount_rm: z.number().positive(),
  /** `bill`: still to pay. `paid`: a payment already made. */
  kind: z.enum(['bill', 'paid']),
  /** What it was for, in a few words. */
  what: z.string().trim().min(1).optional(),
  /** Bills: the day it must be paid by. */
  due: z.iso.date().optional(),
})

export const receiptSchema = receiptFoundSchema.extend({
  id: idSchema,
  /** The day the scan added it. */
  found: z.iso.date(),
  status: z.enum(['new', 'filed', 'dismissed']),
  /** Where the user filed it: the amount went to this bill in this month's log. */
  filed: z.strictObject({ month: monthSchema, commitment_id: idSchema }).optional(),
  /** When the user filed or dismissed it, set by the server. */
  decided_at: z.iso.datetime().optional(),
})

export const receiptsFileSchema = z
  .strictObject({
    schema_version: version,
    receipts: z.array(receiptSchema),
  })
  .refine((f) => new Set(f.receipts.map((r) => r.id)).size === f.receipts.length, { message: 'two receipts share an id' })
  .refine((f) => new Set(f.receipts.map((r) => r.from)).size === f.receipts.length, { message: 'two receipts come from the same mail' })

/** Ids become file names and keys, so they start with a letter or digit: never "__proto__", a path or a hidden file. */
export const splitIdSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, 'has an id this app does not accept')
/** RM, below zero for a discount. Bounded, so a slip or a bad file cannot make totals meaningless. */
const splitAmount = z.number().min(-1_000_000).max(1_000_000)
/** Control, zero-width and text-direction characters: one inside a name could hide it from the user's private terms. A joined emoji still works. */
export const HIDDEN_CHARACTERS = '[\\p{Cc}\\p{Zl}\\p{Zp}\\u200B\\u202A-\\u202E\\u2060\\u2066-\\u2069\\uFEFF]'
/** Typed by the user, or by whoever made the copy that was brought in: one plain line, nothing hidden in it. */
const splitName = z.string().max(80).refine((text) => !new RegExp(HIDDEN_CHARACTERS, 'u').test(text), 'has characters that cannot be shown')

/**
 * One bill split with friends (`money-splitter/projects/<id>.json`). The shape is the one money_splitter wrote, so its files and
 * saved copies still open. Names may be empty while the user is typing. What it adds up to is worked out in `split.ts`, never kept.
 */
export const splitSchema = z
  .strictObject({
    id: splitIdSchema,
    name: splitName.refine((name) => name.trim() !== '', 'needs a name'),
    /** A moment, as money_splitter saved it. The bill's day is the local day of it: use `billDay`. */
    date: z.iso.datetime({ offset: true }),
    friends: z.array(z.strictObject({ id: splitIdSchema, name: splitName })).min(1).max(30),
    receipts: z
      .array(
        z.strictObject({
          id: splitIdSchema,
          name: splitName,
          /** What the paper says, tax and service included. 0 means not typed. */
          expectedTotal: splitAmount,
          /** Added on top of every item. */
          taxPercentage: z.number().min(0).max(100),
          items: z.array(z.strictObject({ id: splitIdSchema, name: splitName, splits: z.record(splitIdSchema, splitAmount) })).max(200),
        }),
      )
      .max(50),
    tags: z.array(splitName).max(30).optional(),
    /** Which of the friends is the user, when the name alone does not say. */
    me: splitIdSchema.optional(),
  })
  .superRefine((bill, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
    const people = new Set(bill.friends.map((f) => f.id))
    if (people.size !== bill.friends.length) issue('two people share an id')
    if (new Set(bill.receipts.map((r) => r.id)).size !== bill.receipts.length) issue('two receipts share an id')
    for (const receipt of bill.receipts) {
      if (new Set(receipt.items.map((i) => i.id)).size !== receipt.items.length) issue('two items share an id')
      if (receipt.items.some((i) => Object.keys(i.splits).some((id) => !people.has(id)))) issue('an amount belongs to nobody on the bill')
    }
    if (bill.me !== undefined && !people.has(bill.me)) issue('"me" is nobody on the bill')
  })
export type Split = z.infer<typeof splitSchema>
export type SplitReceipt = Split['receipts'][number]
export type SplitItem = SplitReceipt['items'][number]
export type SplitFriend = Split['friends'][number]

/** Checks on Review the user found fine, so they are not raised again. The checks themselves are worked out each time. */
export const checkedFileSchema = z.strictObject({
  schema_version: version,
  checked: z.array(z.strictObject({ month: monthSchema, key: z.string().trim().min(1), on: z.iso.date() })),
})
export type CheckedFile = z.infer<typeof checkedFileSchema>

export const SUGGESTION_ANSWERS = ['skipped', 'tried', 'worked'] as const
/** What became of Claude's suggestions, in the words they had, by the month that suggested them. */
export const suggestionsFileSchema = z.strictObject({
  schema_version: version,
  answers: z.array(z.strictObject({ month: monthSchema, title: z.string().min(1), detail: z.string().nullable(), answer: z.enum(SUGGESTION_ANSWERS), on: z.iso.date() })),
})
export type SuggestionsFile = z.infer<typeof suggestionsFileSchema>

export type ReceiptFound = z.infer<typeof receiptFoundSchema>
export type Receipt = z.infer<typeof receiptSchema>
export type ReceiptsFile = z.infer<typeof receiptsFileSchema>

export type MerchantRule = z.infer<typeof merchantRuleSchema>
export type Snapshot = z.infer<typeof snapshotSchema>
export type Setup = z.infer<typeof setupSchema>
export type MonthLog = z.infer<typeof logSchema>
export type Account = z.infer<typeof accountSchema>
export type AccountEntry = z.infer<typeof accountEntrySchema>
export type Purpose = (typeof PURPOSES)[number]
export type Holds = (typeof HOLDS)[number]
export type About = z.infer<typeof aboutSchema>
export type SavingsView = z.infer<typeof savingsViewSchema>
export type Everyday = z.infer<typeof everydaySchema>
export type PlanView = z.infer<typeof planViewSchema>
export type LoansView = z.infer<typeof loansViewSchema>
export type TaxView = z.infer<typeof taxViewSchema>
export type TaxEntry = z.infer<typeof taxEntrySchema>
export type TaxFigure = z.infer<typeof taxFigureSchema>
export type TaxFile = z.infer<typeof taxFileSchema>
export type CreditFile = z.infer<typeof creditFileSchema>
export type CreditReport = z.infer<typeof creditReportSchema>
export type CreditFacility = z.infer<typeof creditFacilitySchema>
export type CreditView = z.infer<typeof creditViewSchema>
export type YearView = z.infer<typeof yearViewSchema>
export type GoldKind = (typeof GOLD_KINDS)[number]
export type AccountsFile = z.infer<typeof accountsFileSchema>
export type Commitment = z.infer<typeof commitmentSchema>
export type PayChange = z.infer<typeof payChangeSchema>
export type DraftMonth = z.infer<typeof draftMonthSchema>
export type ClosedMonth = z.infer<typeof closedMonthSchema>
export type Flag = z.infer<typeof flagSchema>
