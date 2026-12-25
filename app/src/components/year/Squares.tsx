/** The year in squares: one a day, brighter the more was spent. */
import type { MoneyYearData } from '../../../shared.ts'
import { rm } from '../../format.ts'
import { DayGrid, fullDay, Key, LEVEL } from '../DayGrid.tsx'

const LISTED = 5

export function Squares({ days, year }: { days: MoneyYearData['spending']['days']; year: number }) {
  return (
    <DayGrid
      days={days}
      year={year}
      label={`Every day of ${year}. Use the arrow keys to read a day.`}
      hint="Point at a day to see what you bought."
      legend={
        <>
          <Key level={null}>Not recorded</Key>
          <Key level={0}>Nothing bought</Key>
          <span className="flex items-center gap-1.5">Less {LEVEL.slice(1).map((c) => <i key={c} aria-hidden className={`size-2.5 rounded-[2px] ${c}`} />)} More</span>
          <span className="text-zinc-500">Each step holds a quarter of the days you spent on.</span>
        </>
      }
    >
      {(day) => (
        <>
          <p className="text-zinc-100">
            {fullDay(day.date)}
            <span className="text-zinc-400"> · {day.level === null ? 'not recorded' : day.items.length === 0 ? 'nothing bought' : rm(day.total_sen)}</span>
          </p>
          {day.items.length > 0 && (
            <p className="mt-1 text-zinc-400">
              {day.items.slice(0, LISTED).map((item) => `${item.merchant} ${rm(item.amount_sen)}`).join(' · ')}
              {day.items.length > LISTED && ` · and ${day.items.length - LISTED} more`}
            </p>
          )}
        </>
      )}
    </DayGrid>
  )
}
