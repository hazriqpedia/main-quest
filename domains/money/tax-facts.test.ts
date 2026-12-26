import { describe, expect, it } from 'vitest'
import { setupSchema, taxEntrySchema } from './schemas.ts'
import { taxBasis, taxFacts } from './tax-facts.ts'

// All invented.
const entry = (id: string, relief: string, date: string, amount_rm: number) => taxEntrySchema.parse({ id, relief, date, item: `Thing ${id}`, amount_rm })
const setup = setupSchema.parse({ schema_version: 1, pay: [{ from: '2026-01', net_rm: 4123.45, gross_rm: 4888.1 }], cards: [], commitments: [] })

describe('the tax facts Claude reads', () => {
  const entries = [entry('a', 'prs', '2026-03-10', 812.35)]
  const facts = taxFacts({ year: 2026, today: '2026-12-06', entries, previous: [entry('p', 'epf', '2025-05-05', 233.15)], setup, accounts: [], logs: [] })

  it('marks the view as older only when the ledger changes, whatever order it is in', () => {
    const two = [...entries, entry('b', 'lifestyle', '2026-04-04', 99.95)]
    expect(taxBasis(2026, two)).toBe(taxBasis(2026, [...two].reverse()))
    expect(taxBasis(2026, two)).not.toBe(taxBasis(2026, entries))
    expect(taxBasis(2026, entries)).not.toBe(taxBasis(2027, entries))
    expect(facts.based_on).toBe(taxBasis(2026, entries))
  })

  it('carries the recorded figures, the room, the rest of the list and last year, all worked out', () => {
    expect(facts).toMatchObject({ year: 2026, year_open: true, days_left: 26, pay_in_force: { gross_rm: 4888.1, net_rm: 4123.45 } })
    expect(facts.recorded).toHaveLength(1)
    expect(facts.recorded[0]).toMatchObject({ id: 'prs', used_sen: 81235, status: 'check', room_sen: null, read_from: 'your PRS statement' })
    expect(facts.not_used.some((r) => r.id === 'sports' && r.cap_sen === 100000)).toBe(true)
    expect(facts.not_used.some((r) => r.id === 'prs')).toBe(false)
    expect(facts.last_year?.by_relief).toEqual([{ id: 'epf', label: 'EPF', used_sen: 23315, cap_sen: 400000 }])
  })

  it('says where the list comes from and what it does not cover', () => {
    expect(facts.list).toMatchObject({ assessment_year: 2025, exact: false })
    expect(facts.list.source.reliefs).toContain('hasil.gov.my')
    expect(facts.list.not_tracked).toMatch(/who you are/)
  })

  it('has no last year when none is recorded', () => {
    expect(taxFacts({ year: 2026, today: '2026-12-06', entries: [], previous: null, setup, accounts: [], logs: [] }).last_year).toBeNull()
  })
})
