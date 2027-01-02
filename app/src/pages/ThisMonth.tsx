import { useEffect, useRef, useState } from 'react'
import { UsualAmount } from '../components/month/UsualAmount.tsx'
import { addMonths, daysUntil } from '../../../core/month.ts'
import { billHints } from '../../../domains/money/belanja-bills.ts'
import { amountFor, cardDueDate, dayIn, isAuto, isCurrent, isDue, isOnce, payDate, savingKey } from '../../../domains/money/assemble.ts'
import { amountNote, endingIn, fitOf, NEXT, nextUp } from '../../../domains/money/next.ts'
import type { CameIn, CardStatement, Commitment, Records, Summary } from '../../shared.ts'
import { AccountInput, linkFor } from '../components/AccountInput.tsx'
import { api, demo } from '../api.ts'
import { CloseMonth } from '../components/CloseMonth.tsx'
import { WithAside } from '../components/Layout.tsx'
import { MoneyInput } from '../components/MoneyInput.tsx'
import { Calendar, type Due } from '../components/month/Calendar.tsx'
import { Drops } from '../components/month/Drops.tsx'
import { toForm, toLog, unreadable, type Form } from '../components/month/form.ts'
import { Money } from '../components/month/Money.tsx'
import { MonthHeader } from '../components/month/MonthHeader.tsx'
import { Figure, NotAnAmount, PaymentRow } from '../components/month/PaymentRow.tsx'
import { BoughtSoFar, WhatCameIn } from '../components/month/Purchases.tsx'
import { ToDo } from '../components/month/ToDo.tsx'
import { dueText, headOf, nameOf } from '../components/month/words.ts'
import { Fold } from '../components/Fold.tsx'
import { PageFooter } from '../components/Page.tsx'
import { PlannedMonth } from '../components/PlannedMonth.tsx'
import { ReceiptsInbox } from '../components/ReceiptsInbox.tsx'
import { ReviewTeaser } from '../components/ReviewTeaser.tsx'
import { Check, Row, TrashButton } from '../components/rows.tsx'
import { attachStatement, StatementAttach } from '../components/StatementAttach.tsx'
import { StatementFoundCard } from '../components/StatementFound.tsx'
import { SyncBelanja } from '../components/SyncBelanja.tsx'
import { Card, Section, Tag } from '../components/ui.tsx'
import { field, quiet, secondary, show, statementAmount, withoutRm } from '../form.ts'
import { dayLabel, formatRm, monthLabel, rm, wholeRm } from '../format.ts'
import { useAutosave } from '../useAutosave.ts'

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

/** What was ticked when the page was opened sinks; the rest goes by due date. A row never jumps under the pointer. */
const order = <T,>(rows: T[], done: (row: T) => boolean, due: (row: T) => string | null) =>
  [...rows].sort((a, b) => Number(done(a)) - Number(done(b)) || (due(a) ?? '9').localeCompare(due(b) ?? '9'))

