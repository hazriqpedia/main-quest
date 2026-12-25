/**
 * The credit reports bought once a year. A report is attached as a PDF, read once into figures (never a
 * name, IC number or address), looked over by the user, and only then used: for the trend, the dashboard,
 * the reviews and Ask Claude. The PDF itself stays in the data folder and nothing opens it again.
 */
import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import type { CreditData, SentPreview } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { ReportChart } from '../components/credit/ReportChart.tsx'
import { BandScale, Meter } from '../components/credit/Scales.tsx'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { PlanViewCard, type Look } from '../components/planning/PlanViewCard.tsx'
import { SentText } from '../components/SentText.tsx'
import { Card } from '../components/ui.tsx'
import { field, primary, quiet, secondary } from '../form.ts'
import { monthLabel, rm, shortDate } from '../format.ts'

type Report = CreditData['reports'][number]

const heading = 'text-xs uppercase tracking-wider text-zinc-500'
const sectionHead = 'mb-2 border-b border-zinc-800/50 pb-2 text-base font-medium text-zinc-200'
const KIND = { card: 'Card', car_loan: 'Car loan', other: 'Other' } as const

/** "+3", "−12", "0": a change printed with its sign. */
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0')
const signedRm = (sen: number) => (sen > 0 ? `+${rm(sen)}` : rm(sen))
const pctOrDash = (value: number | null) => (value === null ? '—' : `${value}%`)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

const asText = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('Could not read that file.'))
    reader.readAsDataURL(file)
  })

/** The date a bank-style file name carries (CI-0000-YYYYMMDDhhmmss.pdf), so it need not be typed. */
const dateInName = (name: string) => {
  const found = /(\d{4})(\d{2})(\d{2})\d{6}\.pdf$/i.exec(name)
  return found ? `${found[1]}-${found[2]}-${found[3]}` : ''
}

/** What the file holds: the screen's extras are not part of a record. */
const plain = (report: Report) => {
  const { problems, pdf, ...record } = report
  void problems
  void pdf
  return record
}

