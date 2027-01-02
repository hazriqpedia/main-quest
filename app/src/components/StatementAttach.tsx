/** Attach the bank's PDF for a card, and a line saying what the check found. */
import { useState } from 'react'
import { datesSaid } from '../../../domains/money/statement-dates.ts'
import type { CardStatement, Records } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { quiet, statementAmount } from '../form.ts'
import { rm, shortDate } from '../format.ts'
import { ReadStatement } from './ReadStatement.tsx'

const asText = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('Could not read that file.'))
    reader.readAsDataURL(file)
  })

function summary(found: CardStatement, month: string, typed: string, reread: () => void, onUse: () => void) {
  const { check, problem } = found
  if (problem) return problem
  if (!check) {
    return <>Not read yet. If the file you chose is still in Downloads or on the Desktop, delete it. <ReadStatement month={month} card={found.card_id} label={typed.trim() ? 'Read it' : 'Read it and fill in the amount'} onDone={reread} /></>
  }
  const total = statementAmount(found)
  const same = Number(typed.replaceAll(',', '')) === Number(total)
  const items = [
    check.not_recorded.length && `${check.not_recorded.length} not in Belanja`,
    check.shared.length && `${rm(check.others_sen)} looks like others’ share`,
    check.fees.length && `${check.fees.length} fee${check.fees.length === 1 ? '' : 's'}`,
  ].filter(Boolean)
  return (
    <>
      {!check.read_ok && 'The lines read do not add up to the total, so the amount is left to you. '}
      {total !== null && (
        <>
          Statement total {rm(check.total_sen)}
          {same ? ', as entered' : <> <button type="button" className={`${quiet} underline decoration-zinc-700 underline-offset-4`} onClick={onUse}>Use this amount</button></>}
          {'. '}
        </>
      )}
      Checked: {items.length ? items.join(' · ') : 'everything matches'}. <a href={`#/review/${month}`} className="underline underline-offset-4">See it</a>
    </>
  )
}

/** Attaches a PDF to the card's month, asking first when one is there. Null when the person said no. */
export async function attachStatement(found: CardStatement, month: string, file: File): Promise<CardStatement[] | null> {
  if (found.attached && !window.confirm(`Replace the ${found.card} statement already attached?`)) return null
  return (await api<{ statements: CardStatement[] }>('statement', { method: 'PUT', month, body: { card: found.card_id, pdf: await asText(file) } })).statements
}

/** Chooses a PDF and attaches it to the card's month. Asks first when one is already there. */
export function AttachButton({ found, month, label, name, onChange }: {
  found: CardStatement
  month: string
  label: string
  /** For screen readers, naming the card. */
  name: string
  onChange: (statements: CardStatement[]) => void
}) {
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)
  const attach = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setProblem(undefined)
    try {
      const statements = await attachStatement(found, month, file)
      if (statements) onChange(statements)
    } catch (reason) {
      setProblem((reason as Error).message)
    }
    setBusy(false)
  }
  if (demo) return null
  return (
    <>
      <label className="cursor-pointer text-xs text-zinc-500 underline decoration-zinc-700 underline-offset-4 focus-within:text-zinc-100 hover:text-zinc-200">
        {busy ? 'Saving…' : label}
        <input type="file" accept=".pdf,application/pdf" aria-label={name} className="sr-only" onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = '' }} />
      </label>
      {problem && <p role="alert" className="mt-0.5 w-full text-zinc-200">{problem}</p>}
    </>
  )
}

export function StatementAttach({ found, card, month, typed, locked, onChange, onUse }: {
  found: CardStatement
  /** Its days as in Setup. */
  card: { statement_day?: number | undefined; due_day?: number | undefined }
  month: string
  /** What the card's amount box holds now. */
  typed: string
  /** A closed month shows what is attached and offers no change. */
  locked?: boolean
  onChange: (statements: CardStatement[]) => void
  /** Put the statement's total in the amount box, replacing what is there. */
  onUse: () => void
}) {
  const [problem, setProblem] = useState<string>()
  const [reading, setReading] = useState(false)
  const reload = () => api<Records>('records', { month })
  const dates = found.dates && datesSaid(found.dates, month, card)

  const send = async (run: () => Promise<{ statements: CardStatement[] }>) => {
    setProblem(undefined)
    try {
      onChange((await run()).statements)
    } catch (reason) {
      setProblem((reason as Error).message)
    }
  }

  const readDates = async () => {
    setReading(true)
    await send(async () => {
      await api('statement-facts', { method: 'POST', body: { month, card: found.card_id } })
      return reload()
    })
    setReading(false)
  }

  return (
    <div className="mt-1 border-t border-zinc-800/40 py-1 pl-8 text-xs text-zinc-500">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {found.attached && <span className="text-zinc-300">Statement attached ✓{found.attached_on && ` ${shortDate(found.attached_on)}`}</span>}
        {!locked && <AttachButton found={found} month={month} label={found.attached ? 'Replace' : 'Attach statement (PDF)'} name={`${found.card} statement file`} onChange={onChange} />}
        {found.attached && !demo && !locked && (
          <button
            type="button"
            className={quiet}
            onClick={() => {
              if (!window.confirm(`Remove the attached ${found.card} statement?`)) return
              const for_good = window.confirm('Delete its earlier copies too, for good?\n\nOK: the PDF and its copies go. Lines already read from it, and reviews written from them, stay. Cancel: a copy of the PDF stays in history. Backups already made still hold it.')
              void send(() => api('statement-remove', { method: 'POST', month, body: { card: found.card_id, for_good } }))
            }}
          >
            Remove
          </button>
        )}
      </div>
      {found.attached && <p className="mt-0.5">{summary(found, month, typed, () => void send(reload), onUse)}</p>}
      {dates && <p className="mt-0.5">{dates.words}{dates.setup && <> <a href="#/setup" className="underline underline-offset-4">Change it in Setup</a></>}</p>}
      {found.check && !found.facts_read && !demo && (
        <button type="button" className={`${quiet} mt-0.5 underline decoration-zinc-700 underline-offset-4`} title="On this Mac. Nothing is sent." disabled={reading} onClick={() => void readDates()}>
          {reading ? 'Reading it on this Mac…' : 'Read its dates and instalments too'}
        </button>
      )}
      {problem && <p role="alert" className="mt-0.5 text-zinc-200">{problem}</p>}
    </div>
  )
}
