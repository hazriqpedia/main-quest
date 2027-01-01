import { useEffect, useRef, useState } from 'react'
import { addMonths, daysUntil } from '../../../core/month.ts'
import { billHints } from '../../../domains/money/belanja-bills.ts'
import { cardDueDate, dayIn, isAuto, isCurrent, isDue, isOnce, payDate, payFor, savingKey } from '../../../domains/money/assemble.ts'
import { amountNote, endingIn, fitOf, NEXT, nextUp, paceOf } from '../../../domains/money/next.ts'
import type { CardStatement, Commitment, MonthLog, Records, Summary } from '../../shared.ts'
import { AccountInput, linkFor } from '../components/AccountInput.tsx'
import { api, demo } from '../api.ts'
import { AllPaid } from '../components/AllPaid.tsx'
import { CloseMonth } from '../components/CloseMonth.tsx'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { ReceiptsInbox } from '../components/ReceiptsInbox.tsx'
import { ReviewTeaser } from '../components/ReviewTeaser.tsx'
import { StatementAttach } from '../components/StatementAttach.tsx'
import { SyncBelanja } from '../components/SyncBelanja.tsx'
import { MoneyInput } from '../components/MoneyInput.tsx'
import { MonthTotals } from '../components/MonthTotals.tsx'
import { NextCard, countdownText, dueText } from '../components/NextCard.tsx'
import { PlannedMonth } from '../components/PlannedMonth.tsx'
import { Check, Row, TrashButton } from '../components/rows.tsx'
import { Card, Section, Tag } from '../components/ui.tsx'
import { amount, field, quiet, secondary, show, statementAmount } from '../form.ts'
import { dayLabel, formatRm, monthLabel, rm, shortDate, wholeRm } from '../format.ts'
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

/** "6 of 8 paid" once there is something to say; until then, what the ticks are for. */
function progress(done: boolean[], word: string, hint: string) {
  const n = done.filter(Boolean).length
  if (n === 0) return hint
  return n === done.length ? `All ${word} ✓` : `${n} of ${done.length} ${word}`
}

