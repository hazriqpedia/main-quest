/** What is printed on the packet: pasted from a photo, or typed. */
import { useState } from 'react'
import { readLabel } from '../../../../domains/life/coffee-label.ts'
import { MADE_FOR, MOST_COFFEE, ROASTS, type Bag, type MadeFor, type Roast } from '../../../../domains/life/coffee-schemas.ts'
import { demo } from '../../api.ts'
import { cleanLine, field, quiet } from '../../form.ts'
import { shortDate } from '../../format.ts'
import { Section } from '../ui.tsx'
import { Day, Line, Named } from '../fields.tsx'

const LINES = [['roaster', 'Roaster'], ['country', 'Country'], ['region', 'Region'], ['farm', 'Farm'], ['variety', 'Variety'], ['process', 'Process'], ['height', 'Height grown']] as const
const ROAST: Record<Roast, string> = { light: 'Light', 'medium-light': 'Medium light', medium: 'Medium', 'medium-dark': 'Medium dark', dark: 'Dark' }
const FOR: Record<MadeFor, string> = { espresso: 'Espresso', filter: 'Filter', both: 'Espresso and filter' }

type Edit = (change: (bag: Bag) => Bag) => void
const put = <K extends keyof Bag>(key: K, value: Bag[K] | undefined) => (bag: Bag): Bag => {
  const next = { ...bag }
  if (value === undefined) delete next[key]
  else next[key] = value as Bag[K]
  return next
}

/** What the packet says, in the order it is shown. */
function printed(bag: Bag): [string, string][] {
  return [
    ...LINES.flatMap(([key, label]): [string, string][] => (bag[key] ? [[label, bag[key]]] : [])),
    ...(bag.roast ? [['Roast', ROAST[bag.roast]] as [string, string]] : []),
    ...(bag.made_for ? [['Made for', FOR[bag.made_for]] as [string, string]] : []),
    ...(bag.roasted_on ? [['Roasted', shortDate(bag.roasted_on)] as [string, string]] : []),
    ...(bag.says?.length ? [['The packet says', bag.says.join(', ')] as [string, string]] : []),
  ]
}

export function LabelPart({ bag, today, edit }: { bag: Bag; today: string; edit: Edit }) {
  const rows = printed(bag)
  const [editing, setEditing] = useState(false)
  const [asked, setAsked] = useState(false)
  const [text, setText] = useState('')
  const [read, setRead] = useState<{ filled: number; before: Bag } | null>(null)
  const pasting = !demo && (asked || (rows.length === 0 && !editing))

  const fill = (pasted: string) => {
    setText(pasted)
    const found = readLabel(pasted)
    const fresh: Partial<Bag> = {}
    for (const [key, label] of Object.entries(found)) {
      if (key === 'grams') continue // Typed when the bag was added.
      const value = typeof label === 'string' ? cleanLine(label, MOST_COFFEE.line) : Array.isArray(label) ? label.map((t) => cleanLine(t, 40)).filter(Boolean) : label
      // What is there already was typed, and stays. A roast day still to come was misread.
      if (bag[key as keyof Bag] === undefined && value && !(key === 'roasted_on' && (value as string) > today)) Object.assign(fresh, { [key]: value })
    }
    const filled = Object.keys(fresh).length
    setRead({ filled, before: bag })
    if (filled) {
      edit((b) => ({ ...fresh, ...b }))
      setText('')
      setAsked(false)
      setEditing(true)
    }
  }

  return (
    <Section
      title="Label" icon="badge" label="Label"
      aside={!demo && (
        <span className="flex gap-4">
          {!pasting && <button type="button" className={quiet} onClick={() => setAsked(true)}>Paste a label</button>}
          <button type="button" className={quiet} onClick={() => { setEditing(!editing); setAsked(false); setRead(null) }}>{editing ? 'Done' : rows.length ? 'Edit' : 'Type it'}</button>
        </span>
      )}
    >
      {pasting && (
        <div className="mb-4">
          <textarea aria-label="Text from the packet" rows={3} maxLength={4000} placeholder="Copy the words from a photo of the packet, and paste them here" className={`${field} w-full`} value={text} onChange={(e) => (e.target.value.length - text.length > 5 ? fill(e.target.value) : setText(e.target.value))} onBlur={() => { if (text.trim() && !read) fill(text) }} />
          <p className="mt-1.5 text-xs text-zinc-500">{read?.filled === 0 ? 'Nothing new was recognised. Type it instead.' : 'In Photos, hold the pointer over the words, select them and copy. It is read here, on your Mac.'}</p>
        </div>
      )}
      {read !== null && read.filled > 0 && (
        <p role="status" className="mb-3 text-sm text-zinc-300">
          Filled in {read.filled}. Check them. <button type="button" className={`${quiet} ml-2`} onClick={() => { const { before } = read; edit((b) => { const next = { ...b }; for (const key of ['roast', 'made_for', 'roasted_on', 'says', ...LINES.map(([k]) => k)] as const) if (before[key] === undefined) delete next[key]; return next }); setRead(null); setEditing(false) }}>Undo</button>
        </p>
      )}
      {editing ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {LINES.map(([key, label]) => <Line key={key} label={label} value={bag[key]} onSave={(v) => edit(put(key, v))} />)}
          <Named label="Roast"><select aria-label="Roast" className={`${field} w-full`} value={bag.roast ?? ''} onChange={(e) => edit(put('roast', (e.target.value || undefined) as Roast | undefined))}><option value="">Not said</option>{ROASTS.map((r) => <option key={r} value={r}>{ROAST[r]}</option>)}</select></Named>
          <Named label="Made for"><select aria-label="Made for" className={`${field} w-full`} value={bag.made_for ?? ''} onChange={(e) => edit(put('made_for', (e.target.value || undefined) as MadeFor | undefined))}><option value="">Not said</option>{MADE_FOR.map((m) => <option key={m} value={m}>{FOR[m]}</option>)}</select></Named>
          <Day label="Roasted" value={bag.roasted_on} most={today} onSave={(d) => edit(put('roasted_on', d))} />
          <div className="sm:col-span-2"><Line label="The packet says it tastes of" placeholder="Plum, cocoa" most={MOST_COFFEE.note} value={bag.says?.join(', ')} onSave={(v) => { const list = [...new Set((v ?? '').split(',').map((t) => cleanLine(t, 40)).filter(Boolean))].slice(0, MOST_COFFEE.tastes); edit(put('says', list.length ? list : undefined)) }} /></div>
        </div>
      ) : rows.length > 0 ? (
        <dl className="grid gap-x-8 gap-y-2.5 text-sm sm:grid-cols-2">
          {rows.map(([label, value]) => <div key={label} className={`grid grid-cols-[7rem_minmax(0,1fr)] gap-3 ${label === 'The packet says' ? 'sm:col-span-2' : ''}`}><dt className="text-zinc-500">{label}</dt><dd className="text-zinc-200">{value}</dd></div>)}
        </dl>
      ) : demo && <p className="text-sm text-zinc-500">Nothing from the packet.</p>}
    </Section>
  )
}
