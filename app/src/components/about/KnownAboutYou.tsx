/** Everything Claude has been told, to read, correct or add to. The page loads it once and shares it. */
import { useState } from 'react'
import { noteDate, staleNotes } from '../../../../domains/money/about.ts'
import { demo } from '../../api.ts'
import { field, quiet, secondary, today } from '../../form.ts'
import { TrashButton } from '../rows.tsx'
import { Card } from '../ui.tsx'
import type { useAbout } from './useAbout.ts'

type Shared = ReturnType<typeof useAbout>

export function Hajj({ about, save }: Pick<Shared, 'about' | 'save'>) {
  const [turn, setTurn] = useState<string>()
  if (!about) return null
  const saveHajj = (registered: boolean, year: string) => {
    const number = Number(year)
    void save((before) => ({
      ...before,
      hajj: { registered, ...(registered && number >= 1440 && number <= 1600 ? { turn_hijri: number } : {}) },
    })).catch(() => undefined)
  }
  const year = turn ?? String(about.hajj?.turn_hijri ?? '')
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-zinc-300">
      <label className="flex items-center gap-2">
        <input type="checkbox" className="size-4 accent-zinc-100" disabled={demo} checked={about.hajj?.registered ?? false} onChange={(e) => saveHajj(e.target.checked, year)} />
        Registered for Hajj
      </label>
      {about.hajj?.registered && (
        <label className="flex items-center gap-2 text-xs text-zinc-500">
          Turn (Hijri year)
          <input inputMode="numeric" aria-label="Hajj turn year" className={`${field} w-20`} value={year} onChange={(e) => setTurn(e.target.value)} onBlur={() => turn !== undefined && saveHajj(true, turn)} />
        </label>
      )}
    </div>
  )
}

export function KnownAboutYou({ about, save, error }: Shared) {
  const [editing, setEditing] = useState<string>()
  const [text, setText] = useState('')
  if (!about) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  const stale = new Set(staleNotes(about.notes, today()).map((n) => n.id))
  const dated = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const keep = (id: string) => void save((before) => ({ ...before, notes: before.notes.map((n) => (n.id === id ? { ...n, checked: today() } : n)) })).catch(() => undefined)

  const write = (id: string) => {
    const value = text.trim()
    if (!value) return setEditing(undefined)
    void save((before) => ({
      ...before,
      notes: id === 'new'
        ? [...before.notes, { id: crypto.randomUUID(), text: value, updated: today() }]
        : before.notes.map((n) => (n.id === id ? { ...n, text: value, updated: today() } : n)),
    })).then(() => setEditing(undefined), () => undefined)
  }
  const editor = (id: string, label: string) => (
    <form className="flex items-start gap-2" onSubmit={(e) => { e.preventDefault(); write(id) }}>
      <textarea autoFocus rows={2} aria-label={label} className={`${field} flex-1`} value={text} onChange={(e) => setText(e.target.value)} />
      <button type="submit" className={secondary} disabled={demo}>Save</button>
    </form>
  )
  return (
    <Card className="space-y-3">
      <ul className="divide-y divide-zinc-800/40">
        {about.notes.map((note) => (
          <li key={note.id} className="group py-2">
            {note.question && <p className="text-xs text-zinc-500">{note.question}</p>}
            {editing === note.id ? (
              editor(note.id, note.question ?? 'Note')
            ) : (
              <div className="flex items-start gap-2">
                <button type="button" className="min-w-0 flex-1 cursor-pointer text-left text-sm text-zinc-300 hover:text-zinc-100" onClick={() => { setText(note.text); setEditing(note.id) }}>
                  {note.text}
                </button>
                {!demo && (
                  <TrashButton
                    label={`Forget: ${note.text}`}
                    onClick={() => {
                      if (window.confirm(note.question ? 'Forget this? Claude may ask the question again.' : 'Forget this?')) void save((before) => ({ ...before, notes: before.notes.filter((n) => n.id !== note.id) }))
                    }}
                  />
                )}
              </div>
            )}
            {editing !== note.id && (
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-zinc-600">
                {noteDate(note) > note.updated ? `Checked ${dated(noteDate(note))}` : `Written ${dated(note.updated)}`}
                {stale.has(note.id) && !demo && (
                  <>
                    <span className="text-zinc-300">Still true?</span>
                    <button type="button" className={quiet} aria-label={`Keep: ${note.text}`} onClick={() => keep(note.id)}>Keep</button>
                    <button type="button" className={quiet} aria-label={`Change: ${note.text}`} onClick={() => { setText(note.text); setEditing(note.id) }}>Change</button>
                  </>
                )}
              </p>
            )}
          </li>
        ))}
      </ul>
      {editing === 'new' ? (
        editor('new', 'Something Claude should know')
      ) : (
        <button type="button" className={quiet} disabled={demo} onClick={() => { setText(''); setEditing('new') }}>+ Something Claude should know</button>
      )}
      {error && <p role="alert" className="text-xs text-zinc-300">Not saved: {error}</p>}
    </Card>
  )
}
