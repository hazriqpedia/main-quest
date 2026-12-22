/** Attach the bank's PDF for a card, and a line saying what the check found. */
import { useState } from 'react'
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
    return <>Not read yet. <ReadStatement month={month} card={found.card_id} label={typed.trim() ? 'Read it' : 'Read it and fill in the amount'} onDone={reread} /></>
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

export function StatementAttach({ found, month, typed, onChange, onUse }: {
  found: CardStatement
  month: string
  /** What the card's amount box holds now. */
  typed: string
  onChange: (statements: CardStatement[]) => void
  /** Put the statement's total in the amount box, replacing what is there. */
  onUse: () => void
}) {
  const [problem, setProblem] = useState<string>()
  const [busy, setBusy] = useState(false)

  const send = async (run: () => Promise<{ statements: CardStatement[] }>) => {
    setBusy(true)
    setProblem(undefined)
    try {
      onChange((await run()).statements)
    } catch (reason) {
      setProblem((reason as Error).message)
    }
    setBusy(false)
  }
  const attach = (file: File | undefined) => {
    if (!file) return
    if (found.attached && !window.confirm(`Replace the ${found.card} statement already attached?`)) return
    void send(async () => api('statement', { method: 'PUT', month, body: { card: found.card_id, pdf: await asText(file) } }))
  }

  return (
    <div className="mt-1 border-t border-zinc-800/40 py-1 pl-8 text-xs text-zinc-500">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {found.attached && <span className="text-zinc-300">Statement attached ✓{found.attached_on && ` ${shortDate(found.attached_on)}`}</span>}
        {!demo && (
          <label className="cursor-pointer underline decoration-zinc-700 underline-offset-4 hover:text-zinc-200">
            {busy ? 'Saving…' : found.attached ? 'Replace' : 'Attach statement (PDF)'}
            <input type="file" accept=".pdf,application/pdf" aria-label={`${found.card} statement file`} className="sr-only" onChange={(e) => { attach(e.target.files?.[0]); e.target.value = '' }} />
          </label>
        )}
        {found.attached && !demo && (
          <button
            type="button"
            className={quiet}
            onClick={() => {
              if (window.confirm(`Remove the attached ${found.card} statement?`)) void send(() => api('statement-remove', { method: 'POST', month, body: { card: found.card_id } }))
            }}
          >
            Remove
          </button>
        )}
      </div>
      {found.attached && <p className="mt-0.5">{summary(found, month, typed, () => void send(() => api<Records>('records', { month })), onUse)}</p>}
      {problem && <p role="alert" className="mt-0.5 text-zinc-200">{problem}</p>}
    </div>
  )
}
