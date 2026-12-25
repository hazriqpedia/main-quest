/** The next months: what ends and what falls due, added up, with the names a tap away. */
import { addMonths } from '../../../../core/month.ts'
import type { HomeData } from '../../../shared.ts'
import { dayLabel, monthLabel, rm } from '../../format.ts'
import { CardLabel } from '../CardLabel.tsx'
import { Card } from '../ui.tsx'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

function Group({ title, names, children }: { title: string; names: string[]; children: string }) {
  return (
    <details>
      <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3 text-sm text-zinc-300 hover:text-zinc-100 [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <span className="shrink-0 text-right tabular-nums">{children}</span>
      </summary>
      <p className="mt-0.5 text-xs leading-relaxed text-zinc-500">{names.join(' · ')}</p>
    </details>
  )
}

export function Ahead({ months }: { months: HomeData['ahead'] }) {
  if (months.length === 0) return null
  return (
    <section aria-label="Ahead">
      <Card className="space-y-3">
        <CardLabel icon="hourglass">Ahead</CardLabel>
        {months.map(({ month, ends, once, bills, events }) => (
          <div key={month} className="space-y-1 border-t border-zinc-800/50 pt-2.5">
            <h3 className="text-xs text-zinc-500">{monthLabel(month)}</h3>
            {events.map((e) => (
              <p key={e.title} className="flex items-baseline justify-between gap-3 text-sm text-zinc-300">
                <span>{e.title} <span className="text-xs text-zinc-500">{dayLabel(e.when)}</span></span>
                {e.cost_sen !== null && (
                  <span className="shrink-0 text-right tabular-nums">
                    {rm(e.cost_sen)}
                    {e.saved_sen !== null && <span className="block text-xs text-zinc-500">{rm(e.saved_sen)} set aside</span>}
                  </span>
                )}
              </p>
            ))}
            {bills && <Group title={plural(bills.names.length, 'yearly bill')} names={bills.names}>{rm(bills.sen)}</Group>}
            {once && <Group title={plural(once.names.length, 'one-time payment')} names={once.names}>{rm(once.sen)}</Group>}
            {ends && (
              <Group title={`${plural(ends.names.length, 'instalment')} end${ends.names.length === 1 ? 's' : ''}`} names={ends.names}>
                {`${rm(ends.sen)} a month free from ${monthLabel(addMonths(month, 1), 'short').split(' ')[0]}`}
              </Group>
            )}
          </div>
        ))}
      </Card>
    </section>
  )
}
