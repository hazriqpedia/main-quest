/** Small forms for the Savings screen. Each says what is wrong instead of saving half an answer. */
import { useState, type FormEvent, type ReactNode } from 'react'
import { GOLD_KINDS, HOLDS, PURPOSES } from '../../../../domains/money/schemas.ts'
import type { Account, AccountEntry, AccountView, GoldKind, Holds, Purpose } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { amount, field, primary, quiet, required, show, slug, toggleOff, toggleOn } from '../../form.ts'
import { MoneyInput } from '../MoneyInput.tsx'
import { MonthInput } from '../MonthInput.tsx'
import { held, HOLDS_LABEL, KIND, PURPOSE } from './words.ts'

const labelled = 'block text-xs text-zinc-500'

export function Form({ onSave, onCancel, children }: { onSave: () => Promise<void>; onCancel: () => void; children: ReactNode }) {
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
      {children}
      {error && <p role="alert" className="text-xs text-zinc-300">Not saved: {error}</p>}
      <div className="flex items-center justify-end gap-4">
        <button type="button" className={quiet} onClick={onCancel}>Cancel</button>
        <button type="submit" disabled={busy || demo} className={primary}>Save</button>
      </div>
    </form>
  )
}

export function Choices<T extends string>({ label, options, value, onChange }: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label}>
      <span className={`${labelled} mb-1`}>{label}</span>
      <span className="flex flex-wrap gap-1.5">
        {options.map(([id, text]) => (
          <button key={id} type="button" aria-pressed={value === id} className={value === id ? toggleOn : toggleOff} onClick={() => onChange(id)}>
            {text}
          </button>
        ))}
      </span>
    </div>
  )
}

export function AmountField({ unit, label, value, onChange, placeholder }: {
  unit: 'RM' | 'g'
  label: string
  value: string
  onChange: (text: string) => void
  placeholder?: string
}) {
  return (
    <label className={labelled}>
      {label}
      <span className="mt-1 block">
        {unit === 'RM' ? (
          <MoneyInput label={label} placeholder={placeholder} className="w-full" value={value} onChange={onChange} />
        ) : (
          <input aria-label={label} inputMode="decimal" className={`${field} w-full text-right`} value={value} onChange={(e) => onChange(e.target.value)} />
        )}
      </span>
    </label>
  )
}

function DateField({ today, value, onChange }: { today: string; value: string; onChange: (date: string) => void }) {
  return (
    <label className={labelled}>
      Date
      <input type="date" max={today} className={`${field} mt-1 w-full`} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

const dated = (date: string) => {
  if (!date) throw new Error('Pick the date.')
  return date
}

/** Add money, a dividend, a withdrawal, or what the account shows. */
export function EntryForm({ type, today, onSave, onCancel }: {
  type: 'in' | 'dividend' | 'out' | 'check'
  today: string
  onSave: (entry: AccountEntry) => Promise<void>
  onCancel: () => void
}) {
  const [value, setValue] = useState('')
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const label = type === 'check' ? 'What the account shows' : 'Amount'
  return (
    <Form
      onCancel={onCancel}
      onSave={() => onSave({ id: crypto.randomUUID(), type, date: dated(date), amount: required(value, label), ...(note.trim() ? { note: note.trim() } : {}) })}
    >
      <div className="grid grid-cols-2 gap-3">
        <AmountField unit="RM" label={label} value={value} onChange={setValue} />
        <DateField today={today} value={date} onChange={setDate} />
      </div>
      <label className={labelled}>
        Note
        <input aria-label="Note" placeholder="optional" className={`${field} mt-1 w-full`} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {type === 'check' && <p className={labelled}>An earlier date fills in past history from a statement.</p>}
    </Form>
  )
}

export function EditForm({ account, onSave, onCancel }: { account: Account; onSave: (account: Account) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState(account.name)
  const [purpose, setPurpose] = useState<Purpose>(account.purpose)
  const [holds, setHolds] = useState<Holds>(account.holds ?? (account.unit === 'g' ? 'gold' : 'other'))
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
        await onSave({ ...rest, name: name.trim(), purpose, holds, ...(value ? { goal: { target: value, ...(by ? { by } : {}) } } : {}) })
      }}
    >
      <label className={labelled}>
        Account name
        <input aria-label="Account name" className={`${field} mt-1 w-full`} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <Choices label="What it is for" options={PURPOSES.map((p) => [p, PURPOSE[p]] as const)} value={purpose} onChange={setPurpose} />
      <Choices label="What the money is in" options={HOLDS.map((h) => [h, HOLDS_LABEL[h]] as const)} value={holds} onChange={setHolds} />
      <div className="grid grid-cols-2 gap-3">
        <AmountField unit={account.unit} label="Goal" value={target} onChange={setTarget} placeholder="none" />
        <label className={labelled}>
          By
          <span className="mt-1 block">
            <MonthInput label="By" placeholder="optional" value={by} onChange={setBy} />
          </span>
        </label>
      </div>
    </Form>
  )
}