/** Remounted for each month, so nothing carries over between them. */
export function MonthForm({ month, today, onSaved }: { month: string; today: string; onSaved: () => void }) {
  const [records, setRecords] = useState<Records>()
  const [form, setForm] = useState<Form>()
  const [totals, setTotals] = useState<Pick<Records, 'summary' | 'problem'>>({ summary: null, problem: null })
  const [correcting, setCorrecting] = useState(false)
  const [error, setError] = useState<string>()
  const [dragging, setDragging] = useState(false)
  /** The amount being typed, so nothing is said about it halfway. */
  const [typing, setTyping] = useState<string>()
  /** What was just ticked together, so one tap can take it back. */
  const [ticked, setTicked] = useState<string[]>([])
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

  const { status, queue, flush } = useAutosave<Form>(async (value) => {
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

  // Reading a statement takes a minute, so its amount goes into the form as it is by then, not as it
  // was at the click. Empty once the screen is left: a late answer then saves nothing.
  const latest = useRef<{ form: Form; locked: boolean }>(undefined)
  useEffect(() => {
    latest.current = form && records ? { form, locked: demo || (records.closed && !correcting) } : undefined
    return () => {
      latest.current = undefined
    }
  })

  if (!records || !form) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  const { setup } = records
  if (!setup || setup.commitments.length === 0) {
    return (
      <Card className="mx-auto max-w-xl text-sm text-zinc-400">
        Add your pay and cards in <a href="#/setup" className="text-zinc-100 underline">Setup</a> and your payments in <a href="#/planning" className="text-zinc-100 underline">Planning</a>, and every month fills itself in.
      </Card>
    )
  }

  const locked = demo || (records.closed && !correcting)
  const change = (next: Partial<Form>) => {
    const updated = { ...form, ...next }
    setForm(updated)
    setTicked([])
    queue(updated)
  }
  const tickAll = (ids: string[]) => {
    change({ settled: [...form.settled.filter((x) => !ids.includes(x)), ...ids] })
    setTicked(ids)
  }
  const toggle = (list: 'skipped' | 'settled', id: string, on: boolean) =>
    change({ [list]: on ? [...form[list].filter((x) => x !== id), id] : form[list].filter((x) => x !== id) })
  /** Puts the statement's total in the card's box. What was typed is replaced only when asked. */
  const fillStatement = (card: string, statements: CardStatement[], replace: boolean) => {
    const now = latest.current
    const total = statementAmount(statements.find((found) => found.card_id === card))
    if (!now || now.locked || total === null || (!replace && now.form.statements[card]?.trim())) return
    const updated = { ...now.form, statements: { ...now.form.statements, [card]: total } }
    setForm(updated)
    queue(updated)
  }
  const setAmount = (id: string, text: string) => change({ amounts: { ...form.amounts, [id]: text } })

  const current = setup.commitments.filter((c) => isCurrent(c, month))
  const due = current.filter((c) => isDue(c, month))
  const here = due.filter((c) => !form.skipped.includes(c.id))
  const removed = due.filter((c) => form.skipped.includes(c.id))
  const { cards } = setup
  // Bills are what you go and pay (by bank or card). The rest charge themselves to a card.
  const manual = here.filter((c) => !isAuto(c))

  // Ticked on screen counts at once; the saved totals follow a moment later.
  const owed = (totals.summary?.owed ?? []).filter((o) => o.amount_sen === null || !form.settled.includes(o.id))
  const next = nextUp({
    month,
    today,
    closed: records.closed,
    setup,
    owed,
    to_read: (records.statements ?? []).filter((found) => found.attached && !found.check && !found.problem).map((found) => found.card_id),
    looked_at: (records.statements ?? []).filter((found) => found.attached && (found.check || found.problem)).map((found) => found.card_id),
    counted_to: totals.summary?.belanja_sync?.through ?? records.belanjaAddedOn,
    plan: records.plan,
  })
  const before = next.phase === 'before'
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

  // What Belanja said at the last sync. A hint beside the tick: the tick stays yours.
  const hints = billHints(
    records.belanjaBills,
    due.map((c) => ({ id: c.id, name: c.name, amount_sen: Math.round((Number(form.amounts[c.id]?.replaceAll(',', '') || c.amount_rm) || 0) * 100) })),
  )
  const belanjaHint = (c: Commitment) => {
    const bill = hints.paid.get(c.id)
    if (!bill || locked || isAuto(c) || form.settled.includes(c.id)) return null
    const typed = form.amounts[c.id]?.trim()
    const counted = typed ? Math.round(Number(typed.replaceAll(',', '')) * 100) : c.variable ? null : Math.round(c.amount_rm * 100)
    return (
      <span className="text-xs text-zinc-500" title={`Belanja calls it “${bill.name}”`}>
        {bill.left_sen > 0 ? (
          `Belanja: ${rm(bill.left_sen)} left`
        ) : (
          <>
            <span className="text-zinc-300">Belanja says paid</span>
            {counted !== bill.paid_sen && (
              <button type="button" className={`${quiet} ml-2`} aria-label={`${c.name}: use Belanja’s ${rm(bill.paid_sen)}`} onClick={() => setAmount(c.id, show(bill.paid_sen / 100))}>use {rm(bill.paid_sen)}</button>
            )}
          </>
        )}
      </span>
    )
  }

  const paymentRow = (c: Commitment) => {
    const auto = isAuto(c)
    const last = records.recent[c.id]
    const needsAmount = c.variable && !entered(c.id)
    const due = c.due_day && !auto ? dayIn(month, c.due_day) : null
    // Once paid, or outside its own time, a date is only a date.
    const waiting = (next.phase === 'open' || next.phase === 'ended') && !isPaid(c)
    const note = locked || typing === c.id || !entered(c.id) ? null : amountNote(Number(form.amounts[c.id]!.replaceAll(',', '')), last)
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
            onTyping={(on) => setTyping(on ? c.id : undefined)}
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
        {c.kind === 'installment' && c.ends === month && <Tag>{isOnce(c) ? 'paid once' : 'last payment'}</Tag>}
        {due && (
          <span className={`shrink-0 text-xs ${waiting && daysUntil(due, today) <= NEXT.soonDays ? 'text-red-400' : 'text-zinc-500'}`}>
            {waiting ? dueText(due, today) : `due ${dayLabel(due)}`}
          </span>
        )}
        {needsAmount && last !== undefined && !locked && !before && (
          <button type="button" className={quiet} aria-label={`${c.name}: same as last time, ${formatRm(last)}`} onClick={() => setAmount(c.id, show(last))}>same as last</button>
        )}
        {belanjaHint(c)}
        {note && (
          <span role="status" className={`text-xs ${note.odd ? 'text-zinc-200' : 'text-zinc-500'}`}>
            {note.odd ? `Last time was ${formatRm(last!)}. Is this right?` : `${formatRm(Math.abs(note.change_sen) / 100)} ${note.change_sen > 0 ? 'more' : 'less'} than last time`}
          </span>
        )}
      </Row>
    )
  }

  async function addExport(file: File | undefined) {
    if (!file) return
    if (records!.belanjaRows !== null && !window.confirm('Replace the export already added for this month?')) return
    try {
      const csv = await file.text()
      const result = await api<{ rows: number; added_on: string | null; summary: Summary | null; problem: string | null }>('belanja', { method: 'PUT', month, body: { csv, correcting } })
      setRecords({ ...records!, belanjaRows: result.rows, belanjaAddedOn: result.added_on })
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
  /** A statement attached or read: shown at once, and its total put in an empty box. */
  const gotStatements = (card: string, statements: CardStatement[]) => {
    setRecords((now) => now && { ...now, statements })
    fillStatement(card, statements, false)
  }
  const reviewLink = (
    <a href={`#/review/${month}`} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 px-5 py-3 text-sm text-zinc-200 hover:border-zinc-600 hover:text-zinc-100">
      <span>
        Review
        <span className="block text-xs text-zinc-500">{totals.summary?.checklist.over_sen ? 'What pushed it over, and what to do' : 'How the month is going, with advice'}</span>
      </span>
      <span aria-hidden>→</span>
    </a>
  )
  const over = s?.checklist.over_sen ?? null
  const cardsAbout = records.plan ? cards.filter((c) => !form.statements[c.id]?.trim()).reduce((sum, c) => sum + (records.plan!.cards[c.id]?.estimate_sen ?? 0), 0) : 0
  const fit = before ? fitOf(records.plan) : null
  const pace = next.phase === 'open' || next.phase === 'ended' ? paceOf(month, s?.belanja_sync?.through ?? s?.spending?.recorded_to ?? today, s?.spending?.spent_sen, records.plan?.totals.everyday_sen) : null
  const savingsOwed = owed.filter((o) => o.id.startsWith('saving-')).length
  const nextCard = s && !records.closed && (
    <NextCard
      next={next}
      month={month}
      today={today}
      locked={locked}
      statements={records.statements ?? []}
      pay_sen={s.income_sen}
      waiting={{ savings: savingsOwed, bills: owed.length - savingsOwed - cards.filter((c) => owed.some((o) => o.id === c.id)).length }}
      onGo={goTo}
      onTick={tickAll}
      ticked={ticked.length}
      onUndo={() => change({ settled: form.settled.filter((x) => !ticked.includes(x)) })}
      onStatements={gotStatements}
      onReread={(card) => {
        api<Records>('records', { month }).then((now) => gotStatements(card, now.statements)).catch((reason: Error) => setError(reason.message))
      }}
    />
  )
  const planned = s && fit && <PlannedMonth fit={fit} />
  const aside = (
    <>
      {records.closed && <ReviewTeaser month={month} fallback={reviewLink} />}
      {nextCard}
      {planned || (s && <MonthTotals totals={s.checklist} pace={pace} through={s.belanja_sync?.through ?? s.spending?.recorded_to} cardsAbout_sen={cardsAbout} />)}
      {/* Before anything is entered there is no review to read. */}
      {!records.closed && !(before && records.log === null) && reviewLink}
      <SaveLine status={status} />
    </>
  )

  const bar = (
    <div className="flex items-center justify-between gap-3 text-sm">
      {next.left > 0 ? (
        <span className={`text-xs font-medium ${next.pressing ? 'text-red-400' : 'text-zinc-300'}`}>{next.left} to do</span>
      ) : over !== null ? (
        <span className="text-xs font-medium text-red-400">Exceeds by {rm(over)}</span>
      ) : s && next.all_paid ? (
        <span className="text-xs text-zinc-300"><AllPaid /></span>
      ) : next.countdown ? (
        <span className="text-xs text-zinc-300">{countdownText(next.countdown)}</span>
      ) : null}
      <span className="text-xs text-zinc-500">{status}</span>
      {!before && <a href={`#/review/${month}`} className="ml-auto text-xs text-zinc-300 underline">Review</a>}
    </div>
  )

  const removedSaving = (setup.savings_plan ?? []).filter((p) => !form.savings.some((x) => x.name === p.name))
  const salaryShown = setup.pay.length > 0 || Boolean(form.salary.net)

  return (
    <WithAside aside={aside} bar={bar}>
      {/* The side column is not there on a narrow screen, and this is the part that says what to do. */}
      {nextCard && <div className="mb-8 space-y-4 lg:hidden">{nextCard}{planned}</div>}
      {records.closed && (
        <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-400">
          <span><Tag>closed</Tag> {correcting ? 'Make your changes, then close the month again at the bottom.' : 'This month is locked.'}</span>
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

        <Section title="Bills" icon="bills" aside={progress(manual.map((c) => !(c.variable && !entered(c.id)) && isPaid(c)), 'paid', 'Tick when you have paid it')}>
          {!demo && (
            <ReceiptsInbox
              month={month}
              bills={here}
              locked={locked}
              amounts={form.amounts}
              onFile={(receipt, bill) => {
                const settled = receipt.kind === 'paid' && !isAuto(bill) ? [...form.settled.filter((x) => x !== bill.id), bill.id] : form.settled
                change({ amounts: { ...form.amounts, [bill.id]: String(receipt.amount_rm) }, settled })
                return flush()
              }}
            />
          )}
          <Card className="py-2">
            {BANK_GROUPS.map(([kinds, title]) => {
              const rows = manual.filter((c) => kinds.includes(c.kind)).sort((a, b) => Number(b.variable) - Number(a.variable))
              if (rows.length === 0) return null
              return (
                <div key={title} className="border-b border-zinc-800/40 py-1.5 last:border-0">
                  <h3 className="pl-8 pt-1 text-[10px] uppercase tracking-wider text-zinc-500">
                    {kinds.includes('installment') ? <a href="#/loans" className="hover:text-zinc-300">{title}</a> : title}
                  </h3>
                  {rows.map(paymentRow)}
                </div>
              )
            })}
            {manual.length === 0 && <p className="pl-8 text-sm text-zinc-500">Nothing to pay yourself this month.</p>}
            {removedLine(removed.filter((c) => !isAuto(c)))}
          </Card>
          {!locked && hints.unmatched.length > 0 && (
            <p className="mt-2 px-1 text-xs text-zinc-500">Paid in Belanja, not matched here: {hints.unmatched.map((bill) => bill.name).join(', ')}.</p>
          )}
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
                const ending = endingIn(auto, month)
                const dueDate = cardDueDate(card, month)
                // A hint from Planning, never counted.
                const estimate = records.plan?.cards[card.id]?.estimate_sen
                const dates = [
                  card.statement_day && `${dayIn(month, card.statement_day) > today ? 'comes out' : 'statement'} ${dayLabel(dayIn(month, card.statement_day))}`,
                  dueDate && `due ${dayLabel(dueDate)}`,
                ].filter(Boolean)
                return (
                  <Card key={card.id} className="py-2">
                    <Row
                      id={`row-${card.id}`}
                      check={<Check label={`${card.name} paid`} checked={statement && form.settled.includes(card.id)} disabled={!statement} onChange={(next) => toggle('settled', card.id, next)} />}
                      amount={<MoneyInput id={`fill-${card.id}`} fill className="w-full" label={`${card.name} statement`} placeholder={estimate ? `about ${wholeRm(estimate)}` : 'statement'} value={form.statements[card.id] ?? ''} onChange={(text) => change({ statements: { ...form.statements, [card.id]: text } })} />}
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
                          {ending.count > 0 && <span className="text-zinc-300"> · {ending.count} end{ending.count === 1 ? 's' : ''} this month, {rm(ending.freed_sen)} a month freed</span>}
                        </summary>
                        {auto.map(paymentRow)}
                      </details>
                    )}
                    {removedLine(removed.filter((c) => c.card_id === card.id && isAuto(c)))}
                    {records.statements?.filter((found) => found.card_id === card.id).map((found) => (
                      <StatementAttach
                        key={card.id}
                        found={found}
                        month={month}
                        typed={form.statements[card.id] ?? ''}
                        onChange={(statements) => gotStatements(card.id, statements)}
                        onUse={() => fillStatement(card.id, records.statements, true)}
                      />
                    ))}
                  </Card>
                )
              })}
            </div>
          </Section>
        )}

        <Section title="Savings" icon="savings" aside={progress(form.savings.filter((x) => x.name.trim() && x.amount.trim()).map((x) => form.settled.includes(savingKey({ name: x.name.trim(), account_id: x.goal || undefined }))), 'moved', 'Tick once transferred; it adds to the account')}>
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

        {/* A month that has not begun has no purchases to bring in. */}
        {(!before || records.belanjaRows !== null) && (
        <div id="transactions" className="mt-8 scroll-mt-28">
        <Section first title="Transactions" icon="transactions" aside="What the review counts">
            <div className="mb-3">
              <SyncBelanja
                month={month}
                correcting={correcting}
                locked={locked}
                synced={s?.belanja_sync ?? null}
                onDone={(result) => {
                  setRecords({ ...records, belanjaRows: result.rows ?? records.belanjaRows, belanjaAddedOn: result.added_on ?? records.belanjaAddedOn })
                  setTotals(result)
                  setError(undefined)
                  // The sync also brought the month's bills.
                  api<Records>('records', { month })
                    .then((next) => setRecords((now) => now && { ...now, belanjaBills: next.belanjaBills }))
                    .catch((reason: Error) => setError(reason.message))
                }}
              />
            </div>
            <label
              className={`flex cursor-pointer items-center justify-center rounded-xl border border-dashed p-3 text-sm ${dragging ? 'border-zinc-400 text-zinc-200' : 'border-zinc-800 text-zinc-500 hover:text-zinc-300'}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); if (!locked) void addExport(e.dataTransfer.files[0]) }}
            >
              {records.belanjaRows === null ? 'Drop your Belanja CSV here, or click to choose' : `Belanja: ${records.belanjaRows} purchases added${records.belanjaAddedOn ? ` ${shortDate(records.belanjaAddedOn)}` : ''}. Drop a new file to replace.`}
              <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { void addExport(e.target.files?.[0]); e.target.value = '' }} />
            </label>
        </Section>
        </div>
        )}
        {error && <p role="alert" className="mt-2 text-sm text-zinc-300">{error}</p>}

        <Section title="Notes" icon="notes" aside="Context helps the review">
          <textarea aria-label="Notes" rows={2} className={`${field} w-full`} placeholder="Anything that explains this month: a trip, a repair, a bonus spent" value={form.notes} onChange={(e) => change({ notes: e.target.value })} />
        </Section>
      </fieldset>
      {records.closed && correcting && <CloseMonth month={month} correcting adviceIsCurrent={false} onDone={() => setCorrecting(false)} />}
    </WithAside>
  )
}
