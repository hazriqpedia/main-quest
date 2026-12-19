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
  it('lists what could be carried over, ticked, and says nothing is written until Apply', async () => {
    render(<Rollover />)
    expect(await screen.findByRole('heading', { name: 'Start 2027' })).toBeTruthy()
    const goal = screen.getByRole('checkbox', { name: /Invented open goal/ }) as HTMLInputElement
    expect(goal.checked).toBe(true)
    expect(screen.getByText(/nothing is carried until you press Apply/)).toBeTruthy()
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
    // The carried goal is now one of 2027's, and nothing is left to tick.
    const year = screen.getByRole('region', { name: 'Your 2027' })
    await waitFor(() => expect(within(year).getByText('Invented open goal')).toBeTruthy())
    expect(within(year).getByText(/1 of 5 open goals/)).toBeTruthy()
    expect(screen.queryByRole('checkbox', { name: /Invented open goal$/ })).toBeNull()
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

  it('asks why a carried goal slipped, and can carry it into Someday instead', async () => {
    render(<Rollover />)
    await screen.findByRole('heading', { name: 'Start 2027' })
    fireEvent.change(screen.getByRole('textbox', { name: 'Why Invented open goal slipped' }), { target: { value: 'Invented reason' } })
    fireEvent.click(within(screen.getByRole('group', { name: 'Where Invented open goal goes' })).getByRole('button', { name: 'Someday' }))
    fireEvent.click(screen.getByRole('button', { name: /^Apply/ }))
    await waitFor(() => expect(screen.getByText(/change made/)).toBeTruthy())
    expect((posted[0] as { goals: unknown }).goals).toEqual({ 'goal:g1': { someday: true, slipped: 'Invented reason' } })
    const saved = JSON.parse(readFileSync(paths.life, 'utf8')).goals.at(-1)
    expect(saved).toMatchObject({ year: 2027, someday: true, slipped: 'Invented reason' })
    const someday = screen.getByRole('region', { name: 'Someday' })
    await waitFor(() => expect(within(someday).getByText('Invented open goal')).toBeTruthy())
    expect(within(someday).getByText(/Invented reason/)).toBeTruthy()
  })

  it('carries goals while 2027 has room, puts the rest in Someday, and will not apply more than five', async () => {
    const goals = [
      ...['a', 'b', 'c', 'd'].map((id) => ({ id, year: 2027, title: `Invented ${id}`, area: 'other', done: false })),
      { id: 'g1', year: 2026, title: 'Invented first', area: 'other', done: false },
      { id: 'g2', year: 2026, title: 'Invented second', area: 'other', done: false },
    ]
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals, happened: [] }))
    render(<Rollover />)
    await screen.findByRole('heading', { name: 'Start 2027' })
    const way = (title: string) => within(screen.getByRole('group', { name: `Where ${title} goes` }))
    expect(way('Invented first').getByRole('button', { name: 'Carry to 2027' }).getAttribute('aria-pressed')).toBe('true')
    expect(way('Invented second').getByRole('button', { name: 'Someday' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(way('Invented second').getByRole('button', { name: 'Carry to 2027' }))
    expect(screen.getByRole('alert').textContent).toMatch(/can hold 5 open goals and has 4 already\. Put 1 more in Someday/)
    expect((screen.getByRole('button', { name: /^Apply/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('sets the theme, a why and a first step for 2027, saved as they are typed', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [{ id: 'n1', year: 2027, title: 'Invented next goal', area: 'other', done: false }], happened: [] }))
    render(<Rollover />)
    const year = (await screen.findByRole('region', { name: 'Your 2027' })) as HTMLElement
    await waitFor(() => expect(within(year).getByText('Invented next goal')).toBeTruthy())
    const type = async (link: string, label: string, text: string) => {
      fireEvent.click(within(year).getByRole('button', { name: link }))
      const box = within(year).getByRole('textbox', { name: label })
      fireEvent.change(box, { target: { value: text } })
      fireEvent.keyDown(box, { key: 'Enter' })
      await waitFor(() => expect(within(year).getByText(text)).toBeTruthy())
    }
    await type('+ Theme for 2027', 'Theme for 2027', 'Invented theme')
    await type('+ Why', 'Why', 'Invented why')
    await type('+ First step', 'First step', 'Invented step')
    const saved = JSON.parse(readFileSync(paths.life, 'utf8'))
    expect(saved.themes).toEqual([{ year: 2027, text: 'Invented theme' }])
    expect(saved.goals[0]).toMatchObject({ why: 'Invented why', first_step: 'Invented step' })
  })

  it('parks a 2027 goal in Someday and brings it back', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [{ id: 'n1', year: 2027, title: 'Invented next goal', area: 'other', done: false }], happened: [] }))
    render(<Rollover />)
    const year = (await screen.findByRole('region', { name: 'Your 2027' })) as HTMLElement
    fireEvent.click(await within(year).findByRole('button', { name: 'Put in Someday' }))
    const someday = screen.getByRole('region', { name: 'Someday' })
    fireEvent.click(await within(someday).findByRole('button', { name: 'Bring to 2027' }))
    await waitFor(() => expect(within(year).getByText('Invented next goal')).toBeTruthy())
    expect(JSON.parse(readFileSync(paths.life, 'utf8')).goals[0]).not.toHaveProperty('someday')
  })
})
