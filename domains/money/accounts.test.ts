import { describe, expect, it } from 'vitest'
import { accountsFileSchema, logSchema, setupSchema } from './schemas.ts'
import { accountGoals, ledger, transfersFrom, type Transfer } from './accounts.ts'

type Entry = { date: string; type: 'check' | 'in' | 'dividend' | 'out'; amount: number; at?: string; note?: string }

const account = (entries: Entry[], extra: object = {}) =>
  accountsFileSchema.parse({
    schema_version: 1,
    accounts: [{ id: 'fund', name: 'Fund', unit: 'RM', entries: entries.map((e, i) => ({ id: `e${i}`, ...e })), ...extra }],
  }).accounts[0]!

const transfer = (month: string, amount_rm: number, at?: string): Transfer => ({ account_id: 'fund', month, amount_rm, at })
const balance = (entries: Entry[], transfers: Transfer[] = [], upto?: string) => ledger(account(entries), transfers, upto).balance

describe('balance', () => {
  const start: Entry = { date: '2026-09-22', type: 'check', amount: 1000 }

  it('adds ticked transfers from later months to the last checked balance', () => {
    expect(balance([start], [transfer('2026-10', 100), transfer('2026-11', 100)])).toBe(120000)
  })

  it('does not add transfers from months before the check', () => {
    expect(balance([start], [transfer('2026-08', 100)])).toBe(100000)
  })

  it('in the month of the check, counts only transfers ticked after it', () => {
    expect(balance([start], [transfer('2026-09', 100)])).toBe(100000)
    expect(balance([start], [transfer('2026-09', 100, '2026-09-10T09:00:00.000Z')])).toBe(100000)
    expect(balance([start], [transfer('2026-09', 100, '2026-09-25T09:00:00.000Z')])).toBe(110000)
  })

  it('tells a tick before a check from one after it on the same day', () => {
    const checked: Entry = { ...start, at: '2026-09-22T12:00:00.000Z' }
    expect(balance([checked], [transfer('2026-09', 100, '2026-09-22T11:00:00.000Z')])).toBe(100000)
    expect(balance([checked], [transfer('2026-09', 100, '2026-09-22T13:00:00.000Z')])).toBe(110000)
  })

  it('adds money in and dividends, and takes withdrawals off', () => {
    expect(
      balance([
        start,
        { date: '2026-10-01', type: 'in', amount: 50 },
        { date: '2026-10-02', type: 'dividend', amount: 30.5 },
        { date: '2026-10-03', type: 'out', amount: 200 },
      ]),
    ).toBe(88050)
  })

  it('takes a new check as the truth and says how far off it was', () => {
    const result = ledger(account([start, { date: '2026-12-01', type: 'check', amount: 1150 }]), [transfer('2026-10', 100)])
    expect(result.balance).toBe(115000)
    expect(result.checked).toBe('2026-12-01')
    expect(result.history[0]).toMatchObject({ type: 'check', difference: 5000 })
    expect(result.history.at(-1)).toMatchObject({ type: 'check', difference: null })
  })

  it('can say what the balance was at the end of an earlier month', () => {
    expect(balance([start], [transfer('2026-10', 100), transfer('2026-11', 100)], '2026-10')).toBe(110000)
  })

  it('never adds a ringgit transfer to an account held in grams', () => {
    const gold = account([{ date: '2026-09-01', type: 'check', amount: 31.25 }, { date: '2026-10-01', type: 'in', amount: 1 }], { unit: 'g' })
    expect(ledger(gold, [transfer('2026-10', 500)]).balance).toBe(3225)
  })
})

describe('transfers', () => {
  const setup = setupSchema.parse({
    schema_version: 1,
    cards: [],
    commitments: [],
    savings_plan: [{ name: 'Fund', amount_rm: 100, account_id: 'fund' }, { name: 'Jar', amount_rm: 5 }],
  })
  const month = (extra: object) => logSchema.parse({ schema_version: 1, month: '2026-10', ...extra })

  it('are the ticked savings that point at an account', () => {
    const log = month({ settled: ['saving-fund', 'saving-jar'], ticked_at: { 'saving-fund': '2026-10-05T00:00:00.000Z' } })
    expect(transfersFrom([log], setup)).toEqual([transfer('2026-10', 100, '2026-10-05T00:00:00.000Z')])
  })

  it('disappear when unticked', () => {
    expect(transfersFrom([month({})], setup)).toEqual([])
  })

  it('use the amount entered for that month', () => {
    const log = month({ savings: [{ name: 'Fund', amount_rm: 70, account_id: 'fund' }], settled: ['saving-fund'] })
    expect(transfersFrom([log], setup)[0]?.amount_rm).toBe(70)
  })
})

describe('goals from accounts', () => {
  it('takes progress from the balance', () => {
    const withGoal = account([{ date: '2026-09-22', type: 'check', amount: 1000 }], { goal: { target: 4000, by: '2027-02' } })
    const setup = setupSchema.parse({ schema_version: 1, cards: [], commitments: [], savings_plan: [{ name: 'Fund', amount_rm: 100, account_id: 'fund' }] })
    expect(accountGoals([withGoal], [transfer('2026-10', 100)], setup, '2026-10')).toEqual([
      { id: 'fund', name: 'Fund', domain: 'money', unit: 'RM', target: 4000, current: 1100, deadline: '2027-02-28', monthly_contribution: 100 },
    ])
  })
})
