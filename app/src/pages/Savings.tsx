/** Accounts, what is in them, and the goals on them. Lines to read; tap one to change it. */
import { useEffect, useState, type FormEvent } from 'react'
import type { Account, AccountEntry, AccountsFile, AccountView, SavingsData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { MoneyInput } from '../components/MoneyInput.tsx'
import { MonthInput } from '../components/MonthInput.tsx'
import { TrashButton } from '../components/rows.tsx'
import { Card, XpBar } from '../components/ui.tsx'
import { amount, field, primary, quiet, required, show, shortMonth, slug } from '../form.ts'
import { monthLabel, quantity, rm, shortDate } from '../format.ts'

type Action = AccountEntry['type'] | 'edit'

const ACTIONS: [Action, string][] = [
  ['in', '+ Add money'],
  ['dividend', '+ Dividend'],
  ['out', '+ Withdraw'],
  ['check', 'Check balance'],
  ['edit', 'Name and goal'],
]
const WHAT = { check: 'Checked', in: 'Added', dividend: 'Dividend', out: 'Taken out', transfer: 'Saving' } as const
const REMOVE = { check: 'balance check', in: 'added money', dividend: 'dividend', out: 'withdrawal' } as const

/** Balances come in hundredths of the account's unit. */
const held = (value: number, unit: AccountView['unit']) => (unit === 'RM' ? rm(value) : quantity(value / 100, 'g'))

function AmountField({ unit, label, value, onChange }: { unit: AccountView['unit']; label: string; value: string; onChange: (text: string) => void }) {
  return (
    <label className="block text-xs text-zinc-500">
      {label}
      {unit === 'g' && ' (grams)'}
      <span className="mt-1 block">
        {unit === 'RM' ? (
          <MoneyInput label={label} className="w-full" value={value} onChange={onChange} />
        ) : (
          <input aria-label={label} inputMode="decimal" className={`${field} w-full text-right`} value={value} onChange={(e) => onChange(e.target.value)} />
        )}
      </span>
    </label>
  )
}

/** A small form that says what is wrong instead of saving something half filled in. */
function Form({ onSave, onCancel, children }: { onSave: () => Promise<void>; onCancel: () => void; children: React.ReactNode }) {
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      await onSave()
      onCancel()
    } catch (reason) {
      setError((reason as Error).message)
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-lg border border-zinc-800 p-3">
      <div className="grid gap-3 sm:grid-cols-3">{children}</div>
      {error && <p role="alert" className="text-xs text-zinc-300">Not saved: {error}</p>}
      <div className="flex items-center justify-end gap-4">
        <button type="button" className={quiet} onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={busy || demo} className={primary}>Save</button>
      </div>
    </form>
  )
}

const labelled = 'block text-xs text-zinc-500'

function EntryForm({ type, unit, today, onSave, onCancel }: { type: AccountEntry['type']; unit: AccountView['unit']; today: string; onSave: (entry: AccountEntry) => Promise<void>; onCancel: () => void }) {
  const [value, setValue] = useState('')
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const label = type === 'check' ? 'What the account shows' : 'Amount'
  return (
    <Form
      onCancel={onCancel}
      onSave={async () => {
        if (!date) throw new Error('Pick the date.')
        await onSave({ id: crypto.randomUUID(), type, date, amount: required(value, label), ...(note.trim() ? { note: note.trim() } : {}) })
      }}
    >
      <AmountField unit={unit} label={label} value={value} onChange={setValue} />
      <label className={labelled}>
        Date
        <input type="date" max={today} className={`${field} mt-1 w-full`} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className={labelled}>
        Note
        <input aria-label="Note" placeholder="optional" className={`${field} mt-1 w-full`} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
    </Form>
  )
}

