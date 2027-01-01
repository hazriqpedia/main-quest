/**
 * A proof of what may lower one year's tax: what is recorded, what is not certain yet, and what waits
 * for a tap. Never what tax is owed.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Found, TaxData, TaxEntry, TaxFigure } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { Icon, type IconName } from '../components/icons.tsx'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { LARGE } from '../components/life/Theme.tsx'
import { PageFooter, PageHeader } from '../components/Page.tsx'
import { draftOf, EntryForm, type Draft } from '../components/tax/EntryForm.tsx'
import { EntryRow, hintOf, LineRow, lineProps, TotalForm, type Line } from '../components/tax/Lines.tsx'
import { TaxView } from '../components/tax/View.tsx'
import { Card, Section } from '../components/ui.tsx'
import { YearPicker } from '../components/YearPicker.tsx'
import { fileBy } from '../../../domains/money/tax-catalog.ts'
import { field, primary, quiet, secondary, today } from '../form.ts'
import { formatRm, rm, shortDate } from '../format.ts'

const SECTIONS = [
  ['relief', 'Reliefs'],
  ['deduction', 'Gifts'],
  ['rebate', 'Zakat'],
  ['other', 'Other'],
] as const

/** The months when last year is being gathered and filed. */
const FILING_MONTHS = 6

function Label({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-xs uppercase tracking-wider text-zinc-500">
      <Icon name={icon} size={13} className="text-zinc-400" />
      {children}
    </h2>
  )
}

