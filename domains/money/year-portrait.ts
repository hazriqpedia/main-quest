/**
 * What a year of records says about the person: how the cards are used, how money is spent and how bills
 * are paid. Every line is worked out, says the figures it stands on, and is left out when there is too
 * little to go on or when chance could explain it (docs/data-science.md). Pure. Integer sen.
 */
import { addMonths } from '../../core/month.ts'
import { everyday, type CardYear, type YearStatement } from './card-year.ts'
import { rm } from './funfacts.ts'
import { SMALL_SEN } from './habits.ts'
import { TAP } from './regular.ts'
import { isShop, shopKey } from './shop.ts'

export interface Trait {
  id: string
  title: string
  /** The figures behind the title. */
  text: string
  /** 0 to 100, for a bar, when the line is about a share. */
  share_pct?: number
}
export interface Lens<Id extends string = 'cards' | 'spending' | 'paying'> {
  id: Id
  traits: Trait[]
}

export interface PortraitInput {
  year: number
  /** What was bought in the year. */
  bought: { date: string; merchant: string; amountSen: number }[]
  cards: CardYear | null
  statements: YearStatement[]
  /** Day of the month pay arrives. */
  payday: number | null
}

const EACH = 3
const BUYS_FROM = 100
const STATEMENTS_FROM = 6
const CYCLES_FROM = 6
/** Above this a buy is a one-off, and says nothing of a week. */
const ONE_OFF_SEN = 50_000
const FIRST_DAYS = 14
const DAY = 86_400_000

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)
const sen = (value: number) => Math.round(value * 100)
const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1]!
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`
const at = (date: string) => Date.parse(date)

/** Of every way to flip the signs, how many are as lopsided: whether a difference seen again and again is more than chance. */
function byChance(gaps: number[]): number {
  const seen = Math.abs(sum(gaps))
  let asFar = 0
  for (let flips = 0; flips < 2 ** gaps.length; flips++) if (Math.abs(sum(gaps.map((g, i) => ((flips >> i) & 1 ? -g : g)))) >= seen) asFar += 1
  return asFar / 2 ** gaps.length
}

/** Everyday card buying in the two weeks after pay, against the rest of the month. */
export function afterPay(buys: { date: string; amount_sen: number }[], payday: number): { cycles: number; share_pct: number; even_pct: number; real: boolean } | null {
  const dates = buys.map((b) => b.date).sort()
  if (dates.length === 0) return null
  const cycles: { first: number; all: number; days: number }[] = []
  const start = (month: string) => `${month}-${String(Math.min(payday, 28)).padStart(2, '0')}`
  for (let month = dates[0]!.slice(0, 7); ; month = addMonths(month, 1)) {
    const [from, to] = [start(month), start(addMonths(month, 1))]
    // Only months of pay the statements cover from end to end.
    if (at(to) > at(dates.at(-1)!) + DAY) break
    if (from < dates[0]!) continue
    const inside = buys.filter((b) => b.date >= from && b.date < to && b.amount_sen < ONE_OFF_SEN)
    cycles.push({ first: sum(inside.filter((b) => at(b.date) - at(from) < FIRST_DAYS * DAY).map((b) => b.amount_sen)), all: sum(inside.map((b) => b.amount_sen)), days: Math.round((at(to) - at(from)) / DAY) })
  }
  const used = cycles.filter((c) => c.all > 0)
  if (used.length < CYCLES_FROM) return null
  return {
    cycles: used.length,
    share_pct: pct(sum(used.map((c) => c.first)), sum(used.map((c) => c.all))),
    even_pct: pct(FIRST_DAYS * used.length, sum(used.map((c) => c.days))),
    real: byChance(used.map((c) => c.first / c.all - FIRST_DAYS / c.days)) <= 0.1,
  }
}

/** As strong as the difference is, and no stronger. */
function paydayTitle({ real, share_pct, even_pct }: NonNullable<ReturnType<typeof afterPay>>): string {
  if (!real) return 'Payday does not change you'
  const much = Math.abs(share_pct - even_pct) >= 10
  if (share_pct > even_pct) return much ? 'Payday loosens your purse' : 'A little quicker after payday'
  return much ? 'You spend late in the month' : 'A little slower after payday'
}

function onCards({ cards, statements }: PortraitInput): Trait[] {
  if (!cards || cards.statements < STATEMENTS_FROM) return []
  const traits: Trait[] = []
  const { trend } = cards
  if (trend) {
    traits.push({
      id: 'you-pace',
      title: !trend.real ? 'You keep a steady pace' : trend.last_sen > trend.first_sen ? 'Your pace is picking up' : 'You are easing off',
      text: `Everyday card buying was about ${rm(trend.first_sen)} a statement at first and ${rm(trend.last_sen)} later${trend.real ? ', more than ordinary ups and downs' : '. The swings between are ordinary'}.`,
    })
  }
  const fixed = pct(sum(cards.kinds.filter((k) => ['bills', 'later', 'instalments'].includes(k.id)).map((k) => k.total_sen)), cards.charged.total_sen)
  traits.push({ id: 'you-decided', title: fixed >= 33 ? 'Much is decided before the month starts' : 'Most of it is still your choice', text: `Of every RM 100 on your cards, RM ${fixed} was bills, pay later and instalments.`, share_pct: fixed })
  const buys = statements.flatMap(everyday)
  const taps = pct(buys.filter((b) => TAP.test(b.description)).length, buys.length)
  if (buys.length >= BUYS_FROM && taps >= 60) traits.push({ id: 'you-phone', title: 'Your phone is your wallet', text: `${taps} of every 100 card buys were a tap of the phone, not the card.`, share_pct: taps })
  const main = [...cards.cards].sort((a, b) => b.total_sen - a.total_sen)[0]!
  const most = pct(main.total_sen, cards.charged.total_sen)
  if (cards.cards.length > 1 && most >= 75) traits.push({ id: 'you-main', title: `${main.name} does the work`, text: `It took ${most}% of everything charged.`, share_pct: most })
  return traits
}

function onSpending({ bought, statements, payday }: PortraitInput): Trait[] {
  const traits: Trait[] = []
  const buys = bought.filter((b) => b.amountSen > 0)
  const total = sum(buys.map((b) => b.amountSen))
  if (buys.length >= BUYS_FROM) {
    const top = Math.round(buys.length / 10)
    const large = pct(sum(buys.map((b) => b.amountSen).sort((a, b) => b - a).slice(0, top)), total)
    const small = buys.filter((b) => b.amountSen < SMALL_SEN)
    const smallShare = pct(sum(small.map((b) => b.amountSen)), total)
    traits.push({
      id: 'you-big',
      title: large >= 40 ? 'The big buys decide your year' : 'Your money goes in many small steps',
      text: `Your ${top} largest buys took ${large}% of the money. The ${small.length} under RM${SMALL_SEN / 100} took ${smallShare}%.`,
      share_pct: large,
    })
    const visits = new Map<string, number>()
    for (const b of buys) if (isShop(b.merchant)) visits.set(shopKey(b.merchant), (visits.get(shopKey(b.merchant)) ?? 0) + 1)
    const counts = [...visits.values()].sort((a, b) => b - a)
    const once = counts.filter((n) => n === 1).length
    const regular = pct(sum(counts.slice(0, 10)), sum(counts))
    if (counts.length > 20) {
      traits.push({
        id: 'you-shops',
        title: regular >= 50 ? 'You know what you like' : regular >= 25 ? 'A regular who still explores' : 'Always somewhere new',
        text: `Ten places had ${regular}% of your visits. Of ${counts.length} places in all, you tried ${once} just once.`,
        share_pct: regular,
      })
    }
  }
  const pay = payday === null ? null : afterPay(statements.flatMap(everyday), payday)
  // "No difference" is only said when the share is near even too, not just unproven.
  if (pay && (pay.real || Math.abs(pay.share_pct - pay.even_pct) <= 5)) {
    traits.push({
      id: 'you-payday',
      title: paydayTitle(pay),
      text: `The two weeks after pay held ${pay.share_pct}% of everyday card buying over ${pay.cycles} months. An even share is ${pay.even_pct}%.`,
      share_pct: pay.share_pct,
    })
  }
  return traits
}

function onPaying({ cards, statements, payday, year }: PortraitInput): Trait[] {
  if (!cards) return []
  const traits: Trait[] = []
  // What was paid shows on the next statement of the same card.
  const paid = statements.filter((s) => s.month.startsWith(`${year}-`)).flatMap((s) => {
    const next = statements.find((n) => n.card_id === s.card_id && n.month === addMonths(s.month, 1) && n.month.startsWith(`${year}-`))
    const first = next?.statement.lines.filter((l) => l.kind === 'payment').sort((a, b) => a.date.localeCompare(b.date))[0]
    return first ? [{ card: s.card, due: sen(s.statement.total_due_rm), paid: -sen(first.amount_rm), on: Number(first.date.slice(8)) }] : []
  })
  if (cards.paid.checked >= STATEMENTS_FROM) {
    const { checked, in_full } = cards.paid
    const onPayday = payday === null ? 0 : paid.filter((p) => p.on === payday).length
    traits.push({
      id: 'you-full',
      title: in_full === checked ? 'You clear your cards every time' : pct(in_full, checked) >= 80 ? 'You nearly always clear your cards' : 'The card is sometimes a loan',
      text: `${in_full} of ${checked} statements were paid in full${onPayday * 2 > paid.length ? `, ${onPayday} of them on the ${ordinal(payday!)}, your payday` : ''}.`,
      share_pct: pct(in_full, checked),
    })
  }
  const owing = cards.months.map((_, i) => sum(cards.kinds.filter((k) => k.id === 'later' || k.id === 'instalments').map((k) => k.months[i] ?? 0))).filter((_, i) => cards.charged.months[i] !== null)
  const busy = owing.filter((v) => v > 0)
  if (owing.length >= STATEMENTS_FROM && busy.length * 2 > owing.length) {
    traits.push({
      id: 'you-owing',
      title: busy.length === owing.length ? 'There is always something being paid off' : 'There is often something being paid off',
      text: `${busy.length} of ${owing.length} months had an instalment or a pay later repayment on a card, usually about ${rm(median(busy))}.`,
      share_pct: pct(busy.length, owing.length),
    })
  }
  const names = [...new Set(paid.map((p) => p.card))]
  const habit = (card: string, is: (p: (typeof paid)[number]) => boolean) => {
    const own = paid.filter((p) => p.card === card)
    return own.length >= STATEMENTS_FROM && own.filter(is).length / own.length >= 0.9
  }
  const up = names.filter((n) => habit(n, (p) => p.paid % 10_000 === 0 && p.paid > p.due && p.paid - p.due < 10_000))
  const exact = names.filter((n) => habit(n, (p) => p.paid === p.due))
  if (up.length) traits.push({ id: 'you-round', title: 'You round up', text: `${up.join(' and ')} got the next full hundred nearly every time${exact.length ? `. ${exact.join(' and ')} got the exact sen` : ''}.` })
  return traits
}

/** Only the lenses with something to say, at most three lines each. */
export function portrait(input: PortraitInput): Lens[] {
  return ([['cards', onCards], ['spending', onSpending], ['paying', onPaying]] as const)
    .map(([id, of]) => ({ id, traits: of(input).slice(0, EACH) }))
    .filter((lens) => lens.traits.length > 0)
}