export function Credit() {
  const [data, setData] = useState<CreditData>()
  const [error, setError] = useState<string>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState('')
  const [date, setDate] = useState('')
  const [file, setFile] = useState<File>()
  const [toSend, setToSend] = useState<{ date: string; preview: SentPreview }>()
  const stop = useRef<AbortController>(undefined)

  const load = useCallback(() => {
    api<CreditData>('credit').then(setData).catch((reason: Error) => setError(reason.message))
  }, [])
  useEffect(load, [load])

  if (!data) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>
  const { facts } = data
  const latest = facts.latest
  const history = facts.history
  const journey = new Map((data.view.view?.journey ?? []).map((j) => [j.date, j.point]))
  const intervalTo = new Map((history?.intervals ?? []).map((i) => [i.to, i]))
  const unconfirmed = data.reports.filter((r) => !r.confirmed)

  const run = async (what: string, job: (signal: AbortSignal) => Promise<CreditData>) => {
    stop.current = new AbortController()
    setBusy(what)
    setStatus('')
    try {
      setData(await job(stop.current.signal))
    } catch (reason) {
      if (!stop.current.signal.aborted) setStatus((reason as Error).message)
    }
    setBusy('')
  }
  const write = (reports: Report[], done: string) =>
    run('saving', async () => {
      const next = await api<CreditData>('credit', { method: 'PUT', body: { value: { schema_version: 1, reports: reports.map(plain) }, version: data.version } })
      setStatus(done)
      return next
    })
  const attach = () => {
    if (!file) return
    void run('attaching', async (signal) => {
      const next = await api<CreditData>('credit-pdf', { method: 'PUT', body: { date, pdf: await asText(file) }, signal })
      setFile(undefined)
      setDate('')
      return next
    })
  }
  // Shown every time: there is about one report a year, and it is the most private thing here.
  const preview = (on: string) =>
    run('preparing', async (signal) => {
      setToSend({ date: on, preview: await api<SentPreview>('credit-preview', { method: 'POST', body: { date: on }, signal }) })
      return data
    })
  const read = (on: string) => {
    setToSend(undefined)
    void run('reading', (signal) => api<CreditData>('read-credit', { method: 'POST', body: { date: on, seen: true }, signal }))
  }

  const looks: Look[] = []
  if (unconfirmed.length) looks.push({ code: 'confirm', message: `The report of ${shortDate(unconfirmed[0]!.report_date)} is read but not confirmed. Look over its figures against the report, then confirm.` })
  if (data.reports.some((r) => r.problems.length)) looks.push({ code: 'adds', message: 'A report’s facilities do not add up to its totals. Read it again before trusting it.' })
  if (latest) {
    if (latest.snapshot.arrears_12m || latest.facilities.some((f) => f.late_months > 0)) looks.push({ code: 'late', message: 'The latest report shows a late payment. Find out which and why.' })
    for (const card of latest.cards_to_comfortable.filter((c) => c.pay_down_sen > 0)) looks.push({ code: `card-${card.id}`, message: `${card.lender} card is at ${card.use_pct}% of its limit. ${rm(card.pay_down_sen)} paid down would bring it to ${latest.comfortable_pct}%.` })
    if (facts.against_records?.not_in_records.length) looks.push({ code: 'unknown', message: `The report lists ${facts.against_records.not_in_records.map((f) => f.lender).join(', ')}, with no card or loan from that lender in your records. Check it is yours.` })
    if (facts.new_report_due) looks.push({ code: 'due', message: `The latest report is ${facts.age_months} months old. A new one is worth buying.` })
  }

  const aside = (
    <>
      <section aria-label="Latest report">
        <Card className="space-y-3 p-5">
          {latest ? (
            <>
              <div>
                <p className={heading}>CTOS score · {shortDate(latest.date)}</p>
                <p className="text-3xl font-semibold tabular-nums">{latest.score}</p>
                <p className="mt-1 text-xs text-zinc-500">
                  {latest.band}
                  {facts.change && ` · ${signed(facts.change.score)} since ${shortDate(facts.change.since)}`}
                </p>
              </div>
              <BandScale score={latest.score} min={facts.public.score_range.min} max={facts.public.score_range.max} bands={facts.public.bands} />
              <p className="text-xs leading-relaxed text-zinc-500">
                {latest.band_range.next
                  ? `${plural(latest.band_range.points_to_next ?? 0, 'point')} to ${latest.band_range.next.name}, which starts at ${latest.band_range.next.from}.`
                  : `The top band, ${latest.band_range.from} and up.`}{' '}
                The average score in 2025 was {facts.public.average_score_2025} (CTOS).
              </p>
              <dl className="space-y-2 border-t border-zinc-800/50 pt-3 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-zinc-400">Owed to lenders</dt><dd className="tabular-nums">{rm(latest.outstanding_sen)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-zinc-400">Of limits</dt><dd className="tabular-nums">{rm(latest.limit_sen)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-zinc-400">Card use</dt><dd className="tabular-nums">{pctOrDash(latest.card_use_pct)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-zinc-400">Instalments a month</dt><dd className="tabular-nums">{rm(latest.instalments_sen)}</dd></div>
              </dl>
            </>
          ) : (
            <p className="text-sm text-zinc-400">No report confirmed yet.</p>
          )}
        </Card>
      </section>

      {history?.since_first && (
        <section aria-label="Since the first report">
          <Card className="space-y-2 p-5">
            <p className={heading}>Since {shortDate(history.since_first.from)}</p>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-zinc-400">Score</dt><dd className="tabular-nums">{signed(history.since_first.score)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-zinc-400">Owed to lenders</dt><dd className="tabular-nums">{signedRm(history.since_first.outstanding_sen)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-zinc-400">Card use</dt><dd className="tabular-nums">{history.since_first.card_use_pts === null ? '—' : `${signed(history.since_first.card_use_pts)} pts`}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-zinc-400">Instalments a month</dt><dd className="tabular-nums">{signedRm(history.since_first.instalments_sen)}</dd></div>
            </dl>
            <p className="text-xs text-zinc-500">Best {history.highest.score} on {shortDate(history.highest.report_date)}; lowest {history.lowest.score} on {shortDate(history.lowest.report_date)}.</p>
          </Card>
        </section>
      )}

      {latest && latest.cards_to_comfortable.length > 0 && (
        <section aria-label="Card use">
          <Card className="space-y-3 p-5">
            <p className={heading}>Card use · line at {latest.comfortable_pct}%</p>
            {latest.cards_to_comfortable.map((card) => (
              <div key={card.id} className="space-y-1.5">
                <div className="flex justify-between gap-3 text-sm"><span className="text-zinc-300">{card.lender}</span><span className="tabular-nums">{pctOrDash(card.use_pct)}</span></div>
                <Meter pct={card.use_pct ?? 0} mark={latest.comfortable_pct} label={`${card.lender} card at ${pctOrDash(card.use_pct)} of its limit`} />
                <p className="text-xs text-zinc-500">{card.pay_down_sen > 0 ? `${rm(card.pay_down_sen)} paid down reaches ${latest.comfortable_pct}%.` : `At or under ${latest.comfortable_pct}%.`}</p>
              </div>
            ))}
          </Card>
        </section>
      )}

      {history && history.loans.some((l) => l.in_latest) && (
        <section aria-label="Loans on the report">
          <Card className="space-y-3 p-5">
            <p className={heading}>Loans</p>
            {history.loans.filter((l) => l.in_latest).map((loan) => (
              <div key={loan.key} className="space-y-1.5">
                <div className="flex justify-between gap-3 text-sm"><span className="text-zinc-300">{loan.lender}</span><span className="tabular-nums">{pctOrDash(loan.paid_off_pct)} paid</span></div>
                <Meter pct={loan.paid_off_pct ?? 0} label={`${loan.lender} loan, ${pctOrDash(loan.paid_off_pct)} paid off`} />
                <p className="text-xs text-zinc-500">
                  {rm(loan.owed_sen)} left of {rm(loan.borrowed_sen)}
                  {loan.paid_per_month_sen !== null && ` · ${rm(loan.paid_per_month_sen)} off a month since ${shortDate(loan.first_seen)}`}
                  {loan.clears && ` · last payment about ${monthLabel(loan.clears)}`}
                </p>
              </div>
            ))}
          </Card>
        </section>
      )}

      {history && (
        <section aria-label="The record">
          <Card className="space-y-2 p-5">
            <p className={heading}>The record · {plural(history.reports, 'report')}</p>
            <ul className="space-y-1 text-sm">
              {([
                ['no_late_payments', 'No late payments', 'Late payments shown'],
                ['no_legal_cases', 'No legal cases', 'A legal case shown'],
                ['no_bankruptcy', 'No bankruptcy', 'Bankruptcy shown'],
                ['no_special_attention', 'Not on a special attention list', 'On a special attention list once'],
              ] as const).map(([key, yes, no]) => (
                <li key={key} className={history.clean[key] ? 'text-zinc-300' : 'text-zinc-100'}>
                  <span aria-hidden className="mr-2 text-zinc-500">{history.clean[key] ? '✓' : '!'}</span>
                  {history.clean[key] ? `${yes}${history.reports > 1 ? ' on any report' : ''}` : no}
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {latest && (
        <section aria-label="Next report">
          <Card className="space-y-1 p-5">
            <p className={heading}>Next report</p>
            <p className="text-sm text-zinc-300">
              {facts.new_report_due ? 'Worth buying now.' : history ? `Worth buying from ${monthLabel(history.next_report_from)}.` : ''}
            </p>
            <p className="text-xs text-zinc-500">The latest is {plural(facts.age_months ?? 0, 'month')} old. About once a year is enough; sooner before a loan application, or after a card is paid down.</p>
          </Card>
        </section>
      )}
      <SaveLine status={status} />
    </>
  )
  const bar = (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span><span className="text-xs text-zinc-500">CTOS score </span><span className="font-semibold tabular-nums">{latest ? latest.score : '—'}</span></span>
      <span className="text-xs text-zinc-500">{status || (latest ? latest.band : 'No report yet')}</span>
    </div>
  )

  const figures = (r: Report) => (
    <div className="mt-3 space-y-3 text-sm">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-1">
        <div className="flex justify-between gap-3"><dt className="text-zinc-400">Score</dt><dd className="tabular-nums">{r.score}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-zinc-400">Applications, 12 months</dt><dd className="tabular-nums">{r.applications_12m.total}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-zinc-400">Outstanding</dt><dd className="tabular-nums">RM {r.outstanding_rm.toLocaleString('en-MY', { minimumFractionDigits: 2 })}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-zinc-400">Limits</dt><dd className="tabular-nums">RM {r.limit_rm.toLocaleString('en-MY', { minimumFractionDigits: 2 })}</dd></div>
      </dl>
      <ul className="divide-y divide-zinc-800/40 text-xs text-zinc-300">
        {r.facilities.map((f) => (
          <li key={f.id} className="flex justify-between gap-3 py-1">
            <span>{f.lender} · {KIND[f.kind]}</span>
            <span className="tabular-nums">RM {f.outstanding_rm.toLocaleString('en-MY', { minimumFractionDigits: 2 })} of {f.limit_rm.toLocaleString('en-MY', { minimumFractionDigits: 2 })}</span>
          </li>
        ))}
      </ul>
      {r.factors.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-xs text-zinc-400">{r.factors.map((f) => <li key={f}>{f}</li>)}</ul>}
      {r.problems.map((p) => <p key={p} role="alert" className="text-xs text-zinc-200">{p}</p>)}
    </div>
  )

  return (
    <WithAside aside={aside} bar={bar}>
      <PlanViewCard kind="credit" data={data.view} looks={looks} onRefreshed={load} />

      <fieldset disabled={demo} className="min-w-0">
        {unconfirmed.map((r) => (
          <section key={r.id} aria-label={`Report of ${r.report_date}, to confirm`} className="mb-8">
            <h2 className={sectionHead}>Look this over · {shortDate(r.report_date)}</h2>
            <Card className="p-5">
              <p className="text-xs text-zinc-500">Claude copied these from the report. Compare them with the report itself; nothing uses them until you confirm.</p>
              {figures(r)}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" className={primary} disabled={busy !== '' || r.problems.length > 0} onClick={() => void write(data.reports.map((x) => (x.id === r.id ? { ...x, confirmed: true } : x)), 'Confirmed')}>These match the report</button>
                <button type="button" className={secondary} disabled={busy !== ''} onClick={() => void preview(r.report_date)}>Read again</button>
                <button type="button" className={quiet} disabled={busy !== ''} onClick={() => { if (window.confirm('Remove these figures? The PDF stays attached.')) void write(data.reports.filter((x) => x.id !== r.id), 'Removed') }}>Remove</button>
              </div>
            </Card>
          </section>
        ))}

        {latest && (
          <>
            {facts.trend.length > 1 && (
              <section aria-label="Over the years" className="mb-8">
                <h2 className={sectionHead}>Over the years</h2>
                <Card className="space-y-6 p-5">
                  <ReportChart title="CTOS score" points={facts.trend.map((t) => ({ date: t.date, value: t.score }))} guides={facts.public.bands.map((b) => ({ value: b.from, label: `${b.name} ${b.from}` }))} format={(v) => String(v)} />
                  <ReportChart title="Owed to lenders" points={facts.trend.map((t) => ({ date: t.date, value: t.outstanding_sen }))} format={(v) => rm(v)} zero />
                  <ReportChart title="Card use" points={facts.trend.flatMap((t) => (t.card_use_pct === null ? [] : [{ date: t.date, value: t.card_use_pct }]))} guides={[{ value: facts.public.utilisation_comfortable_pct, label: `${facts.public.utilisation_comfortable_pct}% line` }]} format={(v) => `${v}%`} zero />
                </Card>
              </section>
            )}

            <section aria-label="Trend" className="mb-8">
              <h2 className={sectionHead}>Report by report</h2>
              <Card className="overflow-x-auto px-0 py-0">
                <table className="w-full text-sm">
                  <thead className="text-xs text-zinc-500">
                    <tr><th className="px-4 py-2 text-left font-normal">Report</th><th className="px-2 py-2 text-right font-normal">Score</th><th className="px-2 py-2 text-right font-normal">Owed</th><th className="px-2 py-2 text-right font-normal">Card use</th><th className="px-4 py-2 text-right font-normal">Applications</th></tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/40">
                    {[...facts.trend].reverse().map((t) => {
                      const step = intervalTo.get(t.date)
                      const line = journey.get(t.date)
                      const notes = step
                        ? [
                            step.accounts_added.length > 0 && `New: ${step.accounts_added.map((a) => `${a.lender} ${KIND[a.kind].toLowerCase()}`).join(', ')}`,
                            step.accounts_gone.length > 0 && `Gone: ${step.accounts_gone.map((a) => `${a.lender} ${KIND[a.kind].toLowerCase()}`).join(', ')}`,
                            step.loans_paid_sen !== 0 && `Loans ${step.loans_paid_sen > 0 ? 'paid down' : 'grew'} ${rm(Math.abs(step.loans_paid_sen))}`,
                          ].filter(Boolean)
                        : []
                      return (
                        <Fragment key={t.date}>
                          <tr>
                            <td className="px-4 py-2 text-zinc-300">{shortDate(t.date)}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{t.score} <span className="text-xs text-zinc-500">{step ? signed(step.score) : t.band}</span></td>
                            <td className="px-2 py-2 text-right tabular-nums">{rm(t.outstanding_sen)} {step && <span className="text-xs text-zinc-500">{signedRm(step.outstanding_sen)}</span>}</td>
                            <td className="px-2 py-2 text-right tabular-nums">{pctOrDash(t.card_use_pct)} {step && step.card_use_pts !== null && <span className="text-xs text-zinc-500">{signed(step.card_use_pts)}</span>}</td>
                            <td className="px-4 py-2 text-right tabular-nums">{t.applications_12m.total}</td>
                          </tr>
                          {(line || notes.length > 0) && (
                            <tr>
                              <td colSpan={5} className="px-4 pb-3 pt-0 text-xs leading-relaxed">
                                {line && <p className="text-zinc-300">{line}</p>}
                                {notes.length > 0 && <p className="text-zinc-500">{notes.join(' · ')}</p>}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </Card>
              <p className="mt-2 text-xs text-zinc-500">Changes are against the report before. The score also moves with things the report does not show, so a change beside another is not proof of cause.</p>
            </section>

            {history && history.cards.length + history.loans.length > 0 && (
              <section aria-label="Cards and loans" className="mb-8">
                <h2 className={sectionHead}>Each card and loan, report by report</h2>
                <Card className="divide-y divide-zinc-800/40 px-0 py-0">
                  {history.cards.map((card) => (
                    <div key={card.key} className="px-4 py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="text-sm font-medium text-zinc-200">{card.lender} <span className="text-xs font-normal text-zinc-500">Card{card.in_latest ? '' : ' · not on the latest report'}</span></h3>
                        <span className="text-sm tabular-nums text-zinc-100">{card.points.map((p) => pctOrDash(p.use_pct)).join(' → ')}</span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        Use of the {rm(card.limit_sen)} limit, {card.points.map((p) => p.date.slice(0, 4)).join(' → ')}.
                        {card.reissued.map((r) => ` Began again on the ${shortDate(r.on)} report (opened ${shortDate(r.now_opened)}, was ${shortDate(r.was_opened)}): a younger account, and usually an enquiry.`).join('')}
                      </p>
                    </div>
                  ))}
                  {history.loans.map((loan) => (
                    <div key={loan.key} className="px-4 py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="text-sm font-medium text-zinc-200">{loan.lender} <span className="text-xs font-normal text-zinc-500">{KIND[loan.kind]}{loan.in_latest ? '' : ' · not on the latest report'}</span></h3>
                        <span className="text-sm tabular-nums text-zinc-100">{loan.points.map((p) => rm(p.outstanding_sen)).join(' → ')}</span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">
                        {pctOrDash(loan.paid_off_pct)} of {rm(loan.borrowed_sen)} paid off
                        {loan.paid_per_month_sen !== null && ` · ${rm(loan.paid_per_month_sen)} off a month on average`}
                        {loan.instalment_sen > 0 && ` · instalment ${rm(loan.instalment_sen)}`}
                        {loan.clears && ` · last payment about ${monthLabel(loan.clears)}`}
                      </p>
                    </div>
                  ))}
                </Card>
              </section>
            )}

            {history && history.reasons.length > 0 && (
              <section aria-label="Reasons across reports" className="mb-8">
                <h2 className={sectionHead}>What CTOS names, report after report</h2>
                <Card className="divide-y divide-zinc-800/40 px-0 py-0">
                  {history.reasons.map((reason) => (
                    <div key={reason.theme} className="flex items-baseline justify-between gap-4 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-sm text-zinc-200">{reason.label}</p>
                        <p className="mt-0.5 text-xs text-zinc-500">Named in {reason.in.map((d) => d.slice(0, 4)).join(', ')}</p>
                      </div>
                      <span className="shrink-0 rounded-full border border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-300">{reason.status}</span>
                    </div>
                  ))}
                </Card>
                <p className="mt-2 text-xs text-zinc-500">CTOS words these differently each time, so they are grouped by what they are about.</p>
              </section>
            )}

            <section aria-label="Facilities" className="mb-8">
              <h2 className={sectionHead}>What the latest report lists</h2>
              <Card className="divide-y divide-zinc-800/40 px-0 py-0">
                {latest.facilities.map((f) => (
                  <div key={f.id} className="px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-sm font-medium text-zinc-200">{f.lender} <span className="text-xs font-normal text-zinc-500">{KIND[f.kind]}{f.secured ? ' · secured' : ''}</span></h3>
                      <span className="text-sm tabular-nums text-zinc-100">{rm(f.outstanding_sen)}<span className="text-zinc-500"> of {rm(f.limit_sen)}</span></span>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      {f.use_pct !== null && `${f.use_pct}% of the limit`}
                      {f.instalment_sen > 0 && ` · ${rm(f.instalment_sen)} a month`}
                      {f.clears && ` · last payment about ${monthLabel(f.clears)}`}
                      {f.late_months > 0 && ` · ${f.late_months} late month${f.late_months === 1 ? '' : 's'}`}
                    </p>
                  </div>
                ))}
              </Card>
              {latest.factors.length > 0 && (
                <div className="mt-3 text-xs text-zinc-500">
                  <p className={heading}>What CTOS says is affecting the score</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-zinc-400">{latest.factors.map((f) => <li key={f}>{f}</li>)}</ul>
                </div>
              )}
            </section>
          </>
        )}

        <section aria-label="Add a report" className="mb-8">
          <h2 className={sectionHead}>Add a report</h2>
          {data.reports.length === 0 && data.waiting.length === 0 && (
            <p className="mb-3 text-sm text-zinc-400">No report yet. Buy a MyCTOS Score Report about once a year, attach the PDF here, and Claude copies the figures out of it once.</p>
          )}
          {data.waiting.map((on) => (
            <div key={on} className="mb-3 flex flex-wrap items-center gap-3 text-sm text-zinc-300">
              <span>Report of {shortDate(on)} attached, not read yet. Delete the original if it is still in Downloads or on the Desktop.</span>
              <button type="button" className={secondary} disabled={busy !== ''} onClick={() => void preview(on)}>Read it</button>
              <button type="button" className={quiet} disabled={busy !== ''} onClick={() => { if (window.confirm('Remove the attached report?')) void run('removing', () => api<CreditData>('credit-pdf-remove', { method: 'POST', body: { date: on } })) }}>Remove</button>
            </div>
          ))}
          {toSend && <div className="mb-3"><SentText preview={toSend.preview} onSend={() => read(toSend.date)} onClose={() => setToSend(undefined)} /></div>}
          {busy === 'preparing' && <p role="status" className="mb-3 text-xs text-zinc-500">Taking out what is private, on this Mac.</p>}
          {busy === 'reading' && (
            <p role="status" className="mb-3 flex flex-wrap items-center gap-3 text-xs text-zinc-500">
              <span>Claude is reading the report. About a minute.</span>
              <button type="button" className={quiet} onClick={() => stop.current?.abort()}>Stop</button>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <label className="cursor-pointer text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100">
              {file ? file.name : 'Choose the report (PDF)'}
              <input type="file" accept=".pdf,application/pdf" aria-label="Credit report file" className="sr-only" onChange={(event) => { const chosen = event.target.files?.[0]; setFile(chosen); if (chosen && !date) setDate(dateInName(chosen.name)); event.target.value = '' }} />
            </label>
            <input type="date" aria-label="Date of the report" className={field} value={date} onChange={(event) => setDate(event.target.value)} />
            <button type="button" className={secondary} disabled={!file || !date || busy !== ''} onClick={attach}>{busy === 'attaching' ? 'Attaching…' : 'Attach'}</button>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-zinc-500">
            The PDF holds your name, IC number and address. It stays in your records folder and is never sent. Your Mac takes the figures out of it, shows you what will go, and Claude reads only that. Not credit advice.
          </p>
        </section>
        <p className="mt-3 text-xs"><a href="#/loans" className="text-zinc-300 underline">Loans</a>: the same debts, as you plan to pay them.</p>
      </fieldset>
    </WithAside>
  )
}
