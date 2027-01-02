/** `money/setup.json` as a form. Setup and Planning each edit their part of the same file. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { savingKey } from '../../domains/money/assemble.ts'
import { loansOf } from '../../domains/money/loans.ts'
import { planFor } from '../../domains/money/plan.ts'
import type { Category } from '../../domains/money/categories.ts'
import { DEFAULT_BUDGET } from '../../domains/money/schemas.ts'
import type { Share } from '../../domains/money/plan.ts'
import type { Commitment, Loans, Plan, PlanViewData, Records, Setup as SetupData } from '../shared.ts'
import { linkFor } from './components/AccountInput.tsx'
import type { PayRow } from './components/PayAndWork.tsx'
import { api } from './api.ts'
import { amount, show, slug } from './form.ts'
import { monthLabel } from './format.ts'
import { useAutosave } from './useAutosave.ts'

export type Kind = Commitment['kind']

export interface Row {
  key: string
  id: string
  kind: Kind
  name: string
  amount: string
  card: string
  /** Empty means every month. */
  months: number[]
  dueDay: string
  ends: string
  /** Installments only: who it is owed to. Empty means not said. */
  lender: string
  /** The month of the first payment: how far along an installment is, or when a bill begins. Empty means not said. */
  started: string
  /** Installments only: what it cost at the shop, or was borrowed, for what it costs on top. Empty means not said. */
  price: string
  /** Installments paid off early; carried through untouched unless the Loans screen sets or clears it. */
  settled?: Commitment['settled']
  /** Earlier usual amounts, carried through untouched. */
  was?: Commitment['was']
  variable: boolean
  active: boolean
  /** Undefined means the default for its kind. */
  auto: boolean | undefined
  /** False for a bill that is not a utility. */
  utility?: boolean
  /** Need or want when the user said so; undefined means the default for its kind. */
  share?: Share
  /** Who it is paid for, when it is for someone else. Empty means it is yours. */
  forWho: string
  /** What they usually give back each time. */
  back: string
}

export interface EverydayRow {
  key: string
  id: string
  name: string
  amount: string
  category: Category
  card: string
  /** Need or want when the user said so; undefined means the default for its category. */
  share?: Share
}

export interface CommuteRow {
  key: string
  id: string
  name: string
  monthly: string
  perDay: string
  card: string
  /** Key of the payment that carries its monthly part, whose name, price and card it follows. Empty when it is only an estimate. */
  bill: string
}

export interface CommuteForm {
  days: string
  /** Key of the chosen row; empty means none counted. */
  chosen: string
  chosenOn: string
  options: CommuteRow[]
}

