/** What the card statements say about regular payments: new repeats, new prices, and ones that did not come. */
import type { RegularPayments as Found } from '../../shared.ts'
import { dayLabel, rm } from '../format.ts'
import { Card, Fold } from './ui.tsx'

const on = (date: string) => `${dayLabel(date)} ${date.slice(0, 4)}`

function Part({ title, why, rows }: { title: string; why: string; rows: { key: string; name: string; note: string; right: string }[] }) {
  if (!rows.length) return null
  return (
    <section aria-label={title} className="border-t border-zinc-800/50 pt-3 first:border-0 first:pt-0">
      <h3 className="text-sm text-zinc-100">{title}</h3>
      <p className="text-xs text-zinc-500">{why}</p>
      <ul className="mt-2 space-y-1.5">
        {rows.map((row) => (
          <li key={row.key} className="flex justify-between gap-3 text-sm">
            <span className="min-w-0 text-zinc-300 [overflow-wrap:anywhere]">
              {row.name}
              <span className="block text-xs text-zinc-500">{row.note}</span>
            </span>
            <span className="shrink-0 tabular-nums text-zinc-200">{row.right}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function RegularPayments({ found }: { found: Found | undefined }) {
  if (!found) return null
  const { repeats, changed, missing, compared_with } = found
  const any = repeats.length + changed.length + missing.length > 0
  const said = [
    missing.length && `${missing.length} not charged`,
    changed.length && `${changed.length} at another price`,
    repeats.length && `${repeats.length} not in your plan`,
  ].filter(Boolean)
  return (
    <section aria-label="Regular payments">
      <Fold title="Regular payments" found={said.join(', ') || 'nothing stands out'}>
        <Card className="space-y-3">
          <Part
            title="Not charged this time"
            why="In your plan, but not on the card statement. Check that it is still running, above all for insurance."
            rows={missing.map((m) => ({
              key: m.id,
              name: m.name,
              note: [
                m.last ? `Last charged ${on(m.last.date)}` : 'Not on any statement read so far',
                ...(m.same_company.length ? [`same company this time: ${m.same_company.map((c) => rm(c.amount_sen)).join(', ')}`] : []),
              ].join(' · '),
              right: rm(m.plan_sen),
            }))}
          />
          <Part
            title="Price is different"
            why="Charged at another amount than your plan says."
            rows={changed.map((c) => ({ key: c.id, name: c.name, note: `${on(c.date)} · your plan says ${rm(c.plan_sen)}`, right: rm(c.amount_sen) }))}
          />
          <Part
            title="Repeats, not in your plan"
            why={`Same company, same amount, about a month apart. Together ${rm(found.repeats_monthly_sen)} a month.`}
            rows={repeats.map((r) => ({ key: `${r.date}${r.description}${r.amount_sen}`, name: r.description, note: `${r.times} months in a row, latest ${on(r.date)} · ${rm(r.per_year_sen)} a year`, right: rm(r.amount_sen) }))}
          />
          {!any && <p className="text-sm text-zinc-300">Nothing stands out on the statements read.</p>}
          {!compared_with.length && <p className="text-xs text-zinc-500">Repeats show once the statement of the month before is attached and read too.</p>}
          {any && <a href="#/planning" className="inline-block text-sm text-zinc-200 underline decoration-zinc-700 underline-offset-4 hover:decoration-zinc-300">Update your plan</a>}
        </Card>
      </Fold>
    </section>
  )
}
