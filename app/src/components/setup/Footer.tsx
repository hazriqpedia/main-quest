/** Where the records come from and when each last arrived, and the way to Help. */
import type { HomeData } from '../../../shared.ts'
import { shortDate } from '../../format.ts'
import { Section } from '../ui.tsx'

/** Records that arrive from outside. Claude's reviews are asked for on their own screens. */
const SOURCES: HomeData['upkeep'][number]['id'][] = ['health_export', 'balances', 'credit_report', 'backup', 'restore_drill']

export function Sources({ upkeep }: { upkeep: HomeData['upkeep'] }) {
  return (
    <Section id="sources" title="Sources and backup" icon="sync">
      <ul className="divide-y divide-zinc-800 text-sm">
        {upkeep.filter((item) => SOURCES.includes(item.id)).map((item) => (
          <li key={item.id} className="flex justify-between gap-3 py-2">
            {item.href ? <a href={item.href} className="text-zinc-300 hover:text-zinc-100">{item.title}</a> : <span className="text-zinc-300">{item.title}</span>}
            <span className="text-right text-xs tabular-nums text-zinc-500">
              {item.last ? `Last ${shortDate(item.last)}` : 'Not yet'}
              {item.next && ` · next ${shortDate(item.next)}`}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

export function Help() {
  return (
    <Section title="Help" icon="idea">
      <a href="#/about" className="text-sm text-zinc-300 hover:text-zinc-100">How main-quest works →</a>
      <p className="mt-1 text-xs text-zinc-500">The screens, the skills and where your records are kept.</p>
    </Section>
  )
}
