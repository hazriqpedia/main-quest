import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { applyRolloverFiles, readRollover } from './rollover.ts'

let root: string
let paths: DataPaths
const now = new Date('2026-12-05T10:00:00')
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-rollover-'))
  runDemo(root)
  paths = dataPaths(root)
  // Invented: a target that has run out, an unfinished goal, and a yearly event that has passed.
  const accounts = read(paths.accounts)
  accounts.accounts[0].goal = { target: 999_999, by: '2026-12' }
  writeFileSync(paths.accounts, JSON.stringify(accounts))
  const goals = read(paths.goals)
  goals.events.push({ id: 'yearly', name: 'Invented yearly day', date: '2026-03-03', yearly: true, saved_rm: 50 })
  writeFileSync(paths.goals, JSON.stringify(goals))
  writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [{ id: 'g1', year: 2026, title: 'Invented open goal', area: 'other', done: false }], happened: [] }))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('starting the next year', () => {
  it('looks at the year that is ending when it is December, and writes nothing', () => {
    const before = readFileSync(paths.life, 'utf8')
    const plan = readRollover(paths, undefined, now)
    expect(plan).toMatchObject({ year: 2026, next: 2027 })
    expect(plan.items.map((i) => i.id)).toEqual(['goal:g1', `target:${read(paths.accounts).accounts[0].id}`, 'event:yearly'])
    expect(readFileSync(paths.life, 'utf8')).toBe(before)
    expect(existsSync(paths.history)).toBe(false)
  })

  it('looks at last year when it is January', () => {
    expect(readRollover(paths, undefined, new Date('2027-01-08T10:00:00')).year).toBe(2026)
  })

  it('writes only the chosen items, keeping a copy of what it replaces', () => {
    const result = applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1', 'event:yearly'] }, now)
    expect(result.applied).toEqual(['goal:g1', 'event:yearly'])
    expect(read(paths.life).goals.map((g: { year: number }) => g.year)).toEqual([2026, 2027])
    const moved = read(paths.goals).events.find((e: { id: string }) => e.id === 'yearly')
    expect(moved).toMatchObject({ date: '2027-03-03' })
    expect(moved.saved_rm).toBeUndefined()
    expect(read(paths.accounts).accounts[0].goal.by).toBe('2026-12')
    expect(readdirSync(paths.history).length).toBeGreaterThanOrEqual(2)
  })

  it('does nothing the second time, and for ids that are not on offer', () => {
    applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1'] }, now)
    const before = readFileSync(paths.life, 'utf8')
    expect(applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1', 'nonsense'] }, now).applied).toEqual([])
    expect(readFileSync(paths.life, 'utf8')).toBe(before)
  })

  it('refuses a request that is not a year and a list of ids', () => {
    expect(() => applyRolloverFiles(paths, { year: 'soon', ids: [] }, now)).toThrow(/year/)
    expect(() => applyRolloverFiles(paths, { year: 2026, ids: 'all' }, now)).toThrow(/ids/)
  })
})

describe('five open goals', () => {
  const lifeWith = (goals: object[]) => writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals, happened: [] }))
  const open = (id: string, year: number) => ({ id, year, title: `Invented ${id}`, area: 'other', done: false })

  it('refuses to carry a goal into a year that already has five, and writes nothing', () => {
    lifeWith([open('g1', 2026), ...['a', 'b', 'c', 'd', 'e'].map((id) => open(id, 2027))])
    const before = readFileSync(paths.life, 'utf8')
    expect(readRollover(paths, undefined, now).goals_next).toEqual({ open: 5, limit: 5 })
    expect(() => applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1'] }, now)).toThrow(/can hold 5 open goals.*Put 1 in Someday/)
    expect(readFileSync(paths.life, 'utf8')).toBe(before)
  })

  it('carries it into Someday instead, with why it slipped', () => {
    lifeWith([open('g1', 2026), ...['a', 'b', 'c', 'd', 'e'].map((id) => open(id, 2027))])
    const result = applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1'], goals: { 'goal:g1': { someday: true, slipped: 'Invented reason' } } }, now)
    expect(result.applied).toEqual(['goal:g1'])
    expect(read(paths.life).goals.at(-1)).toMatchObject({ year: 2027, someday: true, slipped: 'Invented reason' })
  })

  it('refuses choices it does not understand', () => {
    expect(() => applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1'], goals: { 'goal:g1': { someday: 'yes' } } }, now)).toThrow(/goals/)
    expect(() => applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1'], goals: { 'goal:g1': { delete: true } } }, now)).toThrow(/goals/)
    expect(() => applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1'], goals: { 'goal:g1': { slipped: 'x'.repeat(201) } } }, now)).toThrow(/goals/)
    expect(() => applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1'], goals: [] }, now)).toThrow(/goals/)
    expect(() => applyRolloverFiles(paths, { year: 2026, ids: ['goal:g1'], goals: { 'goal:g1': { done: true, let_go: true } } }, now)).toThrow(/at most one/)
  })
})

