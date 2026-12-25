/** Sleep and movement from Apple Health: what was usual in a sentence, two charts, and the figures folded; and how to bring in newer days. */
import { useState } from 'react'
import { STEP_DAYS_A_WEEK, type ActivityPeriod } from '../../../../domains/life/activity.ts'
import type { LifeData, Upkeep } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, secondary } from '../../form.ts'
import { dayLabel, shortDate } from '../../format.ts'
import { bedtime, hours } from '../life-year/words.ts'
import { Card, Fold, Section } from '../ui.tsx'
import { Columns } from './Columns.tsx'
import { SleepBands } from './SleepBands.tsx'
import { useHealthImport } from './useHealthImport.ts'

type Summary = NonNullable<LifeData['activity']>

const NONE = '–'
const plain = (value: number | null) => (value === null ? NONE : value.toLocaleString('en-MY'))
const ROWS: [string, (p: ActivityPeriod) => string][] = [
  ['Steps a day', (p) => plain(p.steps_per_day)],
  ['Walking, min a week', (p) => plain(p.walk_min_per_week)],
  ['Days walked 30+ min, a week', (p) => plain(p.walk_days_per_week)],
  ['Strength sessions a week', (p) => plain(p.strength_per_week)],
  ['Sleep a night', (p) => (p.sleep_hours === null ? NONE : hours(p.sleep_hours))],
  ['Asleep around', (p) => (p.usual_bed ? bedtime(p.usual_bed) : NONE)],
  ['Awake around', (p) => (p.usual_wake ? bedtime(p.usual_wake) : NONE)],
]

