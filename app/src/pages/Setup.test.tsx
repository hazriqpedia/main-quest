// @vitest-environment jsdom
/** The real Setup screen against the real save service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { planOf } from '../../server/plan.ts'
import { readRecords, saveProfile, saveSetup } from '../../server/records.ts'
import { loadAbout, saveAbout } from '../../server/savings.ts'
import { Setup } from './Setup.tsx'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-setup-'))
  runDemo(root)
  paths = dataPaths(root)
  const setup = JSON.parse(readFileSync(paths.setup, 'utf8'))
  setup.pay = [
    { from: '2024-01', net_rm: 3000, check_month: true },
    { from: '2025-01', net_rm: 3500 },
    { from: '2026-01', net_rm: 4000, reason: 'joined' },
  ]
  writeFileSync(paths.setup, JSON.stringify(setup))
  writeFileSync(
    paths.profile,
    JSON.stringify({
      schema_version: 1,
      about: {},
      weight: [],
      career: [
        { from: '2022-03', to: '2025-12', employer: 'Old Example', role: 'Junior', highlights: ['Did a thing'] },
        { from: '2026-01', employer: 'Example Co', role: 'Tester', highlights: ['Shipped it', 'Led it'] },
      ],
    }),
  )

  vi.stubGlobal('confirm', () => true)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname, searchParams } = new URL(url, 'http://localhost')
    const month = searchParams.get('month')!
    const sent = options?.body ? JSON.parse(options.body) : undefined
    let body: unknown
    if (pathname === '/api/records') body = readRecords(paths, month)
    else if (pathname === '/api/setup') body = { version: saveSetup(paths, sent.value, sent.version), plan: planOf(paths, month) }
    else if (pathname === '/api/profile') body = { version: saveProfile(paths, sent.value, sent.version) }
    else if (pathname === '/api/about') {
      if (options?.method === 'PUT') saveAbout(paths, sent.value, sent.version)
      body = loadAbout(paths)
    } else if (pathname === '/api/home') body = { upkeep: [{ id: 'backup', title: 'Backup', last: null, next: null, href: null }] }
    else throw new Error(`Unexpected request ${pathname}`)
    return { ok: true, status: 200, json: async () => body }
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

const SAVED = { timeout: 3000 }
const setupFile = () => JSON.parse(readFileSync(paths.setup, 'utf8'))
const career = () => JSON.parse(readFileSync(paths.profile, 'utf8')).career
const line = (name: RegExp) => screen.getByRole('button', { name })
const type = (label: string, value: string) => {
  const input = screen.getByRole('textbox', { name: label })
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value } })
}

async function open() {
  render(<Setup month="2026-11" />)
  await screen.findByRole('heading', { name: 'Work' })
}

describe('Setup: pay and work', () => {
  it('reads as text: no fields until a line is tapped', async () => {
    await open()
    expect(line(/RM 4,000\.00 take-home/)).toBeTruthy()
    expect(line(/^Tester · Example Co/)).toBeTruthy()
    for (const label of ['Take-home', 'Employer', 'Highlights', 'Pay from month']) {
      expect(screen.queryByRole('textbox', { name: label })).toBeNull()
    }
  })

  it('folds earlier pay and jobs away', async () => {
    await open()
    const history = screen.getByText(/Pay history · 2 · 1 to check the month/).closest('details')!
    expect(history.open).toBe(false)
    expect(within(history).getByText('Jan 2025')).toBeTruthy()
    expect(screen.getByText('Earlier jobs · 1').closest('details')!.open).toBe(false)
  })

  it('edits one line at a time and saves', async () => {
    await open()
    fireEvent.click(line(/^Tester · Example Co/))
    type('Role', 'Senior Tester')
    await waitFor(() => expect(career().find((j: { employer: string }) => j.employer === 'Example Co').role).toBe('Senior Tester'), SAVED)

    fireEvent.click(line(/RM 4,000\.00 take-home/))
    expect(screen.queryByRole('textbox', { name: 'Role' })).toBeNull()
    expect(screen.getByRole('textbox', { name: 'Take-home' })).toBeTruthy()
  })

  it('takes a typed month, and keeps the old one while it is incomplete', async () => {
    await open()
    fireEvent.click(line(/^Tester · Example Co/))
    const started = screen.getByRole('textbox', { name: 'Started' }) as HTMLInputElement
    expect(started.value).toBe('Jan 2026')

    type('Started', 'Feb')
    expect(screen.getByText('Like Sep 2026')).toBeTruthy()
    fireEvent.blur(started)
    expect(started.value).toBe('Jan 2026')

    type('Started', 'Feb 2026')
    await waitFor(() => expect(career().some((j: { from: string }) => j.from === '2026-02')).toBe(true), SAVED)
  })

  it('does not complain about a new line before anything is typed', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: '+ Pay change' }))
    fireEvent.click(screen.getByRole('button', { name: '+ Job' }))
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(screen.queryByText(/Not saved/)).toBeNull()
    expect(setupFile().pay).toHaveLength(3)
    expect(career()).toHaveLength(2)
  })

  it('never deletes a saved job just because its name was cleared', async () => {
    await open()
    fireEvent.click(line(/^Tester · Example Co/))
    type('Employer', '')
    // Shown in the side column and, on a phone, the bottom bar.
    await screen.findAllByText(/A job needs an employer name/, undefined, SAVED)
    expect(career()).toHaveLength(2)
  })

  it('removes a line with the trash button', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Tester · Example Co' }))
    await waitFor(() => expect(career()).toHaveLength(1), SAVED)
  })
})

describe('Setup: what Claude knows', () => {
  const stored = () => JSON.parse(readFileSync(paths.about, 'utf8'))

  it('adds a note, records the Hajj turn, and forgets one', async () => {
    render(<Setup month="2026-10" />)

    fireEvent.click(await screen.findByRole('button', { name: '+ Something Claude should know' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Something Claude should know' }), { target: { value: 'Invented wish.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(stored().notes[0].text).toBe('Invented wish.'))

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Registered for Hajj' }))
    const year = await screen.findByRole('textbox', { name: 'Hajj turn year' })
    fireEvent.change(year, { target: { value: '1500' } })
    fireEvent.blur(year)
    await waitFor(() => expect(stored().hajj).toEqual({ registered: true, turn_hijri: 1500 }))

    vi.stubGlobal('confirm', () => true)
    fireEvent.click(screen.getByRole('button', { name: 'Forget: Invented wish.' }))
    await waitFor(() => expect(stored().notes).toEqual([]))
  })

  it('asks whether an old note still holds, and keeping it leaves when it was written', async () => {
    const recent = new Date().toLocaleDateString('en-CA')
    writeFileSync(
      paths.about,
      JSON.stringify({
        schema_version: 1,
        notes: [
          { id: 'old', text: 'Invented old wish.', updated: '2020-01-05' },
          { id: 'new', text: 'Invented new wish.', updated: recent },
        ],
      }),
    )
    render(<Setup month="2026-10" />)

    expect(await screen.findByText('Written 5 Jan 2020')).toBeTruthy()
    expect(screen.getAllByText('Still true?')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Keep: Invented old wish.' }))

    await waitFor(() => expect(stored().notes[0]).toMatchObject({ updated: '2020-01-05', checked: recent }))
    await waitFor(() => expect(screen.queryByText('Still true?')).toBeNull())
  })
})

describe('Setup: how pay is shared', () => {
  it('reads as a bar until changed, and only saves a split that adds up to 100', async () => {
    await open()
    expect(screen.getByRole('heading', { name: 'Pay split' })).toBeTruthy()
    expect(screen.queryByRole('textbox', { name: 'needs percent' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Change' }))
    type('needs percent', '60')
    await waitFor(() => expect(screen.getAllByText(/adds up to 110%/).length).toBeGreaterThan(0), SAVED)
    expect(setupFile().budget?.needs).not.toBe(60)
    type('wants percent', '20')
    await waitFor(() => expect(setupFile().budget).toEqual({ needs: 60, wants: 20, savings: 20 }), SAVED)
  })
})

describe('Setup: the page', () => {
  const profile = () => JSON.parse(readFileSync(paths.profile, 'utf8'))

  it('greets by name once one is typed, and keeps the weight history', async () => {
    const before = { ...profile(), weight: [{ date: '2031-03-07', kg: 70 }] }
    writeFileSync(paths.profile, JSON.stringify(before))
    await open()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^(Hello there|Payday|Happy New Year)\.$/)
    expect(screen.queryByLabelText(/Weight/)).toBeNull()
    type('Name', 'Sam')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Sam.')
    await waitFor(() => expect(profile().about.name).toBe('Sam'), SAVED)
    expect(profile().weight).toEqual(before.weight)
  })

  it('lists what is missing, and drops an item once it is filled in', async () => {
    await open()
    const todo = () => within(screen.getByRole('region', { name: 'To do' }))
    expect(todo().getByText('Add your birthday')).toBeTruthy()
    expect(await todo().findByText('A backup is due')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Birthday'), { target: { value: '1990-06-15' } })
    expect(todo().queryByText('Add your birthday')).toBeNull()
    expect(screen.getByRole('region', { name: 'Your card' }).textContent).toContain('LV ')
  })

  it('answers the money check-up here, into the same file as the score', async () => {
    await open()
    fireEvent.click(await screen.findByRole('button', { name: /Money check-up.*0 of 6/ }))
    fireEvent.click(within(screen.getByRole('group', { name: /pay your bills on time/ })).getByRole('button', { name: 'All of them' }))
    await waitFor(() => expect(JSON.parse(readFileSync(paths.about, 'utf8')).score.bills).toBe(100))
  })
})
