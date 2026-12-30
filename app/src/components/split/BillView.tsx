/** One shared bill, open. Everything saves as it is typed. */
import { toPng } from 'html-to-image'
import { useEffect, useRef, useState } from 'react'
import type { Split } from '../../../../domains/money/schemas.ts'
import { billDay, dayToDate, workOut } from '../../../../domains/money/split.ts'
import { demo } from '../../api.ts'
import { primary, quiet, secondary } from '../../form.ts'
import { rm, shortDate } from '../../format.ts'
import { LARGE } from '../life/Theme.tsx'
import { PageFooter, PageHeader } from '../Page.tsx'
import { Section } from '../ui.tsx'
import { download, fileName, saveCopy } from './copies.ts'
import { cleanName, MOST, personName, receiptName, type Edit } from './edit.ts'
import { PartsTable } from './PartsTable.tsx'
import { Picture } from './Picture.tsx'

/** Text that becomes a field when tapped. Enter or leaving keeps it, Escape does not. */
function Tap({ value, shown, label, type = 'text', className, onSave }: { value: string; shown: string; label: string; type?: 'text' | 'date'; className: string; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  /** Closed from the keyboard, so the keyboard goes on from here. */
  const refocus = useRef(false)
  useEffect(() => {
    if (draft !== null || !refocus.current) return
    refocus.current = false
    trigger.current?.focus()
  }, [draft])
  if (draft === null) return <button ref={trigger} type="button" title={label} aria-label={`${shown}. ${label}`} className={`${className} cursor-pointer text-left hover:text-white`} onClick={() => setDraft(value)}>{shown}</button>
  const keep = () => {
    const text = cleanName(draft)
    if (text && text !== value) onSave(text)
    setDraft(null)
  }
  return (
    <input
      autoFocus
      type={type}
      aria-label={label}
      maxLength={type === 'text' ? MOST.name : undefined}
      className={`${className} border-b border-zinc-700 bg-transparent focus:border-zinc-400 focus:outline-none ${type === 'text' ? 'w-full' : ''}`}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={keep}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return
        refocus.current = true
        if (e.key === 'Enter') keep()
        else setDraft(null)
      }}
    />
  )
}

