/** The credit cards through the year: a column a statement, bars above and figures below, so the table shows the trend. */
import type { ReactNode } from 'react'
import type { MoneyYearData } from '../../../shared.ts'
import { monthLabel, rm, wholeRm } from '../../format.ts'
import { Card } from '../ui.tsx'
import { SHADE } from './KindsTable.tsx'

type Cards = NonNullable<MoneyYearData['spending']['cards']>
const HEIGHT = 72
/** One grey a card, brightest first. More than three cards share the last. */
const TONE = ['bg-zinc-200', 'bg-zinc-500', 'bg-zinc-700']
const tone = (i: number) => TONE[Math.min(i, TONE.length - 1)]!
const KIND = { bought: 'Shops and online', bills: 'Bills', later: 'Pay later', instalments: 'Instalments', fees: 'Fees and tax' }
const cell = 'px-2 py-1.5 text-right whitespace-nowrap'
const nameOf = (month: string) => monthLabel(month).split(' ')[0]!

/** What a year of statements says, in words. */
function Says({ cards }: { cards: Cards }) {
  const { trend, highest, paid } = cards
  return (
    <p className="max-w-3xl text-sm leading-relaxed text-zinc-300">
      {trend && (trend.real
        ? <>Everyday buying on your cards went {trend.last_sen > trend.first_sen ? 'up' : 'down'}: about {rm(trend.last_sen)} a statement in the last {trend.months}, against {rm(trend.first_sen)} in the {trend.months} before. </>
        : <>Everyday buying on your cards is steady: about {rm(trend.last_sen)} a statement in the last {trend.months}, against {rm(trend.first_sen)} in the {trend.months} before. The ups and downs between are ordinary. </>)}
      {highest && <>{nameOf(highest.month)}’s was the highest, at {rm(highest.sen)}{highest.biggest && highest.biggest.amount_sen >= highest.sen / 5 && <>, with one charge of {rm(highest.biggest.amount_sen)}</>}. </>}
      {paid.checked > 0 && (paid.in_full === paid.checked
        ? <>All {paid.checked} statements with one after them were paid in full.</>
        : <>{paid.checked - paid.in_full} of {paid.checked} statements were not paid in full by the next one.</>)}
    </p>
  )
}

export function CardsTable({ cards }: { cards: Cards }) {
  const shown = cards.months.flatMap((month, i) => (cards.charged.months[i] === null ? [] : [{ month, i }]))
  const max = Math.max(1, ...cards.charged.months.map((sen) => sen ?? 0))
  const row = (key: string, name: ReactNode, r: Cards['charged'], { strong = false, shaded = true } = {}) => (
    <tr key={key}>
      <th scope="row" className={`pr-3 text-left whitespace-nowrap ${strong ? 'font-medium text-zinc-200' : 'font-normal text-zinc-300'}`}>{name}</th>
      {shown.map(({ month, i }) => {
        const sen = r.months[i]
        return (
          <td key={month} title={sen == null ? 'No statement' : rm(sen)} className={`${cell} rounded ${shaded ? SHADE[r.shades[i]!] : ''} ${!sen ? 'text-zinc-600' : strong ? 'text-zinc-100' : 'text-zinc-300'}`}>
            {sen ? wholeRm(sen) : '–'}
          </td>
        )
      })}
      <td className={`${cell} text-zinc-100 ${strong ? 'font-medium' : ''}`}>{wholeRm(r.total_sen)}</td>
    </tr>
  )
  return (
    <Card className="overflow-x-auto p-5">
      <Says cards={cards} />
      <table className="mt-5 w-full border-separate border-spacing-x-0.5 border-spacing-y-0.5 text-sm tabular-nums">
        <thead className="text-xs text-zinc-500">
          <tr aria-hidden>
            <td />
            {shown.map(({ month, i }) => (
              <td key={month} className="px-2 align-bottom" title={`${nameOf(month)}: ${rm(cards.charged.months[i]!)}`}>
                <div className="ml-auto flex w-7 flex-col-reverse gap-px">
                  {cards.cards.map((c, n) => {
                    const sen = Math.max(0, c.months[i] ?? 0)
                    return sen > 0 && <i key={c.id} className={`block last:rounded-t ${tone(n)}`} style={{ height: Math.max(2, Math.round((sen / max) * HEIGHT)) }} />
                  })}
                </div>
              </td>
            ))}
            <td />
          </tr>
          <tr>
            <th scope="col" className="pb-1 text-left font-normal">Charged, in RM</th>
            {shown.map(({ month }) => <th key={month} scope="col" className="px-2 pb-1 text-right font-normal">{monthLabel(month).slice(0, 3)}</th>)}
            <th scope="col" className="px-2 pb-1 text-right font-normal text-zinc-300">Year</th>
          </tr>
        </thead>
        <tbody>
          {cards.cards.map((c, n) => row(c.id, <span className="flex items-center gap-2"><i aria-hidden className={`size-2.5 rounded-[2px] ${tone(n)}`} />{c.name}</span>, c))}
          {cards.cards.length > 1 && row('all', 'Together', cards.charged, { strong: true, shaded: false })}
        </tbody>
        <tbody>
          <tr><th scope="colgroup" colSpan={shown.length + 2} className="pt-4 pb-1 text-left text-xs font-normal text-zinc-500">What it was for</th></tr>
          {cards.kinds.map((k) => row(k.id, KIND[k.id], k))}
        </tbody>
      </table>
      <p className="mt-3 text-xs leading-relaxed text-zinc-500">
        Each column is the statement paid that month, so it holds the end of the month before too. The brighter, the more it was above an ordinary statement in its row.
        {cards.others_sen > 0 && ` Friends’ parts of shared bills are in these figures: ${rm(cards.others_sen)} that is known.`}
      </p>
    </Card>
  )
}
