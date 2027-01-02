/** When a note the user has told Claude is old enough to ask about. Read by screens, so no disk code. */
import type { About } from './schemas.ts'

type Note = About['notes'][number]

/** The day a note was last said to be true: written, or confirmed since. */
export const noteDate = (note: Note): string => (note.checked !== undefined && note.checked > note.updated ? note.checked : note.updated)

/** Notes a year old or more. */
export function staleNotes(notes: Note[], today: string): Note[] {
  const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`
  return notes.filter((note) => noteDate(note) <= yearAgo)
}
