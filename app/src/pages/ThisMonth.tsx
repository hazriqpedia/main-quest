import { useEffect, useRef, useState } from 'react'
import { addMonths } from '../../../core/month.ts'
import { cardDueDate, dayIn, isAuto, isCurrent, isDue, payDate, payFor, savingKey } from '../../../domains/money/assemble.ts'
import type { Commitment, MonthLog, Records, Summary } from '../../shared.ts'
import { AccountInput, linkFor } from '../components/AccountInput.tsx'
import { api, demo } from '../api.ts'
import { AllPaid } from '../components/AllPaid.tsx'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { SpendingCard } from '../components/SpendingCard.tsx'
import { StatementAttach } from '../components/StatementAttach.tsx'
import { Icon } from '../components/icons.tsx'
import { MoneyInput } from '../components/MoneyInput.tsx'
import { Check, Row, TrashButton } from '../components/rows.tsx'
import { Card, Section, Tag, SAVED_TARGET } from '../components/ui.tsx'
import { amount, field, quiet, secondary, show } from '../form.ts'
import { daysUntil, dayLabel, formatRm, monthLabel, rm } from '../format.ts'
import { useAutosave } from '../useAutosave.ts'

interface Form {
  salary: { net: string; gross: string; date: string; received: boolean }
  income: { key: string; date: string; net: string; note: string }[]
  /** Variable bills, and fixed payments that differed. Empty text means not entered. */
  amounts: Record<string, string>
  /** Removed for this month. */
  skipped: string[]
  /** Ticked as paid. */
  settled: string[]
  savings: { key: string; name: string; amount: string; goal: string }[]
  statements: Record<string, string>
  notes: string
}

/** Setup supplies everything this month has not overridden. */
function toForm({ month, log, setup, accounts }: Records): Form {
  const usual = setup ? payFor(setup.pay, month) : undefined
  return {
    salary: {
      net: show(log?.salary?.net_rm ?? usual?.net_rm),
      gross: show(log?.salary?.gross_rm ?? usual?.gross_rm),
      date: log?.salary?.date ?? payDate(month, setup?.payday),
      received: log?.salary?.received ?? true,
    },
    income: (log?.income ?? []).map((e, i) => ({ key: `i${i}`, date: e.date, net: show(e.amount_rm), note: e.note ?? '' })),
    amounts: Object.fromEntries(Object.entries(log?.amounts ?? {}).map(([id, value]) => [id, show(value)])),
    skipped: log?.skipped ?? [],
    settled: log?.settled ?? [],
    savings: (log?.savings ?? setup?.savings_plan ?? []).map((s, i) => ({ key: `s${i}`, name: s.name, amount: show(s.amount_rm), goal: linkFor(s.name, s.account_id, accounts) })),
    statements: Object.fromEntries((log?.card_statements ?? []).map((s) => [s.card_id, show(s.amount_rm)])),
    notes: log?.notes ?? '',
  }
}

/** Two lines for one place would share a tick, so only one is allowed. */
function onePerAccount(rows: Form['savings']) {
  const seen = new Set<string>()
  for (const row of rows) {
    if (!row.name.trim() || !row.amount.trim()) continue
    const id = savingKey({ name: row.name.trim(), account_id: row.goal || undefined })
    if (seen.has(id)) throw new Error(`${row.name.trim()} is listed twice. Change the amount on one line instead.`)
    seen.add(id)
  }
}

