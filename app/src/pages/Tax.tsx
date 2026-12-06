/** Tax records for one year: what counts against each relief and the room left, what the records could add, and Claude's view. */
import { useCallback, useEffect, useState } from 'react'
import type { Found, TaxData, TaxEntry } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { draftOf, EntryForm, type Draft } from '../components/tax/EntryForm.tsx'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { PlanViewCard } from '../components/planning/PlanViewCard.tsx'
import { Card } from '../components/ui.tsx'
import { YearPicker } from '../components/YearPicker.tsx'
import { primary, quiet, secondary, today } from '../form.ts'
import { dayLabel, formatRm, rm } from '../format.ts'

type Line = TaxData['summary']['lines'][number]

const heading = 'text-xs uppercase tracking-wider text-zinc-500'
const SECTIONS = [
  ['relief', 'Reliefs'],
  ['deduction', 'Gifts'],
  ['rebate', 'Zakat'],
  ['other', 'Other'],
] as const

function Bar({ pct }: { pct: number }) {
  return (
    <div aria-hidden className="h-1 overflow-hidden rounded-full bg-zinc-800">
      <div className="h-full rounded-full bg-zinc-400" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Tax({ year }: { year: number }) {
  const [data, setData] = useState<TaxData>()
  const [error, setError] = useState<string>()
  const [status, setStatus] = useState('')
  const [form, setForm] = useState<Draft>()

  const load = useCallback(() => {
    api<TaxData>('tax', { year }).then(setData).catch((reason: Error) => setError(reason.message))
  }, [year])
  useEffect(load, [load])

  if (!data?.summary) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>
  const { summary } = data

  const write = async (entries: TaxEntry[]) => {
    setStatus('Saving…')
    try {
      setData(await api<TaxData>('tax', { method: 'PUT', year, body: { value: { schema_version: 1, year, entries }, version: data.version } }))
      setStatus('Saved')
      setError(undefined)
    } catch (reason) {
      setStatus(`Not saved: ${(reason as Error).message}`)
    }
  }
  const put = (entry: TaxEntry) => {
    void write(data.entries.some((e) => e.id === entry.id) ? data.entries.map((e) => (e.id === entry.id ? entry : e)) : [...data.entries, entry])
    setForm(undefined)
  }
  const include = (item: Found, relief: string) => {
    const date = item.date.startsWith(`${year}-`) ? item.date : `${year}-12-31`
    void write([...data.entries, { id: crypto.randomUUID(), date, relief, item: item.item, amount_rm: item.amount_rm, receipt: false, from: item.key }])
  }
  const start = (relief = ''): Draft => ({ relief, item: '', date: data.now === year ? today() : `${year}-12-31`, amount: '', receipt: false, note: '' })

  const withEntries = summary.lines.filter((l) => l.entries.length > 0)
  const unused = summary.lines.filter((l) => l.entries.length === 0 && l.group !== 'other')
  const empty = data.entries.length === 0

  const entryRow = (entry: TaxEntry) =>
    form?.id === entry.id ? (
      <li key={entry.id} className="py-2">
        <EntryForm year={year} summary={summary} start={form} onSave={put} onRemove={() => { void write(data.entries.filter((e) => e.id !== entry.id)); setForm(undefined) }} onCancel={() => setForm(undefined)} />
      </li>
    ) : (
      <li key={entry.id} className="flex items-center gap-3 py-1.5 text-sm">
        <button type="button" className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-3 text-left hover:text-zinc-100" onClick={() => setForm(draftOf(entry))}>
          <span className="w-14 shrink-0 text-xs text-zinc-500">{dayLabel(entry.date)}</span>
          <span className="min-w-0 flex-1 truncate text-zinc-300">{entry.item}</span>
          <span className="tabular-nums text-zinc-200">{formatRm(entry.amount_rm)}</span>
        </button>
        <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-500">
          <input type="checkbox" aria-label={`Receipt kept for ${entry.item}`} checked={entry.receipt} onChange={(event) => void write(data.entries.map((e) => (e.id === entry.id ? { ...e, receipt: event.target.checked } : e)))} />
          Receipt
        </label>
      </li>
    )

  const lineBlock = (line: Line) => (
    <div key={line.id} className="px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium text-zinc-200">{line.label}</h3>
        <span className="text-sm tabular-nums text-zinc-100">
          {rm(line.used_sen)}
          {line.cap_sen !== null && <span className="text-zinc-500"> of {rm(line.cap_sen)}</span>}
        </span>
      </div>
      {line.pct !== null && <div className="mt-1.5"><Bar pct={line.pct} /></div>}
      <p className="mt-1 text-xs text-zinc-500">
        {line.over_sen > 0
          ? `${rm(line.over_sen)} above the cap does not count.`
          : line.room_sen !== null
            ? `${rm(line.room_sen)} left.`
            : line.cap_text ?? ''}
      </p>
      <ul className="mt-1 divide-y divide-zinc-800/40">{line.entries.map(entryRow)}</ul>
    </div>
  )

  const aside = (
    <>
      <section aria-label={`${year} so far`}>
        <Card className="space-y-3 p-5">
          <div>
            <p className={heading}>Reliefs counted</p>
            <p className="text-3xl font-semibold tabular-nums">{rm(summary.totals.reliefs_counted_sen)}</p>
            <p className="mt-1 text-xs text-zinc-500">Up to each cap. Not a tax figure.</p>
          </div>
          <dl className="space-y-2 border-t border-zinc-800/50 pt-3 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-zinc-400">Gifts</dt><dd className="tabular-nums">{rm(summary.totals.gifts_sen)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-zinc-400">Zakat</dt><dd className="tabular-nums">{rm(summary.totals.zakat_sen)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-zinc-400">Without a receipt</dt><dd className="tabular-nums">{summary.totals.without_receipt}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-zinc-400">{summary.days_left === null ? `${year}` : `Left in ${year}`}</dt><dd className="tabular-nums">{summary.days_left === null ? 'ended' : `${summary.days_left} days`}</dd></div>
          </dl>
        </Card>
      </section>
      <SaveLine status={status} />
    </>
  )
  const bar = (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span><span className="text-xs text-zinc-500">Reliefs counted </span><span className="font-semibold tabular-nums">{rm(summary.totals.reliefs_counted_sen)}</span></span>
      <span className="text-xs text-zinc-500">{status || (summary.days_left === null ? `${year} ended` : `${summary.days_left} days left`)}</span>
    </div>
  )

  return (
    <>
      <YearPicker year={year} now={data.now} choices={data.years.map((y) => ({ year: y, done: 0, total: 0 }))} onChange={(next) => { window.location.hash = `#/tax/${next}` }} />
      <WithAside aside={aside} bar={bar}>
        <PlanViewCard kind="tax" month={`${year}-01`} data={data.view} looks={summary.looks} onRefreshed={load} />

        <fieldset disabled={demo} className="min-w-0">
          {data.found.length > 0 && (
            <section aria-label="Found in your records" className="mb-8">
              <h2 className="mb-2 border-b border-zinc-800/50 pb-2 text-base font-medium text-zinc-200">Found in your records</h2>
              <p className="mb-2 text-xs text-zinc-500">These may belong here. Nothing is added until you add it.</p>
              <Card className="divide-y divide-zinc-800/40 px-0 py-0">
                {data.found.map((item) => (
                  <FoundRow key={item.key} item={item} summary={summary} onInclude={(relief) => include(item, relief)} />
                ))}
              </Card>
            </section>
          )}

          {empty && data.found.length === 0 && (
            <p className="mb-6 text-sm text-zinc-400">Nothing recorded for {year} yet. Add what you paid that may lower your tax: a PRS payment, a gift, a gym or a medical bill.</p>
          )}

          {SECTIONS.map(([group, title]) => {
            const lines = withEntries.filter((l) => l.group === group)
            const stray = group === 'other' ? summary.unlisted.entries : []
            if (lines.length === 0 && stray.length === 0) return null
            return (
              <section key={group} aria-label={title} className="mb-8">
                <h2 className="mb-2 border-b border-zinc-800/50 pb-2 text-base font-medium text-zinc-200">{title}</h2>
                <Card className="divide-y divide-zinc-800/40 px-0 py-0">
                  {lines.map(lineBlock)}
                  {stray.length > 0 && (
                    <div className="px-4 py-3">
                      <h3 className="text-sm font-medium text-zinc-200">Not on the {summary.ya} list</h3>
                      <p className="text-xs text-zinc-500">Kept, not counted.</p>
                      <ul className="mt-1 divide-y divide-zinc-800/40">{stray.map(entryRow)}</ul>
                    </div>
                  )}
                </Card>
              </section>
            )
          })}

          {form && !form.id ? (
            <EntryForm key={form.relief} year={year} summary={summary} start={form} onSave={put} onCancel={() => setForm(undefined)} />
          ) : (
            <button type="button" className={empty ? primary : secondary} onClick={() => setForm(start())}>+ Entry</button>
          )}

          {unused.length > 0 && (
            <details className="mt-8 rounded-xl border border-zinc-800/50 px-4 py-3">
              <summary className="cursor-pointer text-sm text-zinc-400">On LHDN’s {summary.ya} list, nothing recorded ({unused.length})</summary>
              <ul className="mt-3 space-y-3">
                {unused.map((line) => (
                  <li key={line.id} className="text-sm">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-zinc-300">{line.label}</span>
                      <span className="shrink-0 text-xs tabular-nums text-zinc-500">{line.cap_sen !== null ? `up to ${rm(line.cap_sen)}` : line.cap_text}</span>
                    </div>
                    {line.hint && <p className="text-xs text-zinc-500">{line.hint}</p>}
                    <button type="button" className={`${quiet} mt-1`} onClick={() => setForm(start(line.id))}>Add one</button>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <p className="mt-6 text-xs leading-relaxed text-zinc-500">
            Caps are from LHDN’s{' '}
            <a href={data.source.reliefs} className="text-zinc-300 underline" target="_blank" rel="noreferrer">relief list</a> and{' '}
            <a href={data.source.donations} className="text-zinc-300 underline" target="_blank" rel="noreferrer">gifts page</a>, read on {data.source.read_on}. The list changes most years{summary.exact ? '' : `, and ${year}’s has not been read: the ${summary.ya} list stands in`}. Reliefs that depend on who you are (yourself, spouse, children, a disabled person) are not tracked here. Filing dates and tax rates are not on those pages, so this does not say what you owe. Not tax advice: confirm on LHDN’s site.
          </p>
          <p className="mt-3 text-xs"><a href={`#/year/${year}`} className="text-zinc-300 underline">Your {year}</a>: the whole year in one place.</p>
        </fieldset>
      </WithAside>
    </>
  )
}

function FoundRow({ item, summary, onInclude }: { item: Found; summary: TaxData['summary']; onInclude: (relief: string) => void }) {
  const [relief, setRelief] = useState(item.relief ?? '')
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <p className="truncate text-zinc-200">{item.item} <span className="tabular-nums text-zinc-400">· {formatRm(item.amount_rm)}</span></p>
        <p className="text-xs text-zinc-500">{item.why}</p>
      </div>
      <select aria-label={`Relief for ${item.item}`} className="min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200" value={relief} onChange={(event) => setRelief(event.target.value)}>
        <option value="">Which relief?</option>
        {summary.lines.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
      </select>
      <button type="button" className={secondary} disabled={!relief} onClick={() => onInclude(relief)}>Add</button>
    </div>
  )
}