function EditForm({ account, onSave, onCancel }: { account: Account; onSave: (account: Account) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState(account.name)
  const [target, setTarget] = useState(show(account.goal?.target))
  const [by, setBy] = useState(account.goal?.by ?? '')
  return (
    <Form
      onCancel={onCancel}
      onSave={async () => {
        if (!name.trim()) throw new Error('The account needs a name.')
        const value = amount(target, 'Goal')
        const rest = { ...account }
        delete rest.goal
        await onSave({ ...rest, name: name.trim(), ...(value ? { goal: { target: value, ...(by ? { by } : {}) } } : {}) })
      }}
    >
      <label className={labelled}>
        Account name
        <input aria-label="Account name" className={`${field} mt-1 w-full`} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <AmountField unit={account.unit} label="Goal" value={target} onChange={setTarget} />
      <label className={labelled}>
        By
        <span className="mt-1 block">
          <MonthInput label="By" placeholder="optional" value={by} onChange={setBy} />
        </span>
      </label>
    </Form>
  )
}

function NewAccount({ names, ids, today, onSave, onCancel }: { names: string[]; ids: string[]; today: string; onSave: (account: Account) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [grams, setGrams] = useState(false)
  const [value, setValue] = useState('')
  return (
    <Form
      onCancel={onCancel}
      onSave={async () => {
        const trimmed = name.trim()
        if (!trimmed) throw new Error('The account needs a name.')
        if (names.includes(trimmed.toLowerCase())) throw new Error(`There is already an account called ${trimmed}.`)
        const now = amount(value, 'In it now')
        await onSave({
          id: slug(trimmed, new Set(ids)),
          name: trimmed,
          unit: grams ? 'g' : 'RM',
          entries: now === undefined ? [] : [{ id: crypto.randomUUID(), type: 'check', date: today, amount: now }],
        })
      }}
    >
      <label className={labelled}>
        Account name
        <input autoFocus aria-label="Account name" className={`${field} mt-1 w-full`} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <AmountField unit={grams ? 'g' : 'RM'} label="In it now" value={value} onChange={setValue} />
      <label className="flex items-center gap-2 self-end pb-2 text-xs text-zinc-500">
        <input type="checkbox" className="size-4 accent-zinc-100" checked={grams} onChange={(e) => setGrams(e.target.checked)} />
        Counted in grams
      </label>
    </Form>
  )
}

function Goal({ account }: { account: AccountView }) {
  const goal = account.goal!
  return (
    <span className="mt-1.5 block">
      <XpBar percent={goal.percent} label={`${account.name} goal`} />
      <span className="mt-1 block text-xs tabular-nums text-zinc-500">
        goal {held(goal.target, account.unit)} · {goal.percent}%{goal.by && ` · by ${monthLabel(goal.by)}`}
      </span>
    </span>
  )
}

function Details({ account, record, today, save, remove }: {
  account: AccountView
  record: Account
  today: string
  save: (account: Account) => Promise<void>
  remove: () => void
}) {
  const [action, setAction] = useState<Action>()
  const { goal, year, unit } = account
  const money = (value: number) => held(value, unit)
  const thisYear = [
    year.in > 0 && `put in ${money(year.in)}`,
    year.dividend > 0 && `dividends ${money(year.dividend)}`,
    year.out > 0 && `taken out ${money(year.out)}`,
  ].filter(Boolean)

  return (
    <div className="space-y-3 px-4 pb-4">
      {goal && (
        <p className="text-sm text-zinc-300">
          {goal.remaining === 0
            ? 'Goal reached.'
            : `${money(goal.remaining)} to go.${
                goal.by && goal.by < today.slice(0, 7)
                  ? ' The month you set has passed.'
                  : goal.per_month === null
                    ? ''
                    : ` About ${rm(goal.per_month)} a month to make it.`
              }`}
        </p>
      )}
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {ACTIONS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={action === id} disabled={demo} className={`${quiet} ${action === id ? 'text-zinc-100' : ''}`} onClick={() => setAction(action === id ? undefined : id)}>
            {label}
          </button>
        ))}
      </div>
      {action === 'edit' ? (
        <EditForm account={record} onSave={save} onCancel={() => setAction(undefined)} />
      ) : (
        action && (
          <EntryForm key={action} type={action} unit={unit} today={today} onSave={(entry) => save({ ...record, entries: [...record.entries, entry] })} onCancel={() => setAction(undefined)} />
        )
      )}

      {thisYear.length > 0 && <p className="text-xs text-zinc-500">In {today.slice(0, 4)}: {thisYear.join(', ')}.</p>}
      {account.history.length > 0 && (
        <ul className="divide-y divide-zinc-800/40">
          {account.history.map((move, index) => (
            <li key={move.entry_id ?? `transfer-${index}`} className="group flex items-center gap-3 py-1.5 text-sm">
              <span className="w-24 shrink-0 text-xs tabular-nums text-zinc-500">{move.type === 'transfer' ? shortMonth(move.date.slice(0, 7)) : shortDate(move.date)}</span>
              <span className="min-w-0 flex-1 text-zinc-300">
                {WHAT[move.type]}
                {move.note && <span className="block text-xs text-zinc-500">{move.note}</span>}
                {move.difference !== null && (
                  <span className="block text-xs text-zinc-500">
                    {move.difference === 0 ? 'matched what was expected' : `${money(Math.abs(move.difference))} ${move.difference > 0 ? 'more' : 'less'} than expected`}
                  </span>
                )}
              </span>
              <span className="tabular-nums text-zinc-300">
                {move.type === 'out' ? '−' : move.type === 'check' ? '' : '+'}
                {money(move.amount)}
              </span>
              <span className="w-7">
                {move.entry_id && move.type !== 'transfer' && !demo && (
                  <TrashButton
                    label={`Remove ${REMOVE[move.type]} of ${money(move.amount)}`}
                    onClick={() => {
                      if (window.confirm(`Remove this ${REMOVE[move.type as keyof typeof REMOVE]}?`)) {
                        void save({ ...record, entries: record.entries.filter((e) => e.id !== move.entry_id) })
                      }
                    }}
                  />
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!demo && (
        <button type="button" className={quiet} onClick={remove}>Remove this account</button>
      )}
    </div>
  )
}

export function Savings() {
  const [data, setData] = useState<SavingsData>()
  const [error, setError] = useState<string>()
  const [open, setOpen] = useState<string>()
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    api<SavingsData>('savings')
      .then(setData)
      .catch((reason: Error) => setError(reason.message))
  }, [])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const write = async (accounts: AccountsFile['accounts']) => {
    setData(await api<SavingsData>('accounts', { method: 'PUT', body: { value: { ...data.file, accounts }, version: data.version } }))
  }
  const grams = data.accounts.filter((a) => a.unit === 'g')

  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-sm text-zinc-500">Total in your accounts</p>
      <p data-testid="total" className="text-3xl font-semibold tabular-nums">{rm(data.total_sen)}</p>
      {grams.length > 0 && (
        <p className="mt-1 text-xs text-zinc-500">Not included: {grams.map((a) => `${a.name} ${held(a.balance, 'g')}`).join(', ')}.</p>
      )}

      <Card className="mt-6 divide-y divide-zinc-800/40 px-0 py-0">
        {data.accounts.length === 0 && (
          <p className="px-4 py-3 text-sm text-zinc-400">No accounts yet. Add one with what is in it today.</p>
        )}
        {data.accounts.map((account) => {
          const record = data.file.accounts.find((a) => a.id === account.id)!
          const replace = (next: Account) => write(data.file.accounts.map((a) => (a.id === next.id ? next : a)))
          return (
            <div key={account.id} className={open === account.id ? 'bg-zinc-900' : ''}>
              <button type="button" aria-expanded={open === account.id} className="block w-full cursor-pointer px-4 py-3 text-left hover:bg-zinc-900" onClick={() => setOpen(open === account.id ? undefined : account.id)}>
                <span className="flex items-baseline justify-between gap-4">
                  <span className="min-w-0 truncate text-sm text-zinc-200">{account.name}</span>
                  <span className="shrink-0 text-base font-medium tabular-nums">{held(account.balance, account.unit)}</span>
                </span>
                {account.goal && <Goal account={account} />}
                <span className="mt-1 block text-xs text-zinc-500">
                  {account.checked ? `checked ${shortDate(account.checked)}` : 'never checked'}
                  {account.checked && account.stale && ' · over 3 months ago, worth checking'}
                </span>
              </button>
              {open === account.id && (
                <Details
                  account={account}
                  record={record}
                  today={data.today}
                  save={replace}
                  remove={() => {
                    if (window.confirm(`Remove ${account.name} and its history? Your months are not changed.`)) {
                      void write(data.file.accounts.filter((a) => a.id !== account.id))
                    }
                  }}
                />
              )}
            </div>
          )
        })}
      </Card>

      <div className="mt-3">
        {adding ? (
          <NewAccount names={data.file.accounts.map((a) => a.name.toLowerCase())} ids={data.file.accounts.map((a) => a.id)} today={data.today} onSave={(account) => write([...data.file.accounts, account])} onCancel={() => setAdding(false)} />
        ) : (
          <button type="button" disabled={demo} className={quiet} onClick={() => setAdding(true)}>+ Account</button>
        )}
      </div>
      <p className="mt-6 text-xs text-zinc-500">
        Savings you tick on <a href="#/month" className="text-zinc-300 underline">This month</a> are added by themselves.
      </p>
    </div>
  )
}