/** Rows that are only half filled in stay on screen and are saved once complete. */
function toLog(month: string, form: Form, records: Records): MonthLog {
  const names = new Map(records.setup?.commitments.map((c) => [c.id, c.name]))
  onePerAccount(form.savings)
  const known = new Set([
    ...names.keys(),
    ...(records.setup?.cards ?? []).map((c) => c.id),
    ...form.savings.map((s) => savingKey({ name: s.name.trim(), account_id: s.goal || undefined })),
  ])
  const net = amount(form.salary.net, 'Salary')
  const gross = amount(form.salary.gross, 'Gross salary')

  return {
    schema_version: 1,
    month,
    ticked_at: {}, // the server records these
    ...(net === undefined
      ? {}
      : {
          salary: {
            net_rm: net,
            ...(gross === undefined ? {} : { gross_rm: gross }),
            ...(form.salary.date ? { date: form.salary.date } : {}),
            received: form.salary.received,
          },
        }),
    income: form.income.flatMap((e) => {
      const value = amount(e.net, 'Other income')
      return e.date && value !== undefined ? [{ date: e.date, amount_rm: value, ...(e.note.trim() ? { note: e.note.trim() } : {}) }] : []
    }),
    amounts: Object.fromEntries(
      Object.entries(form.amounts).flatMap(([id, text]) => {
        const value = amount(text, names.get(id) ?? id)
        return value === undefined || !names.has(id) ? [] : [[id, value]]
      }),
    ),
    skipped: form.skipped.filter((id) => names.has(id)),
    settled: form.settled.filter((id) => known.has(id)),
    savings: form.savings.flatMap((s) => {
      const value = amount(s.amount, s.name || 'Savings')
      return s.name.trim() && value !== undefined ? [{ name: s.name.trim(), amount_rm: value, ...(s.goal ? { account_id: s.goal } : {}) }] : []
    }),
    card_statements: (records.setup?.cards ?? []).flatMap((card) => {
      const value = amount(form.statements[card.id] ?? '', `${card.name} statement`)
      return value === undefined ? [] : [{ card_id: card.id, amount_rm: value }]
    }),
    ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
  }
}

/** Bank-paid payments, in the order a person thinks of them. */
const BANK_GROUPS: [Commitment['kind'][], string][] = [
  [['bill'], 'Utilities and monthly'],
  [['installment'], 'Loans and installments'],
  [['insurance', 'subscription'], 'Insurance and subscriptions'],
]

function dueText(due: string | null, today: string) {
  if (!due) return ''
  const days = daysUntil(due, today)
  if (days < 0) return `overdue ${-days} day${days === -1 ? '' : 's'}`
  if (days === 0) return 'due today'
  return `due ${dayLabel(due)}`
}

