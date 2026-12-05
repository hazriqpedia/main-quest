/** `money/setup.json` as a form. Setup and Planning each edit their part of the same file. */
import { useEffect, useRef, useState } from 'react'
import { savingKey } from '../../domains/money/assemble.ts'
import type { Category } from '../../domains/money/categories.ts'
import { DEFAULT_BUDGET } from '../../domains/money/schemas.ts'
import type { Commitment, Loans, Plan, PlanViewData, Records, Setup as SetupData } from '../shared.ts'
import { linkFor } from './components/AccountInput.tsx'
import type { PayRow } from './components/WorkAndPay.tsx'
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
  /** Installments only: the month of the first payment, for how far along it is. Empty means not said. */
  started: string
  /** Installments only: what it cost at the shop, or was borrowed, for what it costs on top. Empty means not said. */
  price: string
  variable: boolean
  active: boolean
  /** Undefined means the default for its kind. */
  auto: boolean | undefined
  /** False for a bill that is not a utility. */
  utility?: boolean
}

export interface EverydayRow {
  key: string
  id: string
  name: string
  amount: string
  category: Category
  card: string
}

export interface MoneyForm {
  payday: string
  pay: PayRow[]
  savings: { key: string; name: string; amount: string; goal: string }[]
  cards: { key: string; id: string; name: string; statementDay: string; dueDay: string }[]
  rows: Row[]
  everyday: EverydayRow[]
  budget: { needs: string; wants: string; savings: string }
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
    variable: c.variable,
    active: c.active,
    auto: c.auto,
    utility: c.utility,
  })),
  everyday: (setup?.everyday ?? []).map((e) => ({ key: `e-${e.id}`, id: e.id, name: e.name, amount: show(e.amount_rm), category: e.category, card: e.card_id ?? '' })),
})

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

/** Blank rows are ignored. A new row keeps the id it gets here, even if renamed later. */
function toSetup(form: MoneyForm, ids: Map<string, string>): SetupData {
  const taken = new Set([...form.rows.map((r) => r.id), ...form.cards.map((c) => c.id), ...form.everyday.map((e) => e.id), ...ids.values()].filter(Boolean))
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

  return {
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
    commitments: form.rows
      .filter((row) => row.name.trim() || row.amount.trim())
      .map((row) => {
        const name = row.name.trim()
        if (!name) throw new Error('One payment still needs a name.')
        const value = amount(row.amount, name)
        if (value === undefined && !row.variable) throw new Error(`${name} still needs an amount.`)
        if (row.ends && !MONTH.test(row.ends)) throw new Error(`${name}: choose the month of the last payment.`)
        if (row.started && !MONTH.test(row.started)) throw new Error(`${name}: choose the month of the first payment.`)
        if (row.started && row.ends && row.started > row.ends) throw new Error(`${name}: the first payment comes after the last.`)
        const price = amount(row.price, `${name} price`)
        const day = amount(row.dueDay, `${name} due day`)
        if (day !== undefined && (!Number.isInteger(day) || day < 1 || day > 31)) throw new Error(`${name}: the due day is 1 to 31.`)
        const card = cards.find((c) => c.key === row.card)?.id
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
          ...(row.kind === 'installment' && row.started ? { started: row.started } : {}),
          ...(row.kind === 'installment' && price !== undefined ? { price_rm: price } : {}),
          variable: row.variable,
          active: row.active,
          ...(card && row.auto !== undefined ? { auto: row.auto } : {}),
          ...(row.kind === 'bill' && row.utility === false ? { utility: false } : {}),
        }
      }),
    everyday: form.everyday
      // A line still being typed for the first time waits until it has both.
      .filter((row) => row.id || ids.has(row.key) || (row.name.trim() && row.amount.trim()))
      .map((row) => {
        const name = row.name.trim()
        if (!name) throw new Error('One everyday line still needs a name.')
        const value = amount(row.amount, name)
        if (value === undefined) throw new Error(`${name} still needs an amount.`)
        const card = cards.find((c) => c.key === row.card)?.id
        return { id: idFor(row.key, row.id, name), name, amount_rm: value, category: row.category, ...(card ? { card_id: card } : {}) }
      }),
  }
}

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
  const [error, setError] = useState<string>()
  const version = useRef<string | null>(null)
  const ids = useRef(new Map<string, string>())
  const loaded = useRef(onLoad)

  useEffect(() => {
    saved()
      .then(() => api<Records>('records', { month }))
      .then((records) => {
        version.current = records.setupVersion
        setPlan(records.plan)
        setPlanView(records.planView)
        setLoans(records.loans)
        setLoansView(records.loansView)
        setAccounts(records.accounts)
        setMoney(toMoney(records.setup, records.accounts))
        loaded.current?.(records)
      })
      .catch((reason: Error) => setError(reason.message))
  }, [month])

  const { status, queue } = useAutosave<MoneyForm>(async (form) => {
    const value = toSetup(form, ids.current)
    const request = api<{ version: string; plan: Plan | null; planView: PlanViewData | null; loans: Loans | null; loansView: PlanViewData | null }>('setup', { method: 'PUT', month, body: { value, version: version.current } })
    writing = request
    const result = await request
    version.current = result.version
    setPlan(result.plan)
    if (result.planView) setPlanView(result.planView)
    setLoans(result.loans)
    if (result.loansView) setLoansView(result.loansView)
    // New rows now have ids; keep them so their plan details show.
    const withId = <T extends { key: string; id: string }>(row: T) => (row.id ? row : { ...row, id: ids.current.get(row.key) ?? '' })
    setMoney((now) => now && { ...now, rows: now.rows.map(withId), everyday: now.everyday.map(withId) })
  })

  const change = (next: Partial<MoneyForm>) => {
    const updated = { ...money!, ...next }
    setMoney(updated)
    queue(updated)
  }

  /** Only Claude's view has changed on disk; the form is left as it is. */
  const reloadView = () => api<Records>('records', { month }).then((records) => setPlanView(records.planView))
  const reloadLoansView = () => api<Records>('records', { month }).then((records) => setLoansView(records.loansView))

  return { money, change, status, plan, planView, reloadView, loans, loansView, reloadLoansView, accounts, error }
}
