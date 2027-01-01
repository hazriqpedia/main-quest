/** The bags at home. Finished ones are one closed line, as they need nothing. */
import { useState } from 'react'
import { ANSWERS, GRAMS_PER_CUP, type Answer, type Bag, type CoffeeSettings } from '../../../../domains/life/coffee-schemas.ts'
import { atHome, cupsIn, finished, finishedBags, gramsPerCupOf, gramsPerCupOn, judged, notFinished, notOpened, opened, per100gSen, stateOf } from '../../../../domains/life/coffee.ts'
import { demo } from '../../api.ts'
import { quiet, secondary } from '../../form.ts'
import { rm } from '../../format.ts'
import { Tap } from '../Tap.tsx'
import { Section } from '../ui.tsx'
import { answerWords, Judge, stateWords } from './parts.tsx'

/** Fewer finished bags than this are seen at a glance, so nothing to choose is shown. */
const SORT_FROM = 6

const priceWords = (bag: Bag) => (bag.gift ? 'A gift' : bag.price_rm === undefined ? 'No price yet' : rm(per100gSen(bag)))

export function BagList({ bags, settings, today, past, onPast, onChange, onGrams }: {
  bags: Bag[]
  settings: CoffeeSettings | null
  today: string
  /** Whether Finished is open: kept by the page, so coming back from a bag finds it as it was. */
  past: boolean
  onPast: (open: boolean) => void
  onChange: (id: string, change: (bag: Bag) => Bag) => void
  onGrams: (grams: number) => void
}) {
  /** Ticked just now: it stays where it was, so a slip can be undone and it can be judged. */
  const [just, setJust] = useState<string[]>([])
  const [show, setShow] = useState<Answer | 'all'>('all')
  const [by, setBy] = useState<'newest' | 'cheapest'>('newest')
  const [said, setSaid] = useState<string>()
  const use = settings ?? { schema_version: 1, grams_per_cup: [] }
  const perCup = gramsPerCupOn(use, today)
  const here = atHome(bags.map((b) => (just.includes(b.id) ? notFinished(b) : b))).map((b) => bags.find((x) => x.id === b.id)!)
  const done = finishedBags(bags, by).filter((b) => !just.includes(b.id))
  const many = done.length >= SORT_FROM
  const shown = many && show !== 'all' ? done.filter((b) => b.verdict?.answer === show) : done
  const pick = (on: boolean) => `cursor-pointer ${on ? 'text-zinc-100' : 'text-zinc-500 hover:text-zinc-200'}`

  return (
    <>
      <Section
        first title="Your bags" icon="bag" label="Your bags"
        aside={settings && (
          <Tap label="Change the grams in a cup" value={String(perCup)} shown={`${perCup} g a cup`} most={5} className="w-24 text-right text-xs text-zinc-400" onSave={(text) => {
            const grams = Number(text.replace(/\s*g$/i, ''))
            const fits = Number.isFinite(grams) && grams >= GRAMS_PER_CUP.least && grams <= GRAMS_PER_CUP.most
            setSaid(fits ? 'From today. Finished bags keep their count.' : `Between ${GRAMS_PER_CUP.least} and ${GRAMS_PER_CUP.most} g.`)
            if (fits && !demo) onGrams(Math.round(grams * 10) / 10)
          }} />
        )}
      >
        {said && <p role="status" className="mb-2 text-right text-xs text-zinc-400">{said}</p>}
        {here.length === 0 && <p className="py-2 text-sm text-zinc-500">{bags.length ? 'No bag at home now.' : 'No bags yet. Add one above, opened or not.'}</p>}
        <ul className="divide-y divide-zinc-800">
          {here.map((bag) => {
            const state = stateOf(bag)
            return (
              <li key={bag.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
                <a href={`#/coffee/${bag.id}`} className="min-w-0 flex-1 hover:text-white">
                  <span className="mr-3 text-zinc-100">{bag.name}</span>
                  <span className="text-xs text-zinc-400">{bag.grams} g · about {cupsIn(bag.grams, gramsPerCupOf(bag, use, today))} cups · {priceWords(bag)}{bag.price_rm !== undefined && ' per 100 g'}</span>
                </a>
                <span className="text-xs text-zinc-400">{stateWords(bag, today)}</span>
                {!demo && state === 'closed' && <button type="button" aria-label={`Open ${bag.name}`} className={secondary} onClick={() => onChange(bag.id, (b) => opened(b, today))}>Open it</button>}
                {!demo && state === 'open' && <a href={`#/coffee/${bag.id}/brew`} aria-label={`Add a brew of ${bag.name}`} className={quiet}>+ Brew</a>}
                {!demo && state === 'open' && bag.opened_on === today && <button type="button" aria-label={`${bag.name} is not opened yet`} className={quiet} onClick={() => onChange(bag.id, notOpened)}>Undo</button>}
                {!demo && state === 'open' && (
                  <label className="flex cursor-pointer items-center gap-2 text-zinc-300">
                    <input type="checkbox" aria-label={`Finished ${bag.name}`} className="size-4 cursor-pointer accent-zinc-100" checked={false} onChange={() => { setJust((j) => [...j, bag.id]); onChange(bag.id, (b) => finished(b, use, today)) }} />
                    Finished
                  </label>
                )}
                {state === 'finished' && (
                  <>
                    <button type="button" aria-label={`${bag.name} is not finished`} className={quiet} onClick={() => { setJust((j) => j.filter((id) => id !== bag.id)); onChange(bag.id, notFinished) }}>Undo</button>
                    <Judge kind="bag" name={bag.name} answer={bag.verdict?.answer} onTap={(a) => onChange(bag.id, (b) => judged(b, a, today))} />
                  </>
                )}
              </li>
            )
          })}
        </ul>
      </Section>

      {done.length > 0 && (
        <details className="mt-3 border-t border-zinc-800/50 pt-3" open={past} onToggle={(e) => onPast(e.currentTarget.open)}>
          <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-100">Finished <span className="text-zinc-500">· {done.length === 1 ? '1 bag' : `${done.length} bags`}</span></summary>
          <div className="flex flex-wrap justify-end gap-x-6 gap-y-1 pt-3 text-xs text-zinc-500">
            {many && (
              <>
                <span role="group" aria-label="Show bags" className="mr-auto flex gap-3">
                  {(['all', ...ANSWERS] as const).map((a) => <button key={a} type="button" aria-pressed={show === a} className={pick(show === a)} onClick={() => setShow(a)}>{a === 'all' ? 'All' : answerWords('bag', a)}</button>)}
                </span>
                <span role="group" aria-label="Order" className="flex gap-3">
                  <button type="button" aria-pressed={by === 'newest'} className={pick(by === 'newest')} onClick={() => setBy('newest')}>Newest</button>
                  <button type="button" aria-pressed={by === 'cheapest'} className={pick(by === 'cheapest')} onClick={() => setBy('cheapest')}>Cheapest</button>
                </span>
              </>
            )}
            <span>RM per 100 g</span>
          </div>
          <ul className="divide-y divide-zinc-800">
            {shown.map((bag) => (
              <li key={bag.id}>
                <a href={`#/coffee/${bag.id}`} className="grid grid-cols-[minmax(0,1fr)_8rem_7rem_6rem] items-baseline gap-x-4 py-3 text-sm hover:bg-zinc-900/50">
                  <span className="min-w-0"><span className="mr-3 text-zinc-100">{bag.name}</span><span className="text-xs text-zinc-400">{[bag.tastes?.join(', '), bag.verdict?.why].filter(Boolean).join(' · ')}</span></span>
                  <span className="text-right text-xs text-zinc-400">{stateWords(bag, today)}</span>
                  <span className="text-right tabular-nums text-zinc-300">{priceWords(bag)}{bag.price_rm !== undefined && <span className="sr-only"> per 100 g</span>}</span>
                  <span className="text-zinc-300">{bag.verdict ? answerWords('bag', bag.verdict.answer) : <span className="text-zinc-500">Not said yet</span>}</span>
                </a>
              </li>
            ))}
          </ul>
          {shown.length === 0 && <p className="py-2 text-sm text-zinc-500">None of these.</p>}
        </details>
      )}
    </>
  )
}
