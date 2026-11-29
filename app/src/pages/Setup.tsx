import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DEFAULT_BUDGET } from '../../../domains/money/schemas.ts'
import type { Commitment, Plan, Profile, Records, Setup as SetupData } from '../../shared.ts'
import { KnownAboutYou } from '../components/about/KnownAboutYou.tsx'
import { AccountInput, linkFor } from '../components/AccountInput.tsx'
import { savingKey } from '../../../domains/money/assemble.ts'
import { api, demo } from '../api.ts'
import { Figure, SaveLine, WithAside } from '../components/Layout.tsx'
import type { IconName } from '../components/icons.tsx'
import { MoneyInput } from '../components/MoneyInput.tsx'
import { MonthInput } from '../components/MonthInput.tsx'
import { WorkAndPay, type JobRow, type PayRow } from '../components/WorkAndPay.tsx'
import { TrashButton } from '../components/rows.tsx'
import { Card, Section } from '../components/ui.tsx'
import { amount, field, quiet, show, slug, toggleOff, toggleOn, today } from '../form.ts'
import { formatRm, monthLabel, rm } from '../format.ts'
import { useAutosave } from '../useAutosave.ts'

type Kind = Commitment['kind']

interface Row {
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
  variable: boolean
  active: boolean
  /** Undefined means the default for its kind. */
  auto: boolean | undefined
}

interface MoneyForm {
  payday: string
  pay: PayRow[]
  savings: { key: string; name: string; amount: string; goal: string }[]
  cards: { key: string; id: string; name: string; statementDay: string; dueDay: string }[]
  rows: Row[]
  budget: { needs: string; wants: string; savings: string }
}
const LEARNING = [
  ['skills', 'Skills'],
  ['certifications', 'Certifications'],
  ['education', 'Education'],
  ['languages', 'Languages'],
] as const
type Learning = (typeof LEARNING)[number][0]

type AboutForm = { birthday: string; height: string; weight: string; jobs: JobRow[] } & Record<Learning, string>

const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const KIND_LABEL: Record<Kind, string> = { bill: 'Bill', installment: 'Installment', subscription: 'Subscription', insurance: 'Insurance' }
const GROUPS: { title: string; icon: IconName; kinds: Kind[]; hint?: string }[] = [
  { title: 'Bills', icon: 'bills', kinds: ['bill'], hint: 'Mark the ones that vary; you type those each month' },
  { title: 'Loans and installments', icon: 'loans', kinds: ['installment'] },
  { title: 'Subscriptions and insurance', icon: 'calendar', kinds: ['subscription', 'insurance'] },
]
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const key = () => crypto.randomUUID()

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
    variable: c.variable,
    active: c.active,
    auto: c.auto,
  })),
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
  const taken = new Set([...form.rows.map((r) => r.id), ...form.cards.map((c) => c.id), ...ids.values()].filter(Boolean))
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
          variable: row.variable,
          active: row.active,
          ...(card && row.auto !== undefined ? { auto: row.auto } : {}),
        }
      }),
  }
}

const toAbout = (profile: Profile | null): AboutForm => ({
  birthday: profile?.about.birthday ?? '',
  height: show(profile?.about.height_cm),
  weight: show(profile?.weight.find((w) => w.date === today())?.kg),
  skills: (profile?.skills ?? []).join('\n'),
  certifications: (profile?.certifications ?? []).join('\n'),
  education: (profile?.education ?? []).join('\n'),
  languages: (profile?.languages ?? []).join('\n'),
  jobs: [...(profile?.career ?? [])]
    .sort((a, b) => b.from.localeCompare(a.from))
    .map((j, i) => ({ key: `j${i}`, from: j.from, to: j.to ?? '', employer: j.employer, role: j.role ?? '', highlights: (j.highlights ?? []).join('\n'), check: j.check_month ?? false })),
})

