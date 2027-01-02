import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import type { PdfReader } from '../../core/pdf-text.ts'
import { claudeArgs, type Runner } from './assist.ts'
import { readLife } from './life.ts'
import { goalsYearViewSchema } from '../../domains/life/schemas.ts'
import { writeDemoLife } from '../../domains/life/demo.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { yearViewSchema } from '../../domains/money/schemas.ts'
import { yearForReview } from '../../domains/money/year.ts'
import { closedMonths, yearBuying } from '../../domains/money/pipeline.ts'
import { statementsOf } from '../../domains/money/statement-file.ts'
import { saveStatement } from './records.ts'
import { markLookedOver } from './documents.ts'
import { closeMonth, jsonIn, previewStatement, readStatementFacts, readStatements, refresh } from './refresh.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-refresh-'))
  cpSync(join(import.meta.dirname, '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const NOW = new Date(2026, 10, 15) // 15 November 2026: October has ended
const init = (tools = ['Glob', 'Grep', 'Read']) => ({ type: 'system', subtype: 'init', tools, mcp_servers: [] })
const result = (text: string, isError = false) => ({ type: 'result', subtype: 'success', is_error: isError, result: text })
const fake = (events: object[], seen?: { args?: string[]; input?: string; cwd?: string }): Runner =>
  async function* (options) {
    Object.assign(seen ?? {}, options)
    for (const event of events) yield JSON.stringify(event)
  }
const saying = (value: object, fence = false) => fake([init(), result(fence ? `\`\`\`json\n${JSON.stringify(value)}\n\`\`\`` : JSON.stringify(value))])
const go = (request: object, run: Runner, signal = new AbortController().signal) => refresh(paths, request, signal, run, NOW)

const plan = { summary: 'Realistic, with one question.', questioning: [{ title: 'Is food enough?', detail: 'It ran over.' }] }
const advice = { summary: 'A steady month.', going_well: [], improve: [], watch: [], coming_up: [] }
const life = {
  goals: { summary: 'Goals are moving.' },
  career: { summary: 'Career is steady.' },
  health: { summary: 'Health is improving.' },
}

describe('what Claude is allowed to do', () => {
  it('keeps every lock when the system prompt is its own', () => {
    const args = claudeArgs('anything').join(' ')
    for (const flag of ['--restricted', '--safe-mode', '--strict-mcp-config', '--tools Read,Grep,Glob', '--permission-prompts none', '--no-session-persistence', '--disable-slash-commands']) {
      expect(args).toContain(flag)
    }
  })

  it('works in a masked copy of the records and is given the skill’s own words', async () => {
    const seen: { args?: string[]; cwd?: string } = {}
    await go({ kind: 'plan' }, fake([init(), result(JSON.stringify(plan))], seen))
    expect(seen.cwd!.startsWith(paths.base)).toBe(false)
    expect(existsSync(seen.cwd!)).toBe(false)
    const prompt = seen.args![seen.args!.indexOf('--system-prompt') + 1]!
    expect(prompt).toContain('Plan review')
    expect(prompt).toContain('reply with ONLY the JSON')
    expect(prompt).toContain('Say "emergency money", not "cushion"')
  })

  it('stops a Claude that started with more than reading tools, and saves nothing', async () => {
    await expect(go({ kind: 'plan' }, fake([init(['Read', 'Bash']), result(JSON.stringify(plan))]))).rejects.toThrow(/more than reading tools/)
    expect(existsSync(paths.planView)).toBe(false)
  })
})

describe('Claude’s answer', () => {
  it('is saved for the plan, with the app’s own stamps, even when Claude supplies others', async () => {
    await go({ kind: 'plan' }, saying({ ...plan, based_on: 'made-up', written_on: '1999-01-01' }, true))
    const saved = JSON.parse(readFileSync(paths.planView, 'utf8'))
    expect(saved.summary).toBe(plan.summary)
    expect(saved.written_on).toBe('2026-11-15')
    expect(saved.based_on).not.toBe('made-up')
    expect(saved.based_on).toBe(JSON.parse(readFileSync(paths.planFacts, 'utf8')).based_on)
  })

  it('is saved for the loans, tied to the loans only, with the skill’s own words given', async () => {
    const seen: { args?: string[] } = {}
    await go({ kind: 'loans' }, fake([init(), result(JSON.stringify({ summary: 'Coming down.' }))], seen))
    expect(seen.args![seen.args!.indexOf('--system-prompt') + 1]).toContain('Loans review')
    const saved = JSON.parse(readFileSync(paths.loansView, 'utf8'))
    expect(saved.summary).toBe('Coming down.')
    expect(saved.written_on).toBe('2026-11-15')
    expect(saved.based_on).toBe(JSON.parse(readFileSync(paths.loansFacts, 'utf8')).based_on)
    expect(existsSync(paths.planView)).toBe(false)
  })

  it('is saved for the tax records of one year, in its own file, tied to that year’s ledger', async () => {
    const seen: { args?: string[]; input?: string } = {}
    await go({ kind: 'tax', month: '2026-01' }, fake([init(), result(JSON.stringify({ summary: 'One relief used.', year: 1999 }))], seen))
    expect(seen.args![seen.args!.indexOf('--system-prompt') + 1]).toContain('Tax review')
    expect(seen.input).toContain('tax-2026.facts.json')
    const saved = JSON.parse(readFileSync(paths.taxView(2026), 'utf8'))
    expect(saved).toMatchObject({ summary: 'One relief used.', year: 2026, written_on: '2026-11-15' })
    expect(saved.based_on).toBe(JSON.parse(readFileSync(paths.taxFacts(2026), 'utf8')).based_on)
    expect(existsSync(paths.loansView)).toBe(false)
  })

  it('keeps every earlier view, and the figures behind each, however soon the next one comes', async () => {
    const kept = (part: string) => readdirSync(paths.history).filter((n) => n.includes(part)).map((n) => JSON.parse(readFileSync(join(paths.history, n), 'utf8')))
    for (const summary of ['First.', 'Second.', 'Third.']) await go({ kind: 'plan' }, saying({ ...plan, summary }))
    expect(kept('plan.view.').map((v) => v.summary).sort()).toEqual(['First.', 'Second.'])
    expect(kept('-plan.')).toHaveLength(5)
    const facts = kept('facts-money-plan.')
    expect(facts).toHaveLength(3)
    expect(facts[0].based_on).toBe(JSON.parse(readFileSync(paths.planView, 'utf8')).based_on)
    // The guard takes the app's public figures out of files with this ending.
    expect(readdirSync(paths.history).filter((n) => n.startsWith('facts-')).every((n) => n.endsWith('.facts.json'))).toBe(true)
  })

  it('keeps the figures Claude read, not what another screen wrote meanwhile', async () => {
    const meanwhile: Runner = async function* () {
      writeFileSync(paths.planFacts, '{"written":"meanwhile"}')
      yield JSON.stringify(init())
      yield JSON.stringify(result(JSON.stringify(plan)))
    }
    await go({ kind: 'plan' }, meanwhile)
    const [name] = readdirSync(paths.history).filter((n) => n.startsWith('facts-money-plan.'))
    expect(readFileSync(join(paths.history, name!), 'utf8')).not.toContain('meanwhile')
  })

  it('keeps the figures behind the advice of a month, and nothing when the answer is refused', async () => {
    await go({ kind: 'money', month: '2026-11' }, saying(advice)).catch(() => undefined)
    const names = existsSync(paths.history) ? readdirSync(paths.history) : []
    expect(names.some((n) => n.startsWith('facts-months-2026-11.'))).toBe(existsSync(paths.narrative('2026-11')))
    await expect(go({ kind: 'savings' }, saying({ nothing: true }))).rejects.toThrow()
    expect((existsSync(paths.history) ? readdirSync(paths.history) : []).some((n) => n.startsWith('facts-') && n.includes('savings'))).toBe(false)
  })

  it('is saved for savings and for life', async () => {
    await go({ kind: 'savings' }, saying({ summary: 'Fine.', accounts: [] }))
    expect(JSON.parse(readFileSync(paths.savingsView, 'utf8')).summary).toBe('Fine.')
    await go({ kind: 'life' }, saying(life))
    expect(JSON.parse(readFileSync(paths.lifeView, 'utf8')).goals.summary).toBe('Goals are moving.')
  })

  it('is saved for the goals of one other year, in its own file, leaving this year’s view alone', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [{ id: 'g1', year: 2025, title: 'Invented goal', area: 'travel', done: true }], happened: [] }))
    const seen: { input?: string } = {}
    await go({ kind: 'goals_year', month: '2025-01' }, fake([init(), result(JSON.stringify({ summary: 'A year of one goal.', year: 1999 }))], seen))
    const saved = JSON.parse(readFileSync(paths.lifeYearView(2025), 'utf8'))
    expect(saved).toMatchObject({ summary: 'A year of one goal.', year: 2025, written_on: '2026-11-15' })
    expect(saved.based_on).toBe(JSON.parse(readFileSync(paths.lifeYearFacts(2025), 'utf8')).based_on)
    expect(JSON.parse(readFileSync(paths.lifeYearFacts(2025), 'utf8'))).toMatchObject({ year: 2025, looking: 'back', total: 1, done: 1 })
    expect(seen.input).toContain('life-2025.facts.json')
    expect(existsSync(paths.lifeView)).toBe(false)
  })

  it('does not ask Claude about a year with nothing recorded, or about this year', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    await expect(go({ kind: 'goals_year', month: '2024-01' }, saying({ summary: 'x' }))).rejects.toThrow(/Nothing is recorded for 2024/)
    await expect(go({ kind: 'goals_year', month: '2026-01' }, saying({ summary: 'x' }))).rejects.toThrow(/this year/)
    expect(existsSync(paths.lifeYearView(2024))).toBe(false)
  })

  it('drafts next year from every earlier year and every worked-out record', async () => {
    runDemo(root) // the invented months
    writeFileSync(paths.life, JSON.stringify({
      schema_version: 1,
      goals: [
        { id: 'a', year: 2024, title: 'Invented repeat', area: 'travel', done: false },
        { id: 'b', year: 2025, title: 'Invented repeat', area: 'travel', done: false, carried_from: 2024, slipped: 'Invented reason' },
        { id: 'c', year: 2026, title: 'Invented open goal', area: 'other', done: false },
      ],
      happened: [{ id: 'h', year: 2023, text: 'Invented thing' }],
      themes: [{ year: 2025, text: 'Invented old theme' }],
    }))
    const answer = {
      summary: 'Invented plan.',
      history: [{ title: 'Invented pattern', detail: 'Invented detail.' }],
      themes: [{ title: 'Invented theme', why: 'Invented reason.' }],
      suggested: [{ title: 'Invented idea', area: 'health', year: 2027, why: 'Invented reason.', first_step: 'Invented step.' }],
      questions: ['Invented question?'],
    }
    await go({ kind: 'goals_year', month: '2027-01' }, saying(answer))
    expect(JSON.parse(readFileSync(paths.lifeYearView(2027), 'utf8'))).toMatchObject({ year: 2027, themes: [{ title: 'Invented theme' }], questions: ['Invented question?'] })
    const facts = JSON.parse(readFileSync(paths.lifeYearFacts(2027), 'utf8'))
    expect(facts).toMatchObject({ year: 2027, looking: 'ahead', total: 0, free_places: 5 })
    const years = facts.record.every_year.map((y: { year: number }) => y.year)
    expect(years).toEqual(expect.arrayContaining([2023, 2024, 2025, 2026]))
    expect(years).not.toContain(2027)
    expect(facts.record.every_year.find((y: { year: number }) => y.year === 2025).theme).toBe('Invented old theme')
    expect(facts.record.every_year.find((y: { year: number }) => y.year === 2026).money.months_closed).toBeGreaterThan(0)
    expect(facts.record.goal_threads.find((t: { title: string }) => t.title === 'Invented repeat')).toMatchObject({ years_unfinished: 2, finished_in: null })
    const files = facts.record.read_too.map((f: { file: string }) => f.file)
    expect(files).toEqual(expect.arrayContaining(['life.facts.json', 'savings.facts.json', 'money/plan.facts.json', 'money/loans.facts.json']))
    for (const file of files) expect(existsSync(join(paths.base, file))).toBe(true)
    expect(files.join()).not.toContain('raw/')
  })

  it('still shows the draft of a year once that year has begun', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    await go({ kind: 'goals_year', month: '2027-01' }, saying({ summary: 'Invented draft.' }))
    expect(readLife(paths, new Date('2027-01-10T10:00:00')).year_views['2027']?.view?.summary).toBe('Invented draft.')
    expect(readLife(paths, new Date('2027-05-10T10:00:00')).year_views['2027']?.view?.summary).toBe('Invented draft.')
  })

  it('shows Claude the shape of every list in the other year’s answer', () => {
    // Claude answers from the skill's example alone: a list shown empty there comes back in any shape.
    const skill = readFileSync(join(import.meta.dirname, '..', '..', '.claude', 'skills', 'life-review', 'SKILL.md'), 'utf8')
    const block = skill.split('## One other year')[1]!.split('```json')[1]!.split('```')[0]!
    const example = JSON.parse(block.replace('YYYY-MM-DD', '2026-11-15'))
    expect(() => goalsYearViewSchema.parse(example)).not.toThrow()
    const lists = [example.checks, example.points, example.watch, example.suggested, example.suggested[0].steps, example.advice[0].steps, example.history, example.themes, example.advice, example.questions]
    for (const list of lists) expect(list?.length).toBeGreaterThan(0)
  })

  it('tells Claude, when a year is planned, that weight and habits are goals already there', () => {
    const skill = readFileSync(join(import.meta.dirname, '..', '..', '.claude', 'skills', 'life-review', 'SKILL.md'), 'utf8')
    expect(skill.split('### `looking: "ahead"`')[1]!.split('## Reply')[0]).toContain('weight_goal')
  })

  it('is saved as advice for an open month, tied to that month’s numbers', async () => {
    await go({ kind: 'money', month: '2026-10' }, saying(advice))
    const saved = JSON.parse(readFileSync(paths.narrative('2026-10'), 'utf8'))
    expect(saved.month).toBe('2026-10')
    expect(saved.based_on).toBe(JSON.parse(readFileSync(paths.draft('2026-10'), 'utf8')).fingerprint)
    // The habits are worked out first, for Claude to read.
    expect(JSON.parse(readFileSync(paths.habitsFacts, 'utf8')).month).toBe('2026-10')
  })

  it('is refused, and nothing is saved, when it does not fit the shape', async () => {
    await expect(go({ kind: 'plan' }, saying({ summary: 'Hi', delete_everything: true }))).rejects.toThrow()
    await expect(go({ kind: 'plan' }, saying({ nothing: true }))).rejects.toThrow()
    expect(existsSync(paths.planView)).toBe(false)
  })

  it('is refused when it is not JSON at all', async () => {
    await expect(go({ kind: 'plan' }, fake([init(), result('Here is my view: all good!')]))).rejects.toThrow(/anything that could be saved/)
    expect(existsSync(paths.planView)).toBe(false)
  })

  it('reports an error from Claude and a stop from the user differently', async () => {
    await expect(go({ kind: 'plan' }, fake([init(), result('Rate limited', true)]))).rejects.toThrow('Rate limited')
    const stopped = new AbortController()
    stopped.abort()
    await expect(go({ kind: 'plan' }, saying(plan), stopped.signal)).rejects.toThrow('Stopped.')
  })

  it('reads JSON with or without a fence, and rejects arrays', () => {
    expect(jsonIn('```json\n{"a":1}\n```')).toEqual({ a: 1 })
    expect(jsonIn('Sure. {"a":1}')).toEqual({ a: 1 })
    expect(() => jsonIn('[1]')).toThrow()
  })
})