export function NewAccount({ names, ids, today, onSave, onCancel }: {
  names: string[]
  ids: string[]
  today: string
  onSave: (account: Account) => Promise<void>
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [purpose, setPurpose] = useState<Purpose>('growing')
  const [grams, setGrams] = useState(false)
  const [value, setValue] = useState('')
  return (
    <Form
      onCancel={onCancel}
      onSave={async () => {
        const trimmed = name.trim()
        if (!trimmed) throw new Error('The account needs a name.')
        if (names.includes(trimmed.toLowerCase())) throw new Error(`There is already an account called ${trimmed}.`)
        const now = grams ? undefined : amount(value, 'In it now')
        await onSave({
          id: slug(trimmed, new Set(ids)),
          name: trimmed,
          unit: grams ? 'g' : 'RM',
          purpose,
          entries: now === undefined ? [] : [{ id: crypto.randomUUID(), type: 'check', date: today, amount: now }],
        })
      }}
    >
      <label className={labelled}>
        Account name
        <input autoFocus aria-label="Account name" className={`${field} mt-1 w-full`} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <Choices label="What it is for" options={PURPOSES.map((p) => [p, PURPOSE[p]] as const)} value={purpose} onChange={setPurpose} />
      <label className="flex items-center gap-2 text-xs text-zinc-500">
        <input type="checkbox" className="size-4 accent-zinc-100" checked={grams} onChange={(e) => setGrams(e.target.checked)} />
        It is gold, counted in grams
      </label>
      {grams ? <p className={labelled}>Add each purchase with + Buy.</p> : <AmountField unit="RM" label="In it now" value={value} onChange={setValue} />}
    </Form>
  )
}

const KINDS = GOLD_KINDS.map((k) => [k, KIND[k]] as const)

export function GoldTrade({ type, account, today, onSave, onCancel }: {
  type: 'in' | 'out'
  account: AccountView
  today: string
  onSave: (entry: AccountEntry) => Promise<void>
  onCancel: () => void
}) {
  const [kind, setKind] = useState<GoldKind>('gap')
  const [grams, setGrams] = useState('')
  const [money, setMoney] = useState('')
  const [date, setDate] = useState(today)
  const moneyLabel = type === 'in' ? 'You paid' : 'You received'
  return (
    <Form
      onCancel={onCancel}
      onSave={async () => {
        const weight = required(grams, 'Grams')
        if (weight <= 0) throw new Error('Grams: enter an amount.')
        const have = account.gold?.kinds.find((k) => k.kind === kind)?.grams ?? 0
        if (type === 'out' && Math.round(weight * 100) > have) throw new Error(`There is only ${held(have, 'g')} of ${KIND[kind]}.`)
        const paid = amount(money, moneyLabel)
        if (type === 'in' && paid === undefined) throw new Error(`${moneyLabel}: enter an amount.`)
        await onSave({ id: crypto.randomUUID(), type, kind, date: dated(date), amount: weight, ...(paid === undefined ? {} : { paid_rm: paid }) })
      }}
    >
      <Choices label="Which kind" options={KINDS} value={kind} onChange={setKind} />
      <div className="grid grid-cols-2 gap-3">
        <AmountField unit="g" label="Grams" value={grams} onChange={setGrams} />
        <AmountField unit="RM" label={moneyLabel} value={money} onChange={setMoney} />
      </div>
      <DateField today={today} value={date} onChange={setDate} />
    </Form>
  )
}

/** Typed from the seller's app: this app never fetches prices. */
export function GoldPrice({ account, today, onSave, onCancel }: {
  account: AccountView
  today: string
  onSave: (entries: AccountEntry[]) => Promise<void>
  onCancel: () => void
}) {
  const kinds = account.gold?.kinds.filter((k) => k.grams > 0) ?? []
  const [prices, setPrices] = useState<Partial<Record<GoldKind, string>>>({})
  return (
    <Form
      onCancel={onCancel}
      onSave={async () => {
        const entries = kinds.flatMap(({ kind }) => {
          const price = amount(prices[kind] ?? '', `${KIND[kind]} price`)
          return price ? [{ id: crypto.randomUUID(), type: 'price' as const, kind, date: today, amount: price }] : []
        })
        if (!entries.length) throw new Error('Type at least one price: enter an amount.')
        await onSave(entries)
      }}
    >
      <p className={labelled}>What you would get for one gram if you sold today (the buy-back price).</p>
      {kinds.map(({ kind, price_sen }) => (
        <AmountField
          key={kind}
          unit="RM"
          label={`${KIND[kind]} price per gram`}
          placeholder={price_sen === null ? undefined : `last ${price_sen / 100}`}
          value={prices[kind] ?? ''}
          onChange={(text) => setPrices({ ...prices, [kind]: text })}
        />
      ))}
    </Form>
  )
}

export function CushionForm({ target, onSave, onCancel }: { target: number | undefined; onSave: (rm: number | undefined) => Promise<void>; onCancel: () => void }) {
  const [value, setValue] = useState(show(target))
  return (
    <Form onCancel={onCancel} onSave={() => onSave(amount(value, 'Emergency money target') || undefined)}>
      <AmountField unit="RM" label="Emergency money target" value={value} onChange={setValue} placeholder="none" />
      <p className={labelled}>What the emergency accounts should add up to, for example a year of pay.</p>
    </Form>
  )
}

/** Every ringgit account on one screen; blanks are left alone. */
export function UpdateAll({ accounts, today, onSave, onCancel }: {
  accounts: AccountView[]
  today: string
  onSave: (checks: Map<string, AccountEntry>) => Promise<void>
  onCancel: () => void
}) {
  const [values, setValues] = useState<Record<string, string>>({})
  const ringgit = accounts.filter((a) => a.unit === 'RM')
  return (
    <Form
      onCancel={onCancel}
      onSave={async () => {
        const checks = new Map(
          ringgit.flatMap((a) => {
            const value = amount(values[a.id] ?? '', a.name)
            return value === undefined ? [] : [[a.id, { id: crypto.randomUUID(), type: 'check' as const, date: today, amount: value }] as const]
          }),
        )
        if (!checks.size) throw new Error('Nothing typed: enter an amount for at least one.')
        await onSave(checks)
      }}
    >
      <p className="text-sm text-zinc-300">Type what each account shows today. Leave blank to skip.</p>
      <ul className="divide-y divide-zinc-800/40">
        {ringgit.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 py-1.5">
            <span className="min-w-0 text-sm text-zinc-300">
              <span className="block truncate">{a.name}</span>
              <span className="block text-xs tabular-nums text-zinc-500">expected {held(a.balance, 'RM')}</span>
            </span>
            <MoneyInput label={`${a.name} now`} className="w-36 shrink-0" value={values[a.id] ?? ''} onChange={(text) => setValues({ ...values, [a.id]: text })} />
          </li>
        ))}
      </ul>
    </Form>
  )
}
