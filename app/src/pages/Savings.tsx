/** Savings sectioned by what they are for, with the picture or the one you picked beside them. */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { Account, AccountsFile, AccountView, SavingsData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { WithAside } from '../components/Layout.tsx'
import { AccountPanel } from '../components/savings/AccountPanel.tsx'
import { CushionForm, NewAccount, UpdateAll } from '../components/savings/forms.tsx'
import { SpreadReport } from '../components/savings/SpreadReport.tsx'
import { SHADES, Summary } from '../components/savings/Summary.tsx'
import { ViewCard } from '../components/savings/ViewCard.tsx'
import { changed, held, PURPOSE, VERDICT } from '../components/savings/words.ts'
import { Card, Tag, XpBar } from '../components/ui.tsx'
import { quiet } from '../form.ts'
import { rm } from '../format.ts'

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

function Section({ section, index, data, children, onCushion }: {
  section: SavingsData['sections'][number]
  index: number
  data: SavingsData
  children: ReactNode
  onCushion: (rm: number | undefined) => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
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
          <span>{section.share_pct}% of everything{section.purpose === 'retirement' && ' · locked for later'}</span>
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
          </div>
        )}
        {section.purpose === 'emergency' && (
          <div className="mt-2">
            {cushion && (
              <>
                <XpBar percent={cushion.percent} label="Safety cushion" />
                <p className="mt-1 text-xs text-zinc-400">
                  {cushion.percent}% of {rm(cushion.target_sen)} cushion
                  {cushion.months_covered !== null && ` · would cover ${cushion.months_covered} months of your usual spending`}
                </p>
              </>
            )}
            <button type="button" disabled={demo} className={`${quiet} mt-1`} onClick={() => setEditing(!editing)}>
              {cushion ? 'Change target' : 'Set a cushion target'}
            </button>
            {editing && <CushionForm target={data.file.cushion_rm} onSave={onCushion} onCancel={() => setEditing(false)} />}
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
  const [updating, setUpdating] = useState(false)
  const wide = useWide()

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
        <div className="mb-8">
          <UpdateAll
            accounts={data.accounts}
            today={data.today}
            onCancel={() => setUpdating(false)}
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
        <Section key={section.purpose} section={section} index={index} data={data} onCushion={(value) => write({ cushion_rm: value })}>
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
