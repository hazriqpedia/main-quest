/** Savings sectioned by what they are for, with the picture or the one you picked beside them. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Account, AccountsFile, AccountView, SavingsData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { WithAside } from '../components/Layout.tsx'
import { AccountPanel } from '../components/savings/AccountPanel.tsx'
import { CushionForm, KeepForm, NewAccount, UpdateAll } from '../components/savings/forms.tsx'
import { RetirementCard, WhenYouCanUse } from '../components/savings/Reach.tsx'
import { SpreadReport } from '../components/savings/SpreadReport.tsx'
import { SHADES, Summary } from '../components/savings/Summary.tsx'
import { ViewCard } from '../components/savings/ViewCard.tsx'
import { changed, held, PURPOSE, VERDICT } from '../components/savings/words.ts'
import { Card, Tag, XpBar } from '../components/ui.tsx'
import { PUBLIC } from '../../../domains/money/benchmarks.ts'
import { quiet } from '../form.ts'
import { rm, shortDate } from '../format.ts'

const WIDE = '(min-width: 64rem)'

/** The panel sits beside the list on a wide screen and under its line on a narrow one. */
function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia?.(WIDE).matches ?? true)
  useEffect(() => {
    const query = window.matchMedia?.(WIDE)
    const update = () => setWide(query!.matches)
    query?.addEventListener('change', update)
    return () => query?.removeEventListener('change', update)
  }, [])
  return wide
}

function Line({ account, data, selected, onSelect }: { account: AccountView; data: SavingsData; selected: boolean; onSelect: () => void }) {
  const view = data.view?.accounts.find((a) => a.id === account.id)
  const toExplain = account.history.some((m) => m.type === 'check' && m.difference && m.added === null)
  return (
    <button type="button" aria-expanded={selected} className={`block w-full cursor-pointer px-4 py-3 text-left hover:bg-zinc-900 ${selected ? 'bg-zinc-900' : ''}`} onClick={onSelect}>
      <span className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-zinc-200">
          {account.name}
          {view && <Tag>{VERDICT[view.verdict]}</Tag>}
          {toExplain && <Tag>to explain</Tag>}
        </span>
        <span className="shrink-0 text-base font-medium tabular-nums">{held(account.balance, account.unit)}</span>
      </span>
      <span className="mt-0.5 flex justify-between gap-3 text-xs tabular-nums text-zinc-500">
        <span>{account.goal && `${account.goal.percent}% of goal ${held(account.goal.target, account.unit)}`}</span>
        <span className="shrink-0">
          {account.gold?.value_sen != null ? `worth ${rm(account.gold.value_sen)}` : account.change_year !== null && changed(account.change_year, account.change_from, data.today, account.unit)}
        </span>
      </span>
      {account.goal && <XpBar percent={account.goal.percent} label={`${account.name} progress`} />}
    </button>
  )
}

/** What the Emergency figure is made of, so the number can be trusted. */
function WhereFrom({ data }: { data: SavingsData }) {
  const usual = data.usual_monthly_sen
  return (
    <details className="mt-2 text-xs text-zinc-400">
      <summary className="cursor-pointer text-zinc-400 underline decoration-zinc-700 underline-offset-4">Where this number comes from</summary>
      <div className="mt-2 space-y-2">
        <p>Only accounts you tag Emergency count here. Right now that is:</p>
        <ul className="space-y-0.5">
          {data.reach.ready.map((r) => {
            const checked = data.accounts.find((a) => a.id === r.id)?.checked
            return (
              <li key={r.id} className="flex justify-between gap-3 tabular-nums">
                <span className="text-zinc-300">{r.name} <span className="text-zinc-500">{checked ? `checked ${shortDate(checked)}` : 'never checked'}</span></span>
                <span className="text-zinc-200">{rm(r.amount_sen)}</span>
              </li>
            )
          })}
        </ul>
        <p>
          {usual !== null
            ? `Months covered is this total divided by your usual spending, ${rm(usual)} a month: the average of your last three closed months.`
            : 'Months covered needs your usual spending, which is not known until a month is closed.'}
        </p>
        <p>The target is a figure you choose. If income stopped, growing money, EPF you can take out and Tabung Haji above what you keep would also help: see When you can use it.</p>
      </div>
    </details>
  )
}

