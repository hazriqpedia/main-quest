/** The accounts, grouped by where they are held or what they are for, each opening under its own line. */
import { useState, type ReactNode } from 'react'
import { monthIndex } from '../../../../core/month.ts'
import type { AccountView, SavingsData } from '../../../shared.ts'
import { shortMonth, toggleOff, toggleOn } from '../../form.ts'
import { rm, shortDate } from '../../format.ts'
import { Icon } from '../icons.tsx'
import { Line, Mark, TALL } from '../life/Track.tsx'
import { held, moved, PURPOSE, VERDICT } from './words.ts'

type By = 'place' | 'purpose'
const KEY = 'mq_savings_group'
const TREND_MONTHS = 24

function remembered(): By {
  try {
    return window.localStorage.getItem(KEY) === 'purpose' ? 'purpose' : 'place'
  } catch {
    return 'place'
  }
}

/** Only months the balance was really looked at, spaced by the time between them. */
function Trend({ account, today }: { account: AccountView; today: string }) {
  const last = monthIndex(today.slice(0, 7))
  const looked = new Set(account.history.filter((m) => m.type === 'check').map((m) => m.date.slice(0, 7)))
  const points = account.series
    .filter((p) => looked.has(p.month) && last - monthIndex(p.month) < TREND_MONTHS)
    .map((p) => ({ x: ((monthIndex(p.month) - last + TREND_MONTHS - 1) / (TREND_MONTHS - 1)) * 100, value: p.balance }))
  const end = points.at(-1)
  return (
    <span aria-hidden className="relative hidden w-24 shrink-0 sm:block" style={{ height: TALL }}>
      {end && points.length > 1 && (
        <Line points={points} goal={end.value}>{(y) => <Mark x={end.x} y={y(end.value)} />}</Line>
      )}
    </span>
  )
}

/** One line per account: name, what tells it apart, its trend, how it moved, and what is in it. */
const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,10rem)_6rem_8.5rem_7.5rem]'

/** Claude has something to say about an account: filled to look again, a ring to add more. The row opens it. */
const MARKS = { look: 'bg-zinc-300', add: 'border border-zinc-400' } as const

