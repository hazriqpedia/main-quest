// @vitest-environment jsdom
/** The Start next year page against the real data service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { applyRolloverFiles, readRollover } from '../../server/rollover.ts'
import { Rollover } from './Rollover.tsx'

let root: string
let paths: DataPaths
const now = new Date('2026-12-05T10:00:00')
const posted: unknown[] = []

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-rollpage-'))
  runDemo(root)
  paths = dataPaths(root)
  writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [{ id: 'g1', year: 2026, title: 'Invented open goal', area: 'other', done: false }], happened: [] }))
  posted.length = 0
  vi.stubGlobal('fetch', async (_url: string, init?: { method?: string; body?: string }) => {
    if (init?.method === 'POST') {
      const body = JSON.parse(init.body ?? '{}')
      posted.push(body)
      return { ok: true, status: 200, json: async () => applyRolloverFiles(paths, body, now) }
    }
    return { ok: true, status: 200, json: async () => readRollover(paths, undefined, now) }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

describe('Start next year', () => {
  it('lists what could be carried over, ticked, and says nothing is written until Apply', async () => {
    render(<Rollover />)
    expect(await screen.findByRole('heading', { name: 'Start 2027' })).toBeTruthy()
    const goal = screen.getByRole('checkbox', { name: /Invented open goal/ }) as HTMLInputElement
    expect(goal.checked).toBe(true)
    expect(screen.getByText(/Nothing changes until you press Apply/)).toBeTruthy()
    expect(JSON.parse(readFileSync(paths.life, 'utf8')).goals).toHaveLength(1)
  })

  it('applies only what is still ticked, then has nothing left to offer', async () => {
    render(<Rollover />)
    await screen.findByRole('heading', { name: 'Start 2027' })
    const buttons = screen.getAllByRole('checkbox') as HTMLInputElement[]
    expect(buttons.length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: /Apply 1 change$/ }))
    await waitFor(() => expect(screen.getByText(/1 change made/)).toBeTruthy())
    expect(posted[0]).toEqual({ year: 2026, ids: ['goal:g1'] })
    expect(JSON.parse(readFileSync(paths.life, 'utf8')).goals.map((g: { year: number }) => g.year)).toEqual([2026, 2027])
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('leaves out what was unticked', async () => {
    render(<Rollover />)
    const goal = await screen.findByRole('checkbox', { name: /Invented open goal/ })
    fireEvent.click(goal)
    expect((screen.getByRole('button', { name: /Apply/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('lists what to check by hand, and does not offer to change it', async () => {
    render(<Rollover />)
    const check = (await screen.findByRole('region', { name: 'Check by hand' })) as HTMLElement
    expect(within(check).getByText('Tax reliefs')).toBeTruthy()
  })
})