function Section({ section, index, data, children, onCushion, onKeep }: {
  section: SavingsData['sections'][number]
  index: number
  data: SavingsData
  children: ReactNode
  onCushion: (rm: number | undefined) => Promise<void>
  onKeep: (rm: number | undefined) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [keeping, setKeeping] = useState(false)
  const name = PURPOSE[section.purpose]
  const cushion = section.purpose === 'emergency' ? data.cushion : null

  return (
    <section aria-label={name} className="mb-8">
      <div className="mb-2 border-b border-zinc-800/50 pb-2">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-medium text-zinc-200">
            <i className={`size-2.5 ${SHADES[index]}`} aria-hidden />
            {name}
          </h2>
          <span className="text-base font-medium tabular-nums">{rm(section.total_sen)}</span>
        </div>
        <p className="flex justify-between gap-3 text-xs tabular-nums text-zinc-500">
          <span>{section.share_pct}% of everything{section.purpose === 'retirement' && (data.reach.epf.some((e) => e.access.split_known) ? ' · EPF locked until 55, part opens at 50' : ' · locked for later')}</span>
          {section.change_year_sen !== null && <span>{changed(section.change_year_sen, section.change_from, data.today)}</span>}
        </p>
        {section.purpose === 'hajj' && data.hajj && (
          <div className="mt-2">
            <XpBar percent={data.hajj.percent} label="Hajj cost saved" />
            <p className="mt-1 text-xs text-zinc-400">
              {data.hajj.percent}% of the {rm(data.hajj.cost_sen)} full cost for {data.hajj.season.slice(0, 4)}
              {data.hajj.short_sen === 0
                ? ' · enough to pay in full'
                : ` · ${rm(data.hajj.short_sen)} to go${data.hajj.months_to_go ? `, about ${data.hajj.months_to_go} month${data.hajj.months_to_go === 1 ? '' : 's'} at your plan` : ''}`}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              {rm(data.reach.keep_sen)} stays for your place in the queue
              {data.reach.hajj_spare_sen > 0 ? `; ${rm(data.reach.hajj_spare_sen)} above it could be used in an emergency.` : '; nothing above it yet.'}
            </p>
            <button type="button" disabled={demo} className={`${quiet} mt-1`} onClick={() => setKeeping(!keeping)}>Change amount kept</button>
            {keeping && <KeepForm keep={data.file.hajj_keep_rm} fallback={PUBLIC.hajj.queue_balance_rm} onSave={onKeep} onCancel={() => setKeeping(false)} />}
          </div>
        )}
        {section.purpose === 'emergency' && (
          <div className="mt-2">
            {cushion && (
              <>
                <XpBar percent={cushion.percent} label="Emergency money" />
                <p className="mt-1 text-xs text-zinc-400">
                  {cushion.percent}% of {rm(cushion.target_sen)} cushion
                  {cushion.months_covered !== null && ` · would cover ${cushion.months_covered} months of your usual spending`}
                </p>
              </>
            )}
            <button type="button" disabled={demo} className={`${quiet} mt-1`} onClick={() => setEditing(!editing)}>
              {cushion ? 'Change target' : 'Set a target'}
            </button>
            {editing && <CushionForm target={data.file.cushion_rm} onSave={onCushion} onCancel={() => setEditing(false)} />}
            <WhereFrom data={data} />
          </div>
        )}
      </div>
      <Card className="divide-y divide-zinc-800/40 overflow-hidden px-0 py-0">{children}</Card>
    </section>
  )
}

export function Savings() {
  const [data, setData] = useState<SavingsData>()
  const [error, setError] = useState<string>()
  const [selected, setSelected] = useState<string>()
  const [adding, setAdding] = useState(false)
  // #/savings/update comes from the dashboard: open the form straight away.
  const asked = () => window.location.hash === '#/savings/update'
  const [updating, setUpdating] = useState(asked)
  const updateRef = useRef<HTMLDivElement>(null)
  const wide = useWide()
  const loaded = data !== undefined

  useEffect(() => {
    const follow = () => asked() && setUpdating(true)
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])

  // The button sits in the summary but the form opens in the list, often off screen.
  useEffect(() => {
    if (updating && loaded) updateRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [updating, loaded])

  const load = useCallback(() => {
    api<SavingsData>('savings')
      .then(setData)
      .catch((reason: Error) => setError(reason.message))
  }, [])
  useEffect(load, [load])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const write = async (next: Partial<AccountsFile>) => {
    setData(await api<SavingsData>('accounts', { method: 'PUT', body: { value: { ...data.file, ...next }, version: data.version } }))
  }
  const replace = (next: Account) => write({ accounts: data.file.accounts.map((a) => (a.id === next.id ? next : a)) })

  const panel = (id: string) => {
    const account = data.accounts.find((a) => a.id === id)
    const record = data.file.accounts.find((a) => a.id === id)
    if (!account || !record) return null
    return (
      <AccountPanel
        key={id}
        account={account}
        record={record}
        data={data}
        save={replace}
        onClose={() => setSelected(undefined)}
        remove={() => {
          if (window.confirm(`Remove ${account.name} and its history? Your months are not changed.`)) {
            setSelected(undefined)
            void write({ accounts: data.file.accounts.filter((a) => a.id !== id) })
          }
        }}
      />
    )
  }
  const summary = (
    <div className="space-y-4">
      <Summary data={data} onUpdateAll={() => setUpdating(true)} />
      <WhenYouCanUse data={data} />
      <RetirementCard data={data} />
      <SpreadReport data={data} />
    </div>
  )

  return (
    <WithAside
      wide
      aside={selected ? panel(selected) : summary}
      bar={
        <div className="flex items-center justify-between text-sm">
          <span className="text-xs text-zinc-500">Everything you have put by</span>
          <span className="font-semibold tabular-nums">{rm(data.total_sen)}</span>
        </div>
      }
    >
      {!wide && <div className="mb-8">{summary}</div>}
      {wide && selected && (
        <button type="button" className="mb-5 flex w-full cursor-pointer items-baseline justify-between gap-3 text-left" onClick={() => setSelected(undefined)}>
          <span className="text-xs text-zinc-500 underline decoration-zinc-700 underline-offset-4">Back to everything together</span>
          <span data-testid="total" className="text-lg font-semibold tabular-nums">{rm(data.total_sen)}</span>
        </button>
      )}
      {updating && (
        <div ref={updateRef} className="mb-8 scroll-mt-24">
          <UpdateAll
            accounts={data.accounts}
            today={data.today}
            onCancel={() => {
              setUpdating(false)
              // Leave the address as the plain page, so a reload does not reopen the form.
              if (asked()) window.history.replaceState(null, '', '#/savings')
            }}
            onSave={(checks) =>
              write({ accounts: data.file.accounts.map((a) => (checks.has(a.id) ? { ...a, entries: [...a.entries, checks.get(a.id)!] } : a)) })
            }
          />
        </div>
      )}

      {data.accounts.length > 0 && (
        <ViewCard
          data={data}
          onSaved={load}
          onOpen={(id) => {
            setSelected(id)
            // On a phone the panel opens down the list.
            if (!wide) requestAnimationFrame(() => document.getElementById(`saving-${id}`)?.scrollIntoView({ block: 'start' }))
          }}
        />
      )}

      {data.accounts.length === 0 && <p className="mb-4 text-sm text-zinc-400">No accounts yet. Add one with what is in it today.</p>}
      {data.sections.map((section, index) => (
        <Section key={section.purpose} section={section} index={index} data={data} onCushion={(value) => write({ cushion_rm: value })} onKeep={(value) => write({ hajj_keep_rm: value })}>
          {section.ids.map((id) => {
            const account = data.accounts.find((a) => a.id === id)!
            return (
              <div key={id} id={`saving-${id}`} className="scroll-mt-28">
                <Line account={account} data={data} selected={selected === id} onSelect={() => setSelected(selected === id ? undefined : id)} />
                {!wide && selected === id && panel(id)}
              </div>
            )
          })}
        </Section>
      ))}

      {adding ? (
        <NewAccount
          names={data.file.accounts.map((a) => a.name.toLowerCase())}
          ids={data.file.accounts.map((a) => a.id)}
          today={data.today}
          onSave={(account) => write({ accounts: [...data.file.accounts, account] })}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <button type="button" disabled={demo} className={quiet} onClick={() => setAdding(true)}>+ Account</button>
      )}
      <p className="mt-6 text-xs text-zinc-500">
        Savings you tick on <a href="#/month" className="text-zinc-300 underline">This month</a> are added by themselves.
      </p>
    </WithAside>
  )
}