export function Tax({ year }: { year: number }) {
  const [data, setData] = useState<TaxData>()
  const [error, setError] = useState<string>()
  const [status, setStatus] = useState('')
  const [form, setForm] = useState<Draft>()
  const [open, setOpen] = useState<string[]>([])
  const [unusedOpen, setUnusedOpen] = useState(false)

  const load = useCallback(() => {
    api<TaxData>('tax', { year }).then(setData).catch((reason: Error) => setError(reason.message))
  }, [year])
  useEffect(load, [load])

  if (!data?.summary) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>
  const { summary } = data

  const write = async (next: { entries?: TaxEntry[]; figures?: TaxFigure[]; dismissed?: string[]; filed_on?: string | null }) => {
    setStatus('Saving…')
    const { entries = data.entries, figures = data.figures, dismissed = data.dismissed, filed_on = data.filed_on } = next
    // The extras are only written when used, so a plain file still opens on an older copy of the app.
    const value = { schema_version: 1, year, entries, ...(figures.length ? { figures } : {}), ...(dismissed.length ? { dismissed } : {}), ...(filed_on ? { filed_on } : {}) }
    try {
      setData(await api<TaxData>('tax', { method: 'PUT', year, body: { value, version: data.version } }))
      setStatus('Saved')
      setError(undefined)
    } catch (reason) {
      setStatus(`Not saved: ${(reason as Error).message}`)
    }
  }
  const put = (entry: TaxEntry) => {
    void write({ entries: data.entries.some((e) => e.id === entry.id) ? data.entries.map((e) => (e.id === entry.id ? entry : e)) : [...data.entries, entry] })
    setForm(undefined)
  }
  const total = (relief: string, amount: number | null) => {
    const rest = data.figures.filter((f) => f.relief !== relief)
    void write({ figures: amount === null ? rest : [...rest, { relief, amount_rm: amount, on: today() }] })
  }
  const include = (item: Found, relief: string) => {
    // Without a price there is nothing to add yet: the form opens for it, in place of the row.
    if (item.amount_rm === null) {
      setForm({ ...start(relief), item: item.item, from: item.key })
      return
    }
    const date = item.date.startsWith(`${year}-`) ? item.date : `${year}-12-31`
    void write({ entries: [...data.entries, { id: crypto.randomUUID(), date, relief, item: item.item, amount_rm: item.amount_rm, receipt: false, from: item.key }] })
  }
  const start = (relief = ''): Draft => ({ relief, item: '', date: data.now === year ? today() : `${year}-12-31`, amount: '', receipt: false, note: '' })
  const toggle = (id: string) => setOpen((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
  const goTo = (id: string) => {
    setOpen((ids) => (ids.includes(id) ? ids : [...ids, id]))
    // After the row has opened.
    requestAnimationFrame(() => document.getElementById(`tax-${id}`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }))
  }

  const shown = summary.lines.filter((l) => l.entries.length > 0 || l.figure)
  const unused = summary.lines.filter((l) => l.entries.length === 0 && !l.figure && l.group !== 'other')
  const empty = data.entries.length === 0 && data.figures.length === 0
  const ended = summary.days_left === null

  const checks = summary.lines.filter((l) => l.status === 'check')
  const rowOf = (entry: TaxEntry) => (summary.lines.some((l) => l.id === entry.relief) ? entry.relief : 'unlisted')
  const bare = data.entries.filter((e) => !e.receipt && summary.lines.find((l) => l.id === e.relief)?.group !== 'rebate')
  const lastYear = !data.last_year_filed && year === data.now && Number(today().slice(5, 7)) <= FILING_MONTHS
  const waiting = checks.length + data.found.length + bare.length

  const entries = (list: TaxEntry[]) => (
    <ul className="divide-y divide-zinc-800/40">
      {list.map((entry) =>
        form?.id === entry.id ? (
          <li key={entry.id} className="py-2">
            <EntryForm year={year} summary={summary} start={form} onSave={put} onRemove={() => { void write({ entries: data.entries.filter((e) => e.id !== entry.id) }); setForm(undefined) }} onCancel={() => setForm(undefined)} />
          </li>
        ) : (
          <EntryRow key={entry.id} entry={entry} onOpen={() => setForm(draftOf(entry))} onReceipt={(receipt) => void write({ entries: data.entries.map((e) => (e.id === entry.id ? { ...e, receipt } : e)) })} />
        ),
      )}
    </ul>
  )
  const lineRow = (line: Line) => (
    <LineRow key={line.id} {...lineProps(line)} open={open.includes(line.id)} onToggle={() => toggle(line.id)}>
      {hintOf(line) && <p className="text-xs text-zinc-500">{hintOf(line)}</p>}
      {line.confirm && <TotalForm line={line} onSave={(amount) => total(line.id, amount)} />}
      {entries(line.entries)}
      <button type="button" className={quiet} onClick={() => setForm(start(line.id))}>Add to this</button>
    </LineRow>
  )

  const link = 'cursor-pointer text-left underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'
  const todo = (title: string, items: { key: string; name: string; go: () => void }[]) =>
    items.length === 0 ? null : (
      <li className="py-2.5 last:pb-0">
        <p className="text-sm text-zinc-200">{title}</p>
        <p className="flex flex-wrap gap-x-3 text-xs leading-relaxed text-zinc-400">
          {items.map((item) => (
            <button key={item.key} type="button" className={link} onClick={item.go}>{item.name}</button>
          ))}
        </p>
      </li>
    )
  const sums = summary.totals
  const aside = (
    <>
      {ended && (
        <Filing
          year={year}
          data={data}
          /** What to settle first, never a reason not to file. */
          open={[checks.length > 0 && `${checks.length} ${checks.length === 1 ? 'total' : 'totals'} not confirmed`, bare.length > 0 && `${bare.length} without a receipt`, data.found.length > 0 && `${data.found.length} found and not added`].filter((x) => x !== false)}
          onFiled={(filed_on) => void write({ filed_on })}
        />
      )}
      {(waiting > 0 || lastYear) && (
        <section aria-label="To do">
          <Card>
            <Label icon="todo">To do</Label>
            <ul className="mt-1 divide-y divide-zinc-800">
              {todo('Enter the year’s total', checks.map((l) => ({ key: l.id, name: l.label, go: () => goTo(l.id) })))}
              {todo('Add or set aside', data.found.map((f) => ({ key: f.key, name: f.item, go: () => document.getElementById('tax-found')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }) })))}
              {todo('Find the receipt', bare.map((e) => ({ key: e.id, name: e.item, go: () => goTo(rowOf(e)) })))}
              {lastYear && (
                <li className="py-2.5 last:pb-0">
                  <a href={`#/tax/${year - 1}`} className={`${link} text-sm text-zinc-200`}>{data.last_year_entries > 0 ? `Check ${year - 1} before you file` : `Add what you paid in ${year - 1} before you file`}</a>
                </li>
              )}
            </ul>
          </Card>
        </section>
      )}
      {!empty && (
        <section aria-label="Counted so far">
          <Card className="space-y-3">
            <Label icon="budget">Counted so far</Label>
            <div>
              <p className="text-3xl font-semibold tabular-nums">{rm(sums.reliefs_counted_sen)}</p>
              <p className="text-xs text-zinc-500">in reliefs, each up to its cap{checks.length > 0 && '. Some totals are not confirmed'}</p>
            </div>
            <dl className="space-y-1.5 border-t border-zinc-800/50 pt-3 text-sm">
              {[
                ['Gifts', rm(sums.gifts_sen)],
                ['Zakat', rm(sums.zakat_sen)],
                ['With a receipt', `${sums.entries - data.entries.filter((e) => !e.receipt).length} of ${sums.entries}`],
              ].map(([name, value]) => (
                <div key={name} className="flex justify-between gap-3">
                  <dt className="text-zinc-400">{name}</dt>
                  <dd className="tabular-nums text-zinc-200">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </section>
      )}
      <SaveLine status={status} />
    </>
  )

  const { filing } = data
  const toFile = ended && !data.filed_on && filing !== null
  const headline = data.filed_on ? `Filed on ${shortDate(data.filed_on)}` : toFile ? fileWords(filing) : ended ? `${year} has ended` : `${summary.days_left} ${summary.days_left === 1 ? 'day' : 'days'} left in ${year}`
  const things = `${waiting} ${waiting === 1 ? 'thing' : 'things'} to sort out.${!ended && year === data.now ? ' Anything you pay in has to be in by 31 December.' : ''}`

  /** A found record that may already be inside what is recorded, while the year's total is not in. */
  const doubtful = (item: Found) => item.key.startsWith('account:') && checks.some((l) => l.id === item.relief)

  const main = (
    <fieldset disabled={demo} className="min-w-0">
      {data.found.length > 0 && (
        <div id="tax-found" className="scroll-mt-32">
          <Section title="Found in your records" label="Found in your records" icon="transactions" first aside="Not added until you add it">
            <Card className="divide-y divide-zinc-800 py-1">
              {data.found.map((item) =>
                form && !form.id && form.from === item.key ? (
                  <div key={item.key} className="py-3">
                    <EntryForm year={year} summary={summary} start={form} onSave={put} onCancel={() => setForm(undefined)} />
                  </div>
                ) : (
                  <FoundRow key={item.key} item={item} summary={summary} doubtful={doubtful(item)} onInclude={(relief) => include(item, relief)} onDismiss={() => void write({ dismissed: [...data.dismissed, item.key] })} />
                ),
              )}
            </Card>
            {data.found.some((f) => !f.relief) && <p className="mt-2 text-xs text-zinc-500">Which relief a policy fits depends on what it covers.</p>}
          </Section>
        </div>
      )}

      <Section title={`Recorded for ${year}`} icon="layers" first={data.found.length === 0}>
        <div className="space-y-4">
          {SECTIONS.map(([group, title]) => {
            const lines = shown.filter((l) => l.group === group)
            const stray = group === 'other' ? summary.unlisted.entries : []
            if (lines.length === 0 && stray.length === 0) return null
            return (
              <section key={group} aria-label={title}>
                <Card className="py-3">
                  <h3 className="text-xs uppercase tracking-wider text-zinc-500">{title}</h3>
                  <div className="divide-y divide-zinc-800">
                    {lines.map(lineRow)}
                    {stray.length > 0 && (
                      <LineRow id="unlisted" label={`Not on the ${summary.ya} list`} note="Kept, not counted" amount={rm(summary.unlisted.total_sen)} open={open.includes('unlisted')} onToggle={() => toggle('unlisted')}>
                        {entries(stray)}
                      </LineRow>
                    )}
                  </div>
                </Card>
              </section>
            )
          })}
        </div>
      </Section>

      <div className="mt-4">
          {form && !form.id && !data.found.some((f) => f.key === form.from) ? (
            <EntryForm key={form.relief} year={year} summary={summary} start={form} onSave={put} onCancel={() => setForm(undefined)} />
          ) : (
            <button type="button" className={empty ? primary : secondary} onClick={() => setForm(start())}>+ Entry</button>
          )}
          {data.dismissed.length > 0 && (
            <button type="button" className={`${quiet} ml-4`} onClick={() => void write({ dismissed: [] })}>Show the {data.dismissed.length} set aside again</button>
          )}
        </div>

      {unused.length > 0 && (
        <Section title="Not used yet" label="Not used yet" icon="idea" aside={
          <button type="button" aria-expanded={unusedOpen} className={quiet} onClick={() => setUnusedOpen(!unusedOpen)}>
            {unusedOpen ? 'Hide' : 'Show'} {unused.length} on LHDN’s {summary.ya} list
          </button>
        }>
          {unusedOpen && (
            <ul className="divide-y divide-zinc-800">
              {unused.map((line) => (
                <li key={line.id} id={`tax-${line.id}`} className="py-2.5 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-zinc-200">{line.label}</span>
                    <span className="shrink-0 text-xs tabular-nums text-zinc-500">{line.cap_sen !== null ? `up to ${rm(line.cap_sen)}` : line.cap_text}</span>
                  </div>
                  {line.hint && <p className="text-xs text-zinc-500">{line.hint}</p>}
                  <div className="mt-1 flex gap-4">
                    <button type="button" className={quiet} onClick={() => setForm(start(line.id))}>Add one</button>
                    {line.confirm && <button type="button" className={quiet} onClick={() => toggle(line.id)}>Enter the year’s total</button>}
                  </div>
                  {line.confirm && open.includes(line.id) && <div className="mt-2"><TotalForm line={line} onSave={(amount) => total(line.id, amount)} /></div>}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </fieldset>
  )

  return (
    <>
      <YearPicker year={year} now={data.now} choices={data.years.map((y) => ({ year: y, done: 0, total: 0 }))} onChange={(next) => { window.location.hash = `#/tax/${next}` }} />
      <PageHeader>
        <h1 className="mb-2 text-sm text-zinc-400">{ended ? 'Tax records' : 'Time to add to your tax records'}</h1>
        <p className={LARGE}>{headline}</p>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-400">
          {empty && data.found.length === 0
            ? `Nothing recorded for ${year} yet. Add what you paid that may lower your tax: a PRS payment, a gift, a gym or a medical bill.`
            : waiting > 0 ? things : 'Nothing is waiting.'}
          {!summary.exact && ` Caps are from LHDN’s ${summary.ya} list: ${year}’s has not been read.`}
        </p>
      </PageHeader>

      <WithAside flow slim aside={aside}>{main}</WithAside>

      <PageFooter>
        <div>
          <TaxView data={data.view} year={year} onRefreshed={load} />
          <p className="mt-4 text-xs leading-relaxed text-zinc-500">
            Caps are from LHDN’s{' '}
            <a href={data.source.list.url} className="text-zinc-300 underline" target="_blank" rel="noreferrer">{summary.ya} list</a>, read on {data.source.list.read_on}, and its{' '}
            <a href={data.source.donations} className="text-zinc-300 underline" target="_blank" rel="noreferrer">gifts page</a>, read on {data.source.read_on}. Reliefs that depend on who you are (yourself, spouse, children, a disabled person) are not tracked here. This does not say what you owe. Not tax advice: confirm on LHDN’s site.
          </p>
          <p className="mt-3 text-xs"><a href={`#/life/${year}`} className="text-zinc-300 underline">Your {year}</a>: the whole year in one place.</p>
        </div>
      </PageFooter>
    </>
  )
}

const fileWords = (filing: NonNullable<TaxData['filing']>) => {
  const { by, stage } = fileBy(filing, today())
  return stage === 'late' ? 'Late: file now' : `${stage === 'due' ? 'File' : 'e-File'} by ${shortDate(by)}`
}

/** Filing the year: by when, what is still open, and the day it was sent. Filing itself happens on LHDN's site. */
function Filing({ year, data, open, onFiled }: { year: number; data: TaxData; open: string[]; onFiled: (on: string | null) => void }) {
  const [on, setOn] = useState(today())
  const { filing, filed_on } = data
  // Long past and never marked: nothing is asked about it.
  if (!filed_on && !filing) return null
  return (
    <section aria-label="Filing">
      <Card className="space-y-2 text-sm">
        <Label icon="calendar">Filing</Label>
        {filed_on ? (
          <p className="text-zinc-200">
            Your {year} return was sent on {shortDate(filed_on)}. Keep the receipts for seven years.{' '}
            <button type="button" disabled={demo} className={quiet} onClick={() => onFiled(null)}>Not filed yet</button>
          </p>
        ) : (
          <>
            <p className="text-zinc-200">{{
              due: `By ${shortDate(filing!.due)}. LHDN allows until ${shortDate(filing!.e_filing)} with e-Filing, which opens on ${shortDate(filing!.opens)}.`,
              e_filing: `The form was due ${shortDate(filing!.due)}. LHDN still allows e-Filing until ${shortDate(filing!.e_filing)}.`,
              late: `LHDN counts it as late from the day after ${shortDate(filing!.due)}. File as soon as you can.`,
            }[fileBy(filing!, today()).stage]}</p>
            <p className="text-xs text-zinc-400">{open.length > 0 ? `Before you file: ${open.join(', ')}.` : 'Nothing is waiting here.'} What counts is beside this, relief by relief. Have your EA form too.</p>
            {today() >= filing!.opens && (
              <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (on) onFiled(on) }}>
                <label className="flex items-center gap-2 text-xs text-zinc-500">
                  Filed on
                  <input type="date" aria-label="Filed on" disabled={demo} min={filing!.opens} max={today()} className={field} value={on} onChange={(e) => setOn(e.target.value)} />
                </label>
                <button type="submit" disabled={demo} className={secondary}>Mark as filed</button>
              </form>
            )}
            <p className="text-xs text-zinc-500">
              For a salary and no business. <a href={filing!.source} className="underline" target="_blank" rel="noreferrer">LHDN’s dates</a>, read on {filing!.read_on}.
            </p>
          </>
        )}
      </Card>
    </section>
  )
}

function FoundRow({ item, summary, doubtful, onInclude, onDismiss }: { item: Found; summary: TaxData['summary']; doubtful: boolean; onInclude: (relief: string) => void; onDismiss: () => void }) {
  const [relief, setRelief] = useState(item.relief ?? '')
  const entered = summary.lines.find((l) => l.id === relief)?.figure
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm">
      <div className="min-w-0 flex-1 basis-60">
        <p className="truncate text-zinc-200">{item.item} {item.amount_rm !== null && <span className="tabular-nums text-zinc-400">· {formatRm(item.amount_rm)}</span>}</p>
        <p className="text-xs text-zinc-500">
          {item.relief ? item.why.replace(/\d{4}-\d{2}-\d{2}/g, shortDate) : item.why.replace(' Which relief it fits depends on the policy.', '')}
          {entered && ' The year’s total is already entered, so adding this only keeps the record.'}
          {doubtful && ' Enter the year’s total first: this may already be counted.'}
        </p>
      </div>
      <select aria-label={`Relief for ${item.item}`} className="min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200" value={relief} onChange={(event) => setRelief(event.target.value)}>
        <option value="">Which relief?</option>
        {summary.lines.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
      </select>
      <button type="button" className={secondary} disabled={!relief || (doubtful && relief === item.relief)} onClick={() => onInclude(relief)}>{item.amount_rm === null ? 'Enter price' : 'Add'}</button>
      <button type="button" className={quiet} aria-label={`Not for tax: ${item.item}`} onClick={onDismiss}>Not for tax</button>
    </div>
  )
}