export interface MoneyForm {
  payday: string
  pay: PayRow[]
  savings: { key: string; name: string; amount: string; goal: string }[]
  cards: { key: string; id: string; name: string; statementDay: string; dueDay: string }[]
  rows: Row[]
  everyday: EverydayRow[]
  budget: { needs: string; wants: string; savings: string }
  commute: CommuteForm
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

const toMoney = (setup: SetupData | null, accounts: Records['accounts']): MoneyForm => ({
  payday: show(setup?.payday),
  budget: {
    needs: show(setup?.budget.needs ?? DEFAULT_BUDGET.needs),
    wants: show(setup?.budget.wants ?? DEFAULT_BUDGET.wants),
    savings: show(setup?.budget.savings ?? DEFAULT_BUDGET.savings),
  },
  pay: [...(setup?.pay ?? [])]
    .sort((a, b) => b.from.localeCompare(a.from))
    .map((p) => ({ key: p.from, from: p.from, net: show(p.net_rm), gross: show(p.gross_rm), reason: p.reason ?? '', check: p.check_month ?? false })),
  savings: (setup?.savings_plan ?? []).map((s, i) => ({ key: `s${i}`, name: s.name, amount: show(s.amount_rm), goal: linkFor(s.name, s.account_id, accounts) })),
  cards: (setup?.cards ?? []).map((c) => ({ key: c.id, id: c.id, name: c.name, statementDay: show(c.statement_day), dueDay: show(c.due_day) })),
  rows: (setup?.commitments ?? []).map((c) => ({
    key: c.id,
    id: c.id,
    kind: c.kind,
    name: c.name,
    amount: show(c.amount_rm),
    card: c.card_id ?? '',
    months: c.due_months ?? [],
    dueDay: show(c.due_day),
    ends: c.ends ?? '',
    lender: c.lender ?? '',
    started: c.started ?? '',
    price: show(c.price_rm),
    settled: c.settled,
    was: c.was,
    variable: c.variable,
    active: c.active,
    auto: c.auto,
    utility: c.utility,
    share: c.share,
    forWho: c.for_someone?.who ?? '',
    back: show(c.for_someone?.back_rm || undefined),
  })),
  everyday: (setup?.everyday ?? []).map((e) => ({ key: `e-${e.id}`, id: e.id, name: e.name, amount: show(e.amount_rm), category: e.category, card: e.card_id ?? '', share: e.share })),
  commute: {
    days: show(setup?.commute?.days_per_week ?? 3),
    chosen: setup?.commute?.chosen ? `c-${setup.commute.chosen}` : '',
    chosenOn: setup?.commute?.chosen_on ?? '',
    options: (setup?.commute?.options ?? []).map((o) => ({ key: `c-${o.id}`, id: o.id, name: o.name, monthly: show(o.monthly_rm || undefined), perDay: show(o.per_day_rm || undefined), card: o.card_id ?? '', bill: setup?.commitments.some((c) => c.id === o.bill_id) ? o.bill_id! : '' })),
  },
})

/** A way to the office that is paid as a bill follows that bill, wherever it was edited. A bill that was removed leaves its last price behind. */
function followBills(form: MoneyForm): MoneyForm {
  if (!form.commute.options.some((o) => o.bill)) return form
  const options = form.commute.options.map((o) => {
    if (!o.bill) return o
    const bill = form.rows.find((r) => r.key === o.bill)
    return bill ? { ...o, name: bill.name, monthly: bill.amount, card: bill.card } : { ...o, bill: '' }
  })
  return { ...form, commute: { ...form.commute, options } }
}

/** Office days and the ways there. Nothing is written until a way has a name. */
function toCommute(
  form: CommuteForm,
  cards: { key: string; id: string }[],
  idFor: (key: string, id: string, name: string) => string,
  /** The saved payment behind a form row, if it could be saved. */
  billOf: (rowKey: string) => Commitment | undefined,
): SetupData['commute'] {
  const named = form.options.filter((o) => o.name.trim())
  if (named.length === 0) return undefined
  const days = amount(form.days, 'Office days a week')
  if (days === undefined || !Number.isInteger(days) || days > 7) throw new Error('Office days a week: a whole number from 0 to 7.')
  const options = named.map((o) => {
    const name = o.name.trim()
    const card = cards.find((c) => c.key === o.card)?.id
    const bill = o.bill ? billOf(o.bill) : undefined
    return {
      id: idFor(o.key, o.id, name),
      name,
      monthly_rm: bill ? bill.amount_rm : (amount(o.monthly, `${name} each month`) ?? 0),
      per_day_rm: amount(o.perDay, `${name} each office day`) ?? 0,
      ...(card ? { card_id: card } : {}),
      ...(bill ? { bill_id: bill.id } : {}),
    }
  })
  const chosen = options[named.findIndex((o) => o.key === form.chosen)]
  return {
    days_per_week: days,
    options,
    ...(chosen ? { chosen: chosen.id, ...(form.chosenOn ? { chosen_on: form.chosenOn } : {}) } : {}),
  }
}

function dayOfMonth(text: string, what: string): number | undefined {
  const day = amount(text, what)
  if (day !== undefined && (!Number.isInteger(day) || day < 1 || day > 31)) throw new Error(`${what}: a day from 1 to 31.`)
  return day
}

/** Two lines for one place would share a tick, so only one is allowed. */
function onePerAccount(rows: MoneyForm['savings']) {
  const seen = new Set<string>()
  for (const row of rows) {
    if (!row.name.trim() || !row.amount.trim()) continue
    const id = savingKey({ name: row.name.trim(), account_id: row.goal || undefined })
    if (seen.has(id)) throw new Error(`${row.name.trim()} is listed twice. Keep one line for it.`)
    seen.add(id)
  }
  return rows
}

/**
 * Blank rows are ignored. A new row keeps the id it gets here, even if renamed later.
 * A payment that cannot be saved yet keeps its last saved form, so it does not hold back the rest;
 * `problem` says what is wrong with the first one.
 */
function toSetup(form: MoneyForm, ids: Map<string, string>, before: SetupData | null): { value: SetupData; problem?: string } {
  let problem: string | undefined
  const taken = new Set([...form.rows.map((r) => r.id), ...form.cards.map((c) => c.id), ...form.everyday.map((e) => e.id), ...form.commute.options.map((o) => o.id), ...ids.values()].filter(Boolean))
  const idFor = (rowKey: string, existing: string, name: string) => {
    const id = existing || ids.get(rowKey) || slug(name, taken)
    ids.set(rowKey, id)
    return id
  }
  const cards = form.cards
    .filter((c) => c.name.trim())
    .map((c) => {
      const name = c.name.trim()
      const statement = dayOfMonth(c.statementDay, `${name} statement day`)
      const due = dayOfMonth(c.dueDay, `${name} due day`)
      return {
        key: c.key,
        id: idFor(c.key, c.id, c.name),
        name,
        ...(statement === undefined ? {} : { statement_day: statement }),
        ...(due === undefined ? {} : { due_day: due }),
      }
    })
  const payday = amount(form.payday, 'Payday')
  if (payday !== undefined && (!Number.isInteger(payday) || payday < 1 || payday > 31)) throw new Error('Payday is a day of the month, 1 to 31.')

  const share = (text: string, what: string) => amount(text, what) ?? 0
  const budget = {
    needs: share(form.budget.needs, 'Needs %'),
    wants: share(form.budget.wants, 'Wants %'),
    savings: share(form.budget.savings, 'Savings %'),
  }
  const total = budget.needs + budget.wants + budget.savings
  if (total !== 100) throw new Error(`The budget split adds up to ${total}%, not 100%.`)

  const toCommitment = (row: Row): Commitment => {
    const name = row.name.trim()
    if (!name) throw new Error('One payment still needs a name.')
    const value = amount(row.amount, name)
    if (value === undefined && !row.variable) throw new Error(`${name} still needs an amount.`)
    if (row.ends && !MONTH.test(row.ends)) throw new Error(`${name}: choose the month of the last payment.`)
    if (row.started && !MONTH.test(row.started)) throw new Error(`${name}: choose the month of the first payment.`)
    // One paid off before its first instalment ends before it starts, and that is right.
    if (row.started && row.ends && row.started > row.ends && !row.settled) throw new Error(`${name}: the first payment comes after the last.`)
    const price = amount(row.price, `${name} price`)
    const day = amount(row.dueDay, `${name} due day`)
    if (day !== undefined && (!Number.isInteger(day) || day < 1 || day > 31)) throw new Error(`${name}: the due day is 1 to 31.`)
    const card = cards.find((c) => c.key === row.card)?.id
    const back = row.forWho.trim() ? amount(row.back, `${name}: what comes back`) : undefined
    if (back !== undefined && value !== undefined && back > value) throw new Error(`${name}: more comes back than is paid.`)
    return {
      id: idFor(row.key, row.id, name),
      name,
      kind: row.kind,
      amount_rm: value ?? 0,
      ...(row.months.length ? { due_months: [...row.months].sort((a, b) => a - b) } : {}),
      ...(day === undefined ? {} : { due_day: day }),
      ...(card ? { card_id: card } : {}),
      ...(row.kind === 'installment' && row.ends ? { ends: row.ends } : {}),
      ...(row.kind === 'installment' && row.lender.trim() ? { lender: row.lender.trim() } : {}),
      ...(row.started ? { started: row.started } : {}),
      ...(row.kind === 'installment' && price !== undefined ? { price_rm: price } : {}),
      ...(row.kind === 'installment' && row.settled ? { settled: row.settled } : {}),
      ...(row.was ? { was: row.was } : {}),
      variable: row.variable,
      active: row.active,
      ...(card && row.auto !== undefined ? { auto: row.auto } : {}),
      ...(row.kind === 'bill' && row.utility === false ? { utility: false } : {}),
      ...(row.share ? { share: row.share } : {}),
      ...(row.forWho.trim() ? { for_someone: { who: row.forWho.trim(), back_rm: back ?? 0 } } : {}),
    }
  }

  const commitments = form.rows
    .filter((row) => row.name.trim() || row.amount.trim())
    .flatMap((row) => {
      try {
        return [toCommitment(row)]
      } catch (reason) {
        problem ??= (reason as Error).message
        return before?.commitments.filter((c) => c.id === (row.id || ids.get(row.key))) ?? []
      }
    })
  const billOf = (rowKey: string) => {
    const id = form.rows.find((r) => r.key === rowKey)?.id || ids.get(rowKey)
    return commitments.find((c) => c.id === id)
  }
  const commute = toCommute(form.commute, cards, idFor, billOf)

  const value: SetupData = {
    schema_version: 1,
    budget,
    pay: form.pay
      .filter((p) => !(p.fresh && !p.net.trim() && !p.gross.trim()))
      .map((p) => {
        if (!MONTH.test(p.from)) throw new Error('Each pay change needs the month it started.')
        const net = amount(p.net, 'Take-home pay')
        if (net === undefined) throw new Error(`Pay from ${monthLabel(p.from)} needs a take-home amount.`)
        const gross = amount(p.gross, 'Gross pay')
        return {
          from: p.from,
          net_rm: net,
          ...(gross === undefined ? {} : { gross_rm: gross }),
          ...(p.reason ? { reason: p.reason } : {}),
          ...(p.check ? { check_month: true } : {}),
        }
      }),
    ...(payday === undefined ? {} : { payday }),
    savings_plan: onePerAccount(form.savings).flatMap((s) => {
      const value = amount(s.amount, s.name || 'Savings')
      return s.name.trim() && value !== undefined ? [{ name: s.name.trim(), amount_rm: value, ...(s.goal ? { account_id: s.goal } : {}) }] : []
    }),
    cards: cards.map((c) => ({ id: c.id, name: c.name, statement_day: c.statement_day, due_day: c.due_day })),
    commitments,
    everyday: form.everyday
      // A line still being typed for the first time waits until it has both.
      .filter((row) => row.id || ids.has(row.key) || (row.name.trim() && row.amount.trim()))
      .map((row) => {
        const name = row.name.trim()
        if (!name) throw new Error('One everyday line still needs a name.')
        const value = amount(row.amount, name)
        if (value === undefined) throw new Error(`${name} still needs an amount.`)
        const card = cards.find((c) => c.key === row.card)?.id
        return { id: idFor(row.key, row.id, name), name, amount_rm: value, category: row.category, ...(card ? { card_id: card } : {}), ...(row.share ? { share: row.share } : {}) }
      }),
    ...(commute ? { commute } : {}),
  }
  return { value, problem }
}

const NONE: Record<string, number> = {}

/** The save under way, so another screen does not read the file before it lands. */
let writing: Promise<unknown> = Promise.resolve()

async function saved() {
  let seen: Promise<unknown>
  do {
    // A screen being left saves its last edit just after the next one starts.
    await new Promise((resolve) => setTimeout(resolve, 0))
    seen = writing
    await seen.catch(() => undefined)
  } while (seen !== writing)
}

export function useSetupForm(month: string, onLoad?: (records: Records) => void) {
  const [money, setMoney] = useState<MoneyForm>()
  const [plan, setPlan] = useState<Plan | null>(null)
  const [planView, setPlanView] = useState<PlanViewData>()
  const [loans, setLoans] = useState<Loans | null>(null)
  const [loansView, setLoansView] = useState<PlanViewData>()
  const [accounts, setAccounts] = useState<Records['accounts']>([])
  /** The setup as typed, which may be ahead of what is saved. A half-typed amount keeps the last good one. */
  const [draft, setDraft] = useState<SetupData | null>(null)
  const [events, setEvents] = useState<NonNullable<Records['goals']>['events']>([])
  const [error, setError] = useState<string>()
  /** Amounts typed on This month for the month shown. */
  const [typed, setTyped] = useState<Record<string, number>>(NONE)
  const version = useRef<string | null>(null)
  const goalsVersion = useRef<string | null>(null)
  /** As last loaded or saved. */
  const before = useRef<SetupData | null>(null)
  const ids = useRef(new Map<string, string>())
  const loaded = useRef(onLoad)

  useEffect(() => {
    saved()
      .then(() => api<Records>('records', { month }))
      .then((records) => {
        version.current = records.setupVersion
        before.current = records.setup
        setPlan(records.plan)
        setTyped(records.log?.amounts ?? NONE)
        setPlanView(records.planView)
        setLoans(records.loans)
        setLoansView(records.loansView)
        setAccounts(records.accounts)
        setDraft(records.setup)
        setEvents(records.goals?.events ?? [])
        goalsVersion.current = records.goalsVersion
        setMoney(toMoney(records.setup, records.accounts))
        loaded.current?.(records)
      })
      .catch((reason: Error) => setError(reason.message))
  }, [month])

  const { status, queue, flush } = useAutosave<MoneyForm>(async (form) => {
    const { value, problem } = toSetup(form, ids.current, before.current)
    const request = api<{ version: string; plan: Plan | null; planView: PlanViewData | null; loans: Loans | null; loansView: PlanViewData | null }>('setup', { method: 'PUT', month, body: { value, version: version.current } })
    writing = request
    const result = await request
    version.current = result.version
    before.current = value
    setPlan(result.plan)
    if (result.planView) setPlanView(result.planView)
    setLoans(result.loans)
    if (result.loansView) setLoansView(result.loansView)
    // New rows now have ids; keep them so their plan details show.
    const withId = <T extends { key: string; id: string }>(row: T) => (row.id ? row : { ...row, id: ids.current.get(row.key) ?? '' })
    setMoney((now) => now && { ...now, rows: now.rows.map(withId), everyday: now.everyday.map(withId), commute: { ...now.commute, options: now.commute.options.map(withId) } })
    // The rest is saved; this one is still waiting.
    if (problem) throw new Error(problem)
  })

  const change = (next: Partial<MoneyForm>) => {
    const updated = followBills({ ...money!, ...next })
    setMoney(updated)
    queue(updated)
    try {
      // A copy of the ids: working it out must not settle a new row's id.
      setDraft(toSetup(updated, new Map(ids.current), before.current).value)
    } catch {
      // Not readable yet; the save says why.
    }
  }

  /** The plan of what is typed, worked out here so it moves with each key. */
  const live = useMemo(
    () => (draft && planFor(draft, month, Object.values(plan?.cards ?? {}).flatMap((c) => (c.last ? [c.last] : [])), typed)),
    [draft, month, plan, typed],
  )

  const liveLoans = useMemo(() => draft && loansOf(draft, month, planFor(draft, month, [], typed)), [draft, month, typed])

  /** Fills the form from a whole setup, as when a tried change is kept. Returns what puts the old form back. */
  const replace = (next: SetupData) => {
    const old = money!
    change(toMoney(next, accounts))
    return () => change(old)
  }

  /** Tries a save again after a refusal, with the form as it is now. */
  const retry = () => {
    queue(money!)
    void flush()
  }

  /** Only Claude's view has changed on disk; the form is left as it is. */
  const reloadView = () => api<Records>('records', { month }).then((records) => setPlanView(records.planView))
  const reloadLoansView = () => api<Records>('records', { month }).then((records) => setLoansView(records.loansView))

  /** Saves the dated costs, which live beside the goals and not in the setup. */
  const saveDates = async (next: typeof events) => {
    const result = await api<{ version: string; events: typeof events }>('events', { method: 'PUT', body: { events: next, version: goalsVersion.current } })
    goalsVersion.current = result.version
    setEvents(result.events)
  }

  return { money, change, replace, retry, setup: draft, live, liveLoans, typed, events, saveDates, status, plan, planView, reloadView, loans, loansView, reloadLoansView, accounts, error }
}
