/** Things the user plans to buy, and things they own (`things/things.json`). No disk code here, so the screen can use it. */
import { z } from 'zod'
import { linkSchema } from './link.ts'
import { HIDDEN_CHARACTERS } from './schemas.ts'

/** The limits of the saved file, so a screen offers nothing that would not save. */
export const MOST_THINGS = { line: 120, note: 500, rm: 1_000_000, things: 2000, prices: 50, months: 600 }

const plain = (max: number) => z.string().trim().min(1).max(max).refine((text) => !new RegExp(HIDDEN_CHARACTERS, 'u').test(text), 'has characters that cannot be shown')
const rm = z.number().positive().max(MOST_THINGS.rm)
const day = z.iso.date()

const warrantySchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({ kind: z.literal('months'), months: z.number().int().positive().max(MOST_THINGS.months) }),
  z.strictObject({ kind: z.literal('until'), until: day }),
])
export type Warranty = z.infer<typeof warrantySchema>

export const thingSchema = z
  .strictObject({
    id: z.string().regex(/^t-[a-z0-9-]{1,60}$/, 'has an id this app does not accept'),
    name: plain(MOST_THINGS.line),
    added_on: day,
    /** `dropped`: not buying it after all. `gone`: owned once, no longer. */
    state: z.enum(['planned', 'owned', 'dropped', 'gone']),
    /** The day it was dropped, or stopped being owned. */
    ended_on: day.optional(),
    /** The year it was planned for. Absent for something that was never planned. */
    year: z.number().int().min(2000).max(2100).optional(),
    /** The price as last seen, and the earlier ones. */
    price_rm: rm.optional(),
    priced_on: day.optional(),
    earlier_prices: z.array(z.strictObject({ rm, on: day })).max(MOST_THINGS.prices).optional(),
    link: linkSchema.optional(),
    note: plain(MOST_THINGS.note).optional(),
    bought_on: day.optional(),
    paid_rm: rm.optional(),
    shop: plain(MOST_THINGS.line).optional(),
    serial: plain(MOST_THINGS.line).optional(),
    /** Only whether the user has it: the app keeps no file. */
    receipt: z.enum(['yes', 'none']).optional(),
    warranty: warrantySchema.optional(),
    /** The end date the user looked at and found fine, so a new end date is asked about again. */
    warranty_checked: day.optional(),
  })
  .superRefine((thing, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (thing.state === 'planned' && thing.year === undefined) issue('something to buy needs its year')
    if ((thing.state === 'dropped' || thing.state === 'gone') !== (thing.ended_on !== undefined)) issue('only something dropped or gone has an end day')
    if (thing.warranty?.kind === 'months' && !thing.bought_on) issue('a warranty of some months needs the day it was bought')
    if (thing.warranty?.kind === 'until' && thing.bought_on && thing.warranty.until < thing.bought_on) issue('the warranty ends before it was bought')
  })
export type Thing = z.infer<typeof thingSchema>

export const thingsSchema = z
  .strictObject({ schema_version: z.literal(1), things: z.array(thingSchema).max(MOST_THINGS.things) })
  .refine((file) => new Set(file.things.map((t) => t.id)).size === file.things.length, 'two things share an id')
export type Things = z.infer<typeof thingsSchema>