function Tags({ tags, edit }: { tags: string[]; edit: Edit }) {
  const [text, setText] = useState('')
  const add = () => {
    const tag = cleanName(text)
    if (tag) edit((b) => ({ ...b, tags: [...new Set([...(b.tags ?? []), tag])] }))
    setText('')
  }
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
      Tags
      {tags.map((tag) => (
        <span key={tag} className="flex items-center gap-1.5 rounded bg-zinc-800 px-2 py-0.5 text-zinc-300">
          {tag}
          <button type="button" aria-label={`Remove the tag ${tag}`} className="cursor-pointer text-zinc-500 hover:text-zinc-100" onClick={() => edit((b) => ({ ...b, tags: (b.tags ?? []).filter((t) => t !== tag) }))}>×</button>
        </span>
      ))}
      {tags.length < MOST.tags && (
        <input aria-label="Add a tag" placeholder="+ Tag" maxLength={MOST.name} className="w-28 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-zinc-300 placeholder:text-zinc-500 hover:border-zinc-800 focus:border-zinc-600 focus:outline-none" value={text} onChange={(e) => setText(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
      )}
    </div>
  )
}

export function BillView({ bill, name, onChange, onDelete }: { bill: Split; name: string | null; onChange: (bill: Split) => void; onDelete: () => void }) {
  // Two changes can come from one tap (leaving a name, then the button), so each starts from the latest.
  const latest = useRef(bill)
  useEffect(() => { latest.current = bill }, [bill])
  const edit: Edit = (change) => {
    latest.current = change(latest.current)
    onChange(latest.current)
  }

  const picture = useRef<HTMLDivElement>(null)
  const [drawing, setDrawing] = useState(false)
  const [problem, setProblem] = useState<string>()
  useEffect(() => {
    if (!drawing) return
    let left = false
    // No fonts are fetched and it holds no image, so nothing is loaded for it from anywhere.
    toPng(picture.current!, { backgroundColor: '#09090b', pixelRatio: 2, skipFonts: true })
      .then((href) => { if (!left) download(`${fileName(latest.current.name)}.png`, href) })
      .catch(() => { if (!left) setProblem('The picture could not be made. Try again, or in another browser.') })
      .finally(() => { if (!left) setDrawing(false) })
    return () => { left = true }
  }, [drawing])

  const { sums, you, day } = workOut(bill, name)
  const wrong = bill.receipts.flatMap((r, i) => (sums.receipts[i]!.state === 'does_not' ? [receiptName(r, i)] : []))
  const save = () => {
    if (wrong.length && !window.confirm(`${wrong.join(', ')} ${wrong.length === 1 ? 'does' : 'do'} not add up yet. Save the picture anyway?`)) return
    setProblem(undefined)
    setDrawing(true)
  }
  const named = bill.friends.filter((f) => f.name.trim())

  return (
    <>
      <PageHeader>
        <a href="#/split" className="mb-4 inline-block text-sm text-zinc-400 hover:text-zinc-100">← Shared bills</a>
        <p className="mb-1 text-sm text-zinc-400">
          <Tap type="date" label="Change the date" value={billDay(bill)} shown={shortDate(day)} className="text-zinc-400" onSave={(next) => { if (/^20\d{2}-\d{2}-\d{2}$/.test(next)) edit((b) => ({ ...b, date: dayToDate(next) })) }} />
          {' '}· {bill.friends.length === 1 ? '1 person' : `${bill.friends.length} people`}
        </p>
        <h1><Tap label="Rename this bill" value={bill.name} shown={bill.name} className={LARGE} onSave={(next) => edit((b) => ({ ...b, name: next }))} /></h1>
        <p className="mt-3 max-w-3xl text-sm text-zinc-400">
          {sums.state === 'empty'
            ? 'Type each item and its price, then choose who had it. Tax and service go on top.'
            : `${rm(sums.total_sen)} in total.${you === null ? '' : ` Your part is ${rm(sums.parts_sen[you]!)}.`}`}
        </p>
        {you === null && named.length > 0 && (
          <div className="mt-5 rounded-xl border border-zinc-700 bg-zinc-900/60 p-4">
            <p className="mb-2.5 text-sm text-zinc-100">Which one is you?</p>
            <div className="flex flex-wrap gap-2">
              {named.map((f) => <button key={f.id} type="button" className={secondary} onClick={() => edit((b) => ({ ...b, me: f.id }))}>{personName(f, 0)}</button>)}
            </div>
          </div>
        )}
      </PageHeader>

      {wrong.length > 0 && <p className="mb-5 text-sm text-amber-400">Does not add up yet: {wrong.join(', ')}</p>}
      <Section
        first
        title="Each person’s part"
        icon="split"
        aside={
          <span className="flex items-center gap-4">
            {problem && <span role="alert" className="text-zinc-300">{problem}</span>}
            <button type="button" className={primary} disabled={drawing || sums.state === 'empty'} onClick={save}>{drawing ? 'Drawing…' : 'Save picture'}</button>
          </span>
        }
      >
        <PartsTable bill={bill} sums={sums} you={you} edit={edit} />
      </Section>
      {drawing && <Picture ref={picture} bill={bill} />}

      <PageFooter>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <Tags tags={bill.tags ?? []} edit={edit} />
          <span className="flex gap-5">
            <button type="button" className={quiet} onClick={() => saveCopy(bill.name, bill)}>Save to a file</button>
            {!demo && <button type="button" className={quiet} onClick={() => { if (window.confirm(`Delete ${bill.name}? A copy stays in your history folder.`)) onDelete() }}>Delete this bill</button>}
          </span>
        </div>
      </PageFooter>
    </>
  )
}
