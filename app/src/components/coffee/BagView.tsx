/** One bag: what it was like, how to brew it, and what it cost. */
import { useState } from 'react'
import { cleanLink, MOST_COFFEE, type Bag, type CoffeeSettings } from '../../../../domains/life/coffee-schemas.ts'
import { cupsIn, finished, gramsPerCupOf, judged, lastPaid, notFinished, notOpened, opened, per100gSen, perCupSen, stateOf } from '../../../../domains/life/coffee.ts'
import { demo } from '../../api.ts'
import { amount, field, quiet, secondary, show, toggleOff, toggleOn } from '../../form.ts'
import { monthLabel, rm, shortDate } from '../../format.ts'
import { LARGE } from '../life/Theme.tsx'
import { MoneyInput } from '../MoneyInput.tsx'
import { PageFooter, PageHeader } from '../Page.tsx'
import { Tap } from '../Tap.tsx'
import { Section } from '../ui.tsx'
import { Brews } from './Brews.tsx'
import { LabelPart } from './LabelPart.tsx'
import { Day, Line, Named } from '../fields.tsx'
import { Judge, stateWords, Tastes } from './parts.tsx'

type Edit = (change: (bag: Bag) => Bag) => void
const drop = <K extends keyof Bag>(bag: Bag, ...keys: K[]): Bag => {
  const next = { ...bag }
  for (const key of keys) delete next[key]
  return next
}

/** Typed amounts are kept on leaving the field, and only when they can be read. */
function Price({ bag, edit }: { bag: Bag; edit: Edit }) {
  const [text, setText] = useState(show(bag.price_rm))
  const [problem, setProblem] = useState<string>()
  const keep = () => {
    try {
      const value = amount(text, 'Price')
      if (value !== undefined && (value === 0 || value > MOST_COFFEE.rm)) throw new Error(value === 0 ? 'Leave it empty if you do not know it, or tap It was a gift.' : 'That is too large.')
      setProblem(undefined)
      const rounded = value === undefined ? undefined : Math.round(value * 100) / 100
      if (rounded !== bag.price_rm) edit((b) => (rounded === undefined ? drop(b, 'price_rm') : { ...drop(b, 'gift'), price_rm: rounded }))
    } catch (error) {
      setProblem((error as Error).message)
    }
  }
  return (
    <Named label="Price, delivery included">
      <span onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') keep() }}><MoneyInput label="Price, delivery included" value={text} onChange={setText} className="w-full" placeholder="0.00" /></span>
      {problem && <span role="alert" className="mt-1 block text-xs text-amber-400">{problem}</span>}
    </Named>
  )
}

