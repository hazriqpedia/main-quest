// @vitest-environment jsdom
/** The real Life screens against the real save service, on a throwaway copy of invented data. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { cpSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { lifeOverview } from '../../../domains/life/pipeline.ts'
import { readLife, saveLife } from '../../server/life.ts'
import { saveProfile } from '../../server/records.ts'
import { loadAbout, saveAbout } from '../../server/savings.ts'
import { rm } from '../format.ts'
import { Runway } from '../components/life/Runway.tsx'
import { Life, type LifePage } from './Life.tsx'

let root: string
let paths: DataPaths
const year = new Date().getFullYear()

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-life-'))
  cpSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  writeFileSync(paths.life, JSON.stringify({
    schema_version: 1,
    goals: [
      { id: 'a', year, title: 'Fill the fund', area: 'money', done: false, link: { kind: 'account', account: 'emergency-fund', target: 8000 } },
      { id: 'b', year: year - 1, title: 'See the sea', area: 'travel', done: false },
    ],
    happened: [{ id: 'h', year, text: 'Invented thing' }],
  }))
  vi.stubGlobal('confirm', () => true)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname } = new URL(url, 'http://localhost')
    const sent = options?.body ? JSON.parse(options.body) : undefined
    let body: unknown
    if (pathname === '/api/life') {
      if (options?.method === 'PUT') saveLife(paths, sent.value, sent.version)
      body = readLife(paths)
    } else if (pathname === '/api/profile') body = { version: saveProfile(paths, sent.value, sent.version) }
    else if (pathname === '/api/about') {
      if (options?.method === 'PUT') saveAbout(paths, sent.value, sent.version)
      body = loadAbout(paths)
    } else throw new Error(`Unexpected request ${pathname}`)
    return { ok: true, status: 200, json: async () => body }
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

const stored = () => JSON.parse(readFileSync(paths.life, 'utf8'))
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
async function open(page: LifePage = 'goals', at?: number) {
  render(<Life page={page} year={at} />)
  await screen.findByRole('region', page === 'health' ? { name: 'x' } : { name: 'Claude’s view' }).catch(() => undefined)
}
const thisYear = () => screen.getByRole('region', { name: String(year) })

describe('Life: goals', () => {
  it('shows this year with progress from savings, and one year at a time', async () => {
    await open()
    expect(thisYear().textContent).toContain('Fill the fund')
    expect(thisYear().textContent).toContain('RM 4,000.00 of RM 8,000.00')
    expect(screen.queryByText('See the sea')).toBeNull()
    expect(screen.getByText(/1 unfinished from earlier years/)).toBeTruthy()
  })

  it('moves between years like months, and lists the years to pick from', async () => {
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Next year' }))
    expect(window.location.hash).toBe(`#/life/goals/${year + 1}`)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${year}`) }))
    const list = within(screen.getByRole('dialog', { name: 'Choose a year' }))
    expect(list.getByRole('button', { name: new RegExp(`${year - 1}`) })).toBeTruthy()
    fireEvent.click(list.getByRole('button', { name: new RegExp(`${year - 1}`) }))
    expect(window.location.hash).toBe(`#/life/goals/${year - 1}`)
    window.location.hash = ''
  })

  it('shows a past year on its own, with its unfinished goals', async () => {
    await open('goals', year - 1)
    expect(screen.getByRole('region', { name: String(year - 1) }).textContent).toContain('See the sea')
    expect(screen.queryByText('Fill the fund')).toBeNull()
    expect((screen.getByRole('button', { name: 'Previous year' }) as HTMLButtonElement).disabled).toBe(true)
    // Claude's view of this year is not shown under another year.
    expect(screen.queryByText('Invented goals view.')).toBeNull()
  })

  it('adds a goal, ticks it and removes it', async () => {
    await open()
    fireEvent.click(within(thisYear()).getByRole('button', { name: '+ Goal' }))
    type('Goal', 'Run five kilometres')
    fireEvent.click(screen.getByRole('button', { name: 'Health' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'Run five kilometres', area: 'health', year }))

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Run five kilometres done' }))
    await waitFor(() => expect(stored().goals.at(-1).done).toBe(true))

    fireEvent.click(screen.getByRole('button', { name: 'Remove Run five kilometres' }))
    await waitFor(() => expect(stored().goals).toHaveLength(2))
  })

  it('adds a goal with why it matters and a first step, and gives a theme to the year', async () => {
    await open()
    fireEvent.click(within(thisYear()).getByRole('button', { name: '+ Goal' }))
    type('Goal', 'Invented goal with lines')
    type('Why it matters', 'Invented why')
    type('First step', 'Invented step')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'Invented goal with lines', why: 'Invented why', first_step: 'Invented step' }))
    expect(stored().goals.at(-1)).not.toHaveProperty('someday')

    fireEvent.click(within(thisYear()).getByRole('button', { name: `+ Theme for ${year}` }))
    const box = within(thisYear()).getByRole('textbox', { name: `Theme for ${year}` })
    fireEvent.change(box, { target: { value: 'Invented theme' } })
    fireEvent.blur(box)
    await waitFor(() => expect(stored().themes).toEqual([{ year, text: 'Invented theme' }]))
  })

  it('puts a sixth open goal in Someday, and parks one on a tap', async () => {
    const five = ['v', 'w', 'x', 'y'].map((id) => ({ id, year, title: `Invented ${id}`, area: 'other', done: false }))
    writeFileSync(paths.life, JSON.stringify({ ...stored(), goals: [...stored().goals, ...five] }))
    await open()
    fireEvent.click(within(thisYear()).getByRole('button', { name: '+ Goal' }))
    expect(screen.getByText(/already has 5 open goals, so this one goes to Someday/)).toBeTruthy()
    type('Goal', 'Invented sixth')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'Invented sixth', someday: true }))
    expect(within(thisYear()).queryByText('Invented sixth')).toBeNull()
    expect(screen.getByText('Someday · 1')).toBeTruthy()

    fireEvent.click(within(thisYear()).getAllByRole('button', { name: 'Put in Someday' })[0]!)
    await waitFor(() => expect(stored().goals.filter((g: { someday?: boolean }) => g.someday)).toHaveLength(2))
    expect(screen.getByText('Someday · 2')).toBeTruthy()
  })

  it('carries an unfinished goal into this year', async () => {
    await open('goals', year - 1)
    fireEvent.click(await screen.findByRole('button', { name: `Carry to ${year}` }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'See the sea', year, carried_from: year - 1, done: false }))
  })

  it('offers no second copy of a goal already carried', async () => {
    const life = stored()
    life.goals.push({ id: 'c', year, title: 'See the sea', area: 'travel', done: false, carried_from: year - 1, someday: true })
    writeFileSync(paths.life, JSON.stringify(life))
    await open('goals', year - 1)
    await screen.findByRole('checkbox', { name: 'See the sea done' })
    expect(screen.queryByRole('button', { name: `Carry to ${year}` })).toBeNull()
  })

  it('carries into a full year as a Someday goal, without the old reason it slipped', async () => {
    const life = stored()
    life.goals.find((g: { id: string }) => g.id === 'b').slipped = 'Invented old reason'
    for (const n of [1, 2, 3, 4]) life.goals.push({ id: `f${n}`, year, title: `Invented ${n}`, area: 'other', done: false })
    writeFileSync(paths.life, JSON.stringify(life))
    await open('goals', year - 1)
    fireEvent.click(await screen.findByRole('button', { name: `Carry to ${year}` }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'See the sea', year, someday: true }))
    expect(stored().goals.at(-1)).not.toHaveProperty('slipped')
  })

  it('puts the keyboard back where a line was opened from', async () => {
    await open()
    fireEvent.click(within(thisYear()).getByRole('button', { name: '+ Why' }))
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Why' }), { key: 'Escape' })
    await waitFor(() => expect(document.activeElement).toBe(within(thisYear()).getByRole('button', { name: '+ Why' })))
  })

  it('keeps what happened', async () => {
    await open()
    fireEvent.click(within(thisYear()).getByRole('button', { name: '+ Add' }))
    type(`What happened in ${year}`, 'Another invented thing')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    await waitFor(() => expect(stored().happened).toHaveLength(2))
  })
})

describe('Life: career', () => {
  it('shows how long the money lasts and ticks what is done', async () => {
    await open('career')
    expect(await screen.findByText('Ready if your pay stopped')).toBeTruthy()
    expect(screen.getByText('CV up to date').parentElement!.textContent).toContain('to do')

    fireEvent.click(screen.getByRole('button', { name: 'I updated it today' }))
    await waitFor(() => expect(stored().cv_updated).toBeDefined())
    await waitFor(() => expect(screen.getByText('CV up to date').parentElement!.textContent).toContain('done'))
  })

  it('keeps where the money figure comes from folded away until asked', async () => {
    await open('career')
    const summary = await screen.findByText('Where this comes from')
    const fold = summary.closest('details')!
    expect(fold.open).toBe(false)
    const { runway, readiness } = lifeOverview(paths)
    expect(fold.textContent).toContain(rm(readiness.reachable_sen))
    for (const item of runway.groups.flatMap((g) => g.items)) {
      expect(fold.textContent).toContain(item.name)
      expect(fold.textContent).toContain(rm(item.amount_sen))
    }
    expect(runway.groups.length).toBeGreaterThan(0)
    expect(fold.textContent).toContain('Usual spending is not known yet')
  })

  it('shows the months usual spending was taken from, and says when there is only one', () => {
    const shown = (months: { month: string; spend_sen: number }[], closed: boolean) => {
      cleanup()
      const data = { readiness: { reachable_sen: 700_000 }, runway: { groups: [], usual_sen: 123_400, spending: { closed, months } } }
      render(<Runway data={data as unknown as Parameters<typeof Runway>[0]['data']} />)
      return screen.getByText('Where this comes from').closest('details')!.textContent
    }
    const one = [{ month: '2026-03', spend_sen: 123_400 }]
    expect(shown(one, true)).toContain('Only one month is closed')
    expect(shown(one, true)).toContain('RM 1,234.00')
    expect(shown(one, false)).toContain('No month is closed yet')
    expect(shown([{ month: '2026-02', spend_sen: 120_000 }, ...one], true)).toContain('average of your last 2 closed months')
  })

  it('adds a learning step, finishes it, and writes down a win', async () => {
    await open('career')
    fireEvent.click(await screen.findByRole('button', { name: '+ Learning step' }))
    type('Learning step', 'Invented course')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Invented course done' }))
    await waitFor(() => expect(stored().learning[0]).toMatchObject({ done: true }))
    expect(stored().learning[0].done_on).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: '+ Win' }))
    type('Win', 'Shipped an invented feature')
    fireEvent.click(screen.getAllByRole('button', { name: 'Add' }).at(-1)!)
    await waitFor(() => expect(stored().wins[0].text).toBe('Shipped an invented feature'))
  })

  it('adds a suggested step only when asked', async () => {
    writeView()
    await open('career')
    expect(stored().learning).toBeUndefined()

    fireEvent.click(await screen.findByRole('button', { name: '+ Add to my plan: Suggested step', hidden: true }))
    await waitFor(() => expect(stored().learning[0].title).toBe('Suggested step'))
  })
})

const writeView = () =>
  writeFileSync(paths.lifeView, JSON.stringify({
    schema_version: 1,
    written_on: '2026-11-01',
    based_on: 'x',
    goals: { summary: 'Invented goals view.', points: [{ title: 'Goals point', detail: 'Detail.' }], suggested: [{ title: 'Suggested goal', area: 'travel', year, why: 'Because.' }] },
    career: { summary: 'Invented career view.', points: [], doing_well: [], learning: [{ title: 'Suggested step', why: 'Because.' }] },
    health: { summary: 'Invented health view.', points: [], habits: [{ title: 'Suggested habit', per_week: 2, why: 'Because.' }] },
    questions: [{ tab: 'goals', text: 'Goals question?' }, { tab: 'career', text: 'Career question?' }, { tab: 'health', text: 'Health question?' }],
  }))

describe('Life: each year has its own view', () => {
  it('says so when another year has none yet, and never shows this year’s view there', async () => {
    writeView()
    await open('goals', year - 1)
    const view = within(screen.getByRole('region', { name: 'Claude’s view' }))
    expect(view.getByText('Nothing written yet.')).toBeTruthy()
    expect(view.getByRole('button', { name: `Write a view of the goals of ${year - 1}` })).toBeTruthy()
    expect(view.queryByText('Invented goals view.')).toBeNull()
  })

  it('shows the view written for that year', async () => {
    writeFileSync(paths.lifeYearView(year - 1), JSON.stringify({
      schema_version: 1, written_on: '2026-11-01', based_on: 'x', year: year - 1, summary: 'Invented look back.', points: [], suggested: [],
    }))
    await open('goals', year - 1)
    const view = within(screen.getByRole('region', { name: 'Claude’s view' }))
    expect(view.getByText('Invented look back.')).toBeTruthy()
    expect(view.getByText(/Things have changed since/)).toBeTruthy()
  })

  it('offers a draft of next year before anything is recorded for it', async () => {
    await open('goals', year + 1)
    const view = within(screen.getByRole('region', { name: `Claude’s view of ${year + 1}` }))
    expect(view.getByRole('button', { name: `Draft my ${year + 1} with Claude` })).toBeTruthy()
    expect(screen.queryByText(/Not enough recorded/)).toBeNull()
  })
})

describe('Life: Claude’s view on each tab', () => {
  it.each([
    ['goals', 'Invented goals view.', 'Goals question?'],
    ['career', 'Invented career view.', 'Career question?'],
    ['health', 'Invented health view.', 'Health question?'],
  ] as const)('shows what belongs to %s, and only that', async (page, summary, question) => {
    writeView()
    render(<Life page={page} />)
    const view = within(await screen.findByRole('region', { name: 'Claude’s view' }))

    expect(view.getByText(summary)).toBeTruthy()
    expect(view.getByText(question)).toBeTruthy()
    for (const other of ['Goals question?', 'Career question?', 'Health question?'].filter((q) => q !== question)) {
      expect(view.queryByText(other)).toBeNull()
    }
  })

  it('keeps the summary in view and the rest in tabs, below the goals themselves', async () => {
    writeView()
    await open()
    const view = await screen.findByRole('region', { name: 'Claude’s view' })
    expect(within(view).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Worth knowing1', 'Goals you could add1'])
    expect(thisYear().compareDocumentPosition(view) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('adds a suggested goal to its year, and a suggested habit', async () => {
    writeView()
    await open()
    fireEvent.click(await screen.findByRole('button', { name: `+ Add to ${year}: Suggested goal`, hidden: true }))
    await waitFor(() => expect(stored().goals.at(-1)).toMatchObject({ title: 'Suggested goal', area: 'travel', year, done: false }))
    cleanup()

    render(<Life page="health" />)
    fireEvent.click(await screen.findByRole('button', { name: '+ Add habit: Suggested habit', hidden: true }))
    await waitFor(() => expect(stored().health.habits[0]).toMatchObject({ title: 'Suggested habit', per_week: 2 }))
  })
})

describe('Life: health', () => {
  it('records a weigh-in', async () => {
    render(<Life page="health" />)
    type((await screen.findByLabelText('Weight (kg)')).getAttribute('aria-label')!, '82.5')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(JSON.parse(readFileSync(paths.profile, 'utf8')).weight.at(-1).kg).toBe(82.5))
    expect(await screen.findAllByText('82.5 kg')).toBeTruthy()
  })
})

describe('Life: weight goal and habits', () => {
  const day = (ago: number) => {
    const date = new Date(Date.now() - ago * 86_400_000)
    return date.toISOString().slice(0, 10)
  }
  const future = day(-150)
  const profile = (weight: [number, number][]) =>
    writeFileSync(paths.profile, JSON.stringify({ schema_version: 1, about: { height_cm: 170 }, weight: weight.map(([ago, kg]) => ({ date: day(ago), kg })) }))

  it('sets a goal, draws the path to it and lists the steps', async () => {
    profile([[30, 100], [1, 99]])
    render(<Life page="health" />)
    const aside = within(await screen.findByRole('complementary'))

    fireEvent.click(aside.getByRole('button', { name: 'Set a goal' }))
    type('Goal weight (kg)', '80')
    fireEvent.change(aside.getByLabelText('Goal date'), { target: { value: future } })
    fireEvent.click(aside.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(stored().health.weight_goal).toMatchObject({ target_kg: 80, by: future, start_kg: 99 }))
    expect(await screen.findByTestId('goal-path')).toBeTruthy()
    expect(screen.getByRole('img', { name: /goal 80 kg by/ })).toBeTruthy()
    expect(screen.getByText('5% lighter')).toBeTruthy()
    expect(screen.getByText('0% of the way', { exact: false })).toBeTruthy()
  })

  it('will not take a goal that would be underweight', async () => {
    profile([[1, 99]])
    render(<Life page="health" />)
    const aside = within(await screen.findByRole('complementary'))

    fireEvent.click(aside.getByRole('button', { name: 'Set a goal' }))
    type('Goal weight (kg)', '45')
    fireEvent.click(aside.getByRole('button', { name: 'Save' }))

    expect((await screen.findByRole('alert')).textContent).toContain('underweight')
  })

  it('celebrates a step just reached', async () => {
    profile([[8, 100], [1, 94]])
    const life = JSON.parse(readFileSync(paths.life, 'utf8'))
    writeFileSync(paths.life, JSON.stringify({ ...life, health: { weight_goal: { target_kg: 80, start_kg: 100, start_date: day(10) }, habits: [] } }))
    render(<Life page="health" />)

    expect(await screen.findByText(/Step reached: 5% lighter/)).toBeTruthy()
    expect(screen.getByTestId('firework')).toBeTruthy()
    expect(screen.getByText(/6 kg lighter/)).toBeTruthy()
  })

  it('adds a suggested habit and ticks today', async () => {
    profile([[1, 99]])
    render(<Life page="health" />)

    fireEvent.click(await screen.findByRole('button', { name: '+ Walk 30 minutes' }))
    await waitFor(() => expect(stored().health.habits[0]).toMatchObject({ title: 'Walk 30 minutes', per_week: 3 }))

    const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date().getDay()]
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^Walk 30 minutes, ${weekday}`) }))
    await waitFor(() => expect(stored().health.habits[0].done).toHaveLength(1))
    expect(await screen.findByText(/1 of 3 this week/)).toBeTruthy()
  })
})


describe('Life: Apple Health', () => {
  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toLocaleDateString('en-CA')

  it('ticks a walk habit from the records without writing into it', async () => {
    const life = stored()
    writeFileSync(paths.life, JSON.stringify({ ...life, health: { habits: [{ id: 'w', title: 'Walk 30 minutes', per_week: 3, done: [] }] } }))
    writeFileSync(paths.activity, JSON.stringify({
      schema_version: 1,
      source_folder: '/invented',
      imported_on: day(0),
      through: day(0),
      days: [{ date: day(0), walk_min: 41 }],
      weigh_ins: [{ date: day(3), kg: 88.4 }],
    }))
    await open('health')

    const today = (await screen.findAllByRole('button', { name: /^Walk 30 minutes, / })).find((b) => b.getAttribute('title') === 'From Apple Health')!
    expect(today.getAttribute('aria-pressed')).toBe('true')
    expect((today as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('1 of 3 this week')).toBeTruthy()
    expect(screen.getAllByRole('region', { name: 'From Apple Health' }).length).toBeGreaterThan(0)
    expect(screen.getAllByText('88.4').length).toBeGreaterThan(0)
    expect(stored().health.habits[0].done).toEqual([])
  })

  const record = (days: object[], more: object = { sources: { steps: [], sleep: [] } }) =>
    writeFileSync(paths.activity, JSON.stringify({ schema_version: 1, source_folder: '/invented', imported_on: day(0), through: day(0), days, weigh_ins: [], ...more }))
  const section = () => screen.findByRole('region', { name: 'Sleep and movement' })

  it('shows sleep and steps in a sentence and two charts read by the arrow keys', async () => {
    record(Array.from({ length: 28 }, (_, i) => ({ date: day(28 - i), sleep_min: 400, bed: '23:48', wake: '07:11', steps: 6380 })).filter((_, i) => i !== 26))
    await open('health')
    const own = within(await section())
    expect(own.getByText(/usually asleep around 11.50 pm and awake around 7.10 am/)).toBeTruthy()
    const nights = own.getByRole('group', { name: /^Asleep to awake/ })
    expect(own.getByText('11.48 pm to 7.11 am · 6 h 40')).toBeTruthy()
    fireEvent.keyDown(nights, { key: 'ArrowLeft' })
    expect(own.getByText('not recorded')).toBeTruthy()
    expect(own.getByRole('group', { name: /^Steps a day/ })).toBeTruthy()
    expect(own.getByText('6,380 · 6 days recorded')).toBeTruthy()
    expect(own.getByRole('row', { name: /^Awake around 7.11 am/ })).toBeTruthy()
  })

  it('draws no band for a night whose times cannot be right', async () => {
    record([{ date: day(1), sleep_min: 420, bed: '19:30', wake: '07:00' }, { date: day(2), sleep_min: 420, bed: '23:30', wake: '07:00' }])
    await open('health')
    expect(within(await section()).getByText('7 h 00 · times unclear')).toBeTruthy()
  })

  it('never says no walking for days of only steps', async () => {
    record(Array.from({ length: 20 }, (_, i) => ({ date: day(20 - i), steps: 5920 })))
    await open('health')
    const own = await section()
    expect(within(own).getByText(/No sleep was recorded/)).toBeTruthy()
    expect(own.textContent).not.toMatch(/\b0 min/)
    expect(within(own).queryByRole('row', { name: /^Walking/ })).toBeNull()
    expect(within(own).queryByRole('group', { name: /^Asleep to awake/ })).toBeNull()
  })

  it('says a different device was used instead of comparing steps', async () => {
    const at = (from: number, to: number) => Array.from({ length: from - to + 1 }, (_, i) => ({ date: day(from - i), steps: 5000 }))
    record(at(56, 1), { sources: { steps: [{ from: day(900), to: day(0), days: 880 }, { from: day(20), to: day(0), days: 20 }], sleep: [] } })
    await open('health')
    expect(within(await section()).getByRole('row', { name: 'Steps a day 5,000 different device' })).toBeTruthy()
  })

  it('shows a file from before steps were kept, without empty charts', async () => {
    record(Array.from({ length: 28 }, (_, i) => ({ date: day(28 - i), sleep_min: 400, bed: '23:48' })), {})
    await open('health')
    const own = within(await section())
    expect(own.getByText(/Your next import adds when you wake and your steps/)).toBeTruthy()
    expect(own.queryByRole('group', { name: /arrow keys/ })).toBeNull()
    expect(own.queryByRole('row', { name: /^Steps a day/ })).toBeNull()
  })

  it('says how to bring in newer days even when none is due, and imports a waiting export from here', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'main-quest-exports-'))
    const zip = join(folder, 'new.zip')
    const activity = (through: string) => writeFileSync(paths.activity, JSON.stringify({ schema_version: 1, source_folder: folder, source_modified: Date.now(), imported_on: through, through, days: [{ date: through, walk_min: 41 }], weigh_ins: [] }))
    const before = vi.mocked(fetch)
    const posted: string[] = []
    vi.stubGlobal('fetch', async (url: string, options?: { method?: string }) => {
      if (!url.includes('health-import')) return before(url, options as RequestInit)
      posted.push(url)
      activity(day(0))
      rmSync(zip)
      return { ok: true, status: 200, json: async () => ({}) }
    })
    activity(day(2))
    await open('health')
    const card = () => within(screen.getAllByRole('region', { name: 'From Apple Health' })[0]!)
    await waitFor(() => expect(card().getByText(/^Bring in days after/)).toBeTruthy())
    expect(card().getByText(/Export All Health Data/)).toBeTruthy()
    fireEvent.click(card().getByRole('button', { name: 'look for it' }))
    expect(card().getByRole('status').textContent).toContain('Nothing newer')

    writeFileSync(zip, 'x')
    utimesSync(zip, new Date(), new Date(Date.now() + 60_000))
    fireEvent.click(card().getByRole('button', { name: 'look for it' }))
    fireEvent.click(await card().findByRole('button', { name: 'Import it' }))
    await waitFor(() => expect(card().getByText(/^Bring in days after/)).toBeTruthy())
    expect(posted).toHaveLength(1)
    rmSync(folder, { recursive: true, force: true })
  })
})

describe('Life: goals judged', () => {
  it('shows each judgement under the goal’s own name, and leaves out ones it cannot place', async () => {
    const check = (ref: string, verdict: string, judgement: string) => ({ ref, verdict, now: `Now ${ref}.`, judgement, next: `Next ${ref}.` })
    writeFileSync(paths.lifeView, JSON.stringify({
      schema_version: 1,
      written_on: `${year}-01-02`,
      based_on: 'x',
      goals: {
        summary: 'Invented summary.',
        cheer: 'Invented cheer.',
        moved: [{ title: 'Invented movement', detail: 'More.' }],
        checks: [check('a', 'stretch', 'Invented judgement.'), check('gone', 'done', 'About nothing.')],
        next: { week: ['Invented step this week'], month: [], later: [] },
      },
      career: { summary: 'c' },
      health: { summary: 'h' },
    }))
    await open()
    const view = await screen.findByRole('region', { name: 'Claude’s view' })
    await waitFor(() => expect(view.textContent).toContain('Invented judgement.'))
    expect(view.textContent).toContain('Fill the fund')
    expect(view.textContent).toContain('A stretch')
    expect(view.textContent).toContain('Invented cheer.')
    expect(view.textContent).toContain('Invented step this week')
    expect(view.textContent).not.toContain('About nothing.')

    fireEvent.click(within(view).getByRole('link', { name: 'Ask about Fill the fund' }))
    expect(sessionStorage.getItem('main-quest-ask')).toContain('Fill the fund')
  })
})
