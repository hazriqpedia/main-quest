/** Pay and jobs as lines you read; tap one to change it. History stays folded. */
import type { ReactNode } from 'react'
import type { Plan, Setup } from '../../shared.ts'
import { field, quiet, shortMonth } from '../form.ts'
import { formatRm } from '../format.ts'
import { MoneyInput } from './MoneyInput.tsx'
import { MonthInput } from './MonthInput.tsx'
import { TrashButton } from './rows.tsx'
import { Card, Tag } from './ui.tsx'

export type Reason = NonNullable<Setup['pay'][number]['reason']>
export interface PayRow {
  key: string
  from: string
  net: string
  gross: string
  reason: Reason | ''
  check: boolean
  /** Added just now and possibly still empty. */
  fresh?: boolean
}
export interface JobRow {
  key: string
  from: string
  to: string
  employer: string
  role: string
  highlights: string
  check: boolean
  fresh?: boolean
}

const REASONS: [Reason, string][] = [['joined', 'New job'], ['increment', 'Increment'], ['promotion', 'Promotion'], ['other', 'Other']]
const money = (text: string) => {
  const value = Number(text.replaceAll(',', ''))
  return text.trim() && Number.isFinite(value) ? `RM ${formatRm(value)}` : ''
}
const labelled = 'block text-xs text-zinc-500'

