/** One thing as a line, and what opens beneath it: to buy, just ticked, or owned. */
import { useState, type ReactNode } from 'react'
import { MOST_THINGS, type Thing } from '../../../../domains/money/things-schemas.ts'
import { boughtOn, dropped, gone, ownedAgain, priced, toBuyAgain, warrantyEnd } from '../../../../domains/money/things.ts'
import { demo } from '../../api.ts'
import { quiet, shortMonth, toggleOff, toggleOn } from '../../form.ts'
import { shortDate } from '../../format.ts'
import { Day, Line } from '../fields.tsx'
import { Check } from '../rows.tsx'
import { Amount, LinkField, priceOf, SiteLink, WarrantyChoice } from './parts.tsx'

export interface RowProps {
  thing: Thing
  today: string
  open: boolean
  onOpen: () => void
  onChange: (thing: Thing) => void
  onRemove: () => void
}

const GRID = 'grid grid-cols-[1.25rem_minmax(0,1fr)_11rem_8rem] items-center gap-x-3 py-2.5 text-sm'
const withText = <K extends 'name' | 'note' | 'shop' | 'serial'>(thing: Thing, key: K, value: string | undefined): Thing => {
  const next = { ...thing }
  if (value) next[key] = value
  else if (key !== 'name') delete next[key]
  return next
}
const withLink = (thing: Thing, link: string | undefined): Thing => {
  const next = { ...thing }
  if (link) next.link = link
  else delete next.link
  return next
}

function Name({ thing, open, onOpen, children }: { thing: Thing; open: boolean; onOpen: () => void; children?: ReactNode }) {
  return (
    <button type="button" aria-expanded={open} className="min-w-0 cursor-pointer text-left text-zinc-100 hover:text-white" onClick={onOpen}>
      {thing.name}
      {children && <span className="ml-3 text-xs text-zinc-500">{children}</span>}
    </button>
  )
}

const Remove = ({ thing, onRemove }: { thing: Thing; onRemove: () => void }) => (
  <button type="button" className={`${quiet} hover:text-red-400`} onClick={() => { if (window.confirm(`Remove ${thing.name}? A copy stays in your history folder.`)) onRemove() }}>Remove</button>
)

export function PlannedRow({ thing, today, open, onOpen, onChange, onRemove, onBuy }: RowProps & { onBuy: () => void }) {
  const year = Number(today.slice(0, 4))
  const move = thing.year! > year ? year : year + 1
  return (
    <li id={thing.id}>
      <div className={GRID}>
        <Check checked={false} label={`I own ${thing.name}`} disabled={demo} onChange={onBuy} />
        <Name thing={thing} open={open} onOpen={onOpen}>{thing.year! < year ? `since ${thing.year}` : ''}</Name>
        <SiteLink thing={thing} />
        <span className={`col-start-4 text-right tabular-nums ${thing.price_rm === undefined ? 'text-xs text-zinc-500' : 'text-zinc-200'}`}>{thing.price_rm === undefined ? 'No price yet' : priceOf(thing.price_rm)}</span>
      </div>
      {open && (
        <div className="mb-3 ml-8 space-y-3">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1.5fr)]">
            <Line label="What" value={thing.name} most={MOST_THINGS.line} onSave={(name) => onChange(withText(thing, 'name', name))} />
            <Amount label="Price" value={thing.price_rm} onSave={(rm) => onChange(priced(thing, rm, today))} />
            <LinkField value={thing.link} onSave={(link) => onChange(withLink(thing, link))} />
          </div>
          {thing.priced_on && (
            <p className="text-xs text-zinc-500">
              Price noted {shortDate(thing.priced_on)}.{thing.earlier_prices?.length ? ` Before: ${thing.earlier_prices.map((p) => `${priceOf(p.rm)} in ${shortMonth(p.on.slice(0, 7))}`).join(', ')}.` : ''}
            </p>
          )}
          <Line label="Notes" value={thing.note} most={MOST_THINGS.note} onSave={(note) => onChange(withText(thing, 'note', note))} />
          {!demo && (
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" className={quiet} onClick={() => onChange({ ...thing, year: move })}>Move to {move}</button>
              <button type="button" className={quiet} onClick={() => onChange(dropped(thing, today))}>Not any more</button>
              <Remove thing={thing} onRemove={onRemove} />
            </div>
          )}
        </div>
      )}
    </li>
  )
}

/** Ticked just now: it stays where it was, so a slip can be undone and the rest filled in. */
export function JustBought({ thing, today, onChange, onUndo, onMore }: { thing: Thing; today: string; onChange: (thing: Thing) => void; onUndo: () => void; onMore: () => void }) {
  return (
    <li id={thing.id}>
      <div className={GRID}>
        <Check checked label={`I own ${thing.name}`} onChange={onUndo} />
        <span className="text-zinc-100">{thing.name}<span className="ml-3 text-xs text-zinc-400">Yours.</span></span>
        <button type="button" aria-label={`Undo: I do not own ${thing.name}`} className={`${quiet} justify-self-start`} onClick={onUndo}>Undo</button>
      </div>
      <div className="mb-3 ml-8 grid items-start gap-3 sm:grid-cols-[11rem_10rem_minmax(0,1fr)]">
        <Day label="Bought" value={thing.bought_on} most={today} onSave={(day) => onChange(boughtOn(thing, day))} />
        <Amount label="Paid" value={thing.paid_rm} onSave={(rm) => onChange(withPaid(thing, rm))} />
        <WarrantyChoice thing={thing} onChange={onChange} />
        <button type="button" className={`${quiet} justify-self-start sm:col-span-3`} onClick={onMore}>Add serial number and receipt</button>
      </div>
    </li>
  )
}

