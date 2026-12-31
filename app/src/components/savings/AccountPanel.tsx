/** One saving: its graph, what you put in against what it earned, and everything recorded. */
import { useState } from 'react'
import type { Account, AccountEntry, AccountView, Movement, SavingsData } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, required, shortMonth, toggleOff, toggleOn } from '../../form.ts'
import { rm, shortDate } from '../../format.ts'
import { Figure } from '../Layout.tsx'
import { LineChart } from '../LineChart.tsx'
import { TrashButton } from '../rows.tsx'
import { Tag, XpBar } from '../ui.tsx'
import { AmountField, EditForm, EntryForm, Form, GoldPrice, GoldTrade } from './forms.tsx'
import { changed, held, KIND, shortGrams, shortRm, VERDICT } from './words.ts'

type Action = 'in' | 'dividend' | 'out' | 'check' | 'edit' | 'buy' | 'sell' | 'price'

const MONEY_ACTIONS: [Action, string][] = [['check', 'Check balance'], ['in', '+ Add money'], ['dividend', '+ Dividend'], ['out', '+ Withdraw'], ['edit', 'Name and goal']]
const GOLD_ACTIONS: [Action, string][] = [['price', 'Update gold price'], ['buy', '+ Buy'], ['sell', '+ Sell'], ['edit', 'Name and goal']]
const WHAT = { check: 'Checked', in: 'Added', dividend: 'Dividend', out: 'Taken out', transfer: 'Saving' } as const
const REMOVE = { check: 'balance check', in: 'added money', dividend: 'dividend', out: 'withdrawal', price: 'price' } as const
const FIRST = 8

/** A check that was not what was expected: was it your money, or did the account earn it? */
function Difference({ move, purpose, onAnswer }: { move: Movement; purpose: AccountView['purpose']; onAnswer: (added: number) => Promise<void> }) {
  const [some, setSome] = useState(false)
  const [value, setValue] = useState('')
  const difference = move.difference! / 100
  const up = difference > 0
  // On retirement accounts most of a rise is deducted from pay, which is still your money.
  const put = purpose === 'retirement' ? 'From my salary or me' : 'I put it in'
  const yours = { text: up ? put : 'I took it out', added: difference }
  const theirs = { text: up ? 'It earned it' : 'It lost it', added: 0 }
  // The likelier answer comes first: money moved for a cushion, value moved for an investment.
  const answers = purpose === 'growing' ? [theirs, yours] : [yours, theirs]

  return (
    <div className="rounded-lg border border-zinc-700 p-3 text-sm">
      <p className="text-zinc-200">
        {rm(Math.abs(move.difference!))} {up ? 'more' : 'less'} than expected on {shortDate(move.date)}.
      </p>
      <p className="mb-2 text-xs text-zinc-500">
        {move.doubted ? 'EPF pays once a year, around March. Was this from your salary? If it was a dividend, add it with + Dividend.' : 'Where did it come from?'}
      </p>
      {some ? (
        <Form
          onCancel={() => setSome(false)}
          onSave={() => {
            const part = required(value, up ? 'How much you put in' : 'How much you took out')
            if (part > Math.abs(difference)) throw new Error(`That is more than the ${rm(Math.abs(move.difference!))} difference.`)
            return onAnswer(up ? part : -part)
          }}
        >
          <AmountField unit="RM" label={up ? 'How much of it did you put in?' : 'How much of it did you take out?'} value={value} onChange={setValue} />
        </Form>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {(move.doubted ? [yours] : answers).map((answer, i) => (
            <button key={answer.text} type="button" disabled={demo} className={i === 0 ? toggleOn : toggleOff} onClick={() => void onAnswer(answer.added)}>
              {answer.text}
            </button>
          ))}
          {!move.doubted && <button type="button" disabled={demo} className={toggleOff} onClick={() => setSome(true)}>Some of each</button>}
        </div>
      )}
    </div>
  )
}

