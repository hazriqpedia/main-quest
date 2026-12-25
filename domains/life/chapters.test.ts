import { describe, expect, it } from 'vitest'
import { chaptersOf, lengthOf, staysOf } from './chapters.ts'

const career = [
  { from: '2020-01', to: '2020-04', employer: 'Lantern Library', role: 'Archive Intern' },
  { from: '2020-06', to: '2022-06', employer: 'Papaya Press', role: 'Junior Editor' },
  { from: '2022-06', to: '2023-06', employer: 'Papaya Press', role: 'Editor' },
  { from: '2023-07', to: '2024-07', employer: 'Harbour Radio', role: 'Producer' },
  { from: '2024-08', employer: 'Small Boat Studio', role: 'Senior Editor' },
]
const chapters = chaptersOf({ career, pay: [{ from: '2020-06', net_rm: 1000 }, { from: '2022-06', net_rm: 1500 }], happened: [{ year: 2020, text: 'Invented thing' }], birthday: '1998-09-02', today: '2025-10-05' })

describe('chapters of work', () => {
  it('makes one chapter of two roles at one employer', () => {
    expect(chapters.map((c) => [c.employer, c.months])).toEqual([['Lantern Library', 3], ['Papaya Press', 36], ['Harbour Radio', 12], ['Small Boat Studio', 14]])
    expect(chapters[1]).toMatchObject({ roles: ['Junior Editor', 'Editor'], pay: { from_sen: 100_000, to_sen: 150_000 }, ages: { from: 21, to: 24 } })
  })

  it('places a year with the job that held most of it', () => {
    expect(chapters.filter((c) => c.happened.length).map((c) => c.employer)).toEqual(['Papaya Press'])
  })

  it('does not call an internship the shortest stay, and says which stay is passed next, and when', () => {
    expect(staysOf(chapters)).toEqual({
      now: { employer: 'Small Boat Studio', months: 14, from: '2024-08' },
      longest: { employer: 'Papaya Press', months: 36 },
      shortest: { employer: 'Harbour Radio', months: 12 },
      passes: { employer: 'Papaya Press', months: 36, on: '2027-08' },
    })
  })

  it('knows nothing of a job that had not begun', () => {
    const then = chaptersOf({ career, pay: [], happened: [], birthday: undefined, today: '2023-12-31' })
    expect(then.at(-1)).toMatchObject({ employer: 'Harbour Radio', to: null, months: 5 })
  })

  it('says a length as people do', () => {
    expect([0, 1, 12, 38, 24].map(lengthOf)).toEqual(['less than a month', '1 month', '1 year', '3 years 2 months', '2 years'])
  })
})