describe('what can be refreshed', () => {
  it('only the four known views', async () => {
    await expect(go({ kind: 'everything' }, saying(plan))).rejects.toThrow(/Nothing like that/)
  })

  it('not a month with nothing entered', async () => {
    await expect(go({ kind: 'money', month: '2025-01' }, saying(advice))).rejects.toThrow(/Nothing is entered/)
  })

  it('not a closed month', async () => {
    await go({ kind: 'money', month: '2026-10' }, saying(advice))
    closeMonth(paths, { month: '2026-10' }, NOW)
    await expect(go({ kind: 'money', month: '2026-10' }, saying(advice))).rejects.toThrow(/is closed/)
  })
})

describe('the one thing that matters most, and the light facts', () => {
  it('keeps a reference the scripts worked out, and drops one they did not', async () => {
    await go({ kind: 'money', month: '2026-10' }, saying(advice)) // writes the habits
    const habits = JSON.parse(readFileSync(paths.habitsFacts, 'utf8'))
    const real = habits.opportunities[0]?.id ?? 'none'
    await go({ kind: 'money', month: '2026-10' }, saying({ ...advice, top: { title: 'Look at this', detail: 'Because.', ref: real } }))
    expect(JSON.parse(readFileSync(paths.narrative('2026-10'), 'utf8')).top.ref).toBe(habits.opportunities.length ? real : undefined)
    await go({ kind: 'money', month: '2026-10' }, saying({ ...advice, top: { title: 'Look at this', detail: 'Because.', ref: 'made-up' } }))
    const saved = JSON.parse(readFileSync(paths.narrative('2026-10'), 'utf8'))
    expect(saved.top).toEqual({ title: 'Look at this', detail: 'Because.' })
  })

  it('keeps only the light facts that exist, with their quips', async () => {
    await go({ kind: 'money', month: '2026-10' }, saying(advice))
    const real = JSON.parse(readFileSync(paths.habitsFacts, 'utf8')).fun_candidates[0].id
    await go({ kind: 'money', month: '2026-10' }, saying({ ...advice, fun: [{ id: real, quip: 'Nice one.' }, { id: 'nope', quip: 'Invented.' }] }))
    expect(JSON.parse(readFileSync(paths.narrative('2026-10'), 'utf8')).fun).toEqual([{ id: real, quip: 'Nice one.' }])
  })
})