/** One readable line with delete on hover, and its editor underneath when open. */
function Entry({ title, detail, end, open, onToggle, onRemove, removeLabel, children }: {
  title: string
  detail: string
  end?: ReactNode
  open: boolean
  onToggle: () => void
  onRemove: () => void
  removeLabel: string
  children: ReactNode
}) {
  return (
    <div className={`rounded-lg ${open ? 'bg-zinc-900' : ''}`}>
      <div className="group flex items-center gap-1 rounded-lg hover:bg-zinc-900">
        <button type="button" aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-2 py-1.5 text-left" onClick={onToggle}>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm text-zinc-200">{title}</span>
            {detail && <span className="block truncate text-xs text-zinc-500">{detail}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-zinc-500">{end}</span>
        </button>
        <TrashButton label={removeLabel} onClick={onRemove} />
      </div>
      {open && (
        <div className="space-y-3 px-2 pb-3 pt-1">
          {children}
          <div className="text-right">
            <button type="button" className={quiet} onClick={onToggle}>Done</button>
          </div>
        </div>
      )}
    </div>
  )
}

export function WorkAndPay({ month, payday, onPayday, pay, onPay, jobs, onJobs, plan, openRow, setOpenRow, newKey }: {
  month: string
  payday: string
  onPayday: (text: string) => void
  pay: PayRow[]
  onPay: (rows: PayRow[]) => void
  jobs: JobRow[]
  onJobs: (rows: JobRow[]) => void
  plan: Plan | null
  openRow: string | undefined
  setOpenRow: (key: string | undefined) => void
  newKey: () => string
}) {
  const info = new Map(plan?.pay.map((p) => [p.from, p]))
  const changePay = (key: string, next: Partial<PayRow>) => onPay(pay.map((p) => (p.key === key ? { ...p, ...next } : p)))
  const changeJob = (key: string, next: Partial<JobRow>) => onJobs(jobs.map((j) => (j.key === key ? { ...j, ...next } : j)))
  const toggle = (key: string) => setOpenRow(openRow === key ? undefined : key)

  // Only the pay in force (and anything upcoming) and current jobs stay in view.
  const newestFirst = [...pay].sort((a, b) => (b.from || '9').localeCompare(a.from || '9'))
  const currentFrom = pay.map((p) => p.from).filter((from) => from && from <= month).sort().at(-1)
  const recentPay = newestFirst.filter((p) => p.fresh || !currentFrom || p.from >= currentFrom)
  const pastPay = newestFirst.filter((p) => !recentPay.includes(p))
  const byStart = [...jobs].sort((a, b) => (b.from || '9').localeCompare(a.from || '9'))
  const recentJobs = byStart.filter((j) => j.fresh || !j.to)
  const pastJobs = byStart.filter((j) => !recentJobs.includes(j))

  const payEntry = (p: PayRow, past: boolean) => {
    const found = info.get(p.from)
    const reason = REASONS.find(([value]) => value === p.reason)?.[1]
    const when = p.from ? shortMonth(p.from) : 'New pay change'
    const takeHome = money(p.net)
    return (
      <Entry
        key={p.key}
        title={past ? [when, reason].filter(Boolean).join(' · ') : takeHome ? `${takeHome} take-home` : when}
        detail={past ? '' : [money(p.gross) && `${money(p.gross)} gross`, p.from && `since ${when}`, reason].filter(Boolean).join(' · ')}
        end={
          <>
            {p.check && <span>check month</span>}
            {past && <span className="text-sm text-zinc-300">{takeHome}</span>}
            {found?.change_pct != null && <span>{found.change_pct > 0 ? '+' : ''}{found.change_pct}%</span>}
            {found?.status === 'upcoming' && <Tag>upcoming</Tag>}
          </>
        }
        open={openRow === p.key}
        onToggle={() => toggle(p.key)}
        removeLabel={`Remove pay from ${when}`}
        onRemove={() => {
          if (p.fresh || window.confirm('Remove this pay change from your history?')) onPay(pay.filter((x) => x.key !== p.key))
        }}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className={labelled}>
            From
            <span className="mt-1 block">
              <MonthInput label="Pay from month" value={p.from} onChange={(from) => changePay(p.key, { from, check: false })} />
            </span>
          </label>
          <label className={labelled}>
            Take-home
            <MoneyInput label="Take-home" className="mt-1 w-full" value={p.net} onChange={(net) => changePay(p.key, { net })} />
          </label>
          <label className={labelled}>
            Gross
            <MoneyInput label="Gross" className="mt-1 w-full" value={p.gross} onChange={(gross) => changePay(p.key, { gross })} />
          </label>
          <label className={labelled}>
            Why
            <select aria-label="Why it changed" className={`${field} mt-1 w-full`} value={p.reason} onChange={(e) => changePay(p.key, { reason: e.target.value as Reason | '' })}>
              <option value="">—</option>
              {REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </Entry>
    )
  }

  const jobEntry = (j: JobRow) => {
    const range = [j.from ? shortMonth(j.from) : '', j.to ? shortMonth(j.to) : 'now'].filter(Boolean).join(' – ')
    const title = [j.role, j.employer].filter(Boolean).join(' · ') || 'New job'
    const lines = j.highlights.split('\n').length
    return (
      <Entry
        key={j.key}
        title={title}
        detail=""
        end={<>{j.check && <span>check month</span>}<span>{range}</span></>}
        open={openRow === j.key}
        onToggle={() => toggle(j.key)}
        removeLabel={`Remove ${title}`}
        onRemove={() => {
          if (j.fresh || window.confirm(`Remove ${title} from your history?`)) onJobs(jobs.filter((x) => x.key !== j.key))
        }}
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className={labelled}>
            Employer
            <input aria-label="Employer" className={`${field} mt-1 w-full`} value={j.employer} onChange={(e) => changeJob(j.key, { employer: e.target.value })} />
          </label>
          <label className={labelled}>
            Role
            <input aria-label="Role" className={`${field} mt-1 w-full`} value={j.role} onChange={(e) => changeJob(j.key, { role: e.target.value })} />
          </label>
          <label className={labelled}>
            Started
            <span className="mt-1 block">
              <MonthInput label="Started" value={j.from} onChange={(from) => changeJob(j.key, { from, check: false })} />
            </span>
          </label>
          <label className={labelled}>
            Left
            <span className="mt-1 block">
              <MonthInput label="Left" placeholder="Still there" value={j.to} onChange={(to) => changeJob(j.key, { to })} />
            </span>
          </label>
        </div>
        <label className={labelled}>
          Highlights: what you shipped, learned or led, one per line
          <textarea aria-label="Highlights" rows={Math.min(Math.max(lines + 1, 3), 10)} className={`${field} mt-1 w-full`} value={j.highlights} onChange={(e) => changeJob(j.key, { highlights: e.target.value })} />
        </label>
      </Entry>
    )
  }

  const history = (label: string, children: ReactNode) => (
    <details>
      <summary className="cursor-pointer px-2 py-1 text-xs text-zinc-500 hover:text-zinc-300">{label}</summary>
      <div className="mt-1">{children}</div>
    </details>
  )
  const heading = 'px-2 text-[10px] uppercase tracking-wider text-zinc-500'
  const toCheck = pastPay.filter((p) => p.check).length

  return (
    <Card className="px-2 py-3">
      <div className="flex items-center justify-between">
        <h3 className={heading}>Pay</h3>
        <label className="flex items-center gap-1 text-xs text-zinc-500">
          Paid on day
          <input inputMode="numeric" aria-label="Payday" placeholder="25" className="w-9 rounded-md border border-transparent bg-transparent text-center text-xs text-zinc-300 hover:border-zinc-800 focus:border-zinc-500" value={payday} onChange={(e) => onPayday(e.target.value)} />
        </label>
      </div>
      {recentPay.map((p) => payEntry(p, false))}
      {pastPay.length > 0 && history(`Pay history · ${pastPay.length}${toCheck ? ` · ${toCheck} to check the month` : ''}`, pastPay.map((p) => payEntry(p, true)))}
      <button
        type="button"
        className={`${quiet} px-2 py-1`}
        onClick={() => {
          const key = newKey()
          onPay([{ key, from: month, net: '', gross: '', reason: '', check: false, fresh: true }, ...pay])
          setOpenRow(key)
        }}
      >
        + Pay change
      </button>

      <h3 className={`${heading} mt-3 border-t border-zinc-800/50 pt-3`}>Job</h3>
      {recentJobs.map(jobEntry)}
      {pastJobs.length > 0 && history(`Earlier jobs · ${pastJobs.length}`, pastJobs.map(jobEntry))}
      <button
        type="button"
        className={`${quiet} px-2 py-1`}
        onClick={() => {
          const key = newKey()
          onJobs([{ key, from: month, to: '', employer: '', role: '', highlights: '', check: false, fresh: true }, ...jobs])
          setOpenRow(key)
        }}
      >
        + Job
      </button>
    </Card>
  )
}