function StepBars({ weeks, average }: { weeks: Summary['weeks']; average: number | null }) {
  const top = Math.max(...weeks.map((w) => w.steps_per_day ?? 0), 1)
  return (
    <Columns
      title="Steps a day"
      items={weeks.map((w) => ({ ...w, key: w.to }))}
      read={(w) => ({
        when: `week to ${dayLabel(w.to)}`,
        what: w.steps_per_day === null ? 'no record' : `${plain(w.steps_per_day)} · ${w.step_days} ${w.step_days === 1 ? 'day' : 'days'} recorded`,
      })}
      behind={average !== null && <i aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-zinc-400" style={{ bottom: `${(average / top) * 100}%` }} />}
      below={
        <p className="mt-3 text-[10px] text-zinc-500">
          {average !== null && `Dashed line: the average of these weeks, ${plain(average)}. `}A hollow bar has fewer than {STEP_DAYS_A_WEEK} days.
        </p>
      }
    >
      {(w, picked) =>
        w.steps_per_day !== null && (
          <i
            className={`absolute inset-x-1 bottom-0 rounded-t ${w.step_days < STEP_DAYS_A_WEEK ? `border border-dashed ${picked ? 'border-zinc-100' : 'border-zinc-600'}` : picked ? 'bg-zinc-100' : 'bg-zinc-600'}`}
            style={{ height: `${Math.max((w.steps_per_day / top) * 100, 2)}%` }}
          />
        )
      }
    </Columns>
  )
}

function Details({ activity }: { activity: Summary }) {
  const { same_devices: same, weeks } = activity
  const columns = [
    { name: 'Last 4 weeks', period: activity.last, other: false },
    { name: '4 before', period: activity.before, other: same?.before.steps === false },
    { name: 'A year ago', period: activity.year_ago, other: same?.year_ago.steps === false },
  ].filter((c): c is typeof c & { period: ActivityPeriod } => c.period !== null)
  const rows = ROWS.map(([label, show]) => ({
    label,
    cells: columns.map((c) => (label === 'Steps a day' && c.other && c.period.steps_per_day !== null ? 'different device' : show(c.period))),
  })).filter((r) => r.cells.some((cell) => cell !== NONE))
  const stepped = weeks.some((w) => w.steps_per_day !== null)
  const head = 'pb-1 pl-2 text-right font-normal'
  const cell = 'py-1.5 pl-2 text-right'

  return (
    <div className="space-y-5 text-xs tabular-nums">
      {rows.length > 0 && (
        <table className="w-full">
          <thead>
            <tr className="text-zinc-500">
              <th className="pb-1 text-left font-normal"><span className="sr-only">Measure</span></th>
              {columns.map((c) => <th key={c.name} className={head}>{c.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-zinc-800/40">
                <th className="py-1.5 text-left font-normal text-zinc-400">{r.label}</th>
                {r.cells.map((text, i) => <td key={columns[i]!.name} className={`${cell} ${i === 0 ? 'text-zinc-100' : 'text-zinc-500'}`}>{text}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <table className="w-full">
        <thead>
          <tr className="text-zinc-500">
            <th className="pb-1 text-left font-normal">Week to</th>
            {stepped && <th className={head}>Steps a day</th>}
            <th className={head}>Walks</th>
            <th className={head}>Sleep a night</th>
          </tr>
        </thead>
        <tbody>
          {[...weeks].reverse().map((w) => (
            <tr key={w.to} className="border-t border-zinc-800/40 text-zinc-300">
              <th className="py-1.5 text-left font-normal text-zinc-400">{dayLabel(w.to)}</th>
              {stepped && <td className={cell}>{w.steps_per_day === null ? 'no record' : plain(w.steps_per_day)}</td>}
              <td className={cell}>{w.walk_min === null ? 'no record' : `${plain(w.walk_min)} min`}</td>
              <td className={cell}>{w.sleep_hours === null ? 'no record' : hours(w.sleep_hours)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function SleepAndMovement({ activity }: { activity: Summary }) {
  const timed = activity.last_nights.some((n) => n.bed && n.wake)
  const stepped = activity.weeks.some((w) => w.steps_per_day !== null)
  return (
    <Section title="Sleep and movement" icon="calendar" label="Sleep and movement">
      <Card className="space-y-5 p-5">
        <p className="text-sm leading-relaxed text-zinc-200">{activity.story}</p>
        {(timed || stepped) && (
          <div className="grid gap-8 lg:grid-cols-2">
            {timed && <div className="pl-10"><SleepBands nights={activity.last_nights} /></div>}
            {stepped && <StepBars weeks={activity.weeks} average={activity.steps_average} />}
          </div>
        )}
        <Fold title="See the details" found="against earlier weeks, and week by week"><Details activity={activity} /></Fold>
        <p className="text-[10px] text-zinc-500">
          {stepped && 'Steps come from the one device that counted most each day, so a new device can look like a change. '}A ring, watch or phone estimates; it is not a medical reading.
        </p>
      </Card>
    </Section>
  )
}

/** How to bring in newer days, always in reach: the export starts on the phone, and the app reads the file after. */
function NewExport({ through, imported, folder, reload }: { through: string; imported: Upkeep | undefined; folder: string | null; reload: () => void }) {
  const { reading, failed, read, label } = useHealthImport(reload)
  const [looked, setLooked] = useState(false)
  return (
    <div className="space-y-2 text-xs text-zinc-400">
      <p className={imported?.due ? 'text-zinc-100' : 'text-zinc-300'}>
        {imported?.ready ? 'A newer export is in your folder.' : imported?.due ? 'Time for a new export.' : `Bring in days after ${shortDate(through)}`}
      </p>
      {imported?.ready ? (
        <button type="button" className={secondary} disabled={demo || reading} onClick={() => void read()}>{label}</button>
      ) : (
        <>
          <ol className="list-decimal space-y-1 pl-4 leading-relaxed">
            <li>On your iPhone, open Health, tap your picture, then Export All Health Data.</li>
            <li>Save the zip to {folder ?? 'the folder used last time'}.</li>
            <li>
              When it is on this Mac,{' '}
              <button type="button" className={`${quiet} underline underline-offset-4`} disabled={demo} onClick={() => { setLooked(true); reload() }}>look for it</button>.
            </li>
          </ol>
          {looked && <p role="status" className="text-zinc-300">Nothing newer in the folder yet. iCloud can take a few minutes.</p>}
        </>
      )}
      {failed && <p role="alert" className="text-zinc-300">Not imported: {failed}</p>}
    </div>
  )
}

export function ImportCard({ activity, imported, folder, reload }: { activity: Summary; imported: Upkeep | undefined; folder: string | null; reload: () => void }) {
  return (
    <section aria-label="From Apple Health">
      <Card className="space-y-3 p-5">
        <p className="text-xs uppercase tracking-wider text-zinc-500">From Apple Health</p>
        <NewExport through={activity.through} imported={imported} folder={folder} reload={reload} />
        <p className="text-[10px] text-zinc-500">Records up to {shortDate(activity.through)}{imported?.last && `, imported ${shortDate(imported.last)}`}.</p>
      </Card>
    </section>
  )
}
