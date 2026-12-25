import { describe, expect, it } from 'vitest'
import { putBy, yearsTable } from './life-years.ts'

const account = (balances: [string, number][], looked: string[], unit: 'RM' | 'g' = 'RM') => ({ unit, series: balances.map(([month, balance]) => ({ month, balance })), history: looked.map((date) => ({ date })) })

describe('money put by', () => {
  it('is the ringgit at the end of the year, never the gold', () => {
    const accounts = [account([['2030-12', 5_000], ['2031-11', 8_000]], ['2030-12-01', '2031-11-02']), account([['2031-01', 40]], ['2031-01-01'], 'g')]
    expect(putBy(accounts, 2031, '2032-03-01')).toEqual({ sen: 8_000, stale: false })
    expect(putBy(accounts, 2030, '2032-03-01')).toEqual({ sen: 5_000, stale: false })
  })

  it('is marked when most of it was last looked at in another year, and absent when none was', () => {
    const accounts = [account([['2030-12', 9_000]], ['2030-12-01']), account([['2031-06', 1_000]], ['2031-06-01'])]
    expect(putBy(accounts, 2031, '2032-03-01')).toEqual({ sen: 10_000, stale: true })
    expect(putBy([accounts[0]!], 2031, '2032-03-01')).toBeNull()
  })
})

describe('the years side by side', () => {
  const nights = (year: number, months: number, min: number) => Array.from({ length: months }, (_, m) => Array.from({ length: 20 }, (_, d) => ({ date: `${year}-${String(m + 1).padStart(2, '0')}-${String(d + 1).padStart(2, '0')}`, sleep_min: min }))).flat()
  const table = yearsTable({
    today: '2033-06-15',
    days: [...nights(2030, 8, 360), ...nights(2031, 8, 390), ...nights(2032, 8, 420), ...nights(2033, 3, 480)],
    weigh_ins: [{ date: '2031-02-02', kg: 70 }],
    pay: [{ from: '2030-01', net_rm: 1000 }],
    accounts: [],
    goals: [{ year: 2031, done: 2, total: 3 }],
    career: [{ from: '2029-01', to: '2032-04', employer: 'Papaya Press' }, { from: '2032-05', employer: 'Harbour Radio' }],
  })!

  it('shades against its own row, and leaves a thin year unshaded and marked', () => {
    const sleep = table.rows.find((r) => r.id === 'sleep')!.cells
    expect(sleep.map((c) => c.shade)).toEqual([1, 3, 4, 0])
    expect(sleep[3]).toMatchObject({ value: 8, mark: 'thin' })
  })

  it('leaves what is not recorded empty, and names the job held at the end of each year', () => {
    expect(table.rows.find((r) => r.id === 'weight')!.cells.map((c) => c.value)).toEqual([null, 70, null, null])
    expect(table.jobs).toEqual(['Papaya Press', 'Papaya Press', 'Harbour Radio', 'Harbour Radio'])
    expect(table.goals[1]).toEqual({ done: 2, total: 3 })
    expect(table.rows.some((r) => r.id === 'put_by')).toBe(false)
  })

  it('does not count days of only steps as years, or as years without walks', () => {
    const steps = (year: number) => Array.from({ length: 12 }, (_, m) => ({ date: `${year}-${String(m + 1).padStart(2, '0')}-04`, steps: 5200 }))
    const { years, rows } = yearsTable({
      today: '2033-06-15',
      days: [...steps(2026), ...steps(2027), ...nights(2030, 8, 360), ...steps(2031), ...nights(2032, 8, 420)],
      weigh_ins: [], pay: [], accounts: [], goals: [], career: [],
    })!
    expect(years).toEqual([2030, 2031, 2032, 2033])
    expect(rows.find((r) => r.id === 'walking')!.cells.map((c) => c.value)).toEqual([0, null, 0, null])
  })
})
