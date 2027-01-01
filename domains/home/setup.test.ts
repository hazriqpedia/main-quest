import { describe, expect, it } from 'vitest'
import { greeting, setupTodos, youCard } from './setup.ts'

describe('greeting', () => {
  const base = { name: 'Sam', birthday: '1994-04-11', payday: 25, today: '2026-11-03' }
  it('says hi, and marks payday and a birthday', () => {
    expect(greeting(base)).toBe('Hello, Sam')
    expect(greeting({ ...base, today: '2026-11-25' })).toBe('Payday, Sam')
    expect(greeting({ ...base, today: '2026-04-11' })).toBe('Happy birthday, Sam')
    expect(greeting({ ...base, name: ' ' })).toBe('Hello there')
    expect(greeting({ ...base, name: '', today: '2026-11-25' })).toBe('Payday')
  })
  it('wishes a happy new year for three days, after a birthday and before payday', () => {
    for (const day of ['01', '02', '03']) expect(greeting({ ...base, today: `2027-01-${day}` })).toBe('Happy New Year, Sam')
    expect(greeting({ ...base, today: '2027-01-04' })).toBe('Hello, Sam')
    expect(greeting({ ...base, payday: 1, today: '2027-01-01' })).toBe('Happy New Year, Sam')
    expect(greeting({ ...base, birthday: '1994-01-01', today: '2027-01-01' })).toBe('Happy birthday, Sam')
  })
  it('pays on the last day of a month too short for the payday', () => {
    expect(greeting({ ...base, payday: 31, today: '2026-11-30' })).toBe('Payday, Sam')
  })
})

describe('your card', () => {
  it('counts age, the way to the next birthday and time in the current job', () => {
    const jobs = [
      { from: '2020-01', to: '2024-01', employer: 'Old Example' },
      { from: '2024-02', employer: 'Example Co', role: 'Tester' },
    ]
    expect(youCard({ birthday: '1994-04-11', jobs, today: '2026-11-03' })).toEqual({ level: 32, xp: 56, next: 'April', role: 'Tester', employer: 'Example Co', tenure: '2y 9m' })
  })
  it('says nothing it does not know', () => {
    expect(youCard({ birthday: '', jobs: [], today: '2026-11-03' })).toEqual({ level: null, xp: null, next: null, role: null, employer: null, tenure: null })
  })
})

describe('setup to do', () => {
  const done = { hasPay: true, payday: 25, cards: [], birthday: '1994-04-11', hasJob: true, payToCheck: 0, jobsToCheck: 0, unanswered: 0, backupDue: false }
  it('is empty when nothing is missing', () => {
    expect(setupTodos(done)).toEqual([])
  })
  it('names what is missing', () => {
    const list = setupTodos({ ...done, payday: undefined, cards: [{ name: 'Card A', statementDay: undefined, dueDay: undefined }], unanswered: 2, backupDue: true })
    expect(list.map((item) => item.text)).toEqual(['Add your payday', 'Card A: add the statement and due day', 'Money check-up: 2 left', 'A backup is due'])
  })
})
