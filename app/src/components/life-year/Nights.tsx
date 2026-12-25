/** The year in nights: one square a night, brighter the longer the sleep, with the year’s usual and longest. */
import type { YearData } from '../../../shared.ts'
import { dayLabel, rm } from '../../format.ts'
import { DayGrid, fullDay, Key } from '../DayGrid.tsx'
import { Figure } from '../Layout.tsx'
import { bedtime, hours } from './words.ts'

export function Nights({ data }: { data: YearData }) {
  const { nights, night_records: best, bought, year } = data
  if (!best) return null
  return (
    <>
      <DayGrid
        days={nights}
        year={year}
        label={`Every night of ${year}. Use the arrow keys to read a night.`}
        hint="Point at a night to read it. A night is named by the morning it ends."
        legend={
          <>
            <Key level={null}>Not recorded</Key>
            <Key level={1}>Under 5 h</Key>
            <Key level={2}>5 to 6 h</Key>
            <Key level={3}>6 to 7 h</Key>
            <Key level={4}>7 h or more</Key>
          </>
        }
      >
        {(night) => {
          const spent = bought?.by_day[night.date]
          return (
            <>
              <p className="text-zinc-100">
                {fullDay(night.date)}
                <span className="text-zinc-400"> · {night.hours === null ? 'sleep not recorded' : `${hours(night.hours)}${night.bed ? `, asleep at ${bedtime(night.bed)}` : ''}`}</span>
              </p>
              {spent !== undefined && <p className="mt-1 text-zinc-400">{spent > 0 ? `That day you bought ${rm(spent)}.` : 'You bought nothing that day.'}</p>}
            </>
          )
        }}
      </DayGrid>
      <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Figure label="A usual night" value={hours(best.usual_hours)} note={`The middle of ${best.nights} nights`} />
        <Figure label="7 hours or more" value={`${best.seven} nights`} note={best.run ? `Best run: ${best.run.nights} in a row, to ${dayLabel(best.run.ended)}` : 'Never two in a row'} />
        <Figure label="Longest night" value={hours(best.longest.hours)} note={dayLabel(best.longest.date)} />
        {best.usual_bed && <Figure label="Usual bedtime" value={bedtime(best.usual_bed)} note="Half the nights earlier, half later" />}
      </div>
    </>
  )
}
