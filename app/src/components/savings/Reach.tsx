/** Which savings could be used and when, and where retirement money stands. All figures come from reach.ts. */
import { PUBLIC } from '../../../../domains/money/benchmarks.ts'
import type { SavingsData } from '../../../shared.ts'
import { rm, shortDate } from '../../format.ts'
import { Card, XpBar } from '../ui.tsx'

type Reach = SavingsData['reach']
type Item = Reach['ready'][number]

const names = (items: Item[]) => items.map((i) => i.name).join(', ')
const months = (sen: number, usual: number | null) => (usual && usual > 0 ? Math.round((sen / usual) * 10) / 10 : null)

function Row({ label, detail, sen }: { label: string; detail?: string; sen: number }) {
  return (
    <li className="flex gap-3 text-xs">
      <span className="flex-1">
        <span className="text-zinc-300">{label}</span>
        {detail && <span className="block text-zinc-500">{detail}</span>}
      </span>
      <span className="tabular-nums text-zinc-200">{rm(sen)}</span>
    </li>
  )
}

/** The savings in the order you would use them, then what has to wait. */
export function WhenYouCanUse({ data }: { data: SavingsData }) {
  const { reach, usual_monthly_sen: usual } = data
  const epf = reach.epf[0]?.access
  const keep = rm(reach.keep_sen).replace('.00', '')
  const waiting = reach.locked.filter((l) => !l.opens_at_age && l.why !== 'Kept for the Hajj queue')
  const kept = reach.locked.filter((l) => l.why === 'Kept for the Hajj queue')
  const at50 = reach.locked.filter((l) => l.opens_at_age === 50)
  const at55 = reach.locked.filter((l) => l.opens_at_age === 55)
  if (data.total_sen === 0) return null

  const without = months(reach.without_hajj_sen, usual)
  const withHajj = months(reach.with_hajj_sen, usual)

  return (
    <section aria-label="When you can use it">
      <Card className="space-y-3">
        <h2 className="text-xs uppercase tracking-wider text-zinc-500">When you can use it</h2>
        <ul className="space-y-2">
          {reach.ready_sen > 0 && <Row label="Ready now" detail={names(reach.ready)} sen={reach.ready_sen} />}
          {reach.sellable_sen > 0 && <Row label="Can be sold in days" detail={names(reach.sellable)} sen={reach.sellable_sen} />}
          {reach.epf_now_sen > 0 && <Row label="EPF you can take out now" detail={epf?.from_55.open ? 'All three accounts, from 55' : 'Akaun Fleksibel'} sen={reach.epf_now_sen} />}
          {reach.hajj_spare_sen > 0 && <Row label={`Tabung Haji above ${keep}`} detail="Last to use" sen={reach.hajj_spare_sen} />}
        </ul>

        <p className="border-t border-zinc-800/50 pt-3 text-xs text-zinc-300" data-testid="runway">
          {usual === null || without === null || withHajj === null
            ? 'If income stopped: usual spending is not known yet. Close a month and it will show.'
            : reach.hajj_spare_sen > 0
              ? `If income stopped, this covers ${without} months of your usual ${rm(usual)} a month, or ${withHajj} months using Tabung Haji above ${keep}.`
              : `If income stopped, this covers ${without} months of your usual ${rm(usual)} a month.`}
        </p>
        <p className="text-[10px] text-zinc-600">Usual spending is the average of your last three closed months. Locked money and money whose price moves are not counted.</p>

        {(reach.price_moves_sen > 0 || kept.length > 0 || at50.length > 0 || at55.length > 0 || waiting.length > 0) && (
          <ul className="space-y-2 border-t border-zinc-800/50 pt-3">
            {reach.price_moves.length > 0 && <Row label="Not counted: the price moves" detail={names(reach.price_moves)} sen={reach.price_moves_sen} />}
            {kept.map((k) => <Row key={k.id} label="Kept for the Hajj queue" detail={`${k.name}, so your place holds`} sen={k.amount_sen} />)}
            {at50.map((l) => <Row key={`${l.id}-50`} label={epf?.from_50.date ? `Opens at 50 · ${shortDate(epf.from_50.date)}` : 'Opens at 50'} detail={`${l.name}: one withdrawal, in part or whole`} sen={l.amount_sen} />)}
            {at55.map((l) => <Row key={`${l.id}-55`} label={epf?.from_55.date ? `Locked until 55 · ${shortDate(epf.from_55.date)}` : 'Locked until 55'} detail={l.name} sen={l.amount_sen} />)}
            {waiting.map((l) => <Row key={l.id} label="Locked for retirement" detail={l.name} sen={l.amount_sen} />)}
          </ul>
        )}
      </Card>
    </section>
  )
}

