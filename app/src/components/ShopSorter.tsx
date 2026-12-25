/** Everything filed as “other”, one by one, since “other” says nothing. Suggestions are filled in; nothing is remembered until saved. */
import { useState } from 'react'
import { CATEGORIES } from '../../../domains/money/categories.ts'
import type { MonthView, Narrative } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { primary, quiet, toggleOff, toggleOn } from '../form.ts'
import { rm } from '../format.ts'
import { Card } from './ui.tsx'

const FIRST = 6
/** “Other” is what is being fixed here, so it is not offered. */
const CHOICES = CATEGORIES.filter((c) => c !== 'other')
const known = (category: string | null | undefined) => CHOICES.find((c) => c === category)

export function ShopSorter({ month, suggested, version, onSaved }: {
  /** `match`: the texts to remember for a shop with several branches. Without it, its name. */
  month: { unmatched_merchants: (MonthView['unmatched_merchants'][number] & { match?: string[] })[] }
  suggested: Narrative['shops']
  version: string | null
  onSaved: () => Promise<unknown>
}) {
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const [open, setOpen] = useState<string>()
  const [all, setAll] = useState(false)
  const [error, setError] = useState<string>()
  const shops = month.unmatched_merchants
  if (shops.length === 0) return null

  const suggestion = new Map(suggested.map((s) => [s.merchant, known(s.category)]))
  const categoryOf = (shop: string) => chosen[shop] ?? suggestion.get(shop) ?? ''
  const ready = shops.filter((s) => categoryOf(s.merchant))

  const save = async () => {
    try {
      await api('shops', { method: 'PUT', body: { value: ready.flatMap((s) => (s.match ?? [s.merchant]).map((match) => ({ match, category: categoryOf(s.merchant) }))), version } })
      await onSaved()
      setError(undefined)
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  return (
    <section aria-labelledby="shops-title">
      <h3 id="shops-title" className="text-sm text-zinc-100">
        Filed as other · {rm(shops.reduce((sum, s) => sum + s.total_sen, 0))}
      </h3>
      <p className="mb-2 text-xs text-zinc-500">“Other” hides where the money went. Change it in Belanja and sync again, or choose here and the app remembers the shop.</p>
      <Card className="py-1">
        <ul className="divide-y divide-zinc-800/40">
          {(all ? shops : shops.slice(0, FIRST)).map(({ merchant, total_sen }) => {
            const category = categoryOf(merchant)
            return (
              <li key={merchant} className="py-2">
                <div className="flex items-center gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate text-zinc-300">{merchant}</span>
                  <span className="tabular-nums text-zinc-500">{rm(total_sen)}</span>
                  <button type="button" aria-label={`Category for ${merchant}: ${category || 'none'}`} aria-expanded={open === merchant} className={`${category ? toggleOn : toggleOff} w-28 capitalize`} onClick={() => setOpen(open === merchant ? undefined : merchant)}>
                    {category || 'choose'}
                  </button>
                </div>
                {open === merchant && (
                  <div className="mt-2 flex flex-wrap justify-end gap-1.5">
                    {CHOICES.map((c) => (
                      <button key={c} type="button" aria-pressed={c === category} className={c === category ? toggleOn : toggleOff} onClick={() => { setChosen({ ...chosen, [merchant]: c }); setOpen(undefined) }}>
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </Card>
      <div className="mt-3 flex items-center justify-between gap-3">
        {shops.length > FIRST ? (
          <button type="button" className={quiet} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${shops.length}`}</button>
        ) : <span />}
        <button type="button" className={primary} disabled={demo || ready.length === 0} onClick={() => void save()}>
          {ready.length === 0 ? 'Save' : `Save ${ready.length} shop${ready.length === 1 ? '' : 's'}`}
        </button>
      </div>
      {/* The button saves every shop with a category, including those folded away. */}
      {!all && shops.length > FIRST && ready.length > 0 && <p className="mt-1 text-right text-xs text-zinc-500">Includes ones not shown. Show all to check them.</p>}
      {error && <p role="alert" className="mt-2 text-sm text-zinc-300">Not saved: {error}</p>}
    </section>
  )
}
