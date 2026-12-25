// @vitest-environment jsdom
/** The Start next year page against the real data service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { readLife, saveLife } from '../../server/life.ts'
import { applyRolloverFiles, readRollover } from '../../server/rollover.ts'
import { loadAbout, saveAbout } from '../../server/savings.ts'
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
  vi.stubGlobal('confirm', () => true)
  vi.stubGlobal('fetch', async (url: string, init?: { method?: string; body?: string }) => {
    const { pathname } = new URL(url, 'http://localhost')
    const body = init?.body ? JSON.parse(init.body) : undefined
    try {
      if (pathname === '/api/life') {
        if (init?.method === 'PUT') saveLife(paths, body.value, body.version)
        return { ok: true, status: 200, json: async () => readLife(paths, now) }
      }
      if (pathname === '/api/about') {
        if (init?.method === 'PUT') saveAbout(paths, body.value, body.version)
        return { ok: true, status: 200, json: async () => loadAbout(paths) }
      }
      if (init?.method === 'POST') {
        posted.push(body)
        return { ok: true, status: 200, json: async () => applyRolloverFiles(paths, body, now) }
      }
      return { ok: true, status: 200, json: async () => readRollover(paths, undefined, now) }
    } catch (error) {
      return { ok: false, status: 400, json: async () => ({ error: (error as Error).message }) }
    }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

describe('Start next year', () => {
  const answers = (title: string) => within(screen.getByRole('group', { name: `What happens to ${title}` }))
  const pick = (title: string, way: string) => fireEvent.click(answers(title).getByRole('button', { name: way }))
  const applyButton = () => screen.getByRole('button', { name: /^Apply/ }) as HTMLButtonElement
  const stored = () => JSON.parse(readFileSync(paths.life, 'utf8'))
  const twoOpen = (extra: object[] = []) => writeFileSync(paths.life, JSON.stringify({
    schema_version: 1,
    goals: [
      ...extra,
      { id: 'g1', year: 2026, title: 'Invented first', area: 'other', done: false },
      { id: 'g2', year: 2026, title: 'Invented second', area: 'other', done: false },
    ],
    happened: [],
  }))
  const opened = async () => {
    render(<Rollover />)
    await screen.findByRole('heading', { name: 'Start 2027' })
  }

  it('asks about each unfinished goal with nothing chosen, and writes nothing until Apply', async () => {
    await opened()
    for (const way of ['Done', 'Carry', 'Someday', 'Let go']) expect(answers('Invented open goal').getByRole('button', { name: way }).getAttribute('aria-pressed')).toBe('false')
    expect(applyButton().disabled).toBe(true)
    expect(screen.getByText(/Nothing from 2026 changes until you press Apply/)).toBeTruthy()
    expect(screen.queryByRole('textbox', { name: /slipped/ })).toBeNull()
    expect(stored().goals).toHaveLength(1)
  })

  it('takes an answer back when it is tapped again', async () => {
    await opened()
    pick('Invented open goal', 'Carry')
    expect(applyButton().disabled).toBe(false)
    pick('Invented open goal', 'Carry')
    expect(applyButton().disabled).toBe(true)
  })

  it('carries a goal, then leads on to choosing 2027', async () => {
    await opened()
    pick('Invented open goal', 'Carry')
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1 change' }))
    await waitFor(() => expect(screen.getByText('1 change made.')).toBeTruthy())
    expect(posted[0]).toEqual({ year: 2026, ids: ['goal:g1'] })
    expect(stored().goals.map((g: { year: number }) => g.year)).toEqual([2026, 2027])
    expect(screen.queryByRole('group', { name: /What happens to/ })).toBeNull()
    const on = screen.getByRole('link', { name: 'Choose your goals for 2027' })
    expect(on.getAttribute('href')).toBe('#/life/goals/2027')
  })

  it('ticks a goal done after all, and lets another go with the reason, without copying either', async () => {
    twoOpen()
    await opened()
    pick('Invented first', 'Done')
    pick('Invented second', 'Let go')
    fireEvent.change(screen.getByRole('textbox', { name: 'Why Invented second slipped' }), { target: { value: 'Invented reason' } })
    fireEvent.click(screen.getByRole('button', { name: 'Apply 2 changes' }))
    await waitFor(() => expect(screen.getByText('2 changes made.')).toBeTruthy())
    expect(stored().goals).toHaveLength(2)
    expect(stored().goals[0]).toMatchObject({ done: true, done_on: '2026-12-05' })
    expect(stored().goals[1]).toMatchObject({ let_go: true, slipped: 'Invented reason', done: false })
  })

  it('opens with what was finished in the year that is ending', async () => {
    twoOpen([{ id: 'd', year: 2026, title: 'Invented finished', area: 'other', done: true }])
    await opened()
    const finished = within(screen.getByRole('region', { name: 'Finished in 2026' }))
    expect(finished.getByText('You finished 1 goal in 2026.')).toBeTruthy()
    expect(finished.getByText('Invented finished')).toBeTruthy()
  })

  it('lists what to check by hand, and does not offer to change it', async () => {
    render(<Rollover />)
    const check = (await screen.findByRole('region', { name: 'Check by hand' })) as HTMLElement
    expect(within(check).getByText('Tax reliefs')).toBeTruthy()
  })

  it('asks why a carried goal slipped, and can carry it into Someday instead', async () => {
    await opened()
    pick('Invented open goal', 'Carry')
    fireEvent.change(screen.getByRole('textbox', { name: 'Why Invented open goal slipped' }), { target: { value: 'Invented reason' } })
    fireEvent.click(applyButton())
    await waitFor(() => expect(screen.getByText('1 change made.')).toBeTruthy())
    expect(stored().goals.at(-1)).toMatchObject({ year: 2027, carried_from: 2026, slipped: 'Invented reason' })
  })

  it('parks an old goal in Someday without asking why', async () => {
    await opened()
    pick('Invented open goal', 'Someday')
    expect(screen.queryByRole('textbox', { name: /slipped/ })).toBeNull()
    fireEvent.click(applyButton())
    await waitFor(() => expect(screen.getByText('1 change made.')).toBeTruthy())
    expect(posted[0]).toMatchObject({ goals: { 'goal:g1': { someday: true } } })
    expect(stored().goals.at(-1)).toMatchObject({ year: 2027, someday: true })
  })

  it('will not apply more than five open goals for 2027', async () => {
    twoOpen(['a', 'b', 'c', 'd'].map((id) => ({ id, year: 2027, title: `Invented ${id}`, area: 'other', done: false })))
    await opened()
    pick('Invented first', 'Carry')
    expect(screen.getByText('2027 will have 5 of 5 open goals.')).toBeTruthy()
    pick('Invented second', 'Carry')
    expect(screen.getByRole('alert').textContent).toMatch(/can hold 5 open goals and has 4 already\. Put 1 more in Someday/)
    expect(applyButton().disabled).toBe(true)
  })
})
