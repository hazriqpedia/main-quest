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
  await screen.findByRole('region', page === 'health' ? { name: 'Weight' } : { name: 'Claude’s view' }).catch(() => undefined)
}

describe('Life: career', () => {
  it('shows how long the money lasts and ticks what is done', async () => {
    await open('career')
    expect(await screen.findByText('Ready if your pay stopped')).toBeTruthy()
    // How long is said once, and instalments stay on Loans.
    expect(screen.queryByText(/your money would last/)).toBeNull()
    expect(screen.queryByText(/Instalments that end/)).toBeNull()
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

  it('shows career goals with the same rows as Goals, and moves loose learning into one', async () => {
    const life = stored()
    life.goals.push({ id: 'k', year, title: 'Invented course', area: 'career', done: false })
    writeFileSync(paths.life, JSON.stringify({ ...life, learning: [{ id: 'l', title: 'Invented reading', done: false }] }))
    writeFileSync(paths.lifeView, JSON.stringify({
      schema_version: 1, written_on: '2026-11-01', based_on: 'x', goals: { summary: 'g' }, health: { summary: 'h' },
      career: { summary: 'c', checks: [{ ref: 'l', verdict: 'doable', judgement: 'Invented judgement.' }] },
    }))
    await open('career')
    const goals = within(await screen.findByRole('region', { name: 'Career goals' }))
    expect(goals.getByText('Invented judgement.', { exact: false })).toBeTruthy()
    expect(goals.queryByRole('checkbox', { name: 'Fill the fund done' })).toBeNull()
    fireEvent.click(goals.getAllByRole('button', { name: /^Invented course/, hidden: true }).at(-1)!)
    await waitFor(() => expect(stored().learning).toEqual([]))
    expect(stored().goals.at(-1).steps).toMatchObject([{ text: 'Invented reading' }])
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

  it('adds a suggested habit', async () => {
    writeView()
    render(<Life page="health" />)
    fireEvent.click(await screen.findByRole('button', { name: '+ Add habit: Suggested habit', hidden: true }))
    await waitFor(() => expect(stored().health.habits[0]).toMatchObject({ title: 'Suggested habit', per_week: 2 }))
  })
})

describe('Life: health', () => {
  it('records a weigh-in', async () => {
    render(<Life page="health" />)
    type((await screen.findByLabelText('Weigh in (kg)')).getAttribute('aria-label')!, '82.5')
    fireEvent.click(screen.getByRole('button', { name: 'Add' }))

    await waitFor(() => expect(JSON.parse(readFileSync(paths.profile, 'utf8')).weight.at(-1).kg).toBe(82.5))
    expect(await screen.findAllByText('82.5 kg')).toBeTruthy()
  })
})

/** The date `ago` days back by the local calendar, as the app counts it; the UTC date is a day behind until 08:00 here. */
const localDay = (ago: number) => new Date(Date.now() - ago * 86_400_000).toLocaleDateString('sv')

describe('Life: weight goal and habits', () => {
  const day = localDay
  const future = day(-150)
  const profile = (weight: [number, number][]) =>
    writeFileSync(paths.profile, JSON.stringify({ schema_version: 1, about: { height_cm: 170 }, weight: weight.map(([ago, kg]) => ({ date: day(ago), kg })) }))

  it('sets a goal, draws the path to it and lists the steps', async () => {
    profile([[30, 100], [1, 99]])
    render(<Life page="health" />)
    const aside = within(await screen.findByRole('region', { name: 'Weight' }))

    fireEvent.click(aside.getByRole('button', { name: 'Set a goal' }))
    type('Goal weight (kg)', '80')
    fireEvent.change(aside.getByLabelText('Goal date'), { target: { value: future } })
    fireEvent.click(aside.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(stored().health.weight_goal).toMatchObject({ target_kg: 80, by: future, start_kg: 99 }))
    expect(await screen.findByTestId('goal-path')).toBeTruthy()
    expect(screen.getByRole('img', { name: /goal 80 kg by/ })).toBeTruthy()
    // The first step is 2% of the start, and the marks a doctor looks at stay folded with the next one showing.
    expect(within(screen.getByRole('region', { name: 'Next small step' })).getByText(/^97 kg/)).toBeTruthy()
    expect(screen.getByTestId('next-step').textContent).toBe('97 next')
    expect(screen.getByText('5% lighter')).toBeTruthy()
    expect(screen.getByText(/19 kg to go by/)).toBeTruthy()
  })

  it('will not take a goal that would be underweight', async () => {
    profile([[1, 99]])
    render(<Life page="health" />)
    const aside = within(await screen.findByRole('region', { name: 'Weight' }))

    fireEvent.click(aside.getByRole('button', { name: 'Set a goal' }))
    type('Goal weight (kg)', '45')
    fireEvent.click(aside.getByRole('button', { name: 'Save' }))

    expect((await screen.findByRole('alert')).textContent).toContain('underweight')
  })

  it('celebrates a step just reached, once', async () => {
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
    profile([[8, 100], [1, 94]])
    const life = JSON.parse(readFileSync(paths.life, 'utf8'))
    writeFileSync(paths.life, JSON.stringify({ ...life, health: { weight_goal: { target_kg: 80, start_kg: 100, start_date: day(10) }, habits: [] } }))
    render(<Life page="health" />)

    const card = within(await screen.findByRole('region', { name: 'Next small step' }))
    expect(card.getByText('Step reached')).toBeTruthy()
    expect(card.getByText(/^Stay around 94 kg/)).toBeTruthy()
    expect(card.getByText(/After that, 92 kg/)).toBeTruthy()
    expect(screen.getByTestId('firework')).toBeTruthy()
    cleanup()
    render(<Life page="health" />)
    expect(await screen.findByText(/^Stay around 94 kg/)).toBeTruthy()
    expect(screen.queryByTestId('firework')).toBeNull()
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


describe('Life: a plan for the weight', () => {
  const day = localDay
  /** Two invented losses that came back, then the days given. */
  const weigh = (own: [number, number][], goal: object | null = { target_kg: 80, by: day(-300), start_kg: 90, start_date: day(20) }) => {
    const fall = (from: number, count: number) => Array.from({ length: count }, (_, i): [number, number] => [from - i * 7, 90 - i * 0.5])
    const all = [...fall(1200, 18), [900, 90] as [number, number], ...fall(700, 10), [400, 90] as [number, number], ...own]
    writeFileSync(paths.profile, JSON.stringify({ schema_version: 1, about: { height_cm: 170 }, weight: all.map(([ago, kg]) => ({ date: day(ago), kg })) }))
    writeFileSync(paths.life, JSON.stringify({ ...stored(), health: { ...(goal ? { weight_goal: goal } : {}), habits: [{ id: 'w', title: 'Stretch', per_week: 3, done: [] }] } }))
  }

  it('leads with the history, sets the pace beside one kept before, and lists the earlier losses', async () => {
    weigh([[20, 90], [3, 89.4]])
    await open('health')
    expect(await screen.findByRole('heading', { level: 1, name: /You’ve lost it twice. This time, keep weighing in/ })).toBeTruthy()
    expect(screen.getByText(/you have kept up this pace before/)).toBeTruthy()
    const earlier = screen.getByRole('region', { name: 'Earlier losses' })
    fireEvent.click(within(earlier).getByRole('button', { name: /Earlier losses/ }))
    expect(within(earlier).getAllByRole('row')).toHaveLength(3)
    expect(within(earlier).getByText(/not why/)).toBeTruthy()
  })

  it('answers a long silence and a gain without blame', async () => {
    weigh([[60, 90]], { target_kg: 80, by: day(-300), start_kg: 90, start_date: day(60) })
    await open('health')
    expect(await screen.findByText(/by then the weight was back/)).toBeTruthy()
    expect(screen.getByText('60 days ago').className).toContain('amber')
    expect(screen.getByText('Weigh in and it gets a date.')).toBeTruthy()
    cleanup()
    weigh([[20, 90], [9, 89], [2, 90.2]])
    await open('health')
    expect(await screen.findByText(/Up 1.2 kg since last time/)).toBeTruthy()
    expect(document.querySelectorAll('[class~="text-red-400"]')).toHaveLength(0)
  })

  it('ticks a day of last week', async () => {
    weigh([[3, 89]])
    await open('health')
    fireEvent.click(await screen.findByRole('button', { name: 'Last week' }))
    fireEvent.click(screen.getByRole('button', { name: /^Stretch, Monday/ }))
    await waitFor(() => expect(stored().health.habits[0].done).toHaveLength(1))
    expect(await screen.findByText(/1 day last week/)).toBeTruthy()
  })

  it('gives one sourced tip at a time, which can become a habit', async () => {
    weigh([[20, 90]])
    await open('health')
    const tip = within(await screen.findByRole('region', { name: 'Worth a try' }))
    expect(tip.getByText('Write your weight down once a week')).toBeTruthy()
    const link = tip.getByRole('link')
    expect(link.getAttribute('href')).toMatch(/^https:/)
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    fireEvent.click(tip.getByRole('button', { name: 'Another tip' }))
    expect(tip.queryByText('Write your weight down once a week')).toBeNull()
  })

  it('starts from nothing', async () => {
    writeFileSync(paths.profile, JSON.stringify({ schema_version: 1, about: {}, weight: [] }))
    await open('health')
    expect(await screen.findByRole('heading', { level: 1, name: /Start with one weigh-in/ })).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Earlier losses' })).toBeNull()
  })

  it('shows what Claude wrote: whether it can be done, then what to do and by when', async () => {
    weigh([[3, 89]])
    writeFileSync(paths.lifeView, JSON.stringify({
      schema_version: 1, written_on: day(1), based_on: 'x', goals: { summary: 'g' }, career: { summary: 'c' },
      health: { summary: 'Invented.', cheer: 'You came back.', checks: [{ ref: 'weight_goal', verdict: 'stretch', call: 'keep', judgement: 'Long, not fast.' }, { ref: 'w', verdict: 'stretch', call: 'shrink', judgement: 'Twice is enough.' }], next: { week: ['Stretch on Monday'], month: ['Four weigh-ins'], later: [] } },
    }))
    await open('health')
    const view = within(await screen.findByRole('region', { name: 'Claude’s view' }))
    expect(within(view.getByRole('region', { name: 'Can it be done?' })).getByText('A stretch · Keep it')).toBeTruthy()
    expect(view.getByText('You came back.')).toBeTruthy()
    expect(view.getByRole('tabpanel', { name: /What to do next/ }).textContent).toContain('FirstStretch on MondayWithin a monthFour weigh-ins')
    fireEvent.click(view.getByRole('tab', { name: /Habits/ }))
    expect(view.getByText('Twice is enough.')).toBeTruthy()
  })
})

describe('Life: Apple Health', () => {
  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toLocaleDateString('en-CA')

  it('changes how often a habit is done, and keeps what it was', async () => {
    const life = stored()
    writeFileSync(paths.life, JSON.stringify({ ...life, health: { habits: [{ id: 'w', title: 'Stretch', per_week: 3, done: ['2025-01-06'] }] } }))
    await open('health')
    fireEvent.click(await screen.findByRole('button', { name: 'Change times a week: Stretch' }))
    const times = within(screen.getByRole('group', { name: 'Times a week: Stretch' }))
    expect(screen.getByText(/From this week. Earlier weeks stay as they were/)).toBeTruthy()
    expect(document.activeElement).toBe(times.getByRole('button', { name: '3' }))
    fireEvent.click(times.getByRole('button', { name: '2' }))
    await waitFor(() => expect(stored().health.habits[0]).toMatchObject({ per_week: 2, was: [{ per_week: 3 }], done: ['2025-01-06'] }))
    await waitFor(() => expect(screen.getAllByRole('status').map((s) => s.textContent)).toContain('Saved'))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change times a week: Stretch' }))
  })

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
    expect(screen.getAllByText('88.4 kg').length).toBeGreaterThan(0)
    expect(stored().health.habits[0].done).toEqual([])
  })

  const record = (days: object[], more: object = { sources: { steps: [], sleep: [] } }) =>
    writeFileSync(paths.activity, JSON.stringify({ schema_version: 1, source_folder: '/invented', imported_on: day(0), through: day(0), days, weigh_ins: [], ...more }))
  /** Folded, with its answer on the line; the rest shows on a tap. */
  const section = async () => {
    const own = await screen.findByRole('region', { name: 'Sleep and movement' })
    fireEvent.click(within(own).getByRole('button', { name: /^Sleep and movement/ }))
    return own
  }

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
    // A waiting export moves to the top of the page.
    fireEvent.click(await screen.findByRole('button', { name: 'Import it' }))
    await waitFor(() => expect(card().getByText(/^Bring in days after/)).toBeTruthy())
    expect(posted).toHaveLength(1)
    rmSync(folder, { recursive: true, force: true })
  })
})