const withPaid = (thing: Thing, rm: number | undefined): Thing => {
  const next = { ...thing }
  if (rm === undefined) delete next.paid_rm
  else next.paid_rm = rm
  return next
}

/** How long a warranty counted in months was for, ahead of its end. */
function lengthWords(thing: Thing): string {
  if (thing.warranty?.kind !== 'months') return ''
  const { months } = thing.warranty
  const [n, unit] = months % 12 ? [months, 'month'] : [months / 12, 'year']
  return `${n} ${unit}${n === 1 ? '' : 's'}, `
}

function warrantyWords(thing: Thing, today: string): string {
  const end = warrantyEnd(thing)
  if (thing.warranty?.kind === 'none') return 'No warranty'
  if (!end) return ''
  return end < today ? `Warranty ended ${shortMonth(end.slice(0, 7))}` : `Warranty to ${shortMonth(end.slice(0, 7))}`
}

const RECEIPT = { yes: 'I have it', none: 'No receipt' } as const

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return <div className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3 py-1"><dt className="text-zinc-500">{name}</dt><dd className="min-w-0 text-zinc-300">{children}</dd></div>
}

export function OwnedRow({ thing, today, open, onOpen, onChange, onRemove, editing: ready }: RowProps & { editing: boolean }) {
  const [editing, setEditing] = useState(ready)
  const [copied, setCopied] = useState(false)
  const end = warrantyEnd(thing)
  const planned = thing.price_rm !== undefined && thing.paid_rm !== undefined && thing.price_rm !== thing.paid_rm ? `, planned ${priceOf(thing.price_rm)}` : ''
  const copy = () => { void navigator.clipboard.writeText(thing.serial!).then(() => setCopied(true)) }
  const receipt = (value: 'yes' | 'none') => {
    const next = { ...thing }
    if (thing.receipt === value) delete next.receipt
    else next.receipt = value
    onChange(next)
  }
  return (
    <li id={thing.id}>
      <div className={GRID}>
        <span />
        <Name thing={thing} open={open} onOpen={onOpen}>{[thing.bought_on ? shortDate(thing.bought_on) : 'No date', thing.state === 'gone' ? 'No longer have it' : ''].filter(Boolean).join(' · ')}</Name>
        <span className="text-xs text-zinc-400">{warrantyWords(thing, today)}</span>
        <span className="text-right tabular-nums text-zinc-200">{thing.paid_rm === undefined ? '' : priceOf(thing.paid_rm)}</span>
      </div>
      {open && (
        <div className="mb-4 ml-8 space-y-3 text-sm">
          {editing ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_10rem]">
                <Line label="What" value={thing.name} most={MOST_THINGS.line} onSave={(name) => onChange(withText(thing, 'name', name))} />
                <Day label="Bought" value={thing.bought_on} most={today} onSave={(day) => onChange(boughtOn(thing, day))} />
                <Amount label="Paid" value={thing.paid_rm} onSave={(rm) => onChange(withPaid(thing, rm))} />
              </div>
              <WarrantyChoice thing={thing} onChange={onChange} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Line label="Shop" value={thing.shop} onSave={(shop) => onChange(withText(thing, 'shop', shop))} />
                <Line label="Serial number" value={thing.serial} onSave={(serial) => { setCopied(false); onChange(withText(thing, 'serial', serial)) }} />
              </div>
              <LinkField value={thing.link} onSave={(link) => onChange(withLink(thing, link))} />
              <Line label="Notes" value={thing.note} most={MOST_THINGS.note} onSave={(note) => onChange(withText(thing, 'note', note))} />
            </div>
          ) : (
            <dl>
              <Fact name="Bought">{thing.bought_on ? shortDate(thing.bought_on) : 'Not written down'}</Fact>
              <Fact name="Paid">{thing.paid_rm === undefined ? 'Not written down' : `${priceOf(thing.paid_rm)}${planned}`}</Fact>
              <Fact name="Warranty">{thing.warranty?.kind === 'none' ? 'None' : end ? `${lengthWords(thing)}${end < today ? 'ended' : 'to'} ${shortDate(end)}` : 'Not written down'}</Fact>
              {thing.shop && <Fact name="Shop">{thing.shop}</Fact>}
              {thing.serial && <Fact name="Serial number"><span className="mr-3 break-all">{thing.serial}</span><button type="button" className={quiet} onClick={copy}>{copied ? 'Copied' : 'Copy'}</button></Fact>}
              {thing.link && <Fact name="Link"><SiteLink thing={thing} /></Fact>}
              {thing.note && <Fact name="Notes">{thing.note}</Fact>}
            </dl>
          )}
          <div role="group" aria-label={`Receipt for ${thing.name}`} className="flex flex-wrap items-center gap-1.5">
            <span className="mr-2 text-zinc-500">Receipt</span>
            {(['yes', 'none'] as const).map((value) => <button key={value} type="button" disabled={demo} aria-pressed={thing.receipt === value} className={thing.receipt === value ? toggleOn : toggleOff} onClick={() => receipt(value)}>{RECEIPT[value]}</button>)}
          </div>
          {!demo && (
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" className={quiet} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>
              {thing.state === 'gone' ? (
                <button type="button" className={quiet} onClick={() => onChange(ownedAgain(thing))}>I still have it</button>
              ) : (
                <>
                  <button type="button" className={quiet} onClick={() => onChange(toBuyAgain(thing, Number(today.slice(0, 4))))}>I don’t own it yet</button>
                  <button type="button" className={quiet} onClick={() => onChange(gone(thing, today))}>I no longer have it</button>
                </>
              )}
              <Remove thing={thing} onRemove={onRemove} />
            </div>
          )}
        </div>
      )}
    </li>
  )
}
