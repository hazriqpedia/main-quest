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
    // The new year waits its turn.
    expect(screen.queryByRole('region', { name: 'Your 2027' })).toBeNull()
    expect(stored().goals).toHaveLength(1)
  })

  it('takes an answer back when it is tapped again', async () => {
    await opened()
    pick('Invented open goal', 'Carry')
    expect(applyButton().disabled).toBe(false)
    pick('Invented open goal', 'Carry')
    expect(applyButton().disabled).toBe(true)
  })

  it('carries a goal, then moves on to choosing 2027', async () => {
    await opened()
    pick('Invented open goal', 'Carry')
    fireEvent.click(screen.getByRole('button', { name: 'Apply 1 change' }))
    await waitFor(() => expect(screen.getByText('1 change made.')).toBeTruthy())
    expect(posted[0]).toEqual({ year: 2026, ids: ['goal:g1'] })
    expect(stored().goals.map((g: { year: number }) => g.year)).toEqual([2026, 2027])
    const year = await screen.findByRole('region', { name: 'Your 2027' })
    await waitFor(() => expect(within(year).getByText('Invented open goal')).toBeTruthy())
    expect(within(year).getByText(/1 of 5 open goals/)).toBeTruthy()
    expect(screen.queryByRole('group', { name: /What happens to/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'See your 2027 goals' }).getAttribute('href')).toBe('#/life/goals/2027')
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

  it('leaves an unanswered goal where it is, and lets 2027 be chosen first', async () => {
    await opened()
    fireEvent.click(screen.getByRole('button', { name: 'Choose 2027 first' }))
    expect(await screen.findByRole('region', { name: 'Your 2027' })).toBeTruthy()
    expect(answers('Invented open goal')).toBeTruthy()
    expect(stored().goals).toHaveLength(1)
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
    expect((await screen.findByText('Someday · 1')).closest('details')!.textContent).toContain('Invented open goal')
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

  const draft = (extra: object = {}) => writeFileSync(paths.lifeYearView(2027), JSON.stringify({
    schema_version: 1, written_on: '2026-12-05', based_on: 'x', year: 2027, summary: 'Invented plan.', points: [], ...extra,
  }))
  const claude = async () => within(await screen.findByRole('region', { name: 'Claude’s view of 2027' }))

  it('shows Claude’s draft, and adds an idea with its first step only on a tap', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    draft({
      history: [{ title: 'Invented pattern', detail: 'Invented detail.' }],
      suggested: [{ title: 'Invented idea', area: 'health', year: 2027, why: 'Invented reason.', first_step: 'Invented step.' }],
    })
    await opened()
    const view = await claude()
    expect(view.getByText('Invented plan.')).toBeTruthy()
    expect(view.getByText('Invented pattern')).toBeTruthy()
    expect(stored().goals).toHaveLength(0)
    fireEvent.click(view.getByRole('button', { name: '+ Add to 2027: Invented idea' }))
    await waitFor(() => expect(stored().goals).toHaveLength(1))
    expect(stored().goals[0]).toMatchObject({ title: 'Invented idea', year: 2027, steps: [{ text: 'Invented step.', from: 'claude' }], done: false })
    expect(stored().goals[0]).not.toHaveProperty('why')
    await waitFor(() => expect(view.queryByRole('button', { name: /Invented idea/ })).toBeNull())
  })

  it('shows everything the draft says, not only what can be tapped', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    draft({ cheer: 'Invented praise.', points: [{ title: 'Invented gap', detail: 'Invented gap detail.' }] })
    await opened()
    const view = await claude()
    expect(view.getByText('Invented praise.')).toBeTruthy()
    expect(view.getByText('Invented gap')).toBeTruthy()
  })

  it('takes a theme idea on a tap', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    draft({ themes: [{ title: 'Invented theme', why: 'Invented reason.' }] })
    await opened()
    const view = await claude()
    fireEvent.click(view.getByRole('button', { name: 'Use theme: Invented theme' }))
    await waitFor(() => expect(stored().themes).toEqual([{ year: 2027, text: 'Invented theme' }]))
    await waitFor(() => expect(view.getByText('✓ your theme')).toBeTruthy())
  })

  it('offers changes to a goal the year has, each saved only when tapped', async () => {
    writeFileSync(paths.life, JSON.stringify({
      schema_version: 1,
      goals: [{ id: 'n1', year: 2027, title: 'Invented big goal', area: 'other', done: false }, { id: 'n2', year: 2027, title: 'Invented later goal', area: 'other', done: false }],
      happened: [],
    }))
    draft({ advice: [
      { ref: 'n1', call: 'shrink', why: 'Invented reason.', title: 'Invented small goal', first_step: 'Invented step' },
      { ref: 'n2', call: 'someday', why: 'Invented other reason.' },
      { ref: 'gone', call: 'keep', why: 'Not shown.' },
    ] })
    await opened()
    const view = await claude()
    expect(view.queryByText('Not shown.')).toBeNull()
    fireEvent.click(view.getByRole('button', { name: 'Use first step: Invented step' }))
    await waitFor(() => expect(stored().goals[0].first_step).toBe('Invented step'))
    fireEvent.click(await view.findByRole('button', { name: 'Rename to “Invented small goal”' }))
    await waitFor(() => expect(stored().goals[0]).toMatchObject({ title: 'Invented small goal', renamed_from: 'Invented big goal' }))
    fireEvent.click(await view.findByRole('button', { name: 'Put in Someday' }))
    await waitFor(() => expect(stored().goals[1].someday).toBe(true))
  })

  it('keeps the answer to what Claude asks, for the next draft', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    draft({ questions: ['Invented question?'] })
    await opened()
    const view = await claude()
    fireEvent.change(await view.findByLabelText('Answer: Invented question?'), { target: { value: 'Invented answer' } })
    fireEvent.click(view.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(loadAbout(paths).about.notes).toMatchObject([{ question: 'Invented question?', text: 'Invented answer' }]))
  })

  it('offers to have Claude draft 2027 when it has no theme or goals', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    await opened()
    expect(await screen.findByRole('button', { name: 'Draft my 2027 with Claude' })).toBeTruthy()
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
    await opened()
    const year = (await screen.findByRole('region', { name: 'Your 2027' })) as HTMLElement
    fireEvent.click(await within(year).findByRole('button', { name: 'Put in Someday' }))
    const someday = (await screen.findByText('Someday · 1')).closest('details')!
    fireEvent.click(within(someday).getByRole('button', { name: 'Bring to 2027' }))
    await waitFor(() => expect(within(year).getByText('Invented next goal')).toBeTruthy())
    expect(stored().goals).toHaveLength(1)
    expect(stored().goals[0]).not.toHaveProperty('someday')
  })
})
