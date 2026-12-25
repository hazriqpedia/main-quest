/** Working life as a path: time across, pay up, one chapter an employer, and the mark where you stand now. */
import { useState } from 'react'
import { addMonths, monthIndex } from '../../../../core/month.ts'
import { lengthOf } from '../../../../domains/life/chapters.ts'
import type { YearData } from '../../../shared.ts'
import { shortMonth } from '../../form.ts'
import { wholeRm } from '../../format.ts'
import { Card } from '../ui.tsx'

const TALL = 190

/** "You have been at Harbour Radio for 2 years. …" */
function staying({ now, longest, shortest, passes }: YearData['stays']): string {
  const said: string[] = []
  if (now) said.push(`You have been at ${now.employer} for ${lengthOf(now.months)}.`)
  if (longest) said.push(`Your longest stay was ${lengthOf(longest.months)} at ${longest.employer}${shortest ? `, and your shortest ${lengthOf(shortest.months)} at ${shortest.employer}` : ''}.`)
  if (passes) said.push(`If you are still there in ${shortMonth(passes.on)}, this stay passes ${passes.employer}.`)
  return said.join(' ')
}

export function Journey({ data }: { data: YearData }) {
  const { chapters, pay_steps, stays, today } = data
  const [chosen, setChosen] = useState(() => {
    // Opens on the work of the year being read.
    const held = chapters.findLastIndex((c) => c.from <= `${data.year}-12`)
    return held === -1 ? chapters.length - 1 : held
  })
  if (chapters.length === 0) return null
  const chapter = chapters[Math.min(chosen, chapters.length - 1)]!

  const now = today.slice(0, 7)
  const start = monthIndex(chapters[0]!.from)
  // A month past today, so the last step has a width.
  const end = monthIndex(now) + 1
  const x = (month: string) => ((monthIndex(month) - start) / (end - start)) * 100
  const steps = pay_steps.filter((p) => p.from <= now)
  const top = Math.max(1, ...steps.map((p) => p.sen))
  const y = (sen: number) => 100 - (sen / top) * 82
  /** Pay stops between jobs, so each chapter draws its own steps. */
  const paths = chapters.map((c) => {
    const last = c.to ?? addMonths(now, 1)
    const own = steps.filter((p) => p.from >= c.from && p.from < last)
    return own.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.from)},${y(p.sen)} L${x(own[i + 1]?.from ?? last)},${y(p.sen)}`).join(' ')
  })
  const latest = steps.at(-1)
  const years = [...new Set(chapter.happened.map((h) => h.year))].sort((a, b) => a - b)

  return (
    <Card className="p-5">
      <p className="max-w-4xl text-sm leading-relaxed text-zinc-300">{staying(stays)}</p>
      <div className="relative mt-5 mr-6" style={{ height: TALL + 44 }}>
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 top-11 w-full overflow-visible" style={{ height: TALL }}>
          {paths.map((d, i) => d && <path key={chapters[i]!.from} d={d} fill="none" stroke="currentColor" strokeWidth={i === chosen ? 2.5 : 1.5} vectorEffect="non-scaling-stroke" className={i === chosen ? 'text-zinc-100' : 'text-zinc-500'} />)}
        </svg>
        {chapters.map((c, i) => {
          const left = x(c.from)
          return (
            <button
              key={c.from}
              type="button"
              aria-pressed={i === chosen}
              aria-label={`${c.employer}, ${lengthOf(c.months)}${c.to ? '' : ', now'}`}
              title={`${c.employer}, ${lengthOf(c.months)}`}
              className={`absolute inset-y-0 cursor-pointer overflow-hidden border-l border-zinc-700 px-2 text-left align-top outline-none focus-visible:ring-1 focus-visible:ring-zinc-500 ${i === chosen ? 'bg-white/[0.05]' : 'hover:bg-white/[0.03]'}`}
              style={{ left: `${left}%`, width: `${x(c.to ?? addMonths(now, 1)) - left}%` }}
              onClick={() => setChosen(i)}
            >
              <span className={`absolute inset-x-2 top-1 ${x(c.to ?? addMonths(now, 1)) - left < 5 ? 'hidden' : ''}`}>
                <span className={`block truncate text-xs ${i === chosen ? 'text-zinc-100' : 'text-zinc-400'}`}>{c.employer}</span>
                <span className="block truncate text-[10px] text-zinc-500">{lengthOf(c.months)}</span>
              </span>
            </button>
          )
        })}
        {latest && (
          <span aria-hidden className="pointer-events-none absolute" style={{ left: '100%', top: 44 + (y(latest.sen) / 100) * TALL - 16 }}>
            <img src="/mark.svg" width={32} height={32} alt="" className="-ml-2 max-w-none" />
          </span>
        )}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-zinc-500">
        <span>{shortMonth(chapters[0]!.from)}</span>
        <span>The height is take-home pay, from zero. Pick a chapter to read it.</span>
        <span>Now</span>
      </div>

      <div role="status" className="mt-4 grid gap-x-8 gap-y-4 border-t border-zinc-800/50 pt-4 md:grid-cols-[17rem_1fr]">
        <div>
          <p className="text-lg font-medium text-zinc-100">{chapter.employer}</p>
          <p className="text-sm text-zinc-400">{chapter.roles.join(', then ')}</p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-zinc-500">When</dt><dd className="text-zinc-200">{shortMonth(chapter.from)} to {chapter.to ? shortMonth(chapter.to) : 'now'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-zinc-500">For</dt><dd className="text-zinc-200">{lengthOf(chapter.months)}</dd></div>
            {chapter.ages && <div className="flex justify-between gap-3"><dt className="text-zinc-500">Your age</dt><dd className="text-zinc-200">{chapter.ages.from === chapter.ages.to ? chapter.ages.from : `${chapter.ages.from} to ${chapter.ages.to}`}</dd></div>}
            {chapter.pay && <div className="flex justify-between gap-3"><dt className="text-zinc-500">Take-home</dt><dd className="tabular-nums text-zinc-200">RM {wholeRm(chapter.pay.from_sen)}{chapter.pay.from_sen !== chapter.pay.to_sen && ` to ${wholeRm(chapter.pay.to_sen)}`}</dd></div>}
          </dl>
        </div>
        <div>
          <h3 className="text-xs uppercase tracking-wider text-zinc-500">What happened in it</h3>
          {years.length ? (
            <ul className="mt-2 space-y-2 text-sm leading-relaxed">
              {years.map((year) => (
                <li key={year} className="flex gap-3">
                  <span className="w-9 shrink-0 tabular-nums text-zinc-500">{year}</span>
                  <span className="text-zinc-300">{chapter.happened.filter((h) => h.year === year).map((h) => h.text).join(' · ')}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-zinc-500">Nothing written down. A year is placed with the job that held most of it.</p>
          )}
        </div>
      </div>
    </Card>
  )
}