/** Weight is a history: typing one records it under today's date. Other history is kept as is. */
function toProfile(form: AboutForm, before: Profile | null): Profile {
  const height = amount(form.height, 'Height')
  const kg = amount(form.weight, 'Weight')
  const earlier = (before?.weight ?? []).filter((w) => w.date !== today())
  return {
    ...before,
    schema_version: 1,
    about: { ...(form.birthday ? { birthday: form.birthday } : {}), ...(height ? { height_cm: height } : {}) },
    career: form.jobs
      .filter((j) => !(j.fresh && !j.employer.trim()))
      .map((j) => {
        const employer = j.employer.trim()
        if (!employer) throw new Error('A job needs an employer name. Use the trash icon to remove it.')
        if (!MONTH.test(j.from)) throw new Error(`${employer}: choose the month you started.`)
        if (j.to && !MONTH.test(j.to)) throw new Error(`${employer}: choose the month you left, or leave it empty.`)
        const highlights = j.highlights.split('\n').map((h) => h.trim()).filter(Boolean)
        return {
          from: j.from,
          ...(j.to ? { to: j.to } : {}),
          employer,
          ...(j.role.trim() ? { role: j.role.trim() } : {}),
          ...(highlights.length ? { highlights } : {}),
          ...(j.check ? { check_month: true } : {}),
        }
      }),
    weight: kg ? [...earlier, { date: today(), kg }] : earlier,
    skills: lines(form.skills),
    certifications: lines(form.certifications),
    education: lines(form.education),
    languages: lines(form.languages),
  }
}

function ageFrom(birthday: string): number | null {
  if (!birthday) return null
  const now = today()
  const years = Number(now.slice(0, 4)) - Number(birthday.slice(0, 4))
  return now.slice(5) < birthday.slice(5) ? years - 1 : years
}

const labelled = 'block text-xs text-zinc-500'
const monthsText = (months: number[]) => [...months].sort((a, b) => a - b).map((m) => MONTHS[m - 1]).join(', ')

function PaymentSummary({ row, plan, cardName }: { row: Row; plan: Plan | null; cardName: string | undefined }) {
  const info = plan?.commitments[row.id]
  const chips: ReactNode[] = []
  if (cardName && (row.auto ?? row.kind !== 'bill')) chips.push('charged automatically')
  if (row.variable) chips.push('varies')
  if (row.months.length) chips.push(monthsText(row.months))
  if (row.dueDay) chips.push(`due ${row.dueDay}`)
  if (row.kind === 'insurance') chips.push('insurance')
  if (row.ends) {
    chips.push(info?.left ? `${info.left.months} left · ${rm(info.left.sen)} to go` : `ends ${monthLabel(row.ends)}`)
  }
  if (!row.active) chips.push('paused')
  const value = amount(row.amount.replaceAll(',', '') || '0', row.name)

  return (
    <span className="flex w-full min-w-0 items-center gap-3">
      <span className="min-w-0 flex-1 text-left">
        <span className={`block truncate text-sm ${row.active ? 'text-zinc-200' : 'text-zinc-500'}`}>{row.name || 'New payment'}</span>
        <span className="block truncate text-xs text-zinc-500">{[cardName ?? 'Bank', ...chips].join(' · ')}</span>
      </span>
      <span className="shrink-0 text-right text-sm tabular-nums text-zinc-300">
        {row.variable && !value ? 'varies' : `RM ${formatRm(value ?? 0)}`}
        {row.months.length > 0 && info && <span className="block text-xs text-zinc-500">≈ {rm(info.monthly_sen)} a month</span>}
      </span>
    </span>
  )
}

