/** Walking, strength and sleep from Apple Health: four weeks against earlier ones, and eight weekly bars. */
import { useState } from 'react'
import type { ActivityPeriod, ActivitySummary } from '../../../../domains/life/activity.ts'
import type { Upkeep } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { quiet, secondary } from '../../form.ts'
import { shortDate } from '../../format.ts'
import { Card } from '../ui.tsx'
import { useHealthImport } from './useHealthImport.ts'

const sleep = (hours: number) => {
  const minutes = Math.round(hours * 60)
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

const ROWS: [string, (p: ActivityPeriod) => string][] = [
  ['Walking, min a week', (p) => p.walk_min_per_week.toLocaleString('en-MY')],
  ['Days walked 30+ min, a week', (p) => String(p.walk_days_per_week)],
  ['Strength sessions a week', (p) => String(p.strength_per_week)],
  ['Sleep a night', (p) => (p.sleep_hours === null ? '–' : sleep(p.sleep_hours))],
  ['Usually asleep by', (p) => p.usual_bed ?? '–'],
]

function Bars({ title, weeks, value, say }: {
  title: string
  weeks: ActivitySummary['weeks']
  value: (week: ActivitySummary['weeks'][number]) => number | null
  say: (amount: number) => string
}) {
  const [at, setAt] = useState<number>()
  const shown = weeks[at ?? weeks.length - 1]!
  const top = Math.max(...weeks.map((w) => value(w) ?? 0), 1)
  const text = (week: (typeof weeks)[number]) => (value(week) === null ? 'no record' : say(value(week)!))

  return (
    <div>
      <p className="mb-1 flex justify-between gap-3 text-xs">
        <span className="text-zinc-500">{title}</span>
        <span className="tabular-nums text-zinc-300">{text(shown)} · week to {shortDate(shown.to)}</span>
      </p>
      <div className="flex h-14 items-end gap-0.5" onPointerLeave={() => setAt(undefined)}>
        {weeks.map((week, i) => (
          <button
            key={week.to}
            type="button"
            aria-label={`${title}, week to ${shortDate(week.to)}: ${text(week)}`}
            className="flex h-full flex-1 items-end outline-none focus-visible:ring-1 focus-visible:ring-zinc-600"
            onPointerEnter={() => setAt(i)}
            onFocus={() => setAt(i)}
            onClick={() => setAt(i)}
          >
            <span className={`block w-full rounded-t ${at === i || (at === undefined && i === weeks.length - 1) ? 'bg-zinc-100' : 'bg-zinc-600'}`} style={{ height: `${Math.max(((value(week) ?? 0) / top) * 100, 2)}%` }} />
          </button>
        ))}
      </div>
    </div>
  )
}

/** How to bring in newer days, always in reach: the export starts on the phone, and the app reads the file after. */
function NewExport({ through, imported, folder, reload }: { through: string; imported: Upkeep | undefined; folder: string | null; reload: () => void }) {
  const { reading, failed, read, label } = useHealthImport(reload)
  const [looked, setLooked] = useState(false)
  return (
    <div className="space-y-2 border-t border-zinc-800/50 pt-3 text-xs text-zinc-400">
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

export function Activity({ activity, imported, folder, reload }: { activity: ActivitySummary; imported: Upkeep | undefined; folder: string | null; reload: () => void }) {
  const columns = [
    { name: 'Last 4 weeks', period: activity.last },
    { name: '4 before', period: activity.before },
    { name: 'A year ago', period: activity.year_ago },
  ].filter((c): c is { name: string; period: ActivityPeriod } => c.period !== null)

  return (
    <section aria-label="From Apple Health">
      <Card className="space-y-4 p-5">
        <p className="text-xs uppercase tracking-wider text-zinc-500">From Apple Health</p>
        {columns.length > 0 && (
          <table className="w-full text-xs tabular-nums">
            <thead>
              <tr className="text-zinc-500">
                <th className="pb-1 text-left font-normal"><span className="sr-only">Measure</span></th>
                {columns.map((c) => <th key={c.name} className="pb-1 pl-2 text-right font-normal">{c.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([label, show]) => (
                <tr key={label} className="border-t border-zinc-800/40">
                  <th className="py-1.5 text-left font-normal text-zinc-400">{label}</th>
                  {columns.map((c, i) => <td key={c.name} className={`py-1.5 pl-2 text-right ${i === 0 ? 'text-zinc-100' : 'text-zinc-500'}`}>{show(c.period)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Bars title="Walking" weeks={activity.weeks} value={(w) => w.walk_min} say={(n) => `${n} min`} />
        <Bars title="Sleep" weeks={activity.weeks} value={(w) => w.sleep_hours} say={sleep} />
        <NewExport through={activity.through} imported={imported} folder={folder} reload={reload} />
        <p className="text-[10px] text-zinc-600">
          Records up to {shortDate(activity.through)}{imported?.last && `, imported ${shortDate(imported.last)}`}. A ring or watch estimates; it is not a medical reading.
        </p>
      </Card>
    </section>
  )
}