/** Remounted for each month, so nothing carries over between them. */
export function MonthForm({ month, today, onSaved }: { month: string; today: string; onSaved: () => void }) {
  const [records, setRecords] = useState<Records>()
  const [form, setForm] = useState<Form>()
  const [totals, setTotals] = useState<Pick<Records, 'summary' | 'problem'>>({ summary: null, problem: null })
  const [correcting, setCorrecting] = useState(false)
  const [error, setError] = useState<string>()
  const [dragging, setDragging] = useState(false)
  const version = useRef<string | null>(null)

  useEffect(() => {
    api<Records>('records', { month })
      .then((next) => {
        version.current = next.logVersion
        setRecords(next)
        setForm(toForm(next))
        setTotals(next)
      })
      .catch((reason: Error) => setError(reason.message))
  }, [month])

  const { status, queue } = useAutosave<Form>(async (value) => {
    const first = version.current === null
    const result = await api<{ version: string; summary: Summary | null; problem: string | null }>('log', {
      method: 'PUT',
      month,
      body: { value: toLog(month, value, records!), version: version.current, correcting },
    })
    version.current = result.version
    setTotals(result)
    if (first) onSaved()
  })

  if (!records || !form) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  const { setup } = records
  if (!setup || setup.commitments.length === 0) {
    return (
      <Card className="mx-auto max-w-xl text-sm text-zinc-400">
        Start in <a href="#/setup" className="text-zinc-100 underline">Setup</a>: add your pay and payments once, and every month fills itself in.
      </Card>
    )
  }

  const locked = demo || (records.closed && !correcting)
  const change = (next: Partial<Form>) => {
    const updated = { ...form, ...next }
    setForm(updated)
    queue(updated)
  }
  const toggle = (list: 'skipped' | 'settled', id: string, on: boolean) =>
    change({ [list]: on ? [...form[list].filter((x) => x !== id), id] : form[list].filter((x) => x !== id) })
  const setAmount = (id: string, text: string) => change({ amounts: { ...form.amounts, [id]: text } })

  const current = setup.commitments.filter((c) => isCurrent(c, month))
  const due = current.filter((c) => isDue(c, month))
  const here = due.filter((c) => !form.skipped.includes(c.id))
  const removed = due.filter((c) => form.skipped.includes(c.id))
  const { cards } = setup
  // Bills are what you go and pay (by bank or card). The rest charge themselves to a card.
  const manual = here.filter((c) => !isAuto(c))

  const owed = totals.summary?.owed ?? []
  const entered = (id: string) => Boolean(form.amounts[id]?.trim())
  /** What charges itself is paid when its card is; everything else when ticked. */
  const isPaid = (c: Commitment) => form.settled.includes(isAuto(c) ? c.card_id! : c.id)
  const cardName = (id: string | undefined) => cards.find((card) => card.id === id)?.name

  const removedLine = (items: Commitment[]) =>
    items.length > 0 && (
      <p className="flex flex-wrap items-center gap-x-3 pl-8 pt-2 text-xs text-zinc-500">
        Removed this month:
        {items.map((c) => (
          <button key={c.id} type="button" className={quiet} title="Put it back" onClick={() => toggle('skipped', c.id, false)}>
            {c.name} ↺
          </button>
        ))}
      </p>
    )

  const paymentRow = (c: Commitment) => {
    const auto = isAuto(c)
    const last = records.recent[c.id]
    const needsAmount = c.variable && !entered(c.id)
    return (
      <Row
        key={c.id}
        id={`row-${c.id}`}
        check={
          <Check
            label={auto ? `${c.name} is paid with its card` : `${c.name} paid`}
            checked={!needsAmount && isPaid(c)}
            disabled={needsAmount}
            onChange={auto ? undefined : (on) => toggle('settled', c.id, on)}
          />
        }
        amount={
          <MoneyInput
            id={c.variable ? `fill-${c.id}` : undefined}
            fill={c.variable}
            plain={!c.variable}
            className="w-full"
            label={`${c.name} amount`}
            placeholder={c.variable ? (last === undefined ? `about ${formatRm(c.amount_rm)}` : `last ${formatRm(last)}`) : formatRm(c.amount_rm)}
            value={form.amounts[c.id] ?? ''}
            onChange={(text) => setAmount(c.id, text)}
          />
        }
        trash={<TrashButton label={`Remove ${c.name} for this month`} onClick={() => toggle('skipped', c.id, true)} />}
      >
        <span className="truncate">{c.name}</span>
        {!auto && c.card_id && <Tag>{cardName(c.card_id)}</Tag>}
        {c.due_months && <Tag>yearly</Tag>}
        {c.due_day && !auto && <span className="text-xs text-zinc-500">due {c.due_day}</span>}
      </Row>
    )
  }

  async function addExport(file: File | undefined) {
    if (!file) return
    if (records!.belanjaRows !== null && !window.confirm('Replace the export already added for this month?')) return
    try {
      const csv = await file.text()
      const result = await api<{ rows: number; summary: Summary | null; problem: string | null }>('belanja', { method: 'PUT', month, body: { csv, correcting } })
      setRecords({ ...records!, belanjaRows: result.rows })
      setTotals(result)
      setError(undefined)
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  const s = totals.summary
  /** To the row; into the field when the amount is what is missing. */
  const goTo = (id: string, needsAmount: boolean) => {
    const target = document.getElementById(`row-${id}`)
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (needsAmount) document.getElementById(`fill-${id}`)?.focus()
  }
  const heading = 'text-xs uppercase tracking-wider text-zinc-500'

  const aside = (
    <>
      <SpendingCard spending={s?.spending ?? null} />

      <Card className="p-5">
        <div className="flex items-baseline justify-between">
          <span className={heading}>In your bank</span>
          {s?.shares && <span className="text-xs tabular-nums text-zinc-500">{s.shares.left_pct}%</span>}
        </div>
        <div data-testid="bank-left" className="text-xl font-semibold tabular-nums">{rm(s?.left_over_sen ?? null)}</div>
        <div className="text-xs tabular-nums text-zinc-500">of {rm(s?.income_sen ?? null)} income, after what you have ticked</div>
        {s && s.left_after_sen !== s.left_over_sen && (
          <div className="text-xs tabular-nums text-zinc-500">{rm(s.left_after_sen)} after what’s still to pay</div>
        )}
        <dl className="mt-4 space-y-2.5 border-t border-zinc-800/50 pt-4 text-sm">
          {(
            [
              ['Bills', s?.bank_sen, s?.shares?.bills_pct],
              ['Credit cards', s?.card_sen, s?.shares?.cards_pct],
              ['Saved', s?.savings_sen, s?.shares?.saved_pct],
            ] as const
          ).map(([label, value, share]) => (
            <div key={label} className="grid grid-cols-[1fr_auto_2.75rem] items-center gap-3">
              <dt className="flex items-center gap-2 text-zinc-400">
                <Icon name={label === 'Bills' ? 'bills' : label === 'Saved' ? 'savings' : 'cards'} />
                {label}
              </dt>
              <dd className="tabular-nums text-zinc-100">{rm(value ?? null)}</dd>
              {label === 'Saved' && s?.shares ? (
                <dd
                  className={`text-right text-xs font-medium tabular-nums ${SAVED_TARGET[s.shares.saved_status].colour}`}
                  title={`${SAVED_TARGET[s.shares.saved_status].words} your ${s.shares.saved_target_pct}% target`}
                  aria-label={`${share}%, ${SAVED_TARGET[s.shares.saved_status].words} your ${s.shares.saved_target_pct}% target`}
                >
                  {share}%
                </dd>
              ) : (
                <dd className="text-right text-xs tabular-nums text-zinc-500">{share === undefined ? '' : `${share}%`}</dd>
              )}
            </div>
          ))}
        </dl>
        {s && owed.length === 0 && (
          <p className="mt-3 border-t border-zinc-800/50 pt-3 text-sm text-zinc-300">
            <AllPaid />
          </p>
        )}
        {s && (s.on_card_sen > 0 || s.cards.length < cards.length) && (
          <p className="mt-2 text-xs text-zinc-500">
            {s.cards.length < cards.length ? 'A card statement is not entered yet.' : 'Bills paid by card come with the next statement.'}
          </p>
        )}
      </Card>

      {owed.length > 0 && (
        <Card className="border-red-400/40 p-5">
          <div className="mb-1 flex justify-between text-xs font-medium uppercase tracking-wider text-red-400">
            <span>Still to pay</span>
            <span className="tabular-nums">{owed.length}</span>
          </div>
          {[...owed]
            .sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9'))
            .map((o) => (
              <button key={o.id} type="button" className="flex w-full cursor-pointer items-baseline justify-between gap-3 py-1 text-left text-sm text-zinc-300 hover:text-zinc-100" onClick={() => goTo(o.id, o.amount_sen === null)}>
                <span className="min-w-0">
                  <span className="block">{o.name}</span>
                  {o.due && <span className="block text-xs text-zinc-500">{dueText(o.due, today)}</span>}
                </span>
                <span className={`shrink-0 tabular-nums ${o.amount_sen === null ? 'text-xs text-zinc-500' : 'text-zinc-400'}`}>
                  {o.amount_sen === null ? 'enter amount' : rm(o.amount_sen)}
                </span>
              </button>
            ))}
        </Card>
      )}

      <a href={`#/review/${month}`} className="block px-1 text-xs text-zinc-500 underline hover:text-zinc-200">Open the review</a>
      <SaveLine status={status} />
    </>
  )

  const bar = (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span>
        <span className="text-xs text-zinc-500">To spend </span>
        <span className="font-semibold tabular-nums">{rm(s?.spending?.left_sen ?? null)}</span>
      </span>
      {owed.length > 0 && <span className="text-xs font-medium text-red-400">{owed.length} to pay</span>}
      <span className="text-xs text-zinc-500">{status || (s && owed.length === 0 ? <AllPaid /> : '')}</span>
    </div>
  )

  const removedSaving = (setup.savings_plan ?? []).filter((p) => !form.savings.some((x) => x.name === p.name))
  const salaryShown = setup.pay.length > 0 || Boolean(form.salary.net)

  return (
    <WithAside aside={aside} bar={bar}>
      {records.closed && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-400">
          <span><Tag>closed</Tag> {correcting ? 'Ask Claude to close the month again when you are done.' : 'This month is locked.'}</span>
          {!correcting && !demo && <button type="button" className={secondary} onClick={() => setCorrecting(true)}>Make a correction</button>}
        </Card>
      )}
      {totals.problem && <Card className="mb-4 whitespace-pre-wrap text-sm text-zinc-300">{totals.problem}</Card>}

      <fieldset disabled={locked} className="min-w-0">
        <Section first title="Income" icon="income" aside="Your pay is filled in on payday">
          <Card className="py-2">
            {!salaryShown ? (
              <p className="pl-8 text-sm text-zinc-500">Add your pay in <a href="#/setup" className="underline">Setup</a> and it appears here every month.</p>
            ) : form.salary.received ? (
              <Row
                amount={<MoneyInput plain className="w-full" label="Salary amount" value={form.salary.net} onChange={(text) => change({ salary: { ...form.salary, net: text } })} />}
                trash={<TrashButton label="No salary this month" onClick={() => change({ salary: { ...form.salary, received: false } })} />}
              >
                Salary
                <input type="date" aria-label="Salary date" className="rounded-md border border-transparent bg-transparent text-xs text-zinc-500 hover:border-zinc-800 focus:border-zinc-500" value={form.salary.date} onChange={(e) => change({ salary: { ...form.salary, date: e.target.value } })} />
              </Row>
            ) : (
              <p className="flex items-center gap-3 pl-8 text-xs text-zinc-500">
                Salary removed this month
                <button type="button" className={quiet} onClick={() => change({ salary: { ...form.salary, received: true } })}>Put it back ↺</button>
              </p>
            )}
            {form.income.map((entry) => {
              const edit = (next: Partial<typeof entry>) => change({ income: form.income.map((e) => (e.key === entry.key ? { ...e, ...next } : e)) })
              return (
                <Row
                  key={entry.key}
                  amount={<MoneyInput className="w-full" label="Other income amount" value={entry.net} onChange={(text) => edit({ net: text })} />}
                  trash={<TrashButton label="Remove income" onClick={() => change({ income: form.income.filter((e) => e.key !== entry.key) })} />}
                >
                  <input aria-label="Other income from" placeholder="Bonus, claim…" className={`${field} w-32 flex-1`} value={entry.note} onChange={(e) => edit({ note: e.target.value })} />
                  <input type="date" aria-label="Other income date" className={`${field} w-36`} value={entry.date} onChange={(e) => edit({ date: e.target.value })} />
                </Row>
              )
            })}
            <div className="pl-8 pt-1">
              <button type="button" className={quiet} onClick={() => change({ income: [...form.income, { key: crypto.randomUUID(), date: payDate(month, setup.payday), net: '', note: '' }] })}>+ Other income</button>
            </div>
          </Card>
        </Section>

        <Section title="Bills" icon="bills" aside="Tick when you have paid it">
          <Card className="py-2">
            {BANK_GROUPS.map(([kinds, title]) => {
              const rows = manual.filter((c) => kinds.includes(c.kind)).sort((a, b) => Number(b.variable) - Number(a.variable))
              if (rows.length === 0) return null
              return (
                <div key={title} className="border-b border-zinc-800/40 py-1.5 last:border-0">
                  <h3 className="pl-8 pt-1 text-[10px] uppercase tracking-wider text-zinc-500">{title}</h3>
                  {rows.map(paymentRow)}
                </div>
              )
            })}
            {manual.length === 0 && <p className="pl-8 text-sm text-zinc-500">Nothing to pay yourself this month.</p>}
            {removedLine(removed.filter((c) => !isAuto(c)))}
          </Card>
          {manual.some((c) => c.card_id) && (
            <p className="mt-2 px-1 text-xs text-zinc-500">Bills you pay by card come out of your money with that card’s next statement.</p>
          )}
        </Section>

        {cards.length > 0 && (
          <Section title="Credit cards" icon="cards" aside={`Statements for ${monthLabel(addMonths(month, -1))} spending`}>
            <div className="space-y-3">
              {cards.map((card) => {
                const auto = here.filter((c) => c.card_id === card.id && isAuto(c)).sort((a, b) => Number(b.variable) - Number(a.variable))
                const statement = Boolean(form.statements[card.id]?.trim())
                const dueDate = cardDueDate(card, month)
                const dates = [
                  card.statement_day && `statement ${dayLabel(dayIn(month, card.statement_day))}`,
                  dueDate && `due ${dayLabel(dueDate)}`,
                ].filter(Boolean)
                return (
                  <Card key={card.id} className="py-2">
                    <Row
                      id={`row-${card.id}`}
                      check={<Check label={`${card.name} paid`} checked={statement && form.settled.includes(card.id)} disabled={!statement} onChange={(next) => toggle('settled', card.id, next)} />}
                      amount={<MoneyInput id={`fill-${card.id}`} fill className="w-full" label={`${card.name} statement`} placeholder="statement" value={form.statements[card.id] ?? ''} onChange={(text) => change({ statements: { ...form.statements, [card.id]: text } })} />}
                    >
                      <span className="font-medium text-zinc-100">{card.name}</span>
                      <span className="text-xs text-zinc-500">
                        {dates.length > 0 ? dates.join(' · ') : <a href="#/setup" className="underline hover:text-zinc-300">add statement and due dates</a>}
                      </span>
                    </Row>
                    {auto.length > 0 && (
                      // Nothing to do here, so it stays folded unless an amount is needed.
                      <details open={auto.some((c) => c.variable && !entered(c.id))} className="mt-1 border-t border-zinc-800/40 pt-1">
                        <summary className="cursor-pointer py-1 pl-8 text-xs text-zinc-500 hover:text-zinc-300">
                          Charged automatically · {auto.length}
                          {totals.summary?.auto[card.id] && ` · ${rm(totals.summary.auto[card.id]!.total_sen)}`}
                        </summary>
                        {auto.map(paymentRow)}
                      </details>
                    )}
                    {removedLine(removed.filter((c) => c.card_id === card.id && isAuto(c)))}
                    {records.statements?.filter((found) => found.card_id === card.id).map((found) => (
                      <StatementAttach key={card.id} found={found} month={month} onChange={(statements) => setRecords({ ...records, statements })} />
                    ))}
                  </Card>
                )
              })}
            </div>
          </Section>
        )}

        <Section title="Savings" icon="savings" aside="Tick once transferred; it adds to the account">
          <Card className="py-2">
            {form.savings.map((row) => {
              const edit = (next: Partial<typeof row>) => change({ savings: form.savings.map((x) => (x.key === row.key ? { ...x, ...next } : x)) })
              const id = savingKey({ name: row.name.trim(), account_id: row.goal || undefined })
              const complete = Boolean(row.name.trim() && row.amount.trim())
              return (
                <Row
                  key={row.key}
                  id={`row-${id}`}
                  check={<Check label={`${row.name || 'Saving'} transferred`} checked={complete && form.settled.includes(id)} disabled={!complete} onChange={(on) => toggle('settled', id, on)} />}
                  amount={<MoneyInput plain className="w-full" label={`${row.name || 'Saving'} amount`} value={row.amount} onChange={(text) => edit({ amount: text })} />}
                  trash={<TrashButton label={`Remove ${row.name || 'saving'} for this month`} onClick={() => change({ savings: form.savings.filter((x) => x.key !== row.key) })} />}
                >
                  {row.key.startsWith('s') && (setup.savings_plan ?? []).some((p) => p.name === row.name) ? (
                    row.name
                  ) : (
                    <AccountInput className="w-full rounded-md border border-transparent bg-transparent text-sm text-zinc-300 placeholder:text-zinc-600 hover:border-zinc-800 focus:border-zinc-500" value={row.name} accounts={records.accounts} onChange={(name, goal) => edit({ name, goal })} />
                  )}
                </Row>
              )
            })}
            <div className="flex flex-wrap items-center gap-x-4 pl-8 pt-1">
              <button type="button" className={quiet} onClick={() => change({ savings: [...form.savings, { key: crypto.randomUUID(), name: '', amount: '', goal: '' }] })}>+ Other saving</button>
              {removedSaving.map((p) => (
                <button key={p.name} type="button" className={quiet} title="Put it back" onClick={() => change({ savings: [...form.savings, { key: `s-back-${crypto.randomUUID()}`, name: p.name, amount: show(p.amount_rm), goal: linkFor(p.name, p.account_id, records.accounts) }] })}>
                  {p.name} ↺
                </button>
              ))}
            </div>
          </Card>
        </Section>

        <Section title="Transactions" icon="transactions" aside="What spending money left counts">
            <label
              className={`flex cursor-pointer items-center justify-center rounded-xl border border-dashed p-3 text-sm ${dragging ? 'border-zinc-400 text-zinc-200' : 'border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); if (!locked) void addExport(e.dataTransfer.files[0]) }}
            >
              {records.belanjaRows === null ? 'Drop your Belanja CSV here, or click to choose' : `Belanja: ${records.belanjaRows} purchases added. Drop a new file to replace.`}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { void addExport(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            {error && <p className="mt-2 text-sm text-zinc-300">{error}</p>}
        </Section>

        <Section title="Notes" icon="notes" aside="Context helps the review">
          <textarea aria-label="Notes" rows={2} className={`${field} w-full`} placeholder="Anything that explains this month: a trip, a repair, a bonus spent" value={form.notes} onChange={(e) => change({ notes: e.target.value })} />
        </Section>
      </fieldset>
    </WithAside>
  )
}