function Holdings({ account }: { account: AccountView }) {
  const kinds = account.gold?.kinds ?? []
  if (!kinds.length) return <p className="text-sm text-zinc-500">No purchases yet. Add one with + Buy.</p>
  return (
    <div className="space-y-2">
      {kinds.map((k) => (
        <div key={k.kind} role="group" aria-label={KIND[k.kind]} className="rounded-lg border border-zinc-800/60 px-3 py-2 text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-zinc-200">{KIND[k.kind]}</span>
            <span className="tabular-nums text-zinc-100">{held(k.grams, 'g')}</span>
          </div>
          <div className="text-xs tabular-nums text-zinc-500">
            paid {rm(k.paid_sen)}
            {k.average_sen !== null && ` · ${rm(k.average_sen)} a gram`}
          </div>
          {k.value_sen !== null && (
            <div className="text-xs tabular-nums text-zinc-300">
              worth {rm(k.value_sen)}, {k.change_sen! >= 0 ? 'up' : 'down'} {rm(Math.abs(k.change_sen!))}
              <span className="text-zinc-500"> at {rm(k.price_sen)} on {shortDate(k.price_date!)}</span>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function Chart({ account }: { account: AccountView }) {
  const [year, setYear] = useState(false)
  const gold = account.unit === 'g'
  const cut = <T,>(list: T[]) => (year ? list.slice(-13) : list)
  const points = cut(account.series).map((p) => ({ month: p.month, value: p.balance }))
  const from = points[0]?.month ?? ''

  return (
    <div className="space-y-4">
      {account.series.length > 13 && (
        <div className="flex justify-end gap-1.5">
          {[['1 year', true], ['All', false]].map(([text, value]) => (
            <button key={String(text)} type="button" aria-pressed={year === value} className={year === value ? toggleOn : toggleOff} onClick={() => setYear(Boolean(value))}>
              {text}
            </button>
          ))}
        </div>
      )}
      <LineChart
        label={`${account.name} over time`}
        title={gold ? 'Grams held' : undefined}
        points={points}
        compare={(account.put_in_line ?? []).filter((p) => p.month >= from)}
        compareLabel="Money you put in"
        format={(v) => held(v, account.unit)}
        short={gold ? shortGrams : shortRm}
      />
      {gold && account.value_series.length > 1 && (
        <LineChart label="What the gold was worth over time" title="Worth at your prices" points={cut(account.value_series)} format={rm} short={shortRm} />
      )}
    </div>
  )
}

function Figures({ account }: { account: AccountView }) {
  const { growth, high, low, unit, gold } = account
  const since = growth.from ? shortMonth(growth.from.slice(0, 7)) : null
  const waiting = growth.unexplained > 0 ? 'some still to explain' : undefined

  if (gold) {
    const value = gold.value_sen
    // Compared only with what was paid for the kinds that have a price.
    const cost = gold.kinds.filter((k) => k.value_sen !== null).reduce((total, k) => total + k.paid_sen, 0)
    return (
      <div className="grid grid-cols-2 gap-3">
        <Figure label="Paid for what you hold" value={rm(gold.paid_sen)} />
        {value !== null && (
          <Figure label={value >= cost ? 'Up by' : 'Down by'} value={rm(Math.abs(value - cost))} note={gold.unpriced_grams ? 'only kinds with a price' : undefined} />
        )}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      {unit === 'RM' && since && (
        <>
          <Figure label={`${growth.put_in < 0 ? 'Taken out' : 'Put in'} since ${since}`} value={rm(Math.abs(growth.put_in))} note={waiting} />
          <Figure label={growth.earned < 0 ? 'Lost' : 'Earned'} value={rm(Math.abs(growth.earned))} note={waiting} />
          <Figure label="Earned in a year" value={account.rate_pct === null ? 'Too soon' : `${account.rate_pct}%`} note={account.rate_pct === null ? 'needs 12 months of records' : 'per hundred held'} />
        </>
      )}
      {high && <Figure label="Highest" value={held(high.balance, unit)} note={shortMonth(high.month)} />}
      {low && <Figure label="Lowest" value={held(low.balance, unit)} note={shortMonth(low.month)} />}
    </div>
  )
}

function History({ account, record, save }: { account: AccountView; record: Account; save: (next: Account) => Promise<void> }) {
  const [all, setAll] = useState(false)
  /** Forget the answer, so the question is asked again. */
  const reopen = (id: string) =>
    save({
      ...record,
      entries: record.entries.map((e) => {
        if (e.id !== id) return e
        const rest = { ...e }
        delete rest.added
        return rest
      }),
    })
  const money = (value: number) => held(value, account.unit)
  const entries = new Map(record.entries.map((e) => [e.id, e]))
  // Prices are not movements, but must be removable too.
  const prices = record.entries
    .filter((e) => e.type === 'price')
    .map((e) => ({ id: e.id, date: e.date, title: `${KIND[e.kind!]} price`, note: null as string | null, amount: `${rm(Math.round(e.amount * 100))} a gram` }))
  const moves = account.history.map((move, index) => {
    const entry = move.entry_id ? entries.get(move.entry_id) : undefined
    const difference =
      move.difference === null || move.difference === 0
        ? null
        : move.added === null
          ? 'not yet said where the difference came from'
          : [
              move.added !== 0 && `${money(Math.abs(move.added))} ${move.added > 0 ? 'put in' : 'taken out'}`,
              move.difference !== move.added && `${money(Math.abs(move.difference - move.added))} ${move.difference > move.added ? 'earned' : 'lost'}`,
            ].filter(Boolean).join(', ')
    const sign = move.type === 'out' ? '−' : move.type === 'check' ? '' : '+'
    return {
      id: move.entry_id,
      answered: Boolean(move.difference) && move.added !== null,
      key: move.entry_id ?? `transfer-${index}`,
      type: move.type,
      // A monthly saving belongs to its month, whenever it was ticked.
      date: move.type === 'transfer' ? move.date.slice(0, 7) : move.date,
      title: entry?.kind ? `${move.type === 'out' ? 'Sold' : 'Bought'} ${KIND[entry.kind]}` : WHAT[move.type],
      note: [move.note, difference, entry?.paid_rm !== undefined && `${move.type === 'out' ? 'received' : 'paid'} ${rm(Math.round(entry.paid_rm * 100))}`].filter(Boolean).join(' · ') || null,
      amount: `${sign}${money(move.amount)}`,
    }
  })
  const lines = [...moves].sort((a, b) => b.date.localeCompare(a.date))
  const priceLines = prices.map((p) => ({ ...p, key: p.id, type: 'price' as const })).sort((a, b) => b.date.localeCompare(a.date))
  if (!lines.length && !priceLines.length) return null
  const row = (line: (typeof lines)[number] | (typeof priceLines)[number]) => (
    <li key={line.key} className="group flex items-center gap-2 py-1.5 text-sm">
      <span className="min-w-0 flex-1 text-zinc-300">
        {line.title}
        <span className="block text-xs text-zinc-500">
          {line.date.length === 7 ? shortMonth(line.date) : shortDate(line.date)}
          {line.note && ` · ${line.note}`}
        </span>
        {'answered' in line && line.answered && !demo && (
          <button type="button" className={`${quiet} underline underline-offset-4`} onClick={() => void reopen(line.id!)}>Change answer</button>
        )}
      </span>
      <span className="shrink-0 tabular-nums text-zinc-300">{line.amount}</span>
      <span className="w-7 shrink-0">
        {line.id && line.type !== 'transfer' && !demo && (
          <TrashButton
            label={`Remove ${REMOVE[line.type]} of ${line.amount.replace(/^[+−]/, '')}`}
            onClick={() => {
              if (window.confirm('Remove this from the history?')) void save({ ...record, entries: record.entries.filter((e) => e.id !== line.id) })
            }}
          />
        )}
      </span>
    </li>
  )

  return (
    <div>
      <h3 className="mb-1 text-xs uppercase tracking-wider text-zinc-500">{account.unit === 'g' ? 'Purchases' : 'History'}</h3>
      <ul className="divide-y divide-zinc-800/40">{(all ? lines : lines.slice(0, FIRST)).map(row)}</ul>
      {lines.length > FIRST && (
        <button type="button" className={`${quiet} mt-1`} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${lines.length}`}</button>
      )}
      {priceLines.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-200">Price updates · {priceLines.length}</summary>
          <ul className="divide-y divide-zinc-800/40">{priceLines.map(row)}</ul>
        </details>
      )}
    </div>
  )
}

export function AccountPanel({ account, record, data, places, save, remove, onClose }: {
  places: string[]
  account: AccountView
  record: Account
  data: SavingsData
  save: (next: Account) => Promise<void>
  remove: () => void
  onClose: () => void
}) {
  const [action, setAction] = useState<Action>()
  const { goal, unit } = account
  const view = data.view?.accounts.find((a) => a.id === account.id)
  const unexplained = account.history.filter((m) => m.type === 'check' && m.difference && m.added === null)
  const add = (...entries: AccountEntry[]) => save({ ...record, entries: [...record.entries, ...entries] })
  const answer = (id: string, added: number) => save({ ...record, entries: record.entries.map((e) => (e.id === id ? { ...e, added } : e)) })
  const close = () => setAction(undefined)

  return (
    <section aria-label="Selected saving" className="space-y-5 rounded-xl border border-zinc-800/50 bg-zinc-900/50 p-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-sm text-zinc-300">{account.name}</h2>
          <button type="button" className={quiet} onClick={onClose}>Close</button>
        </div>
        <p className="text-2xl font-semibold tabular-nums">{held(account.balance, unit)}</p>
        {account.gold?.value_sen != null && <p className="text-sm tabular-nums text-zinc-300">worth {rm(account.gold.value_sen)}</p>}
        <p className="text-xs text-zinc-500">
          {account.change_year !== null && changed(account.change_year, account.change_from, data.today, unit)}
          {unit === 'RM' && `${account.change_year === null ? '' : ' · '}${account.checked ? `checked ${shortDate(account.checked)}` : 'never checked'}`}
          {account.stale && account.checked && ', worth checking again'}
        </p>
      </div>

      {unexplained.map((move) => (
        <Difference key={move.entry_id} move={move} purpose={account.purpose} onAnswer={(added) => answer(move.entry_id!, added)} />
      ))}

      {view && (
        <div className="rounded-lg border border-zinc-800 p-3">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-xs uppercase tracking-wider text-zinc-500">Claude’s view</span>
            <Tag>{VERDICT[view.verdict]}</Tag>
            {data.view_outdated && <span className="text-xs text-zinc-500">older</span>}
          </p>
          <p className="mt-1 text-sm text-zinc-300">{view.why}</p>
          {view.step && <p className="mt-1 text-sm text-zinc-200">Next: {view.step}</p>}
        </div>
      )}

      {unit === 'g' && <Holdings account={account} />}
      <Chart account={account} />
      <Figures account={account} />

      {goal && (
        <div>
          <XpBar percent={goal.percent} label={`${account.name} goal`} />
          <p className="mt-1.5 text-sm text-zinc-300">
            {goal.remaining === 0 ? (
              <>
                Goal reached: {held(goal.target, unit)}.{' '}
                <button type="button" disabled={demo} className="cursor-pointer underline decoration-zinc-700 underline-offset-4" onClick={() => setAction('edit')}>Set a new one</button>
              </>
            ) : (
              <>
                {held(goal.remaining, unit)} to go of the goal {held(goal.target, unit)}.
                {goal.by && goal.by < data.today.slice(0, 7) ? ' The month you set has passed.' : goal.per_month !== null && ` About ${rm(goal.per_month)} a month to make it.`}
              </>
            )}
          </p>
        </div>
      )}
      {goal && data.goal_aims[account.id] && data.goal_aims[account.id]!.target !== goal.target && (
        <p className="text-xs text-zinc-400">
          <a href={`#/life/goals/${data.goal_aims[account.id]!.year}`} className="text-zinc-300 underline underline-offset-4">Goals</a> aims for {held(data.goal_aims[account.id]!.target, unit)} by December {data.goal_aims[account.id]!.year}{goal.by && `; this one is for ${shortMonth(goal.by)}`}. Both can be right; change this one under Name and goal.
        </p>
      )}
      {account.monthly_sen > 0 && <p className="text-xs text-zinc-500">{rm(account.monthly_sen)} goes in each month from your savings plan.</p>}

      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {(unit === 'RM' ? MONEY_ACTIONS : GOLD_ACTIONS).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={action === id} disabled={demo} className={`${quiet} ${action === id ? 'text-zinc-100' : ''}`} onClick={() => setAction(action === id ? undefined : id)}>
            {label}
          </button>
        ))}
      </div>
      {action === 'edit' && <EditForm account={record} places={places} onSave={save} onCancel={close} />}
      {(action === 'in' || action === 'dividend' || action === 'out' || action === 'check') && (
        <EntryForm key={action} type={action} today={data.today} epf={record.holds === 'epf'} couldBeEpf={record.purpose === 'retirement' && record.holds !== 'epf'} onSave={(entry) => add(entry)} onCancel={close} />
      )}
      {(action === 'buy' || action === 'sell') && (
        <GoldTrade key={action} type={action === 'buy' ? 'in' : 'out'} account={account} today={data.today} onSave={(entry) => add(entry)} onCancel={close} />
      )}
      {action === 'price' && <GoldPrice account={account} today={data.today} onSave={(entries) => add(...entries)} onCancel={close} />}

      <History account={account} record={record} save={save} />
      {!demo && <button type="button" className={quiet} onClick={remove}>Remove this account</button>}
    </section>
  )
}
