/** Coffee: bags bought for home, and cups at cafés. No disk code here, so the screen can use it. */
import { z } from 'zod'
import { HIDDEN_CHARACTERS } from '../money/schemas.ts'

export const ROASTS = ['light', 'medium-light', 'medium', 'medium-dark', 'dark'] as const
export type Roast = (typeof ROASTS)[number]
export const MADE_FOR = ['espresso', 'filter', 'both'] as const
export type MadeFor = (typeof MADE_FOR)[number]
/** For a bag: buy again, fine, not for me. For a cup at a café: have again. */
export const ANSWERS = ['again', 'fine', 'no'] as const
export type Answer = (typeof ANSWERS)[number]
export const TASTES = ['Fruity', 'Berry', 'Citrus', 'Floral', 'Sweet', 'Caramel', 'Chocolate', 'Nutty', 'Spicy', 'Roasted', 'Earthy', 'Sour', 'Bitter'] as const

/** The limits of the saved files, so a screen offers nothing that would not save. */
export const MOST_COFFEE = { line: 120, note: 500, tastes: 20, brews: 500, cups: 20_000, grams: 20_000, rm: 20_000 }
export const GRAMS_PER_CUP = { usual: 19, least: 5, most: 40 }

const plain = (max: number) => z.string().trim().min(1).max(max).refine((text) => !new RegExp(HIDDEN_CHARACTERS, 'u').test(text), 'has characters that cannot be shown')
const line = plain(MOST_COFFEE.line)
const note = plain(MOST_COFFEE.note)
const tastes = z.array(plain(40)).max(MOST_COFFEE.tastes)
const rm = z.number().positive().max(MOST_COFFEE.rm)
const part = (prefix: string) => z.string().regex(new RegExp(`^${prefix}-[a-z0-9-]{1,60}$`), 'has an id this app does not accept')
/** Ids become file names, and `b-` keeps one apart from `cafes` and a year in the address. */
export const bagIdSchema = part('b')
const gramsPerCup = z.number().min(GRAMS_PER_CUP.least).max(GRAMS_PER_CUP.most)

/** A web address the user can open. Anything else, such as `javascript:`, is refused. */
export const linkSchema = z.string().trim().max(2000).refine((text) => {
  if (/\s/.test(text) || new RegExp(HIDDEN_CHARACTERS, 'u').test(text)) return false
  try {
    const url = new URL(text)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
  } catch {
    return false
  }
}, 'is not a web address that starts with https://')

/** A shop's address without what follows an order around. Null when it is not one the app would keep. */
export function cleanLink(text: string): string | null {
  const typed = text.trim()
  const whole = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`
  if (!linkSchema.safeParse(whole).success) return null
  const url = new URL(whole)
  url.hash = ''
  for (const key of [...url.searchParams.keys()]) if (!['variant', 'id'].includes(key)) url.searchParams.delete(key)
  return url.hostname.includes('.') ? url.href : null
}

/** The last answer, and the earlier ones with their days. */
const verdictSchema = z.strictObject({
  answer: z.enum(ANSWERS),
  on: z.iso.date(),
  why: note.optional(),
  was: z.array(z.strictObject({ answer: z.enum(ANSWERS), on: z.iso.date(), why: note.optional() })).max(50).optional(),
})
export type Verdict = z.infer<typeof verdictSchema>

const brewSchema = z.strictObject({
  id: part('w'),
  on: z.iso.date(),
  method: line.optional(),
  grams_in: z.number().positive().max(500).optional(),
  grams_out: z.number().positive().max(5000).optional(),
  seconds: z.number().int().positive().max(172_800).optional(),
  grind: line.optional(),
  heat_c: z.number().min(0).max(100).optional(),
  rating: z.number().int().min(1).max(5).optional(),
  note: note.optional(),
})
export type Brew = z.infer<typeof brewSchema>

/** One bag (`coffee/bags/<id>.json`). What it comes to is worked out in `coffee.ts`, never kept. */
export const bagSchema = z
  .strictObject({
    schema_version: z.literal(1),
    id: bagIdSchema,
    /** The same for every bag of one coffee, so bought three times is still one coffee. */
    coffee_id: part('c'),
    name: line,
    grams: z.number().positive().max(MOST_COFFEE.grams),
    /** What was paid, delivery included. Absent is not known, never nothing. */
    price_rm: rm.optional(),
    gift: z.literal(true).optional(),
    bought_on: z.iso.date(),
    where: z.enum(['online', 'shop']).optional(),
    shop: line.optional(),
    link: linkSchema.optional(),
    roaster: line.optional(),
    country: line.optional(),
    region: line.optional(),
    /** Apart from the region: the git guard looks for a farm, and a region is an ordinary word. */
    farm: line.optional(),
    variety: line.optional(),
    process: line.optional(),
    height: line.optional(),
    roast: z.enum(ROASTS).optional(),
    made_for: z.enum(MADE_FOR).optional(),
    roasted_on: z.iso.date().optional(),
    /** What the packet says it tastes of. What the user tasted is in `tastes`. */
    says: tastes.optional(),
    opened_on: z.iso.date().optional(),
    finished_on: z.iso.date().optional(),
    /** Set when it is finished, so a later habit never changes how many cups it was. */
    grams_per_cup: gramsPerCup.optional(),
    verdict: verdictSchema.optional(),
    tastes: tastes.optional(),
    brews: z.array(brewSchema).max(MOST_COFFEE.brews),
  })
  .superRefine((bag, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (bag.gift && bag.price_rm !== undefined) issue('a gift has no price')
    if (bag.opened_on && bag.opened_on < bag.bought_on) issue('it was opened before it was bought')
    if (bag.finished_on && bag.finished_on < (bag.opened_on ?? bag.bought_on)) issue('it was finished before it was opened or bought')
    if ((bag.finished_on === undefined) !== (bag.grams_per_cup === undefined)) issue('a finished bag keeps its grams per cup, and only a finished one')
    if (new Set(bag.brews.map((b) => b.id)).size !== bag.brews.length) issue('two brews share an id')
  })
export type Bag = z.infer<typeof bagSchema>

const cupSchema = z.strictObject({
  id: part('k'),
  on: z.iso.date(),
  drink: line,
  cafe: line.optional(),
  price_rm: rm.optional(),
  verdict: verdictSchema.optional(),
  tastes: tastes.optional(),
  note: note.optional(),
})
export type Cup = z.infer<typeof cupSchema>

/** Cups at cafés (`coffee/cafes.json`), as written down: never a count of every cup. */
export const cafesSchema = z
  .strictObject({ schema_version: z.literal(1), cups: z.array(cupSchema).max(MOST_COFFEE.cups) })
  .refine((file) => new Set(file.cups.map((c) => c.id)).size === file.cups.length, 'two cups share an id')
export type Cafes = z.infer<typeof cafesSchema>

/** `coffee/settings.json`: coffee in a cup at home, by the day it changed. */
export const coffeeSettingsSchema = z
  .strictObject({ schema_version: z.literal(1), grams_per_cup: z.array(z.strictObject({ from: z.iso.date(), grams: gramsPerCup })).max(500) })
  .refine((file) => new Set(file.grams_per_cup.map((g) => g.from)).size === file.grams_per_cup.length, 'two changes share a day')
export type CoffeeSettings = z.infer<typeof coffeeSettingsSchema>
