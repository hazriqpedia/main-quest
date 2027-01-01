/**
 * Finance › Year: a year of spending looked back on. What happened, what it says, what next. Twelve-month
 * things take the full width; words sit in two columns. Figures come from the scripts.
 */
import { useCallback, useEffect, useState } from 'react'
import type { MoneyYearData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { FunFacts } from '../components/FunFact.tsx'
import { Fold } from '../components/Fold.tsx'
import { Figure } from '../components/Layout.tsx'
import { YearScoreCard } from '../components/ScoreCard.tsx'
import { ShopSorter } from '../components/ShopSorter.tsx'
import { Card, Section, Tag } from '../components/ui.tsx'
import { AboutYou } from '../components/year/AboutYou.tsx'
import { CardsTable } from '../components/year/CardsTable.tsx'
import { FillGaps } from '../components/year/FillGaps.tsx'
import { KindsTable } from '../components/year/KindsTable.tsx'
import { Missing } from '../components/year/Missing.tsx'
import { Months } from '../components/year/Months.tsx'
import { ShopsList } from '../components/year/ShopsList.tsx'
import { Squares } from '../components/year/Squares.tsx'
import { WorthIt } from '../components/year/WorthIt.tsx'
import { OpenedNote, YearNote } from '../components/year/YearNote.tsx'
import { YearVerdict } from '../components/year/YearVerdict.tsx'
import { YearPicker } from '../components/YearPicker.tsx'
import { monthLabel, rm } from '../format.ts'

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const SORT_FROM_PCT = 25
const nameOf = (month: string) => monthLabel(month).split(' ')[0]!

/** One sentence on where it is heading, or why that cannot be said yet. */
function Direction({ s }: { s: MoneyYearData['spending'] }) {
  if (s.last_year?.change_pct != null) {
    const { change_pct, this_sen, last_sen, months } = s.last_year
    return <>In the {count(months.length, 'month')} recorded in full in both years you bought {rm(Math.abs(this_sen - last_sen))} {this_sen >= last_sen ? 'more' : 'less'} than in {s.year - 1} ({change_pct >= 0 ? '▲' : '▼'} {Math.abs(change_pct)}%).</>
  }
  if (s.drift) {
    const { recent_sen, before_sen, change_pct } = s.drift
    return <>Your last three whole months came to {rm(recent_sen)} each, against {rm(before_sen)} in the three before{change_pct !== null && ` (${change_pct >= 0 ? '▲' : '▼'} ${Math.abs(change_pct)}%)`}.</>
  }
  if (s.highest && s.lowest) return <>{nameOf(s.highest.month)} cost the most ({rm(s.highest.sen)}) and {nameOf(s.lowest.month)} the least ({rm(s.lowest.sen)}). {s.cards?.trend
    ? <>Your cards, with {s.cards.trend.months * 2} statements to compare, say everyday buying {!s.cards.trend.real ? 'is steady' : s.cards.trend.last_sen > s.cards.trend.first_sen ? 'is going up' : 'is going down'}.</>
    : <>Six whole months are needed to say which way it is going; there {s.full_months === 1 ? 'is' : 'are'} {s.full_months}.</>}</>
  return <>{s.full_months === 0 ? 'No month is' : `Only ${count(s.full_months, 'month')} ${s.full_months === 1 ? 'is' : 'are'}`} recorded in full, so this shows what is known and compares nothing yet.</>
}

function Answer({ data, onMissing }: { data: MoneyYearData; onMissing: () => void }) {
  const s = data.spending
  return (
    <header>
      <h1 className="flex items-center gap-3 text-sm text-zinc-400">
        What you bought in {s.year}
        {s.running && <Tag>so far</Tag>}
      </h1>
      <p className="mt-1 text-4xl font-semibold tabular-nums">{rm(s.bought_sen)}</p>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-300"><Direction s={s} /></p>
      {s.missing && (
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-zinc-300">
          This is too low: your cards show about {rm(s.missing.total_sen)} more, in {count(s.missing.list.length, 'charge')}, that Belanja does not have. <button type="button" className="cursor-pointer underline decoration-zinc-600 underline-offset-4 hover:text-white" onClick={onMissing}>See them</button>
        </p>
      )}
      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {s.usual_month_sen !== null && <Figure label="A usual month" value={rm(s.usual_month_sen)} note={`The middle of ${s.full_months} whole months`} />}
        {s.bills && <Figure label="Bills and loans, on top" value={rm(s.bills.total_sen)} note={`${count(s.bills.months, 'month')} recorded`} />}
        {s.money && <Figure label="Came in" value={rm(s.money.income_sen)} note={`${count(s.money.months, 'month')} entered`} />}
        {s.money && <Figure label="Moved to savings" value={rm(s.money.saved_sen)} note={`The same ${count(s.money.months, 'month')}`} />}
      </div>
    </header>
  )
}

function HowCounted({ s }: { s: MoneyYearData['spending'] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-400">
      <li>“Bought” is what you paid in shops and online. Savings are never in it, and neither are bills or loans, even when they are logged in Belanja too.</li>
      <li>Bills and loans come from months entered on This month. In a month that was not entered, a purchase that names a planned bill at about its price is taken as that bill.</li>
      <li>{s.belanja_from ? `Belanja is used from ${monthLabel(s.belanja_from.slice(0, 7))}, when it begins here. ` : ''}Card statements are only used for days Belanja does not cover, so nothing counts twice.</li>
      <li>A purchase the bank turned into instalments is in no month’s total, because its instalments are counted with the loans. It is still asked about under Worth it?</li>
      <li>Branches of one shop are counted as one shop.</li>
      <li>Only whole months are compared or called usual. Part months and cards-only months are in the year’s total.</li>
      {s.fees_sen > 0 && <li>Card fees and interest on the statements read: {rm(s.fees_sen)}. They are not in the total.</li>}
      {s.left_out.length > 0 && <li>Left out, because they are not read yet or do not add up: {s.left_out.map((x) => `${x.card} ${monthLabel(x.month)}`).join(', ')}.</li>}
    </ul>
  )
}

export function MoneyYear({ year }: { year: number }) {
  const [data, setData] = useState<MoneyYearData>()
  const [error, setError] = useState<string>()
  const [notSaved, setNotSaved] = useState<string>()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  // Decided once, so the card does not jump down the page while it is being used.
  const [gapsFirst, setGapsFirst] = useState<boolean>()

  const take = useCallback((next: MoneyYearData) => {
    setData(next)
    setGapsFirst((was) => was ?? next.fill.belanja.length > 0)
  }, [])
  const load = useCallback(() => {
    return api<MoneyYearData>('money-year', { year }).then(take).catch((reason: Error) => setError(reason.message))
  }, [year, take])
  useEffect(() => void load(), [load])

  if (error) return <Card className="text-sm text-zinc-300">Could not load: {error}</Card>
  if (!data) return <p className="text-sm text-zinc-500">Loading…</p>

  const { spending: s, note } = data
  const something = s.known_months > 0
  const save = async (body: object) => {
    try {
      take(await api<MoneyYearData>('money-year', { method: 'PUT', year, body: { ...body, version: data.version } }))
      setNotSaved(undefined)
      return true
    } catch (reason) {
      setNotSaved((reason as Error).message)
      return false
    }
  }
  const fold = (id: string, start = false) => ({ id, open: open[id] ?? start, onToggle: () => setOpen({ ...open, [id]: !(open[id] ?? start) }) })
  const showNote = note.can_write || note.sealed_on !== null
  // Claude's suggestion, else the kind the same shop has elsewhere.
  const suggested = s.unmatched.map((u) => ({ merchant: u.merchant, category: data.card?.view?.shops.find((x) => x.merchant === u.merchant || u.merchants.includes(x.merchant))?.category ?? u.suggested }))
  // While “other” hides this much, sorting it is the first thing to do for the table above it.
  const hidden = (s.categories.find((c) => c.category === 'other')?.share_pct ?? 0) >= SORT_FROM_PCT
  const ready = suggested.filter((x) => x.category).length
  const gaps = (
    <Fold {...fold('gaps', gapsFirst && s.known_months < 6)} title="Fill in the gaps" icon="transactions" summary={data.fill.belanja.length > 0 ? 'Older months can be added' : undefined}>
      <FillGaps fill={data.fill} from={s.belanja_from} onDone={() => void load()} />
    </Fold>
  )

  return (
    <>
      <YearPicker year={year} now={data.now} choices={data.years.map((y) => ({ year: y, done: 0, total: 0 }))} onChange={(next) => { window.location.hash = `#/money-year/${next}` }} />
      {note.from_last_year && <OpenedNote note={note.from_last_year} />}

      {something ? (
        <>
          <Answer data={data} onMissing={() => { setOpen({ ...open, missing: true }); requestAnimationFrame(() => document.getElementById('missing')?.scrollIntoView({ block: 'start' })) }} />
          <div className="mt-6">
            <Months spending={s} turns={data.card?.view?.turns ?? []} onReview={data.on_review} today={data.today} />
          </div>
        </>
      ) : (
        <div>
          {year === data.now && Number(data.today.slice(5, 7)) <= 2 && <h1 className="mb-2 text-2xl font-semibold text-zinc-100">{year} has just begun.</h1>}
          <p className="text-sm text-zinc-400">
            Nothing you bought in {year} is recorded yet.{data.fill.belanja.length > 0 && ' Bring in what there is below.'}
            {year === data.now && data.years.includes(year - 1) && <> <a href={`#/money-year/${year - 1}`} className="text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-zinc-100">See what {year - 1} was spent on</a></>}
          </p>
        </div>
      )}
      {gapsFirst && gaps}
      {something && (data.card ? (
        <YearVerdict card={data.card} onRefreshed={() => void load()} />
      ) : (
        <Section title="Claude’s view" icon="ai"><p className="text-sm text-zinc-500">Claude can look back once a month of {year} is closed on Review.</p></Section>
      ))}
      {s.cards && (
        <Section title="Your cards" icon="cards" label="Your cards" aside={count(s.cards.statements, 'statement')}>
          <CardsTable cards={s.cards} />
        </Section>
      )}
      {s.missing && (
        <Fold {...fold('missing')} title="On your cards, not in Belanja" icon="flags" summary={`${count(s.missing.list.length, 'charge')} · ${rm(s.missing.total_sen)}`}>
          <Missing missing={s.missing} />
        </Fold>
      )}

      {something && (
        <>
          <Section title="Where it went" icon="budget" label="Where it went" aside={count(s.purchases, 'purchase')}>
            <KindsTable spending={s} />
            {s.shops.most_money.length > 0 && <ShopsList shops={s.shops} />}
          </Section>
          {s.unmatched.length > 0 && (
            <Fold {...fold('shops', hidden)} title="Shops filed as other" icon="flags" summary={`${count(s.unmatched.length, 'shop')} · ${rm(s.unmatched.reduce((sum, u) => sum + u.total_sen, 0))}${ready > 0 ? ` · ${ready} with a suggestion` : ''}`}>
              <ShopSorter key={data.rules_version} month={{ unmatched_merchants: s.unmatched }} suggested={suggested} version={data.rules_version} onSaved={load} />
            </Fold>
          )}

          <Section title="The year in squares" icon="calendar" label="The year in squares">
            <Squares days={s.days} year={year} />
          </Section>

          <Section title="What it says about you" icon="about" label="What it says about you">
            {data.about_you.length > 0 && <AboutYou lenses={data.about_you} />}
            <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
              <FunFacts facts={s.awards} title={`Awards of ${year}`} />
              {data.score && <Card className="p-5"><h2 className="mb-1 text-xs uppercase tracking-wider text-zinc-500">Year score</h2><YearScoreCard view={data.score} /></Card>}
            </div>
          </Section>

          <div className={showNote ? 'lg:grid lg:grid-cols-2 lg:gap-8' : ''}>
            {s.biggest.length > 0 && (
              <Section title="Worth it?" icon="goals" label="Worth it?" aside="Your biggest buys">
                <WorthIt buys={s.biggest} answers={data.worth} onAnswer={(key, worth_it) => void save({ worth: { key, worth_it } })} />
              </Section>
            )}
            {showNote && (
              <Section title={`A note to ${year + 1}`} icon="notes" label={`A note to ${year + 1}`}>
                <YearNote year={year} sealedOn={note.sealed_on} canWrite={note.can_write && !demo} onSave={(text) => save({ note: text })} />
              </Section>
            )}
          </div>
          {notSaved && <p role="alert" className="mt-3 text-sm text-zinc-200">Not saved: {notSaved}</p>}
        </>
      )}

      {!gapsFirst && (something || data.fill.belanja.length > 0 || data.fill.statements.length > 0) && gaps}
      {something && <Fold {...fold('how')} title="How this is counted"><HowCounted s={s} /></Fold>}
      {data.problems.length > 0 && <p className="mt-6 text-xs text-zinc-500">{data.problems.join(' ')}</p>}
    </>
  )
}