function Dot({ verdict }: { verdict: keyof typeof MARKS }) {
  return <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${MARKS[verdict]}`} />
}

/** Only the verdicts that ask for something, and only while they are about these figures. */
function markOf(data: SavingsData, id: string): keyof typeof MARKS | undefined {
  const verdict = data.view_outdated ? undefined : data.view?.accounts.find((a) => a.id === id)?.verdict
  return verdict === 'add' || verdict === 'look' ? verdict : undefined
}

function Row({ account, data, by, inGroup, selected, onSelect }: { account: AccountView; data: SavingsData; by: By; inGroup: boolean; selected: boolean; onSelect: () => void }) {
  const mark = markOf(data, account.id)
  // The other grouping; a place is left out when the name already says it.
  const place = account.provider && !account.name.toLowerCase().includes(account.provider.toLowerCase()) ? account.provider : undefined
  const goal = account.goal && (account.goal.remaining === 0 ? 'goal reached' : `${account.goal.percent}% of goal`)
  const note = [by === 'place' ? !inGroup && place : place, by === 'place' && PURPOSE[account.purpose], goal].filter(Boolean).join(' · ')
  const change = account.gold
    ? account.gold.value_sen != null ? `worth ${rm(account.gold.value_sen)}` : account.gold.unpriced_grams > 0 ? 'not in the total' : null
    : null
  const stale = account.stale ? (account.checked ? `checked ${shortDate(account.checked)}` : 'never checked') : null
  const since = account.change_from ? `since ${shortMonth(account.change_from)}` : null
  return (
    <button type="button" aria-expanded={selected} className={`${COLUMNS} w-full cursor-pointer py-2.5 pr-2 text-left hover:bg-zinc-900 ${inGroup ? 'pl-5' : 'pl-2'} ${selected ? 'bg-zinc-900' : ''}`} onClick={onSelect}>
      <span className="order-1 flex min-w-0 items-center gap-x-2 text-sm text-zinc-200">
        {account.name}
        {mark && (
          <span title={`Claude: ${VERDICT[mark].toLowerCase()}`} className="inline-flex">
            <Dot verdict={mark} />
            <span className="sr-only">Claude: {VERDICT[mark].toLowerCase()}</span>
          </span>
        )}
      </span>
      <span className="order-3 min-w-0 text-xs tabular-nums text-zinc-400 sm:order-2">{note}</span>
      <span className="hidden sm:order-3 sm:block"><Trend account={account} today={data.today} /></span>
      <span className="order-4 text-right text-xs tabular-nums text-zinc-400">
        {change ?? stale ?? (account.change_year !== null && moved(account.change_year, account.unit))}
        {!change && !stale && account.change_year !== null && since && <span className="block text-zinc-500">{since}</span>}
      </span>
      <span className="order-2 text-right text-sm font-medium tabular-nums sm:order-5">{held(account.balance, account.unit)}</span>
    </button>
  )
}

export function Accounts({ data, selected, onSelect, panel, actions }: {
  data: SavingsData
  selected: string | undefined
  onSelect: (id: string | undefined) => void
  panel: (id: string) => ReactNode
  actions?: ReactNode
}) {
  const [by, setBy] = useState<By>(remembered)
  const pick = (next: By) => {
    setBy(next)
    try {
      window.localStorage.setItem(KEY, next)
    } catch {
      // The choice still holds until the page is left.
    }
  }
  // Rows go by what they are for, in the order of the sections, then the largest first.
  const find = (id: string) => data.accounts.find((a) => a.id === id)!
  const rank = (id: string) => data.sections.findIndex((s) => s.ids.includes(id))
  const inOrder = (ids: string[]) => ids.toSorted((a, b) => rank(a) - rank(b) || find(b).balance - find(a).balance)
  const first = (ids: string[]) => Math.min(...ids.map(rank))
  const groups =
    by === 'place'
      // A place with one account is that account: a heading would only say its name again.
      ? data.places
          .toSorted((a, b) => first(a.ids) - first(b.ids) || b.total_sen - a.total_sen)
          .map((p) => ({ name: p.name, total: p.total_sen, ids: inOrder(p.ids), headed: p.ids.length > 1 }))
      : data.sections.map((s) => ({
          name: PURPOSE[s.purpose],
          total: s.total_sen,
          headed: true,
          ids: inOrder(s.ids),
        }))

  const marks = (['look', 'add'] as const).filter((verdict) => data.accounts.some((a) => markOf(data, a.id) === verdict))

  return (
    <section aria-label="Your savings" className="mb-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="flex items-center gap-2 text-base font-medium text-zinc-300">
            <Icon name="savings" />
            Your savings
          </h2>
          {data.accounts.length > 1 && (
            <div role="group" aria-label="Group by" className="flex gap-1.5">
              {([['place', 'Where it is'], ['purpose', 'What it is for']] as const).map(([id, text]) => (
                <button key={id} type="button" aria-pressed={by === id} className={by === id ? toggleOn : toggleOff} onClick={() => pick(id)}>
                  {text}
                </button>
              ))}
            </div>
          )}
        </div>
        {actions}
      </div>
      <div className={`${COLUMNS} hidden! px-2 pb-1 text-xs text-zinc-500 sm:grid!`}>
        <span /><span /><span />
        <span className="text-right">Change</span>
        <span />
      </div>
      <ul className="divide-y divide-zinc-800 border-y border-zinc-800">
        {groups.map((group) => {
          const rows = group.ids.map((id) => {
            const account = data.accounts.find((a) => a.id === id)!
            return (
              <div key={id} id={`saving-${id}`} className="scroll-mt-28">
                <Row account={account} data={data} by={by} inGroup={group.headed} selected={selected === id} onSelect={() => onSelect(selected === id ? undefined : id)} />
                {selected === id && <div className="pb-2">{panel(id)}</div>}
              </div>
            )
          })
          return (
            <li key={group.name}>
              {group.headed ? (
                <section aria-label={group.name}>
                  <div className="flex items-baseline justify-between gap-3 px-2 pt-3 pb-1">
                    <h3 className="text-sm font-medium text-zinc-100">{group.name}</h3>
                    {group.ids.length > 1 && <span className="text-sm tabular-nums text-zinc-300">{rm(group.total)}</span>}
                  </div>
                  {rows}
                </section>
              ) : rows}
            </li>
          )
        })}
      </ul>
      {marks.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-4 px-2 text-xs text-zinc-500">
          {marks.map((verdict) => (
            <span key={verdict} className="flex items-center gap-1.5">
              <Dot verdict={verdict} />
              Claude: {VERDICT[verdict].toLowerCase()}
            </span>
          ))}
        </p>
      )}
    </section>
  )
}