function Grams({ bag, edit }: { bag: Bag; edit: Edit }) {
  const [text, setText] = useState(String(bag.grams))
  const keep = () => {
    const value = Number(text.trim())
    if (text.trim() && Number.isFinite(value) && value > 0 && value <= MOST_COFFEE.grams) { if (value !== bag.grams) edit((b) => ({ ...b, grams: value })) }
    else setText(String(bag.grams))
  }
  return <Named label="Grams"><input aria-label="Grams" inputMode="decimal" className={`${field} w-full tabular-nums`} value={text} onChange={(e) => setText(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') keep() }} /></Named>
}

function Bought({ bag, bags, today, edit }: { bag: Bag; bags: Bag[]; today: string; edit: Edit }) {
  // Open until it says where it was bought, as that is asked nowhere else.
  const [open, setOpen] = useState(!demo && !bag.shop)
  const [badLink, setBadLink] = useState(false)
  const last = bag.price_rm === undefined && !bag.gift ? lastPaid(bag, bags) : null
  const latestDay = bag.opened_on ?? bag.finished_on ?? today
  const shops = [...new Map(bags.flatMap((b) => (b.shop && b.shop !== bag.shop ? [[b.shop, b.where] as const] : []))).entries()].slice(0, 4)
  return (
    <Section title="Bought" icon="cards" label="Bought" aside={!demo && <button type="button" className={quiet} onClick={() => setOpen(!open)}>{open ? 'Done' : 'Edit'}</button>}>
      {open ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Price key={`${bag.price_rm}-${bag.gift}`} bag={bag} edit={edit} />
          <Grams key={bag.grams} bag={bag} edit={edit} />
          <p className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 sm:col-span-2">
            <button type="button" aria-pressed={bag.gift === true} className={bag.gift ? toggleOn : toggleOff} onClick={() => edit((b) => (b.gift ? drop(b, 'gift') : { ...drop(b, 'price_rm'), gift: true }))}>It was a gift</button>
            {last && <span>{rm(Math.round(last.price_rm! * 100))} for {last.grams} g in {monthLabel(last.bought_on.slice(0, 7))}</span>}
          </p>
          <div>
            <Line label="Shop" value={bag.shop} onSave={(v) => edit((b) => (v ? { ...b, shop: v } : drop(b, 'shop')))} />
            {shops.length > 0 && <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">{shops.map(([shop, where]) => <button key={shop} type="button" className={quiet} onClick={() => edit((b) => ({ ...b, shop, ...(where ? { where } : {}) }))}>{shop}</button>)}</p>}
          </div>
          <Named label="Where">
            <span role="group" aria-label="Where" className="flex gap-1.5 py-1">
              {(['online', 'shop'] as const).map((w) => <button key={w} type="button" aria-pressed={bag.where === w} className={bag.where === w ? toggleOn : toggleOff} onClick={() => edit((b) => (b.where === w ? drop(b, 'where') : { ...b, where: w }))}>{w === 'online' ? 'Online' : 'In a shop'}</button>)}
            </span>
          </Named>
          <Day label="Bought on" value={bag.bought_on} most={latestDay} onSave={(d) => { if (d) edit((b) => ({ ...b, bought_on: d })) }} />
          <div>
            <Line label="Link" placeholder="https://" most={2000} value={bag.link} onSave={(v) => { const link = v && cleanLink(v); setBadLink(Boolean(v && !link)); if (!v) edit((b) => drop(b, 'link')); else if (link) edit((b) => ({ ...b, link })) }} />
            {badLink && <span role="alert" className="mt-1 block text-xs text-amber-400">That is not a web address.</span>}
          </div>
        </div>
      ) : (
        <p className="text-sm text-zinc-300">
          {bag.gift ? 'A gift' : bag.price_rm === undefined ? 'No price yet' : rm(Math.round(bag.price_rm * 100))} · {shortDate(bag.bought_on)}{bag.shop && ` · ${bag.shop}`}{bag.where && ` · ${bag.where === 'online' ? 'online' : 'in a shop'}`}
          {bag.link && <> · <a href={bag.link} target="_blank" rel="noopener noreferrer" className="text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-white">Open the link</a></>}
        </p>
      )}
    </Section>
  )
}

export function BagView({ bag, bags, settings, today, edit, onAgain, onDelete }: {
  bag: Bag; bags: Bag[]; settings: CoffeeSettings; today: string; edit: Edit; onAgain: () => void; onDelete: () => void
}) {
  const state = stateOf(bag)
  const perCup = gramsPerCupOf(bag, settings, today)
  const a100 = per100gSen(bag)
  const verdict = bag.verdict
  return (
    <>
      <PageHeader>
        <a href="#/coffee" className="mb-4 inline-block text-sm text-zinc-400 hover:text-zinc-100">← Coffee</a>
        <p className="mb-1 text-sm text-zinc-400">{[bag.roaster, stateWords(bag, today)].filter(Boolean).join(' · ')}</p>
        <h1>{demo ? <span className={LARGE}>{bag.name}</span> : <Tap label="Rename this coffee" value={bag.name} shown={bag.name} most={MOST_COFFEE.line} className={LARGE} onSave={(name) => edit((b) => ({ ...b, name }))} />}</h1>
        <p className="mt-3 max-w-3xl text-sm text-zinc-400">
          {bag.grams} g, about {cupsIn(bag.grams, perCup)} cups at {perCup} g. {a100 === null ? (bag.gift ? 'A gift.' : 'No price yet.') : `${rm(a100)} per 100 g, about ${rm(perCupSen(bag, perCup))} a cup.`}
        </p>
        {!demo && (
          <div className="mt-5 flex flex-wrap items-center gap-5">
            {state === 'closed' && <button type="button" className={secondary} onClick={() => edit((b) => opened(b, today))}>Open it</button>}
            {state !== 'finished' && <button type="button" className={state === 'open' ? secondary : quiet} onClick={() => edit((b) => finished(b, settings, today))}>{state === 'open' ? 'Finished' : 'Already finished'}</button>}
            {state === 'open' && <button type="button" className={quiet} onClick={() => edit(notOpened)}>Not opened yet</button>}
            {state === 'finished' && <button type="button" className={quiet} onClick={() => edit(notFinished)}>Not finished after all</button>}
          </div>
        )}
        {!demo && state !== 'closed' && (
          <div className="mt-4 flex flex-wrap gap-4">
            {bag.opened_on && <Day label="Opened on" value={bag.opened_on} least={bag.bought_on} most={bag.finished_on ?? today} onSave={(d) => { if (d) edit((b) => ({ ...b, opened_on: d })) }} />}
            {bag.finished_on && <Day label="Finished on" value={bag.finished_on} least={bag.opened_on ?? bag.bought_on} most={today} onSave={(d) => { if (d) edit((b) => finished(b, settings, d)) }} />}
          </div>
        )}
      </PageHeader>

      {state !== 'closed' && (
        <>
          <Section first title="What you thought" icon="idea" label="What you thought">
            <div className="space-y-4">
              <Judge kind="bag" name={bag.name} answer={verdict?.answer} onTap={(a) => edit((b) => judged(b, a, today))} />
              <Tastes tastes={bag.tastes ?? []} onChange={(tastes) => edit((b) => (tastes.length ? { ...b, tastes } : drop(b, 'tastes')))} />
              {verdict && <Line label="Why?" hideLabel placeholder="Why?" most={MOST_COFFEE.note} value={verdict.why} onSave={(why) => edit((b) => { if (!b.verdict) return b; const next = { ...b.verdict }; if (why) next.why = why; else delete next.why; return { ...b, verdict: next } })} />}
            </div>
          </Section>
          <Brews bag={bag} bags={bags} today={today} perCup={perCup} onChange={edit} />
        </>
      )}
      <LabelPart bag={bag} today={today} edit={edit} />
      <Bought bag={bag} bags={bags} today={today} edit={edit} />

      {!demo && (
        <PageFooter>
          <div className="flex flex-wrap justify-between gap-5">
            <button type="button" className={quiet} onClick={onAgain}>I bought it again</button>
            <button type="button" className={quiet} onClick={() => { if (window.confirm(`Delete ${bag.name}? A copy stays in your history folder.`)) onDelete() }}>Delete this bag</button>
          </div>
        </PageFooter>
      )}
    </>
  )
}
