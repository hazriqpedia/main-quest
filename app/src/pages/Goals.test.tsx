// @vitest-environment jsdom
/** Life › Goals against the real save service, on a throwaway copy of invented data and a fixed day. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { readLife, saveLife } from '../../server/life.ts'
import { loadAbout, saveAbout } from '../../server/savings.ts'
import { Goals } from './Goals.tsx'

let root: string
let paths: DataPaths

const goal = (id: string, extra: object = {}) => ({ id, year: 2026, title: `Invented ${id}`, area: 'career', done: false, ...extra })
const fund = (target: number, extra: object = {}) => goal('fund', { title: 'Fill the fund', area: 'money', link: { kind: 'account', account: 'demo-fund', target }, ...extra })
const life = (value: object) => writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [], ...value }))
const stored = () => JSON.parse(readFileSync(paths.life, 'utf8'))
const storedGoal = (id: string) => stored().goals.find((g: { id: string }) => g.id === id)
const at = (date: string) => vi.setSystemTime(new Date(`${date}T10:00:00`))
const view = (goals: object, extra: object = {}) =>
  writeFileSync(paths.lifeView, JSON.stringify({ schema_version: 1, written_on: '2026-06-01', based_on: 'x', goals: { summary: 'Invented summary.', ...goals }, career: { summary: 'c' }, health: { summary: 'h' }, ...extra }))
const draft = (extra: object = {}, year = 2027) =>
  writeFileSync(paths.lifeYearView(year), JSON.stringify({ schema_version: 1, written_on: '2026-12-05', based_on: 'x', year, summary: 'Invented plan.', ...extra }))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  at('2026-06-10')
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
  root = mkdtempSync(join(tmpdir(), 'main-quest-goals-'))
  cpSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  life({ goals: [goal('a')] })
  vi.stubGlobal('confirm', () => true)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname } = new URL(url, 'http://localhost')
    const sent = options?.body ? JSON.parse(options.body) : undefined
    if (pathname === '/api/life') {
      if (options?.method === 'PUT') saveLife(paths, sent.value, sent.version)
      return { ok: true, status: 200, json: async () => readLife(paths) }
    }
    if (pathname === '/api/about') {
      if (options?.method === 'PUT') saveAbout(paths, sent.value, sent.version)
      return { ok: true, status: 200, json: async () => loadAbout(paths) }
    }
    throw new Error(`Unexpected request ${pathname}`)
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  rmSync(root, { recursive: true, force: true })
  window.location.hash = ''
})

async function open(year?: number) {
  render(<Goals year={year} />)
  await screen.findByRole('heading', { level: 1 })
}
const heading = () => screen.getByRole('heading', { level: 1 }).textContent
const row = (title: string) => within(screen.getByRole('checkbox', { name: `${title} done` }).closest('li')!)
const unfold = (title: string) => fireEvent.click(row(title).getByRole('button', { name: new RegExp(`^${title}`) }))
/** The figure at the top right, with its words. */
const count = () => screen.getByText(/^goals (achieved|chosen)$/).parentElement!.textContent
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('Goals: a running year', () => {
  it('groups goals by part of life, each area once and linked to its page', async () => {
    life({ goals: [goal('a'), goal('b'), goal('c', { area: 'travel' }), fund(3000)] })
    await open()
    expect(heading()).toBe('Your 2026 · 22 weeks gone, 29 to go')
    const areas = ['Career', 'Money', 'Travel'].map((name) => screen.getByRole('region', { name }))
    expect(areas[0]!.querySelectorAll('input[type=checkbox]')).toHaveLength(2)
    expect(within(areas[0]!).getByRole('link', { name: 'Career' }).getAttribute('href')).toBe('#/life/career')
    expect(within(areas[1]!).getByRole('link', { name: 'Money' }).getAttribute('href')).toBe('#/savings')
    expect(screen.queryByRole('region', { name: 'Faith' })).toBeNull()
    expect(areas[0]!.compareDocumentPosition(areas[1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(count()).toBe('0/4goals achieved')
  })

  it('draws a goal as one thin line, and month by month only once its row is opened', async () => {
    at('2026-10-20')
    life({ goals: [fund(1450), goal('a', { steps: [{ id: 's', text: 'Began', done_on: '2026-03-03' }] }), goal('b')] })
    await open()
    expect(row('Fill the fund').getAllByTestId('line')).toHaveLength(1)
    expect(row('Fill the fund').getByText(/RM 150 to go/)).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Invented a through 2026: steps done 3 Mar' })).toBeTruthy()
    expect(row('Invented b').queryByRole('img')).toBeNull()
    expect(screen.queryByRole('img', { name: /^What you held/ })).toBeNull()
    unfold('Fill the fund')
    expect(row('Fill the fund').getByRole('img', { name: /^What you held: from RM .* to RM 1,300 in Oct 2026/ })).toBeTruthy()
  })

  it('counts the goals achieved, and never says it twice', async () => {
    life({ goals: [goal('a', { done: true, done_on: '2026-02-02' }), goal('b')] })
    await open()
    expect(count()).toBe('1/2goals achieved')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Invented b done' }))
    await waitFor(() => expect(count()).toBe('2/2goals achieved'))
    expect(screen.queryByText(/You finished/)).toBeNull()
  })

  it('offers the next step with its tick, and keeps the day it was done', async () => {
    life({ goals: [goal('a', { steps: [{ id: 's', text: 'Read one page' }, { id: 't', text: 'Read two' }] })] })
    await open()
    const next = within(screen.getByRole('region', { name: 'Next up' }))
    fireEvent.click(next.getByRole('checkbox', { name: 'Next up: Read one page done' }))
    await waitFor(() => expect(storedGoal('a').steps[0]).toMatchObject({ done_on: '2026-06-10' }))
    await waitFor(() => expect(next.getByText('Read two')).toBeTruthy())
    expect(within(screen.getByRole('region', { name: 'This year so far' })).getByText(/Read one page/)).toBeTruthy()
  })

  it('has no Next up when no goal has a step', async () => {
    await open()
    expect(screen.queryByRole('region', { name: 'Next up' })).toBeNull()
  })

  it('opens a row to its steps, and adds one to do and one already done', async () => {
    await open()
    unfold('Invented a')
    fireEvent.click(screen.getByRole('button', { name: '+ Next step' }))
    type('Next step: Invented a', 'Find the book')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(storedGoal('a').steps).toMatchObject([{ text: 'Find the book' }]))
    fireEvent.click(await screen.findByRole('button', { name: '+ Something you did' }))
    type('What you did: Invented a', 'Asked a friend')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(storedGoal('a').steps[1]).toMatchObject({ text: 'Asked a friend', done_on: '2026-06-10' }))
  })

  it('leaves the keyboard on a step after ticking it', async () => {
    life({ goals: [goal('a', { steps: [{ id: 'r', text: 'Began', done_on: '2026-03-03' }, { id: 's', text: 'Read one page' }, { id: 't', text: 'Read two' }] })] })
    await open()
    unfold('Invented a')
    const step = () => screen.getByRole('checkbox', { name: 'Read two done' }) as HTMLInputElement
    step().focus()
    fireEvent.click(step())
    await waitFor(() => expect(step().checked).toBe(true))
    expect(document.activeElement).toBe(step())
  })

  it('celebrates a goal finished by hand once, and never one from before', async () => {
    life({ goals: [goal('a'), goal('b', { done: true, done_on: '2026-02-02' })] })
    await open()
    expect(screen.queryByTestId('firework')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Invented a done' }))
    await waitFor(() => expect(row('Invented a').getByTestId('firework')).toBeTruthy())
    expect(storedGoal('a')).toMatchObject({ done: true, done_on: '2026-06-10' })
    expect(row('Invented b').getByText('Finished 2 Feb')).toBeTruthy()
    cleanup()
    await open()
    expect(screen.queryByTestId('firework')).toBeNull()
  })

  it('celebrates a balance the first time it is seen to get there', async () => {
    at('2026-10-20')
    life({ goals: [fund(1300)] })
    await open()
    expect(screen.getByTestId('firework')).toBeTruthy()
    expect(row('Fill the fund').getByText('RM 1,150 to RM 1,300, reached in Oct')).toBeTruthy()
    expect((screen.getByRole('checkbox', { name: 'Fill the fund done' }) as HTMLInputElement).disabled).toBe(true)
    cleanup()
    await open()
    expect(screen.queryByTestId('firework')).toBeNull()
  })

  it('asks about one quiet goal at a time, without blame', async () => {
    life({ goals: [goal('a', { set_on: '2026-02-01' }), goal('b', { set_on: '2026-03-15' })] })
    await open()
    expect(screen.getAllByText(/Still want it\?/)).toHaveLength(1)
    expect(row('Invented a').getByText(/Quiet since 1 Feb 2026/)).toBeTruthy()
    expect(screen.getAllByRole('group', { name: /^A way back/ })).toHaveLength(1)
    fireEvent.click(row('Invented a').getByRole('button', { name: 'Make it smaller' }))
    expect(screen.getByLabelText('A smaller step: Invented a')).toBeTruthy()
    fireEvent.click(row('Invented a').getAllByRole('button', { name: 'Let go' })[0]!)
    await waitFor(() => expect(storedGoal('a').let_go).toBe(true))
    await waitFor(() => expect(row('Invented b').getByText(/Still want it\?/)).toBeTruthy())
  })

  it('offers a way back after ten days, and Someday only after sixty', async () => {
    life({ goals: [goal('a', { set_on: '2026-05-20' })] })
    await open()
    expect(screen.queryByText(/Still want it\?/)).toBeNull()
    expect(row('Invented a').queryByRole('button', { name: 'Someday' })).toBeNull()
    fireEvent.click(row('Invented a').getByRole('button', { name: 'Still on it' }))
    fireEvent.click(await screen.findByRole('button', { name: /what got in the way/ }))
    fireEvent.change(screen.getByLabelText(/What got in the way/), { target: { value: 'Rain' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(JSON.parse(readFileSync(paths.life, 'utf8')).looks).toEqual([{ goal: 'a', on: '2026-06-10', answer: 'keep', got_in_way: 'Rain' }]))
    await waitFor(() => expect(screen.queryByRole('group', { name: /^A way back/ })).toBeNull())
  })

  it('changes the title, area and target of a goal, and keeps the target it had', async () => {
    life({ goals: [fund(3000)] })
    await open()
    unfold('Fill the fund')
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    type('Goal', 'Fill the jar')
    type('Target', '3,500')
    fireEvent.click(screen.getByRole('button', { name: 'Home' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(storedGoal('fund')).toMatchObject({ title: 'Fill the jar', renamed_from: 'Fill the fund', area: 'home', link: { target: 3500, was: [{ until: '2026-06-10', target: 3000 }] } }))
  })

  it('refuses a month outside the goal’s year', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: '+ Goal' }))
    type('Goal', 'Invented new')
    const by = screen.getByLabelText('Done by')
    fireEvent.change(by, { target: { value: 'Jun 2027' } })
    fireEvent.blur(by)
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Pick a month in 2026')
  })

  it('adds a goal with its first step and the day it was set, and removes one', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: '+ Goal' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Not saved: Say what the goal is.')
    type('Goal', 'Invented new')
    type('First step', 'Invented step')
    fireEvent.click(screen.getByRole('button', { name: 'Health' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'Invented new', area: 'health', set_on: '2026-06-10', steps: [{ text: 'Invented step' }] }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Invented new done' })).toBeTruthy())
    unfold('Invented new')
    fireEvent.click(screen.getByRole('button', { name: 'Remove Invented new' }))
    await waitFor(() => expect(stored().goals).toHaveLength(1))
  })

  it('puts a sixth open goal in Someday, where a goal already reached holds no place', async () => {
    at('2026-10-20')
    life({ goals: [fund(1300), ...['v', 'w', 'x', 'y'].map((id) => goal(id))] })
    await open()
    const add = async (title: string) => {
      fireEvent.click(screen.getByRole('button', { name: '+ Goal' }))
      type('Goal', title)
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(stored().goals.at(-1).title).toBe(title))
    }
    await add('Invented fifth')
    expect(stored().goals.at(-1)).not.toHaveProperty('someday')
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Invented fifth done' })).toBeTruthy())
    await add('Invented sixth')
    expect(stored().goals.at(-1)).toMatchObject({ someday: true })
    await waitFor(() => expect(screen.getByText('Someday · 1')).toBeTruthy())
  })

  it('shows weight and habits beside the goals, taking no place', async () => {
    life({
      goals: [goal('a')],
      health: { weight_goal: { target_kg: 70, start_kg: 80, start_date: '2026-02-01' }, habits: [{ id: 'h', title: 'Stretch', per_week: 1, done: ['2026-05-26', '2026-06-02'] }] },
    })
    writeFileSync(paths.profile, JSON.stringify({ schema_version: 1, about: { height_cm: 170 }, weight: [{ date: '2026-02-01', kg: 80 }, { date: '2026-06-01', kg: 78 }] }))
    await open()
    const health = within(screen.getByRole('region', { name: 'Health' }))
    expect(health.getByText('Weight, 80 to 70 kg')).toBeTruthy()
    expect(health.getByText('Stretch, 1 a week')).toBeTruthy()
    expect(health.getByText(/Met in 2 of 2 recorded weeks/)).toBeTruthy()
    expect(health.getByRole('img', { name: /Weigh-ins in 2026: 1 Feb 80 kg, 1 Jun 78 kg/ })).toBeTruthy()
    expect(count()).toBe('0/1goals achieved')
  })

  it('puts Claude’s judgement in the row it is about, in view only when it wants a look', async () => {
    life({ goals: [goal('a'), goal('b')] })
    view({
      checks: [{ ref: 'a', verdict: 'rethink', judgement: 'Invented reason a.', next: 'Invented smaller step' }, { ref: 'b', verdict: 'doable', judgement: 'Invented reason b.' }, { ref: 'gone', verdict: 'done', judgement: 'About nothing.' }],
      watch: [{ title: 'Invented snag', detail: 'More.' }],
      suggested: [{ title: 'Invented idea', area: 'travel', year: 2026, why: 'Because.', steps: ['One', 'Two'] }],
    }, { questions: [{ tab: 'goals', text: 'First question?' }, { tab: 'goals', text: 'Second question?' }, { tab: 'career', text: 'Career question?' }] })
    await open()
    expect(row('Invented a').getByText('Worth rethinking')).toBeTruthy()
    expect(row('Invented b').queryByText('Doable')).toBeNull()
    const note = within(screen.getByRole('region', { name: 'Claude’s view' }))
    expect(note.getByText('Invented summary.')).toBeTruthy()
    expect(note.queryByText('Invented reason a.')).toBeNull()
    expect(screen.queryByText('About nothing.')).toBeNull()
    // One question at a time, and only this page's.
    expect(note.getByText('First question?')).toBeTruthy()
    expect(note.queryByText('Second question?')).toBeNull()
    fireEvent.click(note.getByRole('button', { name: '1 more' }))
    expect(note.getByText('Second question?')).toBeTruthy()
    expect(note.queryByText('Career question?')).toBeNull()

    unfold('Invented a')
    expect(row('Invented a').getByText('Invented reason a.')).toBeTruthy()
    fireEvent.click(row('Invented a').getByRole('button', { name: 'Make it a step' }))
    await waitFor(() => expect(storedGoal('a').steps).toMatchObject([{ text: 'Invented smaller step', from: 'claude' }]))
    fireEvent.click(row('Invented a').getByRole('link', { name: 'Ask about Invented a' }))
    expect(sessionStorage.getItem('main-quest-ask')).toContain('Invented a')

    fireEvent.click(note.getByRole('button', { name: '+ Add to 2026: Invented idea', hidden: true }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'Invented idea', steps: [{ text: 'One' }, { text: 'Two' }], set_on: '2026-06-10' }))
  })

  it('writes down what happened, and takes a theme', async () => {
    await open()
    const section = within(screen.getByRole('region', { name: 'This year so far' }))
    fireEvent.click(section.getByRole('button', { name: '+ Add' }))
    type('What happened in 2026', 'Another invented thing')
    fireEvent.click(section.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(stored().happened).toMatchObject([{ year: 2026, text: 'Another invented thing' }]))

    fireEvent.click(screen.getByRole('button', { name: 'Give 2026 a theme' }))
    type('Theme for 2026', 'Invented theme')
    fireEvent.keyDown(screen.getByLabelText('Theme for 2026'), { key: 'Enter' })
    await waitFor(() => expect(stored().themes).toEqual([{ year: 2026, text: 'Invented theme' }]))
    const theme = await screen.findByRole('button', { name: 'Change the theme: Invented theme' })
    fireEvent.click(theme)
    fireEvent.keyDown(screen.getByLabelText('Theme for 2026'), { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change the theme: Invented theme' })))
  })
})

describe('Goals: which year opens', () => {
  it('opens next year in December once nothing is left of this one, and names the year in every link', async () => {
    at('2026-12-10')
    life({ goals: [goal('a', { done: true })] })
    await open()
    expect(heading()).toBe('Your 2027 · starts in 22 days')
    fireEvent.click(screen.getByRole('button', { name: 'Previous year' }))
    expect(window.location.hash).toBe('#/life/goals/2026')
    cleanup()
    await open(2026)
    expect(heading()).toBe('Your 2026')
    expect(screen.getByText('49 weeks gone, 3 to go')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Choose your goals for 2027' }).getAttribute('href')).toBe('#/life/goals/2027')
  })

  it('stays on this year while a goal is open, and before December', async () => {
    at('2026-12-10')
    await open()
    expect(heading()).toContain('Your 2026')
    cleanup()
    at('2026-11-10')
    life({ goals: [goal('a', { done: true })] })
    await open()
    expect(heading()).toContain('Your 2026')
  })

  it('plans this year in January until it has a goal', async () => {
    at('2027-01-05')
    life({ goals: [goal('a')] })
    await open()
    expect(heading()).toContain('Your 2027')
    expect(screen.getByText(/Still to choose: a theme and your goals/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Close 2026 first' }).getAttribute('href')).toBe('#/rollover')
  })
})

describe('Goals: planning a year', () => {
  beforeEach(() => at('2026-12-25'))
  const next = (id: string, extra: object = {}) => goal(id, { year: 2027, ...extra })

  it('takes the whole of Claude’s plan in one tap, and nothing before it', async () => {
    life({ goals: [next('a'), next('b', { title: 'Invented later' })] })
    draft({
      themes: [{ title: 'Invented theme', why: 'Why this.' }],
      advice: [
        { ref: 'a', call: 'sharpen', why: 'Invented reason.', title: 'Invented clearer goal', steps: ['Step one', 'Step two'], by: '2027-05' },
        { ref: 'b', call: 'keep', why: 'Good as it is.' },
        { ref: 'gone', call: 'keep', why: 'Not shown.' },
      ],
    })
    await open()
    expect(screen.queryByText('Not shown.')).toBeNull()
    expect(row('Invented later').queryByText('Claude has a plan')).toBeNull()
    fireEvent.click(row('Invented a').getByRole('button', { name: /Claude has a plan/ }))
    expect(storedGoal('a')).not.toHaveProperty('steps')
    fireEvent.click(row('Invented a').getByRole('button', { name: 'Use this plan' }))
    await waitFor(() => expect(storedGoal('a')).toMatchObject({ title: 'Invented clearer goal', renamed_from: 'Invented a', by: '2027-05', steps: [{ text: 'Step one', from: 'claude' }, { text: 'Step two', from: 'claude' }] }))
    await waitFor(() => expect(row('Invented clearer goal').queryByRole('button', { name: 'Use this plan' })).toBeNull())
    expect(row('Invented clearer goal').getByText('By May · Next: Step one')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Use theme: Invented theme' }))
    await waitFor(() => expect(stored().themes).toEqual([{ year: 2027, text: 'Invented theme' }]))
  })

  describe('whether it can be done', () => {
    /** The fund held RM 2,132 on 2 December, and the plan puts in so much a month. */
    const planned = (monthly: number, extra: { pay?: number; purpose?: string; own?: object } = {}) => {
      const accounts = JSON.parse(readFileSync(paths.accounts, 'utf8'))
      const account = accounts.accounts.find((a: { id: string }) => a.id === 'demo-fund')
      account.entries.push({ id: 'now', date: '2026-12-02', type: 'check', amount: 2132 })
      Object.assign(account, extra.own)
      writeFileSync(paths.accounts, JSON.stringify(accounts))
      const setup = JSON.parse(readFileSync(paths.setup, 'utf8'))
      setup.savings_plan = [{ name: 'Demo unit trust', amount_rm: monthly, account_id: 'demo-fund' }]
      setup.pay = [{ from: '2026-01', net_rm: extra.pay ?? 9000 }]
      writeFileSync(paths.setup, JSON.stringify(setup))
    }
    const saving = (target: number, extra: object = {}) => fund(target, { year: 2027, title: `Fill the fund to RM ${target.toLocaleString('en-MY')}`, ...extra })
    const said = (advice: object) => draft({ advice: [{ ref: 'fund', why: 'Invented reason.', ...advice }] })

    it('says where the plan ends the year, and opens the target with the app’s own figure, saved only on Save', async () => {
      planned(170)
      life({ goals: [saving(9000)] })
      said({ verdict: 'stretch', call: 'shrink', title: 'Not this name' })
      await open()
      const title = 'Fill the fund to RM 9,000'
      // December's transfer is still to come, so thirteen of them.
      expect(row(title).getByText('RM 6,868 to go · plan ends the year near RM 4,342')).toBeTruthy()
      expect(row(title).getByText('A stretch')).toBeTruthy()
      unfold(title)
      expect(row(title).getByText('A stretch · Ease it')).toBeTruthy()
      expect(row(title).getByText(/a month gets there, your plan is RM 170/)).toBeTruthy()
      // The name says the target, so Claude's wording of it is not offered.
      expect(screen.queryByText('Not this name')).toBeNull()
      expect(row(title).getByRole('link', { name: 'Open Planning' }).getAttribute('href')).toBe('#/planning')
      fireEvent.click(row(title).getByRole('button', { name: `Change target to RM 4,100: ${title}` }))
      const field = screen.getByLabelText('Target') as HTMLInputElement
      expect(document.activeElement).toBe(field)
      expect((screen.getByLabelText('Goal') as HTMLInputElement).value).toBe('Fill the fund to RM 4,100')
      expect(storedGoal('fund').link.target).toBe(9000)
      fireEvent.click(screen.getByRole('button', { name: 'Save' }))
      await waitFor(() => expect(storedGoal('fund')).toMatchObject({ title: 'Fill the fund to RM 4,100', link: { target: 4100, was: [{ target: 9000 }] } }))
    })

    it('asks for nothing more once the target was changed', async () => {
      planned(170)
      life({ goals: [saving(4100, { link: { kind: 'account', account: 'demo-fund', target: 4100, was: [{ until: '2026-12-05', target: 9000 }] } })] })
      said({ verdict: 'stretch', call: 'shrink' })
      await open()
      expect(screen.queryByText('A stretch')).toBeNull()
      unfold('Fill the fund to RM 4,100')
      expect(screen.getByText('Written before your last changes.')).toBeTruthy()
      expect(screen.queryByRole('button', { name: /^Change target/ })).toBeNull()
    })

    it('settles a goal by saying why, and then stops asking', async () => {
      planned(170)
      life({ goals: [saving(3000)] })
      said({ verdict: 'stretch', call: 'sharpen' })
      await open()
      const title = 'Fill the fund to RM 3,000'
      expect(row(title).getByText('RM 868 to go · reached in May at your plan')).toBeTruthy()
      expect(row(title).getByText('A stretch')).toBeTruthy()
      unfold(title)
      expect(screen.queryByRole('button', { name: '+ Why' })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: `Keep it, and say why: ${title}` }))
      type('Why', 'For a rainy year')
      fireEvent.keyDown(screen.getByLabelText('Why'), { key: 'Enter' })
      await waitFor(() => expect(storedGoal('fund').why).toBe('For a rainy year'))
      await waitFor(() => expect(screen.queryByRole('button', { name: /Keep it, and say why/ })).toBeNull())
      await waitFor(() => expect(document.activeElement).toBe(row(title).getByRole('button', { name: new RegExp(`^${title}`) })))
      unfold(title)
      expect(screen.queryByText('A stretch')).toBeNull()
    })

    it('asks for nothing when the answer is to keep it, and offers more only where the plan has room', async () => {
      planned(170, { pay: 100 })
      life({ goals: [saving(3000)] })
      said({ verdict: 'doable', call: 'keep' })
      await open()
      unfold('Fill the fund to RM 3,000')
      expect(screen.getByText('Doable · Keep it')).toBeTruthy()
      expect(screen.queryByRole('button', { name: /Keep it, and say why/ })).toBeNull()
      expect(screen.getByRole('button', { name: '+ Why' })).toBeTruthy()
      cleanup()
      said({ verdict: 'doable', call: 'raise' })
      await open()
      unfold('Fill the fund to RM 3,000')
      expect(screen.queryByText(/Room for more/)).toBeNull()
      expect(screen.queryByRole('button', { name: /^Change target/ })).toBeNull()
    })

    it('opens Edit for a goal with no plan to use, and stops asking once a plan is used', async () => {
      life({ goals: [next('a'), next('b')] })
      draft({ advice: [{ ref: 'a', verdict: 'stretch', call: 'shrink', why: 'Big.' }, { ref: 'b', verdict: 'stretch', call: 'sharpen', why: 'Vague.', steps: ['Invented step'] }] })
      await open()
      unfold('Invented b')
      expect(screen.queryByRole('button', { name: /^Change this goal/ })).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Use this plan' }))
      await waitFor(() => expect(screen.queryByRole('button', { name: /Keep it, and say why/ })).toBeNull())
      unfold('Invented b')
      expect(row('Invented b').queryByText('A stretch')).toBeNull()
      expect(row('Invented a').getByText('A stretch')).toBeTruthy()
      unfold('Invented a')
      fireEvent.click(screen.getByRole('button', { name: 'Change this goal: Invented a' }))
      expect((screen.getByLabelText('Goal') as HTMLInputElement).value).toBe('Invented a')
    })

    it('names the months the plan does not cover, and Savings’ own target when it differs', async () => {
      planned(170, { pay: 100, own: { goal: { target: 7000, by: '2028-03' } } })
      life({ goals: [saving(3000)] })
      await open()
      expect(screen.getByText(/money is short in Jan and 11 more months$/)).toBeTruthy()
      unfold('Fill the fund to RM 3,000')
      expect(screen.getByText(/^Jan and 11 more months cost more than your pay/)).toBeTruthy()
      expect(screen.getByText(/has RM 7,000\.00 as its own target, by Mar 2028/)).toBeTruthy()
    })

    it('asks one question when it cannot tell, with no advice beside it', async () => {
      life({ goals: [next('a')] })
      draft({ advice: [{ ref: 'a', verdict: 'unclear', call: 'keep', why: 'Hidden reason.', question: 'How many hours will it take?' }] })
      await open()
      unfold('Invented a')
      expect(row('Invented a').getByText('Can’t tell yet')).toBeTruthy()
      expect(await row('Invented a').findByLabelText('Answer: Invented a: How many hours will it take?')).toBeTruthy()
      expect(screen.queryByText('Hidden reason.')).toBeNull()
      expect(screen.queryByRole('button', { name: /Keep it/ })).toBeNull()
    })

    it('moves a month already set only with the plan, and shows both', async () => {
      life({ goals: [next('a', { by: '2027-03' }), next('b', { by: '2027-03' })] })
      draft({ advice: [{ ref: 'a', verdict: 'stretch', call: 'shrink', why: 'Late.', steps: ['One'], by: '2027-08' }, { ref: 'b', call: 'keep', why: 'Fine.', by: '2027-08' }] })
      await open()
      unfold('Invented a')
      expect(screen.getByText('Done by Aug 2027, was Mar 2027')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Use this plan' }))
      await waitFor(() => expect(storedGoal('a').by).toBe('2027-08'))
      unfold('Invented b')
      expect(screen.queryByRole('button', { name: 'Use this plan' })).toBeNull()
    })

    it('offers Someday for a goal that could wait', async () => {
      life({ goals: [next('a')] })
      draft({ advice: [{ ref: 'a', verdict: 'doable', call: 'someday', why: 'Later.' }] })
      await open()
      unfold('Invented a')
      fireEvent.click(screen.getByRole('button', { name: 'Put it in Someday' }))
      await waitFor(() => expect(storedGoal('a').someday).toBe(true))
    })

    it('shows what Health said of weight and habits, and never offers faster weight loss', async () => {
      life({
        goals: [next('a')],
        health: { weight_goal: { target_kg: 70, start_kg: 80, start_date: '2026-02-06' }, habits: [{ id: 'h', title: 'Stretch', per_week: 3, done: [] }] },
      })
      writeFileSync(paths.profile, JSON.stringify({ schema_version: 1, about: { height_cm: 170 }, weight: [{ date: '2026-02-06', kg: 80 }] }))
      view({}, { health: { summary: 'h', checks: [{ ref: 'weight_goal', verdict: 'doable', call: 'raise', judgement: 'x' }, { ref: 'h', verdict: 'stretch', call: 'shrink', judgement: 'y' }] } })
      await open()
      expect(screen.getByText('Claude: Doable')).toBeTruthy()
      expect(screen.getByText('Claude: A stretch · Ease it')).toBeTruthy()
    })

    it('keeps the draft’s judgement when the year begins, until the year has its own', async () => {
      life({ goals: [next('a', { steps: [{ id: 's', text: 'Mine' }] })] })
      draft({ advice: [{ ref: 'a', verdict: 'rethink', call: 'sharpen', why: 'From the draft.', steps: ['Not again'] }] })
      at('2027-01-04')
      await open(2027)
      unfold('Invented a')
      expect(screen.getByText('From the draft.')).toBeTruthy()
      expect(screen.queryByText('Not again')).toBeNull()
      cleanup()
      view({ checks: [{ ref: 'a', verdict: 'doable', call: 'keep', judgement: 'From the year.' }] })
      await open(2027)
      unfold('Invented a')
      expect(screen.getByText('From the year.')).toBeTruthy()
      expect(screen.queryByText('From the draft.')).toBeNull()
    })
  })

  it('reads a draft from before plans, which had only a first step', async () => {
    life({ goals: [next('a')] })
    draft({ advice: [{ ref: 'a', call: 'keep', why: 'Invented reason.', first_step: 'Only step' }] })
    await open()
    unfold('Invented a')
    fireEvent.click(screen.getByRole('button', { name: 'Use this plan' }))
    await waitFor(() => expect(storedGoal('a').steps).toMatchObject([{ text: 'Only step', from: 'claude' }]))
  })

  it('says what is still to choose, then that the year is ready', async () => {
    life({ goals: [next('a')] })
    await open()
    expect(screen.getByText('Still to choose: a theme and a first step for one goal.')).toBeTruthy()
    cleanup()
    life({ goals: [next('a', { steps: [{ id: 's', text: 'Begin' }] })], themes: [{ year: 2027, text: 'Invented theme' }] })
    await open()
    expect(screen.getByText('Your 2027 is ready.')).toBeTruthy()
  })

  it('offers at most three ideas from one source, beside the free places', async () => {
    life({ goals: [next('a')] })
    const idea = (title: string) => ({ title, area: 'travel', year: 2027, why: 'Because.', first_step: 'Begin' })
    view({ suggested: [idea('From the review')] })
    draft({ suggested: ['One', 'Two', 'Three', 'Four'].map(idea) })
    await open()
    const ideas = within(screen.getByRole('region', { name: 'Ideas' }))
    expect(ideas.getByText('4 free places: ideas from Claude')).toBeTruthy()
    expect(ideas.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['One', 'Two', 'Three'].map((t) => `+ Add to 2027: ${t}`))
    expect(screen.queryByText('From the review')).toBeNull()
    fireEvent.click(ideas.getByRole('button', { name: '+ Add to 2027: One' }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'One', year: 2027, steps: [{ text: 'Begin', from: 'claude' }] }))
    expect(stored().goals.at(-1)).not.toHaveProperty('why')
    await waitFor(() => expect(ideas.queryByRole('button', { name: '+ Add to 2027: One' })).toBeNull())
  })

  it('offers a draft as the main button while the year is empty, and keeps the rest folded once written', async () => {
    life({ goals: [] })
    await open()
    expect(screen.getByRole('button', { name: 'Draft my 2027 with Claude' }).className).toContain('bg-zinc-100')
    cleanup()
    draft({ history: [{ title: 'Invented pattern', detail: 'd' }], watch: [{ title: 'Invented snag', detail: 'd' }], questions: ['Invented question?'], cheer: 'Invented praise.' })
    await open()
    const note = within(screen.getByRole('region', { name: 'Claude’s view of 2027' }))
    expect(note.getByText('Invented praise.')).toBeTruthy()
    expect(note.getByText('Invented pattern').closest('details')!.open).toBe(false)
    expect(note.getByText('Invented snag').closest('details')!.open).toBe(false)
    fireEvent.change(await note.findByLabelText('Answer: Invented question?'), { target: { value: 'Invented answer' } })
    fireEvent.click(note.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(loadAbout(paths).about.notes).toMatchObject([{ question: 'Invented question?', text: 'Invented answer' }]))
  })

  it('parks a goal in Someday and brings it back', async () => {
    life({ goals: [next('a')] })
    await open()
    unfold('Invented a')
    fireEvent.click(screen.getByRole('button', { name: 'Put in Someday' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Bring to 2027', hidden: true }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Invented a done' })).toBeTruthy())
    expect(storedGoal('a')).not.toHaveProperty('someday')
  })
})

describe('Goals: a year gone by', () => {
  it('says how it ended, shows its own view and never this year’s', async () => {
    life({ goals: [goal('a', { year: 2025, done: true }), goal('b', { year: 2025, area: 'travel' })], happened: [{ id: 'h', year: 2025, text: 'Invented thing' }] })
    view({})
    draft({ summary: 'Invented look back.', checks: [{ ref: 'b', verdict: 'at_risk', judgement: 'Invented why not.' }] }, 2025)
    await open(2025)
    expect(heading()).toBe('Your 2025')
    expect(count()).toBe('1/2goals achieved')
    expect(within(screen.getByRole('region', { name: 'What happened' })).getByText('Invented thing')).toBeTruthy()
    const note = within(screen.getByRole('region', { name: 'Claude’s view' }))
    expect(note.getByText('Invented look back.')).toBeTruthy()
    expect(screen.queryByText('Invented summary.')).toBeNull()
    expect(screen.getByRole('link', { name: 'The whole of 2025' }).getAttribute('href')).toBe('#/life/2025')
  })

  it('offers a view of a year that has none', async () => {
    life({ goals: [goal('a', { year: 2025, done: true })] })
    await open(2025)
    expect(screen.getByRole('button', { name: 'Write a view of the goals of 2025' })).toBeTruthy()
  })

  it('carries an unfinished goal once, with only its open steps', async () => {
    life({ goals: [goal('b', { year: 2025, slipped: 'Old reason', set_on: '2025-01-02', steps: [{ id: 's', text: 'Done part', done_on: '2025-04-04' }, { id: 't', text: 'Left part' }] })] })
    await open()
    expect(screen.getByRole('link', { name: 'See 2025' }).getAttribute('href')).toBe('#/life/goals/2025')
    cleanup()
    await open(2025)
    fireEvent.click(screen.getByRole('button', { name: 'Carry to 2026' }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'Invented b', year: 2026, carried_from: 2025, steps: [{ id: 't', text: 'Left part' }] }))
    expect(stored().goals.at(-1)).not.toHaveProperty('slipped')
    // It begins the day it is carried, so it has not slipped yet.
    expect(stored().goals.at(-1).set_on).toBe('2026-06-10')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Carry to 2026' })).toBeNull())
  })

  it('never claims more than the balance shows for a goal ticked by hand', async () => {
    life({ goals: [fund(5000, { year: 2025, done: true })] })
    await open(2025)
    expect(row('Fill the fund').getByText('RM 1,000 to RM 1,150')).toBeTruthy()
  })
})

describe('Goals: following a figure', () => {
  /** Invented exports: seven full months of food, then one still running. */
  const bought = (from: number, to: number, each: number, through?: string) => {
    for (let m = from; m <= to; m++) {
      const month = `2026-0${m}`
      const last = through ?? new Date(2026, m, 0).toLocaleDateString('en-CA')
      const days = Array.from({ length: 9 }, (_, i) => `${month}-${String(1 + i * 2).padStart(2, '0')}`).filter((d) => d <= last)
      writeFileSync(paths.csv(month), ['Date,Amount,Type,Category,Notes', ...[...days, last].map((d) => `${d},${each + m},expense,Food,Contoh Kitchen`)].join('\n'))
    }
  }

  it('lets a goal already written follow a kind of spending, and says each month plainly', async () => {
    at('2026-08-05')
    bought(1, 7, 61)
    bought(8, 8, 70, '2026-08-04')
    life({ goals: [goal('a', { title: 'Eat out less', area: 'money', why: 'Rest', by: '2026-11' })] })
    await open()
    unfold('Eat out less')
    fireEvent.click(row('Eat out less').getByRole('button', { name: 'Edit' }))
    fireEvent.click(screen.getByRole('button', { name: 'A kind of spending' }))
    type('Kind of spending', 'food')
    fireEvent.click(screen.getByRole('button', { name: /^Use RM/ }))
    expect(storedGoal('a')).not.toHaveProperty('link')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(storedGoal('a').link).toMatchObject({ kind: 'spending', category: 'food', since: '2026-08-05', before: { months: 7 } }))
    expect(storedGoal('a')).toMatchObject({ why: 'Rest', was_by: [{ by: '2026-11' }] })
    expect((await screen.findAllByText(/^RM \d+ of RM \d+, up to/)).length).toBeGreaterThan(0)
    expect(screen.queryByText(/^Under/)).toBeNull()
  })

  it('asks once when a month goes over, and never counts it against the goal', async () => {
    at('2026-08-20')
    bought(7, 7, 20)
    bought(8, 8, 70, '2026-08-19')
    life({ goals: [goal('a', { title: 'Eat out less', area: 'money', link: { kind: 'spending', category: 'food', limit_rm: 480, since: '2026-08-02' } })] })
    await open()
    expect(row('Eat out less').getByText(/^RM \d+ over RM 480, up to 19 Aug$/)).toBeTruthy()
    expect(row('Eat out less').getByText(/Each month stands on its own/)).toBeTruthy()
    expect(row('Eat out less').getByRole('button', { name: 'Add one small step' })).toBeTruthy()
    fireEvent.click(row('Eat out less').getByRole('button', { name: 'Still on it' }))
    await waitFor(() => expect(row('Eat out less').queryByText(/went past the limit/)).toBeNull())
  })

  it('says before saving that a saving was already there this year', async () => {
    life({ goals: [goal('a', { title: 'Save more', area: 'money' })] })
    await open()
    unfold('Save more')
    fireEvent.click(row('Save more').getByRole('button', { name: 'Edit' }))
    fireEvent.click(screen.getByRole('button', { name: 'One of my savings' }))
    const fund = readLife(paths).accounts.find((a) => a.id === 'demo-fund')!
    type('Which saving', fund.name)
    type('Target', '1')
    expect(screen.getByRole('status').textContent).toContain('counts as reached once saved')
    type('Target', '900000')
    expect(screen.queryByText(/counts as reached/)).toBeNull()
  })
})
