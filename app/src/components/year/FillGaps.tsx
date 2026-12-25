/** What could still be brought in: older months from Belanja, then card statements for the time before it. */
import { useRef, useState } from 'react'
import type { BelanjaSyncResult, CardStatement, MoneyYearData } from '../../../shared.ts'
import { api, demo } from '../../api.ts'
import { quiet, secondary } from '../../form.ts'
import { monthLabel, shortDate } from '../../format.ts'
import { BelanjaFound } from '../BelanjaFound.tsx'
import { AttachButton } from '../StatementAttach.tsx'
import { Card } from '../ui.tsx'

const nameOf = (month: string) => monthLabel(month).split(' ')[0]!

/** One month at a time, newest first. Nothing before the first empty month is asked for. */
function OlderMonths({ months, from, onDone }: { months: string[]; from: string | null; onDone: () => void }) {
  const [at, setAt] = useState<string>()
  const [said, setSaid] = useState<string>()
  const [failed, setFailed] = useState<string>()
  const [asking, setAsking] = useState<{ found: BelanjaSyncResult; rest: string[]; added: string[] }>()
  const stop = useRef<AbortController>(undefined)

  const run = async (list: string[], before: string[] = []) => {
    const added = [...before]
    stop.current = new AbortController()
    setFailed(undefined)
    setSaid(undefined)
    setAsking(undefined)
    try {
      for (const [i, month] of list.entries()) {
        setAt(month)
        const found = await api<BelanjaSyncResult>('belanja-sync', { method: 'POST', body: { month, save_new: true }, signal: stop.current.signal })
        if (found.state === 'empty') {
          // Before the first month held, an empty one means recording had not begun.
          if (from === null || month < from.slice(0, 7)) break
          continue
        }
        if (found.state === 'new' || found.state === 'changed') {
          setAsking({ found, rest: list.slice(i + 1), added })
          setAt(undefined)
          return
        }
        added.push(month)
      }
      setSaid(added.length ? `Added ${added.map(nameOf).join(', ')}. Belanja has nothing older to add.` : 'Belanja has nothing older to add.')
    } catch (reason) {
      const what = added.length ? `Added ${added.map(nameOf).join(', ')}. ` : ''
      if (stop.current.signal.aborted) setSaid(`${what}Stopped.`)
      else setFailed(`${what}${(reason as Error).message}`)
    }
    setAt(undefined)
    onDone()
  }

  const accept = async ({ found, rest, added }: NonNullable<typeof asking>) => {
    try {
      await api('belanja-sync/apply', { method: 'POST', body: { month: found.month } })
      await run(rest, [...added, found.month])
    } catch (reason) {
      setAsking(undefined)
      setFailed((reason as Error).message)
      onDone()
    }
  }

  return (
    <div className="text-sm">
      <h3 className="text-zinc-100">Older months from Belanja</h3>
      <p className="mt-1 text-xs text-zinc-500">Only for comparing: these months are never closed or scored. The app checks each month’s count and total against Belanja’s own.</p>
      <div className="mt-3">
        {asking ? (
          <div className="space-y-2">
            <BelanjaFound found={asking.found} />
            <p className="flex gap-4">
              <button type="button" className={secondary} onClick={() => void accept(asking)}>Add it and go on</button>
              <button type="button" className={quiet} onClick={() => { setAsking(undefined); onDone() }}>Leave it</button>
            </p>
          </div>
        ) : at ? (
          <p role="status" className="flex items-center gap-3 text-zinc-300">
            Getting {monthLabel(at)} from Belanja…
            <button type="button" className={quiet} onClick={() => stop.current?.abort()}>Stop</button>
          </p>
        ) : months.length > 0 ? (
          <button type="button" className={secondary} disabled={demo} title="Uses your Claude plan" onClick={() => void run(months)}>Get older months</button>
        ) : (
          !said && <p className="text-zinc-400">Everything Belanja has is here{from ? `, from ${shortDate(from)}` : ''}.</p>
        )}
        {said && <p role="status" className="mt-2 text-zinc-300">{said}</p>}
        {failed && <p role="alert" className="mt-2 text-zinc-200">{failed}</p>}
      </div>
    </div>
  )
}

