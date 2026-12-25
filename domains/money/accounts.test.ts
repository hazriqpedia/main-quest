import { describe, expect, it } from 'vitest'
import { accountsFileSchema, logSchema, setupSchema } from './schemas.ts'
import { accountGoals, growth, ledger, series, transfersFrom, type Transfer } from './accounts.ts'

type Entry = { date: string; type: 'check' | 'in' | 'dividend' | 'out'; amount: number; at?: string; note?: string; imported?: boolean; added?: number; kind?: string }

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
    const gold = account([{ date: '2026-09-01', type: 'check', amount: 27.45 }, { date: '2026-10-01', type: 'in', amount: 1, kind: 'gap' } as Entry], { unit: 'g' })
    expect(ledger(gold, [transfer('2026-10', 500)]).balance).toBe(2845)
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
    expect(transfersFrom([log], setup)).toEqual([{ ...transfer('2026-10', 100, '2026-10-05T00:00:00.000Z'), paid_on: '2026-10-25' }])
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

describe('what you put in, and what it earned', () => {
  const opening: Entry = { date: '2026-01-15', type: 'check', amount: 1000, imported: true }

  it('knows money put in, dividends, and a check difference that was explained', () => {
    const result = growth(ledger(account([
      opening,
      { date: '2026-02-01', type: 'in', amount: 100 },
      { date: '2026-03-01', type: 'dividend', amount: 40 },
      // Expected 1,240 with 100 ticked; shows 1,300: 50 was yours, 10 earned.
      { date: '2026-05-01', type: 'check', amount: 1300, added: 50 },
    ]), [transfer('2026-04', 100)]))

    expect(result).toEqual({ from: '2026-01-15', put_in: 25000, earned: 5000, unexplained: 0 })
  })

  it('counts money taken out against what you put in, and a loss as a loss', () => {
    const result = growth(ledger(account([
      opening,
      { date: '2026-02-01', type: 'out', amount: 300 },
      { date: '2026-03-01', type: 'check', amount: 650, added: 0 },
    ]), []))

    expect(result).toMatchObject({ put_in: -30000, earned: -5000 })
  })

  it('counts an unexplained difference as neither', () => {
    const result = growth(ledger(account([opening, { date: '2026-03-01', type: 'check', amount: 1200 }]), []))
    expect(result).toEqual({ from: '2026-01-15', put_in: 0, earned: 0, unexplained: 1 })
  })

  it('starts knowing only after the old records', () => {
    const result = growth(ledger(account([
      { date: '2020-01-01', type: 'check', amount: 500, imported: true },
      opening,
      { date: '2026-02-01', type: 'in', amount: 10 },
    ]), []))
    expect(result).toMatchObject({ from: '2026-01-15', put_in: 1000, unexplained: 0 })
  })

  it('never asks about old records', () => {
    const { history } = ledger(account([{ date: '2020-01-01', type: 'check', amount: 500, imported: true }, opening]), [])
    expect(history.map((m) => m.difference)).toEqual([null, null])
  })
})

describe('history over time', () => {
  const entries: Entry[] = [
    { date: '2026-01-15', type: 'check', amount: 1000, imported: true },
    { date: '2026-03-10', type: 'check', amount: 1500, imported: true },
  ]

  it('has a figure for every month, carried forward between records', () => {
    expect(series(ledger(account(entries), []), '2026-04')).toEqual([
      { month: '2026-01', balance: 100000 },
      { month: '2026-02', balance: 100000 },
      { month: '2026-03', balance: 150000 },
      { month: '2026-04', balance: 150000 },
    ])
  })

  it('is empty for an account with nothing recorded', () => {
    expect(series(ledger(account([]), []), '2026-04')).toEqual([])
  })
})

describe('a saving ticked after its month', () => {
  // Invented. Paid on the 22nd of October, ticked in November.
  const late = (amount: number): Transfer => ({ account_id: 'fund', month: '2026-10', amount_rm: amount, at: '2026-11-04T09:00:00.000Z', paid_on: '2026-10-22' })
  const start: Entry = { date: '2026-09-22', type: 'check', amount: 1000 }
  const check = (date: string, amount: number): Entry => ({ date, type: 'check', amount })
  const differences = (entries: Entry[], transfers: Transfer[]) =>
    ledger(account(entries), transfers).history.filter((m) => m.type === 'check').map((m) => m.difference).reverse()

  it('was already in a check made after payday that rose by at least as much', () => {
    const entries = [start, check('2026-10-29', 1200), check('2026-11-06', 1200)]
    expect(differences(entries, [late(200)])).toEqual([null, 0, 0])
    expect(balance(entries, [late(200)])).toBe(120000)
  })

  it('stays after a check that had not risen by that much', () => {
    const entries = [start, check('2026-10-29', 1000), check('2026-11-06', 1200)]
    expect(differences(entries, [late(200)])).toEqual([null, 0, 0])
  })

  it('stays after a check made before payday', () => {
    const entries = [start, check('2026-10-06', 1200)]
    expect(differences(entries, [late(200)])).toEqual([null, 20000])
    expect(balance(entries, [late(200)])).toBe(140000)
  })

  it('judges two late savings of one month together', () => {
    const entries = [start, check('2026-10-29', 1200)]
    expect(balance(entries, [late(150), late(100)])).toBe(145000)
    expect(balance([start, check('2026-10-29', 1250)], [late(150), late(100)])).toBe(125000)
  })

  it('stays after the first check ever, which has nothing to rise from', () => {
    expect(balance([check('2026-10-29', 1200)], [late(200)])).toBe(140000)
  })
})

describe('EPF pays once a year', () => {
  // Invented.
  const entries = (from: string, to: string, added = 0): Entry[] => [
    { date: from, type: 'check', amount: 1000 },
    { date: to, type: 'check', amount: 1400, added },
  ]

  it('asks again when a rise was called earned with no payout in between', () => {
    const book = ledger(account(entries('2026-08-12', '2026-11-18'), { holds: 'epf' }), [])
    expect(book.history[0]).toMatchObject({ added: null, doubted: true })
    expect(growth(book)).toMatchObject({ earned: 0, unexplained: 1 })
  })

  it('believes it across February and March, and for other accounts', () => {
    expect(growth(ledger(account(entries('2026-02-01', '2026-04-10'), { holds: 'epf' }), []))).toMatchObject({ earned: 40000, unexplained: 0 })
    expect(growth(ledger(account(entries('2026-08-12', '2026-11-18')), []))).toMatchObject({ earned: 40000 })
  })

  it('accepts an answer that it was salary', () => {
    expect(growth(ledger(account(entries('2026-08-12', '2026-11-18', 400), { holds: 'epf' }), []))).toMatchObject({ put_in: 40000, unexplained: 0 })
  })
})