const dayOf = (iso: string) => {
  const d = new Date(iso)
  return dayLabel(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
}

/** Remounted for each month, so nothing carries over between them. */
export function MonthForm({ month, today, onSaved }: { month: string; today: string; onSaved: () => void }) {
  const [records, setRecords] = useState<Records>()
  const [form, setForm] = useState<Form>()
  const [totals, setTotals] = useState<Pick<Records, 'summary' | 'problem'>>({ summary: null, problem: null })
  const [correcting, setCorrecting] = useState(false)
  const [error, setError] = useState<string>()
  /** The amount being typed, so nothing is said about it halfway. */
  const [typing, setTyping] = useState<string>()
  /** What was just ticked together, so one tap can take it back. */
  const [ticked, setTicked] = useState<string[]>([])
  /** Lines whose usual amount was changed here, as they were before. */
  const [was, setWas] = useState<Record<string, Commitment>>({})
  const [came, setCame] = useState<CameIn>()
  const [moneyIn, setMoneyIn] = useState<boolean>()
  const [writingNote, setWritingNote] = useState(false)
  /** A PDF dropped on the page, while it is not known which card it belongs to. */
  const [dropped, setDropped] = useState<File>()
  /** What became of a dropped file, said where it can be seen from anywhere on the page. */
  const [notice, setNotice] = useState<string>()
  const version = useRef<string | null>(null)
  /** The log as last saved, which an unreadable box falls back to. */
  const saved = useRef<Records['log']>(null)

  useEffect(() => {
    api<Records>('records', { month })
      .then((next) => {
        version.current = next.logVersion
        saved.current = next.log
        setRecords(next)
        setForm(toForm(next))
        setTotals(next)
      })
      .catch((reason: Error) => setError(reason.message))
  }, [month])

  const { status, queue, flush } = useAutosave<Form>(async (value) => {
    const first = version.current === null
    const log = toLog(month, value, records!, saved.current)
    const result = await api<{ version: string; summary: Summary | null; problem: string | null }>('log', {
      method: 'PUT',
      month,
      body: { value: log, version: version.current, correcting },
    })
    version.current = result.version
    saved.current = log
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
    // A group ticked together can still be undone after other edits; unticking one by hand takes it out.
    if (next.settled) setTicked((ids) => ids.filter((id) => next.settled!.includes(id)))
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
  /** Writes one line of the setup. `before` is kept to undo it; without it, this is the undo. */
  const writeLine = async (line: Commitment, before?: Commitment) => {
    try {
      const value = { ...setup, commitments: setup.commitments.map((c) => (c.id === line.id ? line : c)) }
      const result = await api<{ version: string; plan: Records['plan'] }>('setup', { method: 'PUT', month, body: { value, version: records.setupVersion } })
      setRecords((now) => now && { ...now, setup: value, setupVersion: result.version, plan: result.plan })
      setWas((now) => (before ? { ...now, [line.id]: before } : Object.fromEntries(Object.entries(now).filter(([id]) => id !== line.id))))
      setError(undefined)
    } catch (reason) {
      setError((reason as Error).message)
      setNotice((reason as Error).message)
    }
  }
  const setAmount = (id: string, text: string) => change({ amounts: { ...form.amounts, [id]: text } })
  const toSen = (text: string) => Math.round(Number(withoutRm(text)) * 100)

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
  const running = next.phase === 'open' || next.phase === 'ended'
  const entered = (id: string) => Boolean(form.amounts[id]?.trim())
  /** What charges itself is paid when its card is; everything else when ticked. */
  const isPaid = (c: Commitment) => form.settled.includes(isAuto(c) ? c.card_id! : c.id)
  const wasDone = new Set(records.log?.settled ?? [])
  const cardName = (id: string | undefined) => cards.find((card) => card.id === id)?.name
  const billDue = (c: Commitment) => (c.due_day && !isAuto(c) ? dayIn(month, c.due_day) : null)
  const tickedOn = (id: string) => {
    const at = records.log?.ticked_at?.[id]
    return wasDone.has(id) && form.settled.includes(id) && at ? <span className="shrink-0 text-xs text-zinc-500">ticked {dayOf(at)}</span> : null
  }

  // Red is late. Amber is due within a few days, on the most pressing one only.
  const coming = running
    ? owed.map((o) => o.due).filter((d): d is string => d !== null && daysUntil(d, today) >= 0).sort()[0]
    : undefined
  const pressing = coming !== undefined && daysUntil(coming, today) <= NEXT.soonDays ? owed.find((o) => o.due === coming)?.id : undefined
  const dueShown = (id: string, date: string, paid: boolean) => {
    const waiting = running && !paid
    const tone = !waiting ? 'text-zinc-500' : daysUntil(date, today) < 0 ? 'text-red-400' : id === pressing ? 'text-amber-400' : 'text-zinc-500'
    return <span className={`shrink-0 text-xs ${tone}`}>{waiting ? dueText(date, today) : `due ${dayLabel(date)}`}</span>
  }

  const removedLine = (items: Commitment[]) =>
    !locked && items.length > 0 && (
      <p className="flex flex-wrap items-center gap-x-3 pl-8 pt-2 text-xs text-zinc-500">
        Removed this month:
        {items.map((c) => (
          <button key={c.id} type="button" className={quiet} title="Put it back" onClick={() => toggle('skipped', c.id, false)}>
            {c.name} ↺
          </button>
        ))}
      </p>
    )

  // What Belanja said at the last sync. A hint beside the tick: nothing is ticked without a tap.
  const countedSen = (c: Commitment) => {
    const typed = form.amounts[c.id]?.trim()
    return typed ? toSen(typed) : c.variable ? null : Math.round(c.amount_rm * 100)
  }
  const hints = billHints(
    records.belanjaBills,
    due.map((c) => ({ id: c.id, name: c.name, amount_sen: countedSen(c) ?? Math.round(c.amount_rm * 100) })),
  )
  /** Paid in full there, for the amount counted here: safe to tick together, once asked. */
  const paidThere = locked || !running ? [] : manual.filter((c) => {
    const bill = hints.paid.get(c.id)
    return bill !== undefined && bill.left_sen === 0 && countedSen(c) === bill.paid_sen && !form.settled.includes(c.id)
  })
  const belanjaHint = (c: Commitment) => {
    const bill = hints.paid.get(c.id)
    if (!bill || locked || isAuto(c) || form.settled.includes(c.id)) return null
    return (
      <span className="text-xs text-zinc-500" title={`Belanja calls it “${bill.name}”`}>
        {bill.left_sen > 0 ? (
          `Belanja: ${rm(bill.left_sen)} left`
        ) : (
          <>
            <span className="text-zinc-300">Belanja says paid</span>
            {countedSen(c) !== bill.paid_sen && (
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
    const date = billDue(c)
    const text = form.amounts[c.id] ?? ''
    const note = locked || typing === c.id || !entered(c.id) || unreadable(text) ? null : amountNote(Number(withoutRm(text)), last)
    const ends = c.kind === 'installment' && c.ends === month
    return (
      <PaymentRow
        key={c.id}
        commitment={c}
        locked={locked}
        auto={auto}
        value={text}
        paid={isPaid(c)}
        fresh={!wasDone.has(auto ? c.card_id! : c.id)}
        needsAmount={needsAmount}
        placeholder={c.variable ? (last === undefined ? `about ${formatRm(c.amount_rm)}` : `last ${formatRm(last)}`) : formatRm(c.amount_rm)}
        last={before ? undefined : last}
        due={date && dueShown(c.id, date, isPaid(c))}
        tags={
          <>
            {!auto && c.card_id && <Tag>{cardName(c.card_id)}</Tag>}
            {ends && <Tag>{isOnce(c) ? 'paid once' : 'last payment'}</Tag>}
          </>
        }
        onAmount={(value) => setAmount(c.id, value)}
        onPaid={(on) => toggle('settled', c.id, on)}
        onRemove={() => toggle('skipped', c.id, true)}
        onTyping={(on) => setTyping(on ? c.id : undefined)}
      >
        {!auto && tickedOn(c.id)}
        {belanjaHint(c)}
        {!c.variable && typing !== c.id && entered(c.id) && !unreadable(text) && (
          <UsualAmount
            commitment={c}
            month={month}
            usual={amountFor(c, month)}
            typed={Number(withoutRm(text))}
            used={was[c.id]}
            onUse={!locked && !ends && !c.settled && !isOnce(c) ? (next) => void writeLine(next, c) : undefined}
            onUndo={() => void writeLine(was[c.id]!)}
          />
        )}
        {ends && !isOnce(c) && isPaid(c) && (
          <span className="text-xs text-zinc-300">Last one. {formatRm(c.amount_rm)} a month is yours again from {nameOf(addMonths(month, 1))}.</span>
        )}
        {note && (
          <span role="status" className={`text-xs ${note.odd ? 'text-zinc-200' : 'text-zinc-500'}`}>
            {note.odd ? `Last time was ${formatRm(last!)}. Is this right?` : `${formatRm(Math.abs(note.change_sen) / 100)} ${note.change_sen > 0 ? 'more' : 'less'} than last time`}
          </span>
        )}
      </PaymentRow>
    )
  }

  async function addExport(file: File | undefined) {
    if (!file) return
    if (records!.belanjaRows !== null && !window.confirm('Replace the export already added for this month?')) return
    try {
      const csv = await file.text()
      const result = await api<{ rows: number; added_on: string | null; summary: Summary | null; problem: string | null }>('belanja', { method: 'PUT', month, body: { csv, correcting } })
      setRecords((now) => now && { ...now, belanjaRows: result.rows, belanjaAddedOn: result.added_on })
      setTotals(result)
      setError(undefined)
      setNotice(`Added ${result.rows} purchase${result.rows === 1 ? '' : 's'} from ${file.name}.`)
    } catch (reason) {
      setError((reason as Error).message)
      setNotice((reason as Error).message)
    }
  }

  /** A statement attached or read: shown at once, and its total put in an empty box. */
  const gotStatements = (card: string, statements: CardStatement[]) => {
    setRecords((now) => now && { ...now, statements })
    fillStatement(card, statements, false)
    void reloadFound()
  }
  /** What the statements show, worked out again. Only a help, so a failure leaves what is there. */
  const reloadFound = () =>
    api<Records>('records', { month })
      .then((next) => setRecords((now) => now && { ...now, statementFound: next.statementFound }))
      .catch(() => undefined)
  const attach = async (card: string, file: File) => {
    setDropped(undefined)
    const found = records.statements?.find((s) => s.card_id === card)
    if (!found) return
    try {
      const statements = await attachStatement(found, month, file)
      if (statements) {
        gotStatements(card, statements)
        setNotice(`Statement attached to ${found.card}.`)
      }
      setError(undefined)
    } catch (reason) {
      setError((reason as Error).message)
      setNotice((reason as Error).message)
    }
  }
  const dropFile = (file: File) => {
    if (locked) return setNotice('This month is locked, so the file was not added.')
    if (!/\.(csv|pdf)$/i.test(file.name)) return setNotice('Drop a Belanja CSV or a card statement PDF.')
    if (/\.csv$/i.test(file.name)) return before ? setNotice(`${nameOf(month)} has not begun, so there are no purchases to add.`) : void addExport(file)
    if (cards.length === 1) return void attach(cards[0]!.id, file)
    setDropped(file)
  }

  const s = totals.summary
  const reviewLink = (
    <a href={`#/review/${month}`} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 px-5 py-3 text-sm text-zinc-200 hover:border-zinc-600 hover:text-zinc-100">
      <span>
        Review
        <span className="block text-xs text-zinc-500">{s?.checklist.over_sen ? 'What pushed it over, and what to do' : 'How the month is going, with advice'}</span>
      </span>
      <span aria-hidden>→</span>
    </a>
  )
  const cardsAbout = records.plan ? cards.filter((c) => !form.statements[c.id]?.trim()).reduce((sum, c) => sum + (records.plan!.cards[c.id]?.estimate_sen ?? 0), 0) : 0
  const fit = before ? fitOf(records.plan) : null

  const head = headOf({
    month,
    today,
    phase: next.phase,
    startsIn: next.starts_in,
    fit,
    open: owed,
    owed_sen: owed.reduce((sum, o) => sum + (o.amount_sen ?? 0), 0),
    out_sen: s?.checklist.out.total_sen ?? null,
    over_sen: s?.checklist.over_sen ?? null,
    short: s?.checklist.savings.status === 'far',
  })
  const things = s?.checklist.to_do.total ?? 0
  const score = running && things > 0 ? { value: things - owed.length, total: things, words: 'paid or moved' } : undefined

  const payday = setup.payday === undefined ? null : payDate(month, setup.payday)
  /** As printed on the statement once it is read; the day in Setup until then. */
  const dueOf = (card: (typeof cards)[number]) => records.statements?.find((s) => s.card_id === card.id)?.dates?.due ?? cardDueDate(card, month)
  const calendar: Due[] = [
    ...manual.flatMap((c) => {
      const date = billDue(c)
      return date ? [{ date, name: c.name, done: !(c.variable && !entered(c.id)) && isPaid(c) }] : []
    }),
    ...cards.flatMap((card) => {
      const date = dueOf(card)
      return date?.startsWith(month) ? [{ date, name: card.name, done: Boolean(form.statements[card.id]?.trim()) && form.settled.includes(card.id) }] : []
    }),
  ]

  const unread = (records.statements ?? []).flatMap((found) => (found.check?.read_ok && found.check.not_recorded.length ? [{ id: found.card_id, card: found.card, count: found.check.not_recorded.length }] : []))
  const syncAsked = next.steps.some((step) => step.kind === 'sync')
  const behind = records.behind

  const aside = (
    <>
      {records.closed && <ReviewTeaser month={month} fallback={reviewLink} />}
      <ToDo>
        {dropped && (
          <div role="group" aria-label="Which card is this statement for?">
            <p className="text-zinc-100">Which card is “{dropped.name}” for?</p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {cards.map((card, at) => <button key={card.id} type="button" autoFocus={at === 0} className={secondary} onClick={() => void attach(card.id, dropped)}>{card.name}</button>)}
              <button type="button" className={quiet} onClick={() => setDropped(undefined)}>Cancel</button>
            </div>
          </div>
        )}
        {s?.limit && <p className={s.limit.tone === 'red' ? 'text-red-400' : s.limit.tone === 'amber' ? 'text-amber-400' : 'text-zinc-300'}>{s.limit.text}</p>}
        {(paidThere.length > 0 || ticked.length > 0) && (
          <div>
            {paidThere.length > 0 && (
              <>
                <p className="text-zinc-100">Belanja says {paidThere.length} {paidThere.length === 1 ? 'is' : 'are'} paid</p>
                <p className="text-xs text-zinc-400">{paidThere.map((c) => c.name).join(', ')}</p>
                <button type="button" className={`${secondary} mt-1.5`} onClick={() => tickAll(paidThere.map((c) => c.id))}>
                  {paidThere.length === 1 ? 'Tick it' : paidThere.length === 2 ? 'Tick both' : `Tick all ${paidThere.length}`}
                </button>
              </>
            )}
            {ticked.length > 0 && !locked && (
              <p role="status" className="text-xs text-zinc-400">
                {ticked.length} ticked. <button type="button" className={`${quiet} underline underline-offset-4`} onClick={() => change({ settled: form.settled.filter((x) => !ticked.includes(x)) })}>Undo</button>
              </p>
            )}
          </div>
        )}
        {behind && (
          <div>
            <a href={`#/month/${behind.month}`} className="text-zinc-100 hover:underline">
              {behind.items.length > 0 ? `Not ticked in ${nameOf(behind.month)}` : `Close ${nameOf(behind.month)}`} <span aria-hidden>→</span>
            </a>
            {behind.items.length > 0 && (
              <p className="text-xs text-zinc-400">
                {behind.items.map((i) => [i.name, i.amount_sen !== null && rm(i.amount_sen), i.due && dueText(i.due, today)].filter(Boolean).join(' ')).join(' · ')}
              </p>
            )}
          </div>
        )}
        {!before && <ReceiptsInbox
          month={month}
          bills={here}
          locked={locked || demo}
          amounts={form.amounts}
          onFile={(receipt, bill) => {
            const settled = receipt.kind === 'paid' && !isAuto(bill) ? [...form.settled.filter((x) => x !== bill.id), bill.id] : form.settled
            change({ amounts: { ...form.amounts, [bill.id]: String(receipt.amount_rm) }, settled })
            return flush()
          }}
        />}
        {/* A month that has not begun has no purchases to bring in, and a closed one takes none. */}
        {!before && !locked && (
          <div id="transactions" className="space-y-2">
            <p className="text-zinc-100">{syncAsked ? 'Get your new purchases' : 'Purchases'}</p>
            <SyncBelanja
              month={month}
              correcting={correcting}
              locked={locked}
              synced={s?.belanja_sync ?? null}
              onCame={setCame}
              onDone={(result) => {
                setRecords((now) => now && { ...now, belanjaRows: result.rows ?? now.belanjaRows, belanjaAddedOn: result.added_on ?? now.belanjaAddedOn })
                setTotals(result)
                setError(undefined)
                // The sync also brought the month's bills.
                api<Records>('records', { month })
                  .then((fresh) => setRecords((now) => now && { ...now, belanjaBills: fresh.belanjaBills, belanjaRows: fresh.belanjaRows, belanjaAddedOn: fresh.belanjaAddedOn }))
                  .catch((reason: Error) => setError(reason.message))
              }}
            />
            {came && <WhatCameIn key={`${came.count}-${came.total_sen}`} came={came} locked={locked} onSay={(line) => change({ notes: [form.notes.trim(), line].filter(Boolean).join('\n') })} />}
            {hints.unmatched.length > 0 && <p className="text-xs text-zinc-500">Paid in Belanja, not matched here: {hints.unmatched.map((bill) => bill.name).join(', ')}.</p>}
            <details className="text-xs text-zinc-500">
              <summary className="cursor-pointer hover:text-zinc-300">Sync not working?</summary>
              <label className="mt-2 flex cursor-pointer items-center justify-center rounded-xl border border-dashed border-zinc-800 p-3 text-center hover:text-zinc-300">
                Drop your Belanja CSV anywhere, or click to choose
                <input type="file" accept=".csv,text/csv" aria-label="Belanja CSV" className="sr-only" onChange={(e) => { void addExport(e.target.files?.[0]); e.target.value = '' }} />
              </label>
            </details>
          </div>
        )}
        {unread.map((u) => (
          <a key={u.id} href={`#/review/${month}`} className="block text-zinc-300 hover:underline">
            {u.count} purchase{u.count === 1 ? '' : 's'} on {u.card} not in Belanja <span aria-hidden>→</span>
          </a>
        ))}
        {next.steps.some((step) => step.kind === 'close') && (
          <a href={`#/review/${month}`} className="text-zinc-100 hover:underline">Close {nameOf(month)} <span aria-hidden>→</span></a>
        )}
      </ToDo>
      {fit && <PlannedMonth fit={fit} />}
      {!before && <Calendar month={month} today={today} payday={payday} due={calendar} locked={locked} />}
      {!before && s && <Money totals={s.checklist} payDue={running && form.salary.received && form.salary.date > today ? form.salary.date : null} cardsAbout_sen={cardsAbout} closed={records.closed} />}
      {/* Before anything is entered there is no review to read. */}
      {!records.closed && !(before && records.log === null) && reviewLink}
    </>
  )

  const removedSaving = (setup.savings_plan ?? []).filter((p) => !form.savings.some((x) => x.name === p.name))
  const salaryShown = setup.pay.length > 0 || Boolean(form.salary.net)
  const savingId = (row: Form['savings'][number]) => savingKey({ name: row.name.trim(), account_id: row.goal || undefined })
  const moneyOpen = moneyIn ?? (!salaryShown || !form.salary.received || form.income.length > 0)
  const income = s?.checklist.income_sen ?? null

  return (
    <>
      <Drops onFile={dropFile} />
      {notice && (
        <p role="status" className="fixed inset-x-0 bottom-4 z-30 mx-auto flex w-fit max-w-[90vw] items-center gap-3 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm text-zinc-100">
          {notice}
          <button type="button" className={quiet} onClick={() => setNotice(undefined)}>OK</button>
        </p>
      )}
      <MonthHeader month={month} head={head} countdown={next.countdown} score={score} status={status} onRetry={() => { queue(form); void flush() }} />
      <WithAside flow slim aside={aside}>
        {records.closed && (
          <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-zinc-400">
            <span><Tag>closed</Tag> {correcting ? 'Make your changes, then close the month again at the bottom.' : 'This month is locked.'}</span>
            {!correcting && !demo && <button type="button" className={secondary} onClick={() => setCorrecting(true)}>Make a correction</button>}
          </Card>
        )}
        {totals.problem && <Card className="mb-4 whitespace-pre-wrap text-sm text-zinc-300">{totals.problem}</Card>}
        {error && <p role="alert" className="mb-4 text-sm text-zinc-200">{error}</p>}

        <fieldset disabled={locked} className="min-w-0">
          <Section first title="Bills" icon="bills" aside={progress(manual.map((c) => !(c.variable && !entered(c.id)) && isPaid(c)), 'paid', 'Tick when you have paid it')}>
            <Card className="py-2">
              {BANK_GROUPS.map(([kinds, title]) => {
                const rows = order(manual.filter((c) => kinds.includes(c.kind)), (c) => wasDone.has(c.id), billDue)
                if (rows.length === 0) return null
                return (
                  <div key={title} className="border-b border-zinc-800/40 py-1.5 last:border-0">
                    {rows.length > 1 && (
                      <h3 className="pl-8 pt-1 text-[10px] uppercase tracking-wider text-zinc-500">
                        {kinds.includes('installment') ? <a href="#/loans" className="hover:text-zinc-300">{title}</a> : title}
                      </h3>
                    )}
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
                {order(cards, (card) => wasDone.has(card.id), (card) => dueOf(card)).map((card) => {
                  const auto = here.filter((c) => c.card_id === card.id && isAuto(c)).sort((a, b) => Number(b.variable) - Number(a.variable))
                  const text = form.statements[card.id] ?? ''
                  const statement = Boolean(text.trim())
                  const paid = statement && form.settled.includes(card.id)
                  const ending = endingIn(auto, month)
                  const dueDate = dueOf(card)
                  const out = card.statement_day ? dayIn(month, card.statement_day) : null
                  // A hint from Planning, never counted.
                  const estimate = records.plan?.cards[card.id]?.estimate_sen
                  return (
                    <Card key={card.id} className="py-2">
                      <Row
                        id={`row-${card.id}`}
                        check={<Check label={`${card.name} paid`} checked={paid} disabled={!statement} draw={!wasDone.has(card.id)} onChange={(on) => toggle('settled', card.id, on)} />}
                        amount={
                          locked ? <Figure text={text} /> : (
                            <MoneyInput id={`fill-${card.id}`} fill={!paid} className="w-full" label={`${card.name} statement`} placeholder={estimate ? `about ${wholeRm(estimate)}` : 'statement'} value={text} onChange={(value) => change({ statements: { ...form.statements, [card.id]: value } })} />
                          )
                        }
                      >
                        <span
                          className={`font-medium ${locked ? '' : 'cursor-pointer'} ${paid ? 'text-zinc-500' : 'text-zinc-100'}`}
                          onClick={() => {
                            if (locked) return
                            if (statement) toggle('settled', card.id, !paid)
                            else document.getElementById(`fill-${card.id}`)?.focus()
                          }}
                        >
                          {card.name}
                        </span>
                        {out && <span className="text-xs text-zinc-500">{out > today ? 'statement out' : 'statement'} {dayLabel(out)}</span>}
                        {dueDate && dueShown(card.id, dueDate, paid)}
                        {!out && !dueDate && <a href="#/setup" className="text-xs text-zinc-500 underline hover:text-zinc-300">add statement and due dates</a>}
                        {tickedOn(card.id)}
                        <NotAnAmount text={text} />
                      </Row>
                      {auto.length > 0 && (
                        // Nothing to do here, so it stays folded unless an amount is needed.
                        <details open={auto.some((c) => c.variable && !entered(c.id))} className="mt-1 border-t border-zinc-800/40 pt-1">
                          <summary className="cursor-pointer py-1 pl-8 text-xs text-zinc-500 hover:text-zinc-300">
                            Charged automatically · {auto.length}
                            {s?.auto[card.id] && ` · ${rm(s.auto[card.id]!.total_sen)}`}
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
                          card={card}
                          month={month}
                          typed={text}
                          locked={locked}
                          onChange={(statements) => gotStatements(card.id, statements)}
                          onUse={() => fillStatement(card.id, records.statements, true)}
                        />
                      ))}
                    </Card>
                  )
                })}
                {records.statementFound && <StatementFoundCard found={records.statementFound} cards={cards} month={month} onChanged={reloadFound} />}
              </div>
            </Section>
          )}

          <Section title="Savings" icon="savings" aside={progress(form.savings.filter((x) => x.name.trim() && x.amount.trim()).map((x) => form.settled.includes(savingId(x))), 'moved', 'Tick once transferred; it adds to the account')}>
            <Card className="py-2">
              {order(form.savings, (row) => wasDone.has(savingId(row)), () => null).map((row) => {
                const edit = (next: Partial<typeof row>) => change({ savings: form.savings.map((x) => (x.key === row.key ? { ...x, ...next } : x)) })
                const id = savingId(row)
                const complete = Boolean(row.name.trim() && row.amount.trim())
                const moved = complete && form.settled.includes(id)
                return (
                  <Row
                    key={row.key}
                    id={`row-${id}`}
                    check={<Check label={`${row.name || 'Saving'} transferred`} checked={moved} disabled={!complete} draw={!wasDone.has(id)} onChange={(on) => toggle('settled', id, on)} />}
                    amount={locked ? <Figure text={row.amount} /> : <MoneyInput plain fill={!moved && !row.amount.trim()} className="w-full" label={`${row.name || 'Saving'} amount`} value={row.amount} onChange={(value) => edit({ amount: value })} />}
                    trash={!locked && <TrashButton label={`Remove ${row.name || 'saving'} for this month`} onClick={() => change({ savings: form.savings.filter((x) => x.key !== row.key) })} />}
                  >
                    {row.key.startsWith('s') && (setup.savings_plan ?? []).some((p) => p.name === row.name) ? (
                      <span className={moved ? 'text-zinc-500' : ''}>{row.name}</span>
                    ) : (
                      <AccountInput className="w-full rounded-md border border-transparent bg-transparent text-sm text-zinc-300 placeholder:text-zinc-600 hover:border-zinc-800 focus:border-zinc-500" value={row.name} accounts={records.accounts} onChange={(name, goal) => edit({ name, goal })} />
                    )}
                    {tickedOn(id)}
                    <NotAnAmount text={row.amount} />
                  </Row>
                )
              })}
              {!locked && (
                <div className="flex flex-wrap items-center gap-x-4 pl-8 pt-1">
                  <button type="button" className={quiet} onClick={() => change({ savings: [...form.savings, { key: crypto.randomUUID(), name: '', amount: '', goal: '' }] })}>+ Other saving</button>
                  {removedSaving.map((p) => (
                    <button key={p.name} type="button" className={quiet} title="Put it back" onClick={() => change({ savings: [...form.savings, { key: `s-back-${crypto.randomUUID()}`, name: p.name, amount: show(p.amount_rm), goal: linkFor(p.name, p.account_id, records.accounts) }] })}>
                      {p.name} ↺
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </Section>
        </fieldset>

        <BoughtSoFar bought={s?.bought ?? null} rows={records.belanjaRows} addedOn={records.belanjaAddedOn} />

        <Fold id="money-in" title="Money in" icon="income" open={moneyOpen} onToggle={() => setMoneyIn(!moneyOpen)} figure={income === null ? undefined : { value: rm(income) }}>
          <fieldset disabled={locked} className="min-w-0">
            <Card className="py-2">
              {!salaryShown ? (
                <p className="pl-8 text-sm text-zinc-500">Add your pay in <a href="#/setup" className="underline">Setup</a> and it appears here every month.</p>
              ) : form.salary.received ? (
                <Row
                  amount={locked ? <Figure text={form.salary.net} /> : <MoneyInput plain className="w-full" label="Salary amount" value={form.salary.net} onChange={(text) => change({ salary: { ...form.salary, net: text } })} />}
                  trash={!locked && <TrashButton label="No salary this month" onClick={() => change({ salary: { ...form.salary, received: false } })} />}
                >
                  Salary
                  <input type="date" aria-label="Salary date" className="rounded-md border border-transparent bg-transparent text-xs text-zinc-500 hover:border-zinc-800 focus:border-zinc-500" value={form.salary.date} onChange={(e) => change({ salary: { ...form.salary, date: e.target.value } })} />
                  <NotAnAmount text={form.salary.net} />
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
                    amount={locked ? <Figure text={entry.net} /> : <MoneyInput className="w-full" label="Other income amount" value={entry.net} onChange={(text) => edit({ net: text })} />}
                    trash={!locked && <TrashButton label="Remove income" onClick={() => change({ income: form.income.filter((e) => e.key !== entry.key) })} />}
                  >
                    <input aria-label="Other income from" placeholder="Bonus, claim…" className={`${field} w-32 flex-1`} value={entry.note} onChange={(e) => edit({ note: e.target.value })} />
                    <input type="date" aria-label="Other income date" className={`${field} w-36`} value={entry.date} onChange={(e) => edit({ date: e.target.value })} />
                    <NotAnAmount text={entry.net} />
                  </Row>
                )
              })}
              {!locked && (
                <div className="pl-8 pt-1">
                  <button type="button" className={quiet} onClick={() => change({ income: [...form.income, { key: crypto.randomUUID(), date: payDate(month, setup.payday), net: '', note: '' }] })}>+ Other income</button>
                </div>
              )}
            </Card>
          </fieldset>
        </Fold>
      </WithAside>

      {(form.notes || !locked) && <PageFooter>
        <div>
          {form.notes || writingNote ? (
            <label className="block text-xs text-zinc-500">
              Note for the review
              <textarea aria-label="Notes" rows={2} autoFocus={writingNote} disabled={locked} className={`${field} mt-1.5 block w-full lg:max-w-[calc(100%-23rem)]`} placeholder="Anything that explains this month: a trip, a repair, a bonus spent" value={form.notes} onChange={(e) => change({ notes: e.target.value })} />
            </label>
          ) : (
            !locked && <button type="button" className={quiet} onClick={() => setWritingNote(true)}>+ Note for the review</button>
          )}
        </div>
      </PageFooter>}
      {records.closed && correcting && <CloseMonth month={month} correcting adviceIsCurrent={false} onDone={() => setCorrecting(false)} />}
    </>
  )
}