describe('the review of a year', () => {
  const year = { summary: 'A steady year.', went_well: [{ title: 'Kept saving', detail: 'The goal was met most months.' }], for_january: ['Move saving to payday.'] }

  it('is saved for that year, tied to its closed months and what was bought, when Claude’s answer fits', async () => {
    runDemo(root)
    await go({ kind: 'year', month: '2026-12' }, saying({ ...year, based_on: 'made-up', year: 1999 }, true))
    const saved = yearViewSchema.parse(JSON.parse(readFileSync(paths.yearView(2026), 'utf8')))
    expect(saved.year).toBe(2026)
    expect(saved.based_on).toBe(yearForReview(2026, closedMonths(paths), yearBuying(paths, 2026).basis).based_on)
    expect(existsSync(paths.yearFacts(2026))).toBe(true)
  })

  it('drops a month, an award or a shop that the facts do not hold', async () => {
    runDemo(root)
    const extra = {
      turns: [{ month: '2026-08', text: 'A calm one.' }, { month: '2026-02', text: 'Nothing is recorded here.' }],
      fun: [{ id: 'year-calm', quip: 'Well done.' }, { id: 'made-up', quip: 'No such award.' }],
      shops: [{ merchant: 'No Such Shop', category: 'food' }],
    }
    await go({ kind: 'year', month: '2026-12' }, saying({ ...year, ...extra }))
    const saved = yearViewSchema.parse(JSON.parse(readFileSync(paths.yearView(2026), 'utf8')))
    expect(saved.turns.map((t) => t.month)).toEqual(['2026-08'])
    expect(saved.fun.map((f) => f.id)).toEqual(['year-calm'])
    expect(saved.shops).toEqual([])
  })

  it('is not written for a year with no closed month, and Claude is not asked', async () => {
    runDemo(root)
    await expect(go({ kind: 'year', month: '2025-12' }, saying(year))).rejects.toThrow(/No month of 2025/)
    expect(existsSync(paths.yearView(2025))).toBe(false)
  })

  it('is given the skill’s own words', async () => {
    runDemo(root)
    const seen: { args?: string[]; input?: string } = {}
    await go({ kind: 'year', month: '2026-12' }, fake([init(), result(JSON.stringify(year))], seen))
    expect(seen.args![seen.args!.indexOf('--system-prompt') + 1]).toContain('Year review')
    expect(seen.input).toContain('year-2026.facts.json')
  })
})