export function Setup({ month }: { month: string }) {
  const [money, setMoney] = useState<MoneyForm>()
  const [about, setAbout] = useState<AboutForm>()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [accounts, setAccounts] = useState<Records['accounts']>([])
  const [openRow, setOpenRow] = useState<string>()
  const [monthsFor, setMonthsFor] = useState<string>()
  const [error, setError] = useState<string>()
  const setupVersion = useRef<string | null>(null)
  const profileVersion = useRef<string | null>(null)
  const ids = useRef(new Map<string, string>())

  useEffect(() => {
    api<Records>('records', { month })
      .then((records) => {
        setupVersion.current = records.setupVersion
        profileVersion.current = records.profileVersion
        setProfile(records.profile)
        setPlan(records.plan)
        setAccounts(records.accounts)
        setMoney(toMoney(records.setup, records.accounts))
        setAbout(toAbout(records.profile))
      })
      .catch((reason: Error) => setError(reason.message))
  }, [month])

  const moneySave = useAutosave<MoneyForm>(async (form) => {
    const value = toSetup(form, ids.current)
    const result = await api<{ version: string; plan: Plan | null }>('setup', { method: 'PUT', month, body: { value, version: setupVersion.current } })
    setupVersion.current = result.version
    setPlan(result.plan)
    // New rows now have ids; keep them so their plan details show.
    setMoney((now) => now && { ...now, rows: now.rows.map((r) => (r.id ? r : { ...r, id: ids.current.get(r.key) ?? '' })) })
  })
  const aboutSave = useAutosave<AboutForm>(async (form) => {
    const value = toProfile(form, profile)
    const result = await api<{ version: string }>('profile', { method: 'PUT', body: { value, version: profileVersion.current } })
    profileVersion.current = result.version
    setProfile(value)
  })

  if (!money || !about) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  const change = (next: Partial<MoneyForm>) => {
    const updated = { ...money, ...next }
    setMoney(updated)
    moneySave.queue(updated)
  }
  const changeAbout = (next: Partial<AboutForm>) => {
    const updated = { ...about, ...next }
    setAbout(updated)
    aboutSave.queue(updated)
  }
  const changeRow = (rowKey: string, next: Partial<Row>) => change({ rows: money.rows.map((r) => (r.key === rowKey ? { ...r, ...next } : r)) })
  const addRow = (kind: Kind) => {
    // Subscriptions are usually linked to a card.
    const card = kind === 'subscription' ? (money.cards[0]?.key ?? '') : ''
    const row: Row = { key: key(), id: '', kind, name: '', amount: '', card, months: [], dueDay: '', ends: '', variable: false, active: true, auto: undefined }
    change({ rows: [...money.rows, row] })
    setOpenRow(row.key)
  }

  const age = ageFrom(about.birthday)
  const weighIns = (profile?.weight ?? []).filter((w) => w.date !== today()).slice(-3).reverse()
  const statuses = [moneySave.status, aboutSave.status]
  const status = statuses.find((s) => s.startsWith('Not saved')) ?? statuses.find(Boolean) ?? ''
  const finished = (row: Row) => plan?.commitments[row.id]?.status === 'finished'
  const t = plan?.totals

  const steps: [string, string, boolean][] = [
    ['about', 'About you', Boolean(about.birthday || about.height)],
    ['known', 'What Claude knows', false],
    ['work', 'Work and pay', money.pay.length > 0 && about.jobs.length > 0],
    ['savings', 'Savings', money.savings.length > 0],
    ['payments', 'Payments', money.rows.length > 0],
  ]

  const aside = (
    <>
      <Card className="space-y-4 p-5">
        <p className="text-xs text-zinc-500">A usual {monthLabel(month)}, from Setup</p>
        <Figure label="Left each month" value={rm(t?.left_sen ?? null)} large />
        <div className="grid grid-cols-2 gap-3 border-t border-zinc-800/50 pt-3">
          <Figure label="Take-home" value={rm(t?.pay_sen ?? null)} />
          <Figure label="Saved" value={rm(t?.savings_sen ?? null)} />
          <Figure label="Payments" value={rm(t?.commitments_sen ?? null)} note="yearly ones spread" />
        </div>
        <p className="text-xs text-zinc-500">Usual amounts. Everyday card spending is not included.</p>
      </Card>
      <Card>
        {steps.map(([id, label, done]) => (
          <a key={id} href={`#/setup`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }} className="flex justify-between py-0.5 text-sm text-zinc-300 hover:text-zinc-100">
            {label} <span className="text-zinc-500">{done ? '✓' : ''}</span>
          </a>
        ))}
      </Card>
      <SaveLine status={status} />
    </>
  )
  const bar = (
    <div className="flex items-center justify-between text-sm">
      <span><span className="text-xs text-zinc-500">Left each month </span><span className="font-semibold tabular-nums">{rm(t?.left_sen ?? null)}</span></span>
      <span className="text-xs text-zinc-500">{status}</span>
    </div>
  )

  return (
    <WithAside aside={aside} bar={bar}>
      <fieldset disabled={demo} className="min-w-0">
        <p className="text-sm text-zinc-400">Fill this in once. It saves as you type, and every month is prepared from it.</p>
        <nav className="mt-3 flex flex-wrap gap-2 lg:hidden">
          {steps.map(([id, label]) => (
            <button key={id} type="button" className={quiet} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })}>{label}</button>
          ))}
        </nav>

        <div id="about" className="scroll-mt-20 pt-6">
          <Section title="About you" icon="about" aside="Background for advice. All optional">
            <Card className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className={labelled}>
                Birthday{age !== null && ` · ${age}`}
                <input type="date" className={`${field} mt-1 w-full`} value={about.birthday} onChange={(e) => changeAbout({ birthday: e.target.value })} />
              </label>
              <label className={labelled}>
                Height (cm)
                <input inputMode="decimal" className={`${field} mt-1 w-full`} value={about.height} onChange={(e) => changeAbout({ height: e.target.value })} />
              </label>
              <label className={labelled}>
                Weight today (kg)
                <input inputMode="decimal" className={`${field} mt-1 w-full`} placeholder={weighIns[0] ? `last ${weighIns[0].kg}` : ''} value={about.weight} onChange={(e) => changeAbout({ weight: e.target.value })} />
              </label>
              {weighIns.length > 0 && (
                <p className="col-span-full text-xs text-zinc-500">
                  Earlier: {weighIns.map((w) => `${w.kg} kg on ${w.date}`).join(' · ')}
                </p>
              )}
            </Card>
          </Section>
        </div>

        <div id="known" className="scroll-mt-20">
          <Section title="What Claude knows about you" icon="notes" aside="Used in every review">
            <KnownAboutYou />
          </Section>
        </div>

        <div id="work" className="scroll-mt-20">
          <Section title="Work and pay" icon="work" aside="Tap a line to change it">
            <WorkAndPay
              month={month}
              payday={money.payday}
              onPayday={(payday) => change({ payday })}
              pay={money.pay}
              onPay={(pay) => change({ pay })}
              jobs={about.jobs}
              onJobs={(jobs) => changeAbout({ jobs })}
              plan={plan}
              openRow={openRow}
              setOpenRow={setOpenRow}
              newKey={key}
            />
          </Section>
        </div>

        <details className="mt-3 rounded-xl border border-zinc-800/50 bg-zinc-900/50 px-4 py-3">
          <summary className="cursor-pointer text-sm text-zinc-300">
            Skills and learning
            <span className="text-xs text-zinc-500">
              {LEARNING.filter(([id]) => lines(about[id]).length > 0).map(([id, label]) => ` · ${lines(about[id]).length} ${label.toLowerCase()}`)}
            </span>
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {LEARNING.map(([id, label]) => (
              <label key={id} className={labelled}>
                {label}, one per line
                <textarea rows={4} aria-label={label} className={`${field} mt-1 w-full`} value={about[id]} onChange={(e) => changeAbout({ [id]: e.target.value })} />
              </label>
            ))}
          </div>
        </details>

        <div id="savings" className="scroll-mt-20">
          <Section title="Budget split" icon="budget" aside="How you want your take-home pay to go">
            <Card className="grid grid-cols-3 gap-3">
              {(['needs', 'wants', 'savings'] as const).map((bucket) => (
                <label key={bucket} className={`${labelled} capitalize`}>
                  {bucket} (%)
                  <input inputMode="numeric" aria-label={`${bucket} percent`} className={`${field} mt-1 w-full`} value={money.budget[bucket]} onChange={(e) => change({ budget: { ...money.budget, [bucket]: e.target.value } })} />
                  {plan?.budget && <span className="mt-1 block tabular-nums normal-case">{rm(plan.budget[`${bucket}_sen`])}</span>}
                </label>
              ))}
            </Card>
          </Section>

          <Section title="Savings each month" icon="savings" aside="Pick an account; ticked months add to it">
            <Card className="space-y-2">
              {money.savings.map((row) => {
                const edit = (next: Partial<typeof row>) => change({ savings: money.savings.map((s) => (s.key === row.key ? { ...s, ...next } : s)) })
                return (
                  <div key={row.key}>
                    <div className="group flex items-center gap-2">
                      <AccountInput className={`${field} flex-1`} value={row.name} accounts={accounts} onChange={(name, goal) => edit({ name, goal })} />
                      <MoneyInput label={`${row.name} monthly saving`} value={row.amount} onChange={(text) => edit({ amount: text })} />
                      <TrashButton label={`Remove ${row.name || 'saving'}`} onClick={() => change({ savings: money.savings.filter((s) => s.key !== row.key) })} />
                    </div>
                    {row.name.trim() && !accounts.some((a) => a.id === row.goal) && (
                      <p className="mt-1 text-xs text-zinc-500">
                        Not one of your accounts, so no balance changes. <a href="#/savings" className="text-zinc-300 underline">Add it on Savings</a>
                      </p>
                    )}
                  </div>
                )
              })}
              <button type="button" className={quiet} onClick={() => change({ savings: [...money.savings, { key: key(), name: '', amount: '', goal: '' }] })}>+ Saving</button>
            </Card>
          </Section>

          <Section title="Credit cards" icon="cards" aside="Statement day: when it is issued. Due day: when you must pay">
            <Card className="space-y-2">
              {money.cards.map((card) => {
                const info = plan?.cards[card.id]
                return (
                  <div key={card.key} className="group flex flex-wrap items-center gap-2">
                    <input aria-label="Card name" placeholder="Card name" className={`${field} w-32`} value={card.name} onChange={(e) => change({ cards: money.cards.map((c) => (c.key === card.key ? { ...c, name: e.target.value } : c)) })} />
                    {(['statementDay', 'dueDay'] as const).map((which) => (
                      <label key={which} className="flex items-center gap-1.5 text-xs text-zinc-500">
                        {which === 'statementDay' ? 'Statement' : 'Due'}
                        <input inputMode="numeric" aria-label={`${card.name} ${which === 'statementDay' ? 'statement day' : 'due day'}`} placeholder="day" className={`${field} w-14 text-center`} value={card[which]} onChange={(e) => change({ cards: money.cards.map((c) => (c.key === card.key ? { ...c, [which]: e.target.value } : c)) })} />
                      </label>
                    ))}
                    <span className="flex-1 text-xs text-zinc-500">
                      {info && info.count > 0 ? `${info.count} payment${info.count === 1 ? '' : 's'} charged to it · about ${rm(info.monthly_sen)} a month` : 'Nothing linked yet'}
                    </span>
                    <TrashButton
                      label={`Remove ${card.name || 'card'}`}
                      onClick={() => {
                        if (card.name && !window.confirm(`Remove ${card.name}? Its payments move to bank.`)) return
                        change({ cards: money.cards.filter((c) => c.key !== card.key), rows: money.rows.map((r) => (r.card === card.key ? { ...r, card: '' } : r)) })
                      }}
                    />
                  </div>
                )
              })}
              <button type="button" className={quiet} onClick={() => change({ cards: [...money.cards, { key: key(), id: '', name: '', statementDay: '', dueDay: '' }] })}>+ Card</button>
            </Card>
          </Section>
        </div>

        <div id="payments" className="scroll-mt-20">
          {GROUPS.map(({ title, icon, kinds, hint }) => {
            const rows = money.rows.filter((r) => kinds.includes(r.kind) && !finished(r))
            const total = kinds.reduce((sum, k) => sum + (plan?.groups[k] ?? 0), 0)
            return (
              <Section key={title} title={title} icon={icon} aside={hint ?? (total ? `${rm(total)} a month` : undefined)}>
                <Card className="divide-y divide-zinc-800/40 px-0 py-0">
                  {rows.map((row) => {
                    const open = openRow === row.key
                    const cardName = money.cards.find((c) => c.key === row.card)?.name
                    return (
                      <div key={row.key} className={open ? 'bg-zinc-900' : ''}>
                        <div className="group flex items-center pr-2 hover:bg-zinc-900">
                          <button type="button" aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center py-2.5 pl-4 pr-2" onClick={() => setOpenRow(open ? undefined : row.key)}>
                            <PaymentSummary row={row} plan={plan} cardName={cardName} />
                          </button>
                          <TrashButton
                            label={`Remove ${row.name || 'payment'}`}
                            onClick={() => {
                              if (row.id && !window.confirm(`Remove ${row.name}? Closed months keep it.`)) return
                              change({ rows: money.rows.filter((r) => r.key !== row.key) })
                            }}
                          />
                        </div>
                        {open && (
                          <div className="space-y-3 px-4 pb-4">
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                              <label className={`${labelled} col-span-2`}>
                                Name
                                <input autoFocus={!row.name} className={`${field} mt-1 w-full`} value={row.name} onChange={(e) => changeRow(row.key, { name: e.target.value })} />
                              </label>
                              <label className={labelled}>
                                {row.variable ? 'About' : 'Amount'}
                                <MoneyInput label={`${row.name} amount`} className="mt-1 w-full" value={row.amount} onChange={(text) => changeRow(row.key, { amount: text })} />
                              </label>
                              <label className={labelled}>
                                Type
                                <select className={`${field} mt-1 w-full`} value={row.kind} onChange={(e) => changeRow(row.key, { kind: e.target.value as Kind })}>
                                  {Object.entries(KIND_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                </select>
                              </label>
                              <label className={labelled}>
                                Paid from
                                <select className={`${field} mt-1 w-full`} value={row.card} onChange={(e) => changeRow(row.key, { card: e.target.value })}>
                                  <option value="">Bank</option>
                                  {money.cards.map((c) => <option key={c.key} value={c.key}>{c.name || 'New card'}</option>)}
                                </select>
                              </label>
                              <label className={labelled}>
                                Due day
                                <input inputMode="numeric" placeholder="optional" className={`${field} mt-1 w-full`} value={row.dueDay} onChange={(e) => changeRow(row.key, { dueDay: e.target.value })} />
                              </label>
                              {row.kind === 'installment' && (
                                <label className={`${labelled} col-span-2`}>
                                  Last payment
                                  <span className="mt-1 block">
                                    <MonthInput label="Last payment" value={row.ends} onChange={(ends) => changeRow(row.key, { ends })} />
                                  </span>
                                </label>
                              )}
                            </div>

                            {row.months.length === 0 && monthsFor !== row.key ? (
                              <p className="text-xs text-zinc-500">
                                Due every month. <button type="button" className={`${quiet} underline`} onClick={() => setMonthsFor(row.key)}>Only some months</button>
                              </p>
                            ) : (
                              <div>
                                <p className={labelled}>
                                  Due in{' '}
                                  <button type="button" className={`${quiet} underline`} onClick={() => { changeRow(row.key, { months: [] }); setMonthsFor(undefined) }}>every month instead</button>
                                </p>
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                  {MONTHS.map((name, i) => {
                                    const on = row.months.includes(i + 1)
                                    return (
                                      <button key={name} type="button" aria-pressed={on} className={on ? toggleOn : toggleOff} onClick={() => changeRow(row.key, { months: on ? row.months.filter((x) => x !== i + 1) : [...row.months, i + 1] })}>
                                        {name}
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-2">
                              {row.kind === 'bill' && (
                                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400">
                                  <input type="checkbox" className="size-4 accent-zinc-100" checked={row.variable} onChange={(e) => changeRow(row.key, { variable: e.target.checked })} />
                                  Amount varies
                                </label>
                              )}
                              {row.card && (
                                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-400" title="On: the card charges it by itself. Off: you go and pay it.">
                                  <input type="checkbox" className="size-4 accent-zinc-100" checked={row.auto ?? row.kind !== 'bill'} onChange={(e) => changeRow(row.key, { auto: e.target.checked })} />
                                  Charged automatically
                                </label>
                              )}
                              <button type="button" className={quiet} onClick={() => changeRow(row.key, { active: !row.active })}>
                                {row.active ? 'Pause' : 'Paused · resume'}
                              </button>
                              <button type="button" className={`${quiet} ml-auto`} onClick={() => setOpenRow(undefined)}>Done</button>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                  <div className="flex gap-2 px-4 py-3">
                    {kinds.map((k) => (
                      <button key={k} type="button" className={quiet} onClick={() => addRow(k)}>+ {KIND_LABEL[k]}</button>
                    ))}
                  </div>
                </Card>
              </Section>
            )
          })}

          {money.rows.some(finished) && (
            <details className="mt-6 rounded-xl border border-zinc-800/50 px-4 py-3">
              <summary className="cursor-pointer text-sm text-zinc-400">Finished ({money.rows.filter(finished).length})</summary>
              {money.rows.filter(finished).map((row) => (
                <p key={row.key} className="py-1 text-sm text-zinc-500">{row.name} · last paid {monthLabel(row.ends)}</p>
              ))}
            </details>
          )}
        </div>
      </fieldset>
    </WithAside>
  )
}
