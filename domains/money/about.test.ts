import { describe, expect, it } from 'vitest'
import { noteDate, staleNotes } from './about.ts'

const note = (updated: string, checked?: string) => ({ id: 'a', text: 'Invented.', updated, ...(checked ? { checked } : {}) })

describe('a note that may be out of date', () => {
  it('is one written twelve months ago or more', () => {
    expect(staleNotes([note('2030-03-16')], '2031-03-15')).toEqual([])
    expect(staleNotes([note('2030-03-15')], '2031-03-15')).toHaveLength(1)
  })

  it('counts from when it was last confirmed or rewritten, whichever is later', () => {
    expect(staleNotes([note('2029-01-01', '2031-01-01')], '2031-03-15')).toEqual([])
    expect(noteDate(note('2031-02-01', '2030-01-01'))).toBe('2031-02-01')
  })
})