describe('correcting a closed month', () => {
  it('may write fresh advice for it, only when it is being corrected', async () => {
    await go({ kind: 'money', month: '2026-10' }, saying(advice))
    closeMonth(paths, { month: '2026-10' }, NOW)
    await expect(go({ kind: 'money', month: '2026-10', correcting: 'yes' }, saying(advice))).rejects.toThrow(/is closed/)
    await go({ kind: 'money', month: '2026-10', correcting: true }, saying({ ...advice, summary: 'After the correction.' }))
    expect(closeMonth(paths, { month: '2026-10', reason: 'Fixed the food total' }, NOW)).toEqual({ month: '2026-10' })
    expect(JSON.parse(readFileSync(paths.monthFile('2026-10'), 'utf8')).narrative.summary).toBe('After the correction.')
  })
})

describe('closing a month', () => {
  it('needs advice first, the month to have ended, and a reason to correct it', async () => {
    expect(() => closeMonth(paths, { month: '2026-10' }, NOW)).toThrow()
    await go({ kind: 'money', month: '2026-10' }, saying(advice))
    expect(() => closeMonth(paths, { month: '2026-10' }, new Date(2026, 9, 20))).toThrow(/not ended/)
    expect(closeMonth(paths, { month: '2026-10' }, NOW)).toEqual({ month: '2026-10' })
    expect(existsSync(paths.monthFile('2026-10'))).toBe(true)
    expect(() => closeMonth(paths, { month: '2026-10' }, NOW)).toThrow(/why/)
    closeMonth(paths, { month: '2026-10', reason: 'Fixed a typo' }, NOW)
    expect(JSON.parse(readFileSync(paths.monthFile('2026-10'), 'utf8')).revision).toBe(2)
  })

  it('refuses something that is not a month', () => {
    expect(() => closeMonth(paths, { month: '../x' }, NOW)).toThrow(/Choose a month/)
  })
})

