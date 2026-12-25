/** What is put by: the total, each account by where it is held or what it is for, then Claude's view. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Account, AccountsFile, SavingsData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { Fold } from '../components/Fold.tsx'
import { WithAside } from '../components/Layout.tsx'
import { PageFooter } from '../components/Page.tsx'
import { AccountPanel } from '../components/savings/AccountPanel.tsx'
import { Accounts } from '../components/savings/Accounts.tsx'
import { NewAccount, PlacesForm, UpdateAll, withPlace } from '../components/savings/forms.tsx'
import { RetirementCard, WhenYouCanUse } from '../components/savings/Reach.tsx'
import { SpreadReport } from '../components/savings/SpreadReport.tsx'
import { SideColumn, Targets, TopLine } from '../components/savings/Summary.tsx'
import { ViewCard } from '../components/savings/ViewCard.tsx'
import { HOLDS_LABEL } from '../components/savings/words.ts'
import { Card } from '../components/ui.tsx'
import { quiet } from '../form.ts'
import { rm } from '../format.ts'

export function Savings() {
  const [data, setData] = useState<SavingsData>()
  const [error, setError] = useState<string>()
  const [selected, setSelected] = useState<string>()
  const [adding, setAdding] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [folds, setFolds] = useState<Record<string, boolean>>({})
  // #/savings/update comes from the dashboard: open the form straight away.
  const asked = () => window.location.hash === '#/savings/update'
  const [updating, setUpdating] = useState(asked)
  const updateRef = useRef<HTMLDivElement>(null)
  const placesRef = useRef<HTMLDivElement>(null)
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
  useEffect(() => {
    if (placing) placesRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [placing])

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
  const placeNames = [...new Set(data.file.accounts.flatMap((a) => (a.provider ? [a.provider] : [])))]
  const fold = (id: string) => ({ id, open: folds[id] ?? false, onToggle: () => setFolds({ ...folds, [id]: !folds[id] }) })
  const covered = data.usual_monthly_sen ? Math.round((data.reach.with_hajj_sen / data.usual_monthly_sen) * 10) / 10 : null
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
        places={placeNames}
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
  const open = (id: string) => {
    setSelected(id)
    requestAnimationFrame(() => document.getElementById(`saving-${id}`)?.scrollIntoView?.({ block: 'nearest' }))
  }
  return (
    <>
      <TopLine data={data} />

      <WithAside
        flow
        slim
        aside={
          <SideColumn
            data={data}
            onOpen={open}
            onUpdate={() => setUpdating(true)}
            onPlaces={() => setPlacing(true)}
          />
        }
      >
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

        {placing && (
          <div ref={placesRef} className="mb-8 scroll-mt-24">
            <PlacesForm
              accounts={data.file.accounts}
              onSave={(places) => write({ accounts: data.file.accounts.map((a) => withPlace(a, places[a.id] ?? '')) })}
              onCancel={() => setPlacing(false)}
            />
          </div>
        )}

        {data.accounts.length === 0 ? (
          <p className="mb-4 text-sm text-zinc-400">No accounts yet. Add one with what is in it today.</p>
        ) : (
          <Accounts
            data={data}
            selected={selected}
            onSelect={setSelected}
            panel={panel}
            actions={<button type="button" className={`${quiet} underline underline-offset-4`} onClick={() => setUpdating(true)}>Update all balances</button>}
          />
        )}

        <div className="flex flex-wrap items-center gap-x-4">
          {adding ? (
            <div className="w-full">
              <NewAccount
                names={data.file.accounts.map((a) => a.name.toLowerCase())}
                ids={data.file.accounts.map((a) => a.id)}
                places={placeNames}
                today={data.today}
                onSave={(account) => write({ accounts: [...data.file.accounts, account] })}
                onCancel={() => setAdding(false)}
              />
            </div>
          ) : (
            <button type="button" disabled={demo} className={quiet} onClick={() => setAdding(true)}>+ Account</button>
          )}
        </div>
        <p className="mt-3 text-xs text-zinc-500">
          Savings you tick on <a href="#/month" className="text-zinc-300 underline">This month</a> are added by themselves.
        </p>

        <Targets data={data} onCushion={(value) => write({ cushion_rm: value })} onKeep={(value) => write({ hajj_keep_rm: value })} />

        {data.total_sen > 0 && (
          <>
            <Fold {...fold('runway')} title="If your pay stopped" icon="clock" figure={covered !== null ? { value: `${covered} months`, words: `${rm(data.reach.with_hajj_sen)} usable` } : { value: rm(data.reach.with_hajj_sen), words: 'usable' }}>
              <WhenYouCanUse data={data} />
            </Fold>
            {data.sections.some((s) => s.purpose === 'retirement') && (
              <Fold {...fold('retirement')} title="Retirement and EPF" icon="hourglass" figure={{ value: rm(data.sections.find((s) => s.purpose === 'retirement')!.total_sen), words: `${data.sections.find((s) => s.purpose === 'retirement')!.share_pct}% of all` }}>
                <RetirementCard data={data} />
              </Fold>
            )}
            <Fold {...fold('spread')} title="What your money is in" icon="layers" figure={data.spread.by_type[0] && { value: `${data.spread.by_type[0].share_pct}%`, words: data.spread.by_type[0].holds === 'other' ? 'not tagged yet' : `in ${HOLDS_LABEL[data.spread.by_type[0].holds]}` }}>
              <SpreadReport data={data} />
            </Fold>
          </>
        )}
      </WithAside>

      {data.accounts.length > 0 && (
        <PageFooter>
          <div id="claude-view" className="scroll-mt-28">
            <ViewCard data={data} onSaved={load} />
          </div>
        </PageFooter>
      )}
    </>
  )
}
