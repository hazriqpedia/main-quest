/** The one raised card on Review: what a month has to spend, what lands in it and what to hold it to. */
import type { Ahead } from '../../shared.ts'
import { primary } from '../form.ts'
import { monthLabel } from '../format.ts'
import { Icon } from './icons.tsx'
import { TopPoint, type Top } from './Advice.tsx'

const link = 'text-xs text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'

export function MonthAhead({ ahead, top, start, roomSaid }: {
  ahead: Ahead
  /** Claude's most important point, said here and nowhere else. */
  top?: Top | undefined
  /** The month has begun with nothing entered. */
  start: boolean
  /** The header already says what there is to spend. */
  roomSaid?: boolean
}) {
  const name = monthLabel(ahead.month).split(' ')[0]!
  const { running } = ahead
  // One colour a card, for the most pressing of them.
  const coloured = running?.warnings.findIndex((w) => w.tone)
  const title = running ? `Rest of ${name}` : name
  return (
    <section aria-label={title} className="mt-8 rounded-xl border border-zinc-700 bg-zinc-900/60 p-5">
      <h2 className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-400"><Icon name="calendar" size={14} />{title}</h2>
      {running ? (
        <>
          {running.used && <p className="mt-2 text-lg font-semibold leading-snug text-zinc-100">{running.used}</p>}
          {running.weekly && <p className="mt-1 text-sm text-zinc-300">{running.weekly}</p>}
          {running.stale && <p className="mt-1 text-sm text-zinc-300"><a href={`#/month/${ahead.month}`} className={link}>Sync from Belanja</a> to see what is left.</p>}
          {running.warnings.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm">
              {running.warnings.map((w, i) => (
                <li key={w.text} className={i === coloured ? (w.tone === 'red' ? 'text-red-400' : 'text-amber-400') : 'text-zinc-300'}>{w.text}</li>
              ))}
            </ul>
          )}
          {running.fact && <p className="mt-2 text-sm text-zinc-400">{running.fact}</p>}
        </>
      ) : (
        roomSaid ? (
          ahead.spent && <p className="mt-2 text-xs text-zinc-500">{ahead.spent}</p>
        ) : (
          <p className="mt-2 text-lg font-semibold leading-snug text-zinc-100">{[ahead.room, ahead.spent].filter(Boolean).join(' ')}</p>
        )
      )}
      {ahead.lands.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-zinc-300">{ahead.lands.map((line) => <li key={line}>{line}</li>)}</ul>
      )}
      {ahead.limits.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-zinc-800 pt-3 text-sm text-zinc-100">{ahead.limits.map((line) => <li key={line}>{line}</li>)}</ul>
      )}
      {top && <div className="mt-3 border-t border-zinc-800 pt-3"><TopPoint {...top} /></div>}
      {ahead.notes.map((note) => <p key={note} className="mt-2 text-xs text-zinc-500">{note}</p>)}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {start && <a href={`#/month/${ahead.month}`} className={primary}>Start {name}’s payments</a>}
        <a href={ahead.room_sen === null ? '#/setup' : '#/planning'} className={link}>{ahead.room_sen === null ? 'Open Setup' : 'Open Planning'}</a>
        {ahead.freed_sen > 0 && <a href="#/loans" className={link}>Open Loans</a>}
      </div>
    </section>
  )
}
