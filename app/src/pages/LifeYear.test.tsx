// @vitest-environment jsdom
/** Life › Year against the real data service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { writeDemoLife } from '../../../domains/life/demo.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { readLife, saveLife } from '../../server/life.ts'
import { readYear } from '../../server/yearData.ts'
import { LifeYear } from './LifeYear.tsx'

let root: string
let paths: DataPaths
let now: Date

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-lifeyearpage-'))
  runDemo(root)
  paths = dataPaths(root)
  writeDemoLife(paths)
  now = new Date(2026, 11, 10)
  vi.stubGlobal('fetch', async (url: string, init?: { method?: string; body?: string }) => {
    const at = new URL(url, 'http://x')
    if (at.pathname === '/api/year') return { ok: true, status: 200, json: async () => readYear(paths, Number(at.searchParams.get('year')), now) }
    if (at.pathname !== '/api/life') throw new Error(`Unexpected request ${at.pathname}`)
    if (init?.method === 'PUT') {
      const sent = JSON.parse(init.body!)
      saveLife(paths, sent.value, sent.version)
    }
    return { ok: true, status: 200, json: async () => readLife(paths) }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
  window.location.hash = ''
})

const regions = () => screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))
const open = async (year: number) => {
  render(<LifeYear year={year} />)
  await screen.findByRole('heading', { level: 1 })
}

describe('Life › Year', () => {
  it('answers first, then shows life and money together', async () => {
    await open(2026)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your 2026, the year you turn 32so far')
    expect(regions()).toEqual(['Claude’s view', 'What you did', 'Money', 'Year score', 'The year in nights', 'What it says about you', 'Your journey', 'Your years side by side', 'How 2026 felt', 'In your own words', 'Not known yet', 'How this is counted'])
    expect(screen.getByRole('link', { name: 'See what 2026 was spent on' }).getAttribute('href')).toBe('#/money-year/2026')
    expect(screen.getByRole('link', { name: 'Start 2027' }).getAttribute('href')).toBe('#/rollover')
  })

  it('reads every subject of a month at once, and never a missing one as zero', async () => {
    await open(2026)
    const chart = within(screen.getByRole('group', { name: 'Each month of 2026' }))
    expect(chart.getAllByRole('button')).toHaveLength(12)
    const october = chart.getByRole('button', { name: /^October 2026/ })
    for (const part of ['bought RM', 'slept 6 h', 'min of walks', 'pay RM']) expect(october.getAttribute('aria-label')).toContain(part)
    expect(chart.getByRole('button', { name: /^December 2026/ }).getAttribute('aria-label')).toContain('sleep not recorded, walking not recorded')
    fireEvent.click(october)
    expect(screen.getByText('October 2026').parentElement!.textContent).toContain('slept 6 h')
  })

  it('tells each chapter of work, starting with the one the year was in', async () => {
    await open(2025)
    const journey = within(screen.getByRole('region', { name: 'Your journey' }))
    expect(journey.getByRole('button', { pressed: true }).getAttribute('aria-label')).toMatch(/^Small Boat Studio/)
    fireEvent.click(journey.getByRole('button', { name: /^Papaya Press/ }))
    expect(journey.getByText('Junior Editor, then Editor')).toBeTruthy()
    expect(journey.getByText('RM 1,900 to 2,560')).toBeTruthy()
  })

  it('keeps how the year felt, takes a tap back, and leaves last year alone', async () => {
    await open(2026)
    const felt = within(screen.getByRole('region', { name: 'How 2026 felt' }))
    const tap = async (part: string, value: number) => {
      const button = within(felt.getByRole('group', { name: `How ${part} felt` })).getByRole('button', { name: `${value} of 5` })
      await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false))
      fireEvent.click(button)
    }
    const stored = () => JSON.parse(readFileSync(paths.life, 'utf8')).felt
    await tap('work', 4)
    await waitFor(() => expect(stored().find((f: { year: number }) => f.year === 2026)?.parts).toEqual({ work: 4 }))
    expect(felt.getByText('3 in 2025', { selector: 'li:first-child span' })).toBeTruthy()
    cleanup()

    await open(2026)
    await waitFor(() => expect(within(screen.getByRole('group', { name: 'How work felt' })).getByRole('button', { pressed: true }).textContent).toBe('4'))
    fireEvent.click(within(screen.getByRole('group', { name: 'How work felt' })).getByRole('button', { name: '4 of 5' }))
    await waitFor(() => expect(stored().map((f: { year: number }) => f.year)).toEqual([2025]))
  })

  it('shows what Claude wrote, in tabs, with what connects', async () => {
    writeFileSync(paths.wholeYearView(2026), JSON.stringify({
      schema_version: 1, written_on: '2026-12-01', based_on: 'x', year: 2026, summary: 'An invented year.',
      went_well: [{ title: 'Kept walking', detail: 'Most weeks.' }], touch: [{ title: 'Work and nights', detail: 'They went together.' }], next: ['Go to bed once before eleven.'],
      turns: [{ month: '2026-08', text: 'The islands.' }], questions: ['What would you keep?'],
    }))
    await open(2026)
    const view = within(screen.getByRole('region', { name: 'Claude’s view' }))
    expect(view.getAllByRole('tab').map((t) => t.textContent)).toEqual(['What went well1', 'How it connects1', 'What’s next1'])
    expect(view.getByText('What would you keep?')).toBeTruthy()
    expect(screen.getByRole('list', { name: 'What stood out' }).textContent).toContain('The islands.')
  })

  it('leaves out what an early year does not have', async () => {
    await open(2018)
    expect(regions()).toEqual(['Your journey', 'Your years side by side', 'In your own words', 'How this is counted'])
    expect(screen.queryByText(/not recorded as/)).toBeNull()
  })

  it('says so plainly when a year has nothing, and still shows the longer story', async () => {
    await open(2016)
    expect(screen.getByText(/Nothing is recorded for 2016 yet/)).toBeTruthy()
    expect(regions()).toEqual(['Your journey', 'Your years side by side'])
    expect(screen.queryByText('How this is counted')).toBeNull()
  })

  it('does not compare or look back on a year that has just begun', async () => {
    now = new Date(2027, 0, 1, 12)
    await open(2027)
    expect(await screen.findByText('2027 has just begun.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'look back on 2026' }).getAttribute('href')).toBe('#/life/2026')
    expect(screen.queryByText(/stayed about the same/)).toBeNull()
    expect(screen.queryByText(/Write a look back on 2027/)).toBeNull()
  })
})