describe('reading a card statement', () => {
  const pdf = Buffer.from('%PDF-1.7\ninvented').toString('base64')
  const lines = (total: number, description = 'CONTOH MART') => ({
    previous_balance_rm: 0,
    total_due_rm: total,
    lines: [
      { date: '2026-10-01', description, amount_rm: 195, kind: 'purchase' },
      { date: '2026-10-20', description: 'UNRECORDED PLACE', amount_rm: 72.5, kind: 'purchase' },
    ],
  })
  const attach = () => {
    runDemo(root) // the invented months, with a card
    saveStatement(paths, '2026-10', 'demo-card', pdf)
  }
  const never = new AbortController().signal
  /** What the Mac reads on the invented page: who it is for, then the transactions. */
  const CARD = ['4000', '1234', '5678', '9010'].join(' ')
  const page = (...rows: string[]): PdfReader => async () => [{ from: 'text', words: rows.map((text, i) => ({ text, x: 0.1, y: (i + 1) / 50, h: 0.01 })) }]
  const read = page('PUAN CONTOH BINTI REKAAN', '12 JALAN REKAAN 50000', `Card Number ${CARD}`, '01 OCT CONTOH MART 195.00', '20 OCT UNRECORDED PLACE 72.50', 'Total balance due 267.50')
  const nothing = [init([])]
  const says = (value: object) => fake([...nothing, result(JSON.stringify(value))])
  const card = { month: '2026-10', card: 'demo-card' }
  const lookOver = () => markLookedOver(paths, 'demo-card')

  it('sends only the rows it needs, to a Claude with no tools in an empty folder', async () => {
    attach()
    const seen: { input?: string; cwd?: string; args?: string[] } = {}
    expect(await readStatements(paths, { ...card, seen: true }, never, fake([...nothing, result(JSON.stringify(lines(267.5)))], seen), read)).toEqual({ read: 1 })
    expect(seen.input).toContain('01 OCT CONTOH MART 195.00')
    expect(seen.input).toContain('267.50')
    expect(seen.input).not.toMatch(/PUAN|REKAAN|JALAN|50000|9010|\.pdf/)
    expect(seen.args![seen.args!.indexOf('--tools') + 1]).toBe('')
    expect(seen.args).not.toContain('--add-dir')
    expect(seen.cwd!.startsWith(paths.base)).toBe(false)
    expect(existsSync(seen.cwd!)).toBe(false)
    expect(statementsOf(paths, '2026-10')[0]!.check?.read_ok).toBe(true)
  })

  it('stops a Claude that started with any tool at all, even a reading one', async () => {
    attach()
    await expect(readStatements(paths, { ...card, seen: true }, never, fake([init(['Read']), result(JSON.stringify(lines(267.5)))]), read)).rejects.toThrow(/more than the text/)
    expect(existsSync(paths.statementLines('2026-10', 'demo-card'))).toBe(false)
  })

  it('shows what would go without asking Claude, and will not send the first of a card unseen', async () => {
    attach()
    const run: Runner = () => { throw new Error('Claude was asked') }
    expect(await previewStatement(paths, card, never, read)).toMatchObject({ seen: false, rows: 6, kept: 3 })
    await expect(readStatements(paths, card, never, run, read)).rejects.toThrow(/Look over/)
    // Pressing Refresh does not send it either.
    expect(await readStatements(paths, { month: '2026-10' }, never, run, read)).toEqual({ read: 0 })
    lookOver()
    expect(await previewStatement(paths, card, never, read)).toMatchObject({ seen: true })
    await expect(previewStatement(paths, { month: '2026-10', card: '../setup' }, never, read)).rejects.toThrow(/No statement/)
  })

  it('sends nothing, and never the file, when the page cannot be read or has no figures', async () => {
    attach()
    const run: Runner = () => { throw new Error('Claude was asked') }
    await expect(readStatements(paths, { ...card, seen: true }, never, run, async () => { throw new Error('This Mac could not read that PDF.') })).rejects.toThrow(/could not read/)
    await expect(readStatements(paths, { ...card, seen: true }, never, run, page('A letter'))).rejects.toThrow(/nothing was sent/)
  })

  it('hides a long number or a private term in a shop’s name, both as sent and as kept', async () => {
    attach()
    writeFileSync(join(root, 'private-terms.txt'), '# invented\nZzyzx\n')
    const seen: { input?: string } = {}
    const answer = result(JSON.stringify(lines(267.5, 'CONTOH ZZYZX 5550001112')))
    await readStatements(paths, { ...card, seen: true }, never, fake([...nothing, answer], seen), page('01 OCT CONTOH ZZYZX 5550001112  195.00', '20 OCT UNRECORDED PLACE 72.50'))
    expect(seen.input).not.toMatch(/ZZYZX|5550001112/i)
    expect(readFileSync(paths.statementLines('2026-10', 'demo-card'), 'utf8')).not.toMatch(/ZZYZX|5550001112/i)
  })

  it('keeps its dates and instalment table on this Mac, and the due date beats the day in Setup', async () => {
    attach()
    lookOver()
    const seen: { input?: string } = {}
    const withDates = page('01 OCT CONTOH MART 195.00', '20 OCT UNRECORDED PLACE 72.50', 'Statement Date 21 Oct 2026 Payment Due Date 11 Nov 2026', 'Summary of Instalment Plan', 'DEMO KETTLE 1,057.20 0.00% 88.10 5 440.50')
    await readStatements(paths, { month: '2026-10' }, never, fake([...nothing, result(JSON.stringify(lines(267.5)))], seen), withDates)
    expect(seen.input).not.toContain('KETTLE')
    expect(JSON.parse(readFileSync(paths.statementFacts('2026-10', 'demo-card'), 'utf8'))).toMatchObject({ due_date: '2026-11-11', plans: [{ description: 'DEMO KETTLE', principal_rm: 1057.2 }] })
    expect(statementsOf(paths, '2026-10')[0]).toMatchObject({ facts_read: true, dates: { statement: '2026-10-21', due: '2026-11-11' } })
  })

  it('reads them for a statement read before, without asking Claude', async () => {
    attach()
    expect(await readStatementFacts(paths, card, never, page('Statement Date 21 Oct 2026 Payment Due Date 11 Nov 2026'))).toEqual({ read: 1 })
    expect(statementsOf(paths, '2026-10')[0]!.dates?.due).toBe('2026-11-11')
    await expect(readStatementFacts(paths, { month: '2026-10', card: '../setup' }, never, read)).rejects.toThrow(/No statement/)
  })

  it('tries once more when the lines do not add up, then keeps the second reading with the warning', async () => {
    attach()
    lookOver()
    let calls = 0
    const run: Runner = async function* () {
      calls += 1
      yield JSON.stringify(init([]))
      yield JSON.stringify(result(JSON.stringify(lines(300))))
    }
    await readStatements(paths, { month: '2026-10' }, never, run, read)
    expect(calls).toBe(2)
    expect(statementsOf(paths, '2026-10')[0]!.check?.read_ok).toBe(false)
  })

  it('does nothing for a statement already read, or when none is attached', async () => {
    runDemo(root)
    lookOver()
    expect(await readStatements(paths, { month: '2026-10' }, never, says(lines(267.5)), read)).toEqual({ read: 0 })
    saveStatement(paths, '2026-10', 'demo-card', pdf)
    expect(await readStatements(paths, { month: '2026-10' }, never, says(lines(267.5)), read)).toEqual({ read: 1 })
    expect(await readStatements(paths, { month: '2026-10' }, never, says(lines(267.5)), read)).toEqual({ read: 0 })
  })

  it('is read again when that card is asked for by name', async () => {
    attach()
    await readStatements(paths, { ...card, seen: true }, never, says(lines(300)), read)
    expect(statementsOf(paths, '2026-10')[0]!.check?.read_ok).toBe(false)
    expect(await readStatements(paths, card, never, says(lines(267.5)), read)).toEqual({ read: 1 })
    expect(statementsOf(paths, '2026-10')[0]!.check?.read_ok).toBe(true)
  })

  it('is read first when advice is refreshed, and is not asked about a closed month', async () => {
    attach() // the invented months are closed
    lookOver()
    const inputs: string[] = []
    const run: Runner = async function* (options) {
      inputs.push(options.input)
      const statement = options.input.startsWith('Copy the statement')
      yield JSON.stringify(init(statement ? [] : undefined))
      yield JSON.stringify(result(JSON.stringify(statement ? lines(267.5) : advice)))
    }
    const refreshWith = (request: object) => refresh(paths, request, never, run, NOW, read)
    await expect(refreshWith({ kind: 'money', month: '2026-10' })).rejects.toThrow(/is closed/)
    expect(inputs).toHaveLength(0)
    await refreshWith({ kind: 'money', month: '2026-10', correcting: true })
    expect(inputs).toHaveLength(2)
    expect(inputs[0]).toMatch(/^Copy the statement/)
    expect(statementsOf(paths, '2026-10')[0]!.check).not.toBeNull()
  })
})

