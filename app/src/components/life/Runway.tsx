/** Where "money would last" comes from: what could be reached, by account, over what a month costs. */
import type { LifeData } from '../../../shared.ts'
import { quiet, shortMonth } from '../../form.ts'
import { rm } from '../../format.ts'

function Line({ name, sen }: { name: string; sen: number }) {
  return (
    <li className="flex justify-between gap-3">
      <span className="min-w-0 text-zinc-400">{name}</span>
      <span className="shrink-0 tabular-nums text-zinc-300">{rm(sen)}</span>
    </li>
  )
}

export function Runway({ data }: { data: LifeData }) {
  const { groups, usual_sen: usual, spending } = data.runway
  return (
    <details className="mt-1 text-xs">
      <summary className="cursor-pointer text-zinc-500 hover:text-zinc-300">Where this comes from</summary>
      <div className="mt-2 space-y-3 border-t border-zinc-800/50 pt-2">
        <div>
          <p className="flex justify-between gap-3 text-zinc-200">
            <span>Money you could reach</span>
            <span className="shrink-0 tabular-nums">{rm(data.readiness.reachable_sen)}</span>
          </p>
          {groups.map((g) => (
            <div key={g.id} className="mt-2">
              <p className="text-[10px] uppercase tracking-wider text-zinc-600">{g.label}</p>
              <ul className="space-y-0.5">
                {g.items.map((i) => <Line key={i.id} name={i.name} sen={i.amount_sen} />)}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-zinc-800/50 pt-2">
          {usual === null || spending === null ? (
            <p className="text-zinc-400">Usual spending is not known yet. Close a month and it will show.</p>
          ) : (
            <>
              <p className="flex justify-between gap-3 text-zinc-200">
                <span>÷ spent in a usual month</span>
                <span className="shrink-0 tabular-nums">{rm(usual)}</span>
              </p>
              <ul className="mt-1 space-y-0.5">
                {spending.months.map((m) => <Line key={m.month} name={shortMonth(m.month)} sen={m.spend_sen} />)}
              </ul>
              <p className="mt-1 text-zinc-500">
                {!spending.closed
                  ? 'No month is closed yet, so this is the current month only.'
                  : spending.months.length === 1
                    ? 'Only one month is closed, so this can move a lot.'
                    : `The average of your last ${spending.months.length} closed months.`}
              </p>
            </>
          )}
        </div>
        <p className="text-[10px] text-zinc-600">Locked retirement money, the Hajj money you keep, gold and crypto are not counted.</p>
        <a href="#/savings" className={`${quiet} inline-block underline underline-offset-4`}>Open Savings</a>
      </div>
    </details>
  )
}