/** What EPF holds, what could come out and when, and how far it is along for age 60. */
export function RetirementCard({ data }: { data: SavingsData }) {
  const { reach } = data
  const retirement = data.sections.find((s) => s.purpose === 'retirement')
  if (!retirement) return null
  const epfIds = new Set(reach.epf.map((e) => e.id))
  const others = data.accounts.filter((a) => a.purpose === 'retirement' && !epfIds.has(a.id))
  const adequate = PUBLIC.epf.adequate_at_60_rm * 100
  const basic = PUBLIC.epf.basic_at_60_2026_rm * 100
  const enhanced = PUBLIC.epf.enhanced_at_60_rm * 100

  return (
    <section aria-label="Retirement and EPF">
      <Card className="space-y-3">
        <h2 className="text-xs uppercase tracking-wider text-zinc-500">Retirement</h2>
        {reach.epf.map(({ id, name, balance_sen: balance, access }) => {
          const percent = Math.min(Math.floor((balance / adequate) * 100), 100)
          return (
            <div key={id} className="space-y-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-zinc-200">{name}</span>
                <span className="text-base font-medium tabular-nums">{rm(balance)}</span>
              </div>
              {access.split_known ? (
                <ul className="space-y-1 text-xs">
                  <Row label="Akaun Fleksibel · any time" sen={access.parts.fleksibel} />
                  <Row label={`Akaun Sejahtera · opens at 50${access.from_50.date ? `, ${shortDate(access.from_50.date)}` : ''}`} detail="One withdrawal, in part or whole, from 50 to 54" sen={access.parts.sejahtera} />
                  <Row label={`Akaun Persaraan · locked until 55${access.from_55.date ? `, ${shortDate(access.from_55.date)}` : ''}`} sen={access.parts.persaraan} />
                </ul>
              ) : (
                <p className="text-xs text-zinc-400">All of it counts as locked until 55. Open this account, choose Check balance, and type in the three amounts from i-Akaun to see what could be taken out sooner.</p>
              )}
              <XpBar percent={percent} label={`${name} towards the Adequate level`} />
              <p className="text-xs text-zinc-400">
                {percent}% of {rm(adequate)}, the Adequate level at 60. Basic is {rm(basic)} in 2026 and Enhanced is {rm(enhanced)}. EPF's own table by age may differ: check your target in i-Akaun.
              </p>
            </div>
          )
        })}
        {reach.epf.length === 0 && (
          <p className="text-xs text-zinc-400">
            To see what EPF could pay out and when, open your EPF account, choose Name and goal, and set what the money is in to EPF (KWSP).
          </p>
        )}
        {others.map((a) => (
          <div key={a.id} className="flex items-baseline justify-between gap-3 text-xs">
            <span className="text-zinc-300">{a.name}</span>
            <span className="tabular-nums text-zinc-200">{rm(a.balance)}</span>
          </div>
        ))}
        <p className="text-[10px] text-zinc-600">EPF rules and the age-60 figures are as of {PUBLIC.as_of}. Confirm them in i-Akaun.</p>
      </Card>
    </section>
  )
}