const stateOf = (s: CardStatement) => (!s.attached ? null : s.problem ? s.problem : !s.check ? 'Attached, not read' : s.check.read_ok ? 'Read ✓' : 'Lines do not add up')

function OldStatements({ rows, later, onDone }: {
  rows: MoneyYearData['fill']['statements']
  /** Belanja may still cover some of these, so they wait folded. */
  later: boolean
  onDone: () => void
}) {
  const [at, setAt] = useState<{ month: string; card: string; n: number; of: number }>()
  const [failed, setFailed] = useState<string>()
  const stop = useRef<AbortController>(undefined)
  const waiting = rows.flatMap((r) => r.cards.filter((c) => c.attached && !c.check && !c.problem).map((c) => ({ month: r.month, id: c.card_id, card: c.card })))

  const readAll = async () => {
    stop.current = new AbortController()
    setFailed(undefined)
    try {
      for (const [i, s] of waiting.entries()) {
        setAt({ month: s.month, card: s.card, n: i + 1, of: waiting.length })
        await api('read-statement', { method: 'POST', body: { month: s.month, card: s.id }, signal: stop.current.signal })
      }
    } catch (reason) {
      if (!stop.current.signal.aborted) setFailed((reason as Error).message)
    }
    setAt(undefined)
    onDone()
  }

  return (
    <details open={!later} className="mt-5 border-t border-zinc-800/50 pt-4 text-sm">
      <summary className="cursor-pointer text-zinc-100">Card statements, for before Belanja{later && <span className="text-zinc-500"> · after the older months, as those may cover some of it</span>}</summary>
      <p className="mt-1 text-xs text-zinc-500">Put each PDF beside the month it was paid: it holds that month’s first weeks and the end of the month before. Months filled this way show card spending only.</p>
      <table className="mt-3 w-full text-xs">
        <thead className="text-zinc-500">
          <tr>
            <th scope="col" className="py-1 text-left font-normal">Paid in</th>
            {rows[0]!.cards.map((c) => <th key={c.card_id} scope="col" className="py-1 text-left font-normal">{c.card}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month} className="border-t border-zinc-800/40">
              <th scope="row" className="py-2 pr-4 text-left font-normal text-zinc-300">{monthLabel(r.month)}</th>
              {r.cards.map((c) => (
                <td key={c.card_id} className="py-2 pr-4 text-zinc-400">
                  <span className="flex flex-wrap items-baseline gap-x-3">
                    {stateOf(c)}
                    <AttachButton found={c} month={r.month} label={c.attached ? 'Replace' : 'Attach PDF'} name={`${c.card} statement paid in ${monthLabel(r.month)}`} onChange={onDone} />
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {at ? (
        <p role="status" className="mt-3 flex items-center gap-3 text-zinc-300">
          Claude is reading {at.card}, {monthLabel(at.month)} ({at.n} of {at.of}). About a minute each.
          <button type="button" className={quiet} onClick={() => stop.current?.abort()}>Stop</button>
        </p>
      ) : (
        waiting.length > 0 && <button type="button" className={`${secondary} mt-3`} disabled={demo} title="Uses your Claude plan" onClick={() => void readAll()}>Read {waiting.length === 1 ? 'it' : `all ${waiting.length}`}</button>
      )}
      {failed && <p role="alert" className="mt-2 text-zinc-200">{failed}</p>}
    </details>
  )
}

export function FillGaps({ fill, from, onDone }: { fill: MoneyYearData['fill']; from: string | null; onDone: () => void }) {
  const rows = fill.statements.filter((r) => r.cards.length > 0)
  return (
    <Card className="p-5">
      <OlderMonths months={fill.belanja} from={from} onDone={onDone} />
      {rows.length > 0 && <OldStatements rows={rows} later={fill.belanja.length > 0} onDone={onDone} />}
    </Card>
  )
}
