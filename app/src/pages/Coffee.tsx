/** Coffee, on one page: add a bag or a café cup, the bags at home, then the cups. One bag has a page of its own. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Bag, Cafes, CoffeeSettings } from '../../../domains/life/coffee-schemas.ts'
import { atHome, cheapestAgain, gramsPerCupOn, per100gSen, perCupSen, sameAgain, withGramsPerCup } from '../../../domains/life/coffee.ts'
import type { CoffeeData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { AddCoffee, type Kind, type NewBag } from '../components/coffee/AddCoffee.tsx'
import { BagList } from '../components/coffee/BagList.tsx'
import { BagView } from '../components/coffee/BagView.tsx'
import { CafeCups } from '../components/coffee/CafeCups.tsx'
import { LARGE } from '../components/life/Theme.tsx'
import { PageHeader } from '../components/Page.tsx'
import { SaveStatus } from '../components/SaveStatus.tsx'
import { letterId } from '../form.ts'
import { monthLabel, rm } from '../format.ts'
import { useAutosave } from '../useAutosave.ts'

interface Shown { bags: Bag[]; cafes: Cafes | null; settings: CoffeeSettings | null; unreadable: string[] }
const NO_SETTINGS: CoffeeSettings = { schema_version: 1, grams_per_cup: [] }
/** Where each file is saved: two that there is one of, and a bag by its id. */
const addressOf = (key: string) => (key === 'cafes' ? 'coffee-cafes' : key === 'settings' ? 'coffee-settings' : 'coffee-bag')

