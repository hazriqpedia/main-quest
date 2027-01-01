/** Things, on one page: what is to be bought, then what is owned. Never part of spending. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Thing, Things as ThingsValue } from '../../../domains/money/things-schemas.ts'
import { boughtIn, bought, laterToBuy, owned, recent, stillToBuy, toBuy, toBuyAgain, waiting, type Waiting } from '../../../domains/money/things.ts'
import type { ThingsData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { CardLabel } from '../components/CardLabel.tsx'
import { LARGE } from '../components/life/Theme.tsx'
import { PageFooter, PageHeader } from '../components/Page.tsx'
import { SaveStatus } from '../components/SaveStatus.tsx'
import { AddThing } from '../components/things/AddThing.tsx'
import { priceOf } from '../components/things/parts.tsx'
import { JustBought, OwnedRow, PlannedRow, type RowProps } from '../components/things/Rows.tsx'
import { Card, Section } from '../components/ui.tsx'
import { quiet } from '../form.ts'
import { shortDate } from '../format.ts'
import { useAutosave } from '../useAutosave.ts'

const count = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'}`

function asks(w: Waiting): string {
  if (w.kind === 'ending') return w.days === 0 ? 'Warranty ends today' : `Warranty ends in ${w.days} ${w.days === 1 ? 'day' : 'days'}`
  return w.kind === 'warranty' ? 'Say how long the warranty is' : 'Do you have the receipt?'
}

export function Things({ at, today }: { at: string | undefined; today: string }) {
  const [file, setFile] = useState<ThingsValue>()
  const [message, setMessage] = useState<string>()
  const [open, setOpen] = useState(at)
  const [adding, setAdding] = useState(false)
  /** The one whose fields are to be filled in next, so it opens ready to type. */
  const [editing, setEditing] = useState<string>()
  /** Ticked just now, as each was before, so it can be undone. */
  const [just, setJust] = useState<Thing[]>([])
  const [said, setSaid] = useState('')
  /** The same as `file`, and never a step behind: two changes can come from one tap. */
  const latest = useRef<ThingsValue>(undefined)
  const version = useRef<string | null>(null)

  const put = useCallback((next: ThingsValue) => {
    latest.current = next
    setFile(next)
  }, [])
  useEffect(() => {
    api<ThingsData>('things')
      .then((read) => {
        version.current = read.version
        if (read.value) put(read.value)
        else setMessage('things/things.json could not be read, and nothing was changed in it.')
      })
      .catch((error: Error) => setMessage(error.message))
  }, [put])
  // A link from the Dashboard or from the list above opens its thing.
  const [named, setNamed] = useState(at)
  if (named !== at) {
    setNamed(at)
    setOpen(at)
  }
  const loaded = file !== undefined
  useEffect(() => {
    if (at && loaded) document.getElementById(at)?.scrollIntoView?.({ block: 'center' })
  }, [at, loaded])

  const { status, queue, flush } = useAutosave<null>(async () => {
    const sent = await api<{ version: string }>('things', { method: 'PUT', body: { value: latest.current, version: version.current } })
    version.current = sent.version
  })
  const keep = (things: Thing[]) => {
    if (demo) return
    put({ schema_version: 1, things })
    queue(null)
  }
  const change = (next: Thing) => keep(latest.current!.things.map((t) => (t.id === next.id ? next : t)))
  const remove = (id: string) => { keep(latest.current!.things.filter((t) => t.id !== id)); void flush() }
  const add = (thing: Thing) => {
    keep([...latest.current!.things, thing])
    setAdding(false)
    // Something already owned has more to write down, so it opens.
    if (thing.state === 'owned') {
      setOpen(thing.id)
      setEditing(thing.id)
    }
    setSaid(`${thing.name} is added.`)
    void flush()
  }
  const buy = (thing: Thing) => {
    setJust((j) => [...j, thing])
    change(bought(thing, today))
    setSaid(`${thing.name} is yours.`)
    void flush()
  }
  const undo = (before: Thing) => {
    setJust((j) => j.filter((t) => t.id !== before.id))
    change(before)
    setSaid(`${before.name} is back on the list.`)
    void flush()
  }

  if (!file) return <p role={message ? 'alert' : undefined} className="text-sm text-zinc-500">{message ?? 'Loading…'}</p>

  const { things } = file
  const year = Number(today.slice(0, 4))
  const ticked = new Map(just.map((before) => [before.id, before]))
  // A row ticked just now keeps its place in the list.
  const asBefore = things.map((t) => ticked.get(t.id) ?? t)
  const now = (t: Thing) => things.find((x) => x.id === t.id)!
  const list = toBuy(asBefore, year).map(now)
  const later = laterToBuy(asBefore, year).map(now)
  const mine = owned(things).filter((t) => !ticked.has(t.id))
  const fresh = mine.filter((t) => recent(t, year))
  const older = mine.filter((t) => !recent(t, year))
  const let_go = things.filter((t) => t.state === 'dropped')
  // One question for each thing, the most pressing first. The next shows once it is answered.
  const ask = waiting(things, today)
    .filter((w) => !ticked.has(w.thing.id))
    .filter((w, i, all) => all.findIndex((other) => other.thing.id === w.thing.id) === i)

  const left = stillToBuy(things, year)
  const had = boughtIn(things, year)
  const large = things.length === 0 ? 'Things' : left.count === 0 ? `Nothing left to buy in ${year}` : left.sen === null ? count(left.count) : priceOf(left.sen / 100)
  const sentence = things.length === 0
    ? 'What do you plan to buy this year? Add it with its price and link. Tick it once it is yours.'
    : [
        left.sen !== null && left.unpriced > 0 ? `${left.unpriced === 1 ? 'One has' : `${left.unpriced} have`} no price yet, so it will be more.` : '',
        had.count === 0 ? '' : had.sen === null ? `${count(had.count)} bought this year.` : had.unpriced ? `${priceOf(had.sen / 100)} paid for ${had.count - had.unpriced} of ${count(had.count)} bought this year.` : `${priceOf(had.sen / 100)} paid for ${count(had.count)} bought this year.`,
      ].filter(Boolean).join(' ')

  const moreAbout = (id: string) => {
    setJust((j) => j.filter((t) => t.id !== id))
    setOpen(id)
    setEditing(id)
  }

  const row = (thing: Thing): RowProps => ({
    thing,
    today,
    open: open === thing.id,
    onOpen: () => setOpen(open === thing.id ? undefined : thing.id),
    onChange: change,
    onRemove: () => remove(thing.id),
  })
  const planned = (thing: Thing) => {
    const before = ticked.get(thing.id)
    return before
      ? <JustBought key={thing.id} thing={thing} today={today} onChange={change} onUndo={() => undo(before)} onMore={() => moreAbout(thing.id)} />
      : <PlannedRow key={thing.id} {...row(thing)} onBuy={() => buy(thing)} />
  }
  const has = (id: string | undefined, among: Thing[]) => among.some((t) => t.id === id)
  const showForm = !demo && (adding || things.length === 0 || (list.length === 0 && later.length === 0))

  return (
    <>
      {message && <p role="alert" className="mb-4 text-sm text-zinc-300">{message}</p>}
      <p role="status" className="sr-only">{said}</p>
      <PageHeader>
        {left.count > 0 && <p className="mb-1 text-sm text-zinc-400">Still to buy in {year} · {count(left.count)}</p>}
        <h1 className={LARGE}>{large}</h1>
        {sentence && <p className="mt-3 max-w-3xl text-sm text-zinc-400">{sentence}</p>}
      </PageHeader>
      {demo && <p className="mb-8 text-sm text-zinc-500">Open your own data to add things.</p>}

      {ask.length > 0 && (
        <Card className="mb-8">
          <CardLabel icon="todo">To do</CardLabel>
          <ul className="divide-y divide-zinc-800">
            {ask.map((w) => (
              <li key={`${w.kind}-${w.thing.id}`} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2 text-sm">
                <span className={w.kind === 'ending' ? 'text-amber-400' : 'text-zinc-300'}>{asks(w)}</span>
                <a href={`#/life/things/${w.thing.id}`} className="min-w-0 flex-1 text-zinc-100 underline decoration-zinc-700 underline-offset-4" onClick={() => setOpen(w.thing.id)}>{w.thing.name}</a>
                {w.kind === 'ending' && <span className="text-xs text-zinc-500">{shortDate(w.end!)}</span>}
                {w.kind === 'ending' && !demo && <button type="button" aria-label={`${w.thing.name}: checked, all fine`} className={quiet} onClick={() => change({ ...w.thing, warranty_checked: w.end! })}>Checked, all fine</button>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Section first title="To buy" icon="cart" label="To buy" aside={!demo && !showForm && <button type="button" className={quiet} onClick={() => setAdding(true)}>+ Add</button>}>
        {showForm && <AddThing today={today} onAdd={add} />}
        {list.length === 0 && things.length > 0 && <p className="py-2 text-sm text-zinc-500">Nothing on the list for {year}.</p>}
        <ul className="divide-y divide-zinc-800">{list.map(planned)}</ul>
        {[...new Set(later.map((t) => (ticked.get(t.id) ?? t).year!))].map((y) => (
          <div key={y}>
            <h3 className="mt-4 text-xs uppercase tracking-wider text-zinc-500">{y}</h3>
            <ul className="divide-y divide-zinc-800">{later.filter((t) => (ticked.get(t.id) ?? t).year === y).map(planned)}</ul>
          </div>
        ))}
        {let_go.length > 0 && (
          <details className="mt-3 border-t border-zinc-800/50 pt-3">
            <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-100">Not buying <span className="text-zinc-500">· {count(let_go.length)}</span></summary>
            <ul className="divide-y divide-zinc-800">
              {let_go.map((t) => (
                <li key={t.id} id={t.id} className="flex flex-wrap items-baseline gap-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 text-zinc-300">{t.name}</span>
                  {!demo && <button type="button" className={quiet} aria-label={`Put ${t.name} back on the list`} onClick={() => change(toBuyAgain({ ...t, year: Math.max(t.year ?? year, year) }, year))}>Back to the list</button>}
                  {!demo && <button type="button" className={quiet} aria-label={`Remove ${t.name}`} onClick={() => { if (window.confirm(`Remove ${t.name}? A copy stays in your history folder.`)) remove(t.id) }}>Remove</button>}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Section>

      {mine.length > 0 && (
        <Section title="Owned" icon="box" label="Owned">
          {fresh.length > 0 && <ul className="divide-y divide-zinc-800">{fresh.map((t) => <OwnedRow key={t.id} {...row(t)} editing={editing === t.id} />)}</ul>}
          {older.length > 0 && (
            <details className={fresh.length > 0 ? 'border-t border-zinc-800/50 pt-3' : undefined} open={has(at, older) || has(editing, older) || undefined}>
              <summary className="cursor-pointer text-sm text-zinc-400 hover:text-zinc-100">Before {year} <span className="text-zinc-500">· {count(older.length)}</span></summary>
              <ul className="divide-y divide-zinc-800">{older.map((t) => <OwnedRow key={t.id} {...row(t)} editing={editing === t.id} />)}</ul>
            </details>
          )}
        </Section>
      )}

      <PageFooter>
        <p className="text-xs text-zinc-500">Kept apart from Planning and your spending. Claude does not read it.</p>
      </PageFooter>
      <SaveStatus status={status} />
    </>
  )
}
