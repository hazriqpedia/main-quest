/** What Health keeps folded, each with its answer on the line: earlier losses, and the marks a doctor or the Hajj check looks at. */
import type { LifeData } from '../../../shared.ts'
import { shortDate } from '../../format.ts'
import { Figure } from '../Layout.tsx'

const MARK = { five: '5% lighter', ten: '10% lighter', screening: 'Below the Hajj check', goal: 'Your goal' } as const
type Plan = NonNullable<LifeData['weight']>

export const nextMark = (plan: Plan | null) => plan?.milestones.find((m) => m.id !== 'goal' && !m.reached) ?? null
export const markName = (id: keyof typeof MARK) => MARK[id]

export function EarlierLosses({ losses }: { losses: LifeData['weight_history']['losses'] }) {
  const cell = 'py-2 pl-3 text-right'
  return (
    <>
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-zinc-500">
            <th className="pb-1 text-left font-normal">From</th>
            <th className="pb-1 pl-3 text-right font-normal">Lost</th>
            <th className="pb-1 pl-3 text-right font-normal">Over</th>
            <th className="pb-1 pl-3 text-right font-normal">Seen back up</th>
            <th className="pb-1 pl-3 text-right font-normal">Longest without a weigh-in</th>
          </tr>
        </thead>
        <tbody>
          {[...losses].reverse().map((l) => (
            <tr key={l.from} className="border-t border-zinc-800/60 text-zinc-300">
              <th className="py-2 text-left font-normal text-zinc-400">{shortDate(l.from)}</th>
              <td className={`${cell} text-zinc-100`}>{l.lost_kg} kg</td>
              <td className={cell}>{l.weeks} weeks</td>
              <td className={cell}>{l.back_up ? `${l.back_up.kg} kg, ${shortDate(l.back_up.date)}` : l.went_on ? 'another loss came first' : 'not seen'}</td>
              <td className={cell}>{l.quiet_days === null ? '–' : `${Math.round(l.quiet_days / 7)} weeks`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs leading-relaxed text-zinc-500">Falls of 3 kg or more, seen in at least 4 weigh-ins over 4 weeks, and timed until within 1 kg of the lowest. The records say when it came back, not why.</p>
    </>
  )
}

export function HealthMarks({ data }: { data: LifeData }) {
  const plan = data.weight
  return (
    <div className="grid gap-x-10 gap-y-5 md:grid-cols-2">
      <ul className="divide-y divide-zinc-800/60">
        {plan?.milestones.filter((m) => m.id !== 'goal').map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
            <span aria-hidden className={`w-4 text-center ${m.reached ? 'text-zinc-100' : 'text-zinc-600'}`}>{m.reached ? '✓' : '○'}</span>
            <span className="flex-1 text-zinc-300">{MARK[m.id]}<span className="sr-only">{m.reached ? ', reached' : ''}</span></span>
            <span className="tabular-nums text-zinc-400">{m.kg} kg</span>
          </li>
        ))}
      </ul>
      <div className="space-y-3">
        {data.body.bmi !== null && (
          <div>
            <Figure label="Body-mass index" value={String(data.body.bmi)} />
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              The Hajj health check looks more closely above {data.bmi_limit}{plan?.screening_kg != null && `, which is ${plan.screening_kg} kg for your height`}. It is not a refusal.
            </p>
          </div>
        )}
        <p className="text-xs leading-relaxed text-zinc-500">Losing 5 to 10% already tends to help blood pressure, cholesterol and sugar. General guidance, not medical advice.</p>
      </div>
    </div>
  )
}