export function Coffee({ at, today }: { at: string | undefined; today: string }) {
  const [data, setData] = useState<Shown>()
  const [message, setMessage] = useState<string>()
  const [kind, setKind] = useState<Kind>()
  const [past, setPast] = useState(false)
  /** The same as `data`, and never a step behind: two changes can come from one tap. */
  const latest = useRef<Shown>(undefined)
  /** Each file as this page last saw it, so it cannot write over a change made elsewhere. */
  const versions = useRef(new Map<string, string | null>())
  /** Changed and not saved yet. More than one bag can be waiting. */
  const waiting = useRef(new Map<string, Bag | Cafes | CoffeeSettings>())

  const put = useCallback((next: Shown) => {
    latest.current = next
    setData(next)
  }, [])
  const show = useCallback((read: CoffeeData) => {
    versions.current = new Map<string, string | null>([...read.bags.map((b) => [b.bag.id, b.version] as const), ['cafes', read.cafes?.version ?? null], ['settings', read.settings?.version ?? null]])
    put({ bags: read.bags.map((b) => b.bag), cafes: read.cafes?.value ?? null, settings: read.settings?.value ?? null, unreadable: read.unreadable })
  }, [put])
  useEffect(() => {
    api<CoffeeData>('coffee').then(show).catch((error: Error) => setMessage(error.message))
  }, [show])

  const write = useCallback(async (key: string, value: Bag | Cafes | CoffeeSettings) => {
    const { version } = await api<{ version: string }>(addressOf(key), { method: 'PUT', body: { value, version: versions.current.get(key) ?? null } })
    versions.current.set(key, version)
  }, [])
  const { status, queue, flush } = useAutosave<null>(async () => {
    // Each file on its own: one that is refused must not hold back the others.
    let refused: unknown
    for (const [key, value] of [...waiting.current]) {
      try {
        await write(key, value)
        if (waiting.current.get(key) === value) waiting.current.delete(key)
      } catch (error) {
        refused ??= error
      }
    }
    if (refused) throw refused
  })
  const keep = (key: string, value: Bag | Cafes | CoffeeSettings) => {
    if (demo) return
    waiting.current.set(key, value)
    queue(null)
  }

  const changeBag = (id: string, change: (bag: Bag) => Bag) => {
    const now = latest.current!
    const before = now.bags.find((b) => b.id === id)
    if (!before) return
    const bag = change(before)
    put({ ...now, bags: now.bags.map((b) => (b.id === id ? bag : b)) })
    keep(id, bag)
  }
  const changeCafes = (change: (cafes: Cafes) => Cafes) => {
    const now = latest.current!
    if (!now.cafes) return
    const cafes = change(now.cafes)
    put({ ...now, cafes })
    keep('cafes', cafes)
  }
  const changeGrams = (grams: number) => {
    const now = latest.current!
    if (!now.settings) return
    const settings = withGramsPerCup(now.settings, grams, today)
    put({ ...now, settings })
    keep('settings', settings)
  }

  const start = async (bag: Bag) => {
    try {
      await write(bag.id, bag)
      setMessage(undefined)
      put({ ...latest.current!, bags: [...latest.current!.bags, bag] })
      window.location.hash = `#/coffee/${bag.id}`
    } catch (error) {
      setMessage((error as Error).message)
    }
  }
  const add = ({ name, grams, price_rm, bought_on, same }: NewBag) => {
    const base: Bag = same ? sameAgain(same, letterId('b'), bought_on) : { schema_version: 1, id: letterId('b'), coffee_id: letterId('c'), name, grams, bought_on, brews: [] }
    void start({ ...base, grams, ...(price_rm ? { price_rm: Math.round(price_rm * 100) / 100 } : {}) })
  }
  const remove = async (id: string) => {
    try {
      if (!(await flush())) return
      show(await api<CoffeeData>('coffee-bag-remove', { method: 'POST', body: { id, version: versions.current.get(id) ?? null } }))
      setMessage(undefined)
      window.location.hash = '#/coffee'
    } catch (error) {
      setMessage((error as Error).message)
    }
  }

  if (!data) return <p role={message ? 'alert' : undefined} className="text-sm text-zinc-500">{message ?? 'Loading…'}</p>
  const open = at === undefined ? undefined : data.bags.find((b) => b.id === at)
  const settings = data.settings ?? NO_SETTINGS
  const perCup = gramsPerCupOn(settings, today)
  const best = cheapestAgain(data.bags, today)
  // With a bag at home the next thing to write down is most likely a cup. What was chosen last stays.
  const adding = kind ?? (atHome(data.bags).length ? 'cup' : 'bag')
  return (
    <>
      {message && <p role="alert" className="mb-4 text-sm text-zinc-300">{message}</p>}
      {data.unreadable.length > 0 && <p className="mb-5 text-sm text-zinc-300">Could not be read, and nothing was changed in {data.unreadable.length === 1 ? 'it' : 'them'}: {data.unreadable.join(', ')}</p>}
      {open ? (
        <BagView key={open.id} bag={open} bags={data.bags} settings={settings} today={today} edit={(change) => changeBag(open.id, change)} onAgain={() => void start(sameAgain(open, letterId('b'), today))} onDelete={() => void remove(open.id)} />
      ) : at !== undefined ? (
        <p className="text-sm text-zinc-400">That bag is not here. It may have been deleted. <a href="#/coffee" className="text-zinc-200 underline underline-offset-4">All your coffee</a></p>
      ) : (
        <>
          <PageHeader>
            {best && <p className="mb-1 text-sm text-zinc-400">{best.of > 1 ? 'Cheapest you would buy again' : 'The one you would buy again'}</p>}
            <h1 className={LARGE}>{best ? <a href={`#/coffee/${best.bag.id}`} className="hover:text-white">{best.bag.name}</a> : 'Coffee'}</h1>
            <p className="mt-3 max-w-3xl text-sm text-zinc-400">
              {best
                ? `${rm(per100gSen(best.bag))} per 100 g, about ${rm(perCupSen(best.bag, perCup))} a cup at ${perCup} g. Bought ${monthLabel(best.bag.bought_on.slice(0, 7))}${best.old ? ', so the price may have changed' : ''}.`
                : 'Finish a bag and say if you would buy it again. The cheapest one shows here.'}
            </p>
          </PageHeader>
          {demo ? <p className="mb-10 text-sm text-zinc-500">Open your own data to add coffee.</p> : <AddCoffee kind={adding} onKind={setKind} bags={data.bags} cafes={data.cafes} today={today} onBag={(bag) => { setKind('bag'); add(bag) }} onCafes={changeCafes} />}
          <BagList bags={data.bags} settings={data.settings} today={today} past={past} onPast={setPast} onChange={changeBag} onGrams={changeGrams} />
          {data.cafes && <CafeCups cafes={data.cafes} today={today} onChange={changeCafes} />}
        </>
      )}
      <SaveStatus status={status} />
    </>
  )
}