describe('the look back on a whole year', () => {
  const back = { summary: 'An invented year.', fun: [{ id: 'you-made-up', quip: 'Gone.' }], words: 'win:none', turns: [{ month: '2025-03', text: 'Another year.' }] }

  it('is written from its own facts, stamped by the app, and keeps only what the records hold', async () => {
    writeDemoLife(paths)
    const seen: { input?: string } = {}
    await go({ kind: 'life_year', month: '2026-12' }, fake([init(), result(JSON.stringify({ ...back, year: 1999 }))], seen))
    const saved = JSON.parse(readFileSync(paths.wholeYearView(2026), 'utf8'))
    expect(saved).toMatchObject({ year: 2026, summary: 'An invented year.', written_on: '2026-11-15', fun: [], turns: [] })
    expect(saved.words).toBeUndefined()
    expect(seen.input).toContain('life-year-2026.facts.json')
    expect(saved.based_on).toBe(JSON.parse(readFileSync(paths.wholeYearFacts(2026), 'utf8')).based_on)
  })

  it('is not written for a year to come, or one with nothing in it', async () => {
    await expect(go({ kind: 'life_year', month: '2027-12' }, saying(back))).rejects.toThrow('2027 has not begun.')
    await expect(go({ kind: 'life_year', month: '1999-12' }, saying(back))).rejects.toThrow('Nothing is recorded for 1999 yet.')
  })
})
