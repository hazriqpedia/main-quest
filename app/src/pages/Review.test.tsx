// @vitest-environment jsdom
/** The real screen on the invented months: the answer first, the detail folded. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createHash } from 'node:crypto'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { loadMonths } from '../../server/dashboardData.ts'
import { saveShops } from '../../server/records.ts'
import { loadAbout, saveAbout } from '../../server/savings.ts'
import { Review } from './Review.tsx'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-screen-'))
  cpSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'data'), root, { recursive: true })
  runDemo(root)
  paths = dataPaths(root)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    if (new URL(url, 'http://localhost').pathname === '/api/about') {
      if (options?.method === 'PUT') {
        const sent = JSON.parse(options.body!)
        saveAbout(paths, sent.value, sent.version)
      }
      return { ok: true, status: 200, json: async () => loadAbout(paths) }
    }
    if (new URL(url, 'http://localhost').pathname === '/api/shops' && options?.method === 'PUT') {
      const sent = JSON.parse(options.body!)
      saveShops(paths, sent.value, sent.version)
    }
    return { ok: true, status: 200, json: async () => ({ source: 'local', ...loadMonths(paths) }) }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

const open = async (month: string) => {
  const view = render(<Review month={month} />)
  await screen.findByRole('heading', { level: 1 })
  return view.container
}
/** The score sits in the side column on wide screens; a copy follows the headline on narrow ones. */
const side = () => within(screen.getByRole('complementary')).getByRole('region', { name: 'Month score' })
/** Back to an open month with nothing ticked. */
const reopen = () => {
  rmSync(paths.monthFile('2026-10'))
  const log = JSON.parse(readFileSync(paths.log('2026-10'), 'utf8'))
  writeFileSync(paths.log('2026-10'), JSON.stringify({ ...log, settled: [] }))
}

/** A read statement on the demo card. `total` is what the bank says; leave it out and the lines add up. */
const statement = (month: string, lines: [date: string, description: string, amount_rm: number][], total?: number) => {
  const pdf = paths.statementPdf(month, 'demo-card')
  const read = paths.statementLines(month, 'demo-card')
  for (const file of [pdf, read]) mkdirSync(dirname(file), { recursive: true })
  writeFileSync(pdf, `%PDF-1.7 invented ${month}`)
  writeFileSync(read, JSON.stringify({
    schema_version: 1,
    source_sha: createHash('sha256').update(readFileSync(pdf)).digest('hex'),
    previous_balance_rm: 0,
    total_due_rm: total ?? lines.reduce((sum, [, , rm]) => sum + rm, 0),
    lines: lines.map(([date, description, amount_rm]) => ({ date, description, amount_rm, kind: 'purchase' })),
  }))
}

describe('Review: regular payments', () => {
  const regular = () => within(screen.getByRole('region', { name: 'Regular payments' }))

  it('lists what repeats outside the plan and what was not charged', async () => {
    statement('2026-09', [['2026-08-20', 'DEMOCLOUD.COM', 17.25], ['2026-08-22', 'STREAMING CONTOH', 35]])
    statement('2026-10', [['2026-09-20', 'DEMOCLOUD.COM', 17.25], ['2026-09-28', 'CONTOH MART', 8.25]])
    await open('2026-10')
    const missing = within(regular().getByRole('region', { name: 'Not charged this time' }))
    expect(missing.getByText('Streaming')).toBeTruthy()
    expect(missing.getByText(/Last charged 22 Aug 2026/)).toBeTruthy()
    expect(within(regular().getByRole('region', { name: 'Repeats, not in your plan' })).getByText(/2 months in a row/)).toBeTruthy()
    expect(regular().getByRole('link', { name: 'Update your plan' }).getAttribute('href')).toBe('#/planning')
  })

  it('says when there is nothing earlier to compare with', async () => {
    statement('2026-10', [['2026-09-22', 'STREAMING CONTOH', 35]])
    await open('2026-10')
    expect(regular().getByText('Nothing stands out on the statements read.')).toBeTruthy()
    expect(regular().getByText(/statement of the month before/)).toBeTruthy()
  })

  it('stays away with no statement, or one that does not add up', async () => {
    statement('2026-10', [['2026-09-22', 'STREAMING CONTOH', 35]], 99)
    await open('2026-10')
    expect(screen.queryByRole('region', { name: 'Regular payments' })).toBeNull()
  })
})

describe('Review', () => {
  it('answers first, with the detail closed', async () => {
    const page = await open('2026-10')

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You had RM 1,599.90 of spending money left.')
    expect(screen.getByText('You paid out RM 250.00 more than usual (your last 3 months).')).toBeTruthy()
    expect(screen.getByText('See the details').closest('details')!.open).toBe(false)
    expect(page.querySelectorAll('details[open]')).toHaveLength(0)
  })

  it('shows two insights at a time, and turns the page both ways', async () => {
    await open('2026-10')
    const card = within(screen.getByRole('region', { name: 'Insights' }))
    const shown = () => card.getAllByRole('listitem').map((li) => li.textContent)
    const first = shown()
    expect(first).toHaveLength(2)
    expect(card.getByRole('status').textContent).toBe('1 of 2')
    fireEvent.click(card.getByRole('button', { name: 'More insights' }))
    expect(card.getByRole('status').textContent).toBe('2 of 2')
    expect(shown()).not.toEqual(first)
    fireEvent.click(card.getByRole('button', { name: 'Previous insights' }))
    expect(shown()).toEqual(first)
    // Past the first page is the last one.
    fireEvent.click(card.getByRole('button', { name: 'Previous insights' }))
    expect(card.getByRole('status').textContent).toBe('2 of 2')
  })

  it('ends with a few light facts, ending on a nice one when there is one', async () => {
    await open('2026-10')
    const facts = within(screen.getByRole('region', { name: 'Insights' }))
    expect(facts.getAllByRole('listitem').length).toBeGreaterThan(0)
    // The facts are worked out from the exports, never typed by Claude.
    expect(facts.getByText(/RM 310\.00 at Sample Burger/)).toBeTruthy()
  })

  it('shows Claude’s quip beside the fact it picked, and no fact it made up', async () => {
    const written = JSON.parse(readFileSync(paths.narrative('2026-10'), 'utf8'))
    writeFileSync(paths.narrative('2026-10'), JSON.stringify({ ...written, fun: [{ id: 'biggest', quip: 'Worth every sen, we hope.' }, { id: 'invented', quip: 'No such fact.' }] }))
    reopen()
    await open('2026-10')
    expect(screen.getByText('Worth every sen, we hope.')).toBeTruthy()
    expect(screen.queryByText('No such fact.')).toBeNull()
    expect(within(screen.getByRole('region', { name: 'Insights' })).getAllByRole('listitem')).toHaveLength(2)
  })

  it('colours only the saved percentage', async () => {
    await open('2026-10')

    const share = screen.getByText('13%', { selector: 'strong' })
    expect(share.className).toContain('text-red-400')
    expect(share.parentElement!.className).not.toContain('text-red-400')
  })

  it('shows Claude’s advice for a closed month, with no preview label', async () => {
    await open('2026-10')
    expect(screen.getByRole('heading', { name: 'Claude’s advice' })).toBeTruthy()
    expect(screen.queryByText('preview')).toBeNull()
  })

  it('lets a closed month be closed again, with a reason, so its advice can be written afresh', async () => {
    await open('2026-10')
    fireEvent.click(screen.getByRole('button', { name: 'Close October 2026 again' }))
    expect(screen.getByLabelText(/Why is it being corrected/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Close again' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('labels an open month a preview and flags what needs doing', async () => {
    reopen()
    await open('2026-10')

    expect(screen.getByText('preview')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You have RM 1,599.90 of spending money left.')
    expect(screen.getByText(/once everything due is paid, card statement included/)).toBeTruthy()
    const flags = within(screen.getByRole('region', { name: 'Worth a look' }))
    const unpaid = flags.getByText(/^Not paid yet:/).closest('li')!
    expect(within(unpaid).getByText(/Why it matters: A bill you forget/)).toBeTruthy()
    expect(within(unpaid).getByRole('link', { name: 'Fix' }).getAttribute('href')).toBe('#/month/2026-10')
  })

  it('shows the whole advice for a preview, and says when it is out of date', async () => {
    reopen() // the closed month's text stays on disk, written for other figures
    await open('2026-10')
    const advice = within(screen.getByRole('region', { name: 'Claude’s advice' }))

    for (const heading of ['Doing well', 'To improve', 'Worth considering', 'Keep an eye on', 'Claude is asking']) {
      expect(advice.getByRole('heading', { name: heading })).toBeTruthy()
    }
    expect(advice.getByText('Set a weekly limit for eating out')).toBeTruthy()
    expect(advice.getByText('Food is where this month differed most.')).toBeTruthy()
    expect(advice.getByText(/Is the year-end trip booked/)).toBeTruthy()
    expect(advice.getByText(/Things have changed since/)).toBeTruthy()
    expect(advice.queryByText(/Claude Code/)).toBeNull()
  })

  it('refreshes the advice from a button, with no terminal', async () => {
    const asked: { url: string; body: string }[] = []
    const earlier = fetch
    vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
      if (new URL(url, 'http://localhost').pathname === '/api/refresh') {
        asked.push({ url, body: options!.body! })
        return { ok: true, status: 200, json: async () => ({ kind: 'money' }) }
      }
      return earlier(url, options)
    })
    reopen()
    await open('2026-10')
    fireEvent.click(within(screen.getByRole('region', { name: 'Claude’s advice' })).getByRole('button', { name: 'Refresh' }))

    await waitFor(() => expect(asked).toHaveLength(1))
    expect(JSON.parse(asked[0]!.body)).toEqual({ kind: 'money', month: '2026-10' })
  })

  it('shows the reason when Claude could not write it', async () => {
    const earlier = fetch
    vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
      if (new URL(url, 'http://localhost').pathname === '/api/refresh') return { ok: false, status: 502, json: async () => ({ error: 'That took too long.' }) }
      return earlier(url, options)
    })
    reopen()
    await open('2026-10')
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))

    expect((await screen.findByRole('alert')).textContent).toBe('That took too long.')
  })

  it('puts the most important point first, sized from the facts, with the extras folded', async () => {
    const written = JSON.parse(readFileSync(paths.narrative('2026-10'), 'utf8'))
    const point = (n: number) => ({ title: `Point ${n}`, detail: `Detail ${n}.` })
    writeFileSync(paths.narrative('2026-10'), JSON.stringify({
      ...written,
      top: { title: 'Look at food first', detail: 'It is the biggest change.', ref: 'category:food' },
      improve: [point(1), point(2), point(3)],
      consider: [point(4), point(5), point(6)],
    }))
    reopen()
    await open('2026-10')
    const advice = within(screen.getByRole('region', { name: 'Claude’s advice' }))

    expect(advice.getByText('Most important this month')).toBeTruthy()
    expect(advice.getByText('Look at food first')).toBeTruthy()
    // Two of each are open; the third of each waits under one line.
    const more = advice.getByText(/^More from Claude/).closest('details')!
    expect(more.open).toBe(false)
    expect(within(more).getByText('Point 3')).toBeTruthy()
    expect(within(more).getByText('Point 6')).toBeTruthy()
    expect(within(more).queryByText('Point 1')).toBeNull()
    expect(advice.getByText('Point 1').closest('details')).toBeNull()
  })

  it('keeps an answer to Claude’s question', async () => {
    reopen()
    await open('2026-10')
    const box = await screen.findByRole('textbox', { name: /Answer: Is the year-end trip booked/ })

    fireEvent.change(box, { target: { value: 'Invented answer.' } })
    fireEvent.click(within(box.closest('form')!).getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(/You said: Invented answer\./)).toBeTruthy()
    expect(JSON.parse(readFileSync(paths.about, 'utf8')).notes[0].question).toContain('year-end trip')
  })

  it('offers a button to write advice when there is none', async () => {
    reopen()
    rmSync(paths.narrative('2026-10'))
    await open('2026-10')

    expect(screen.getByRole('button', { name: 'Write advice' })).toBeTruthy()
    expect(screen.queryByText(/Claude Code/)).toBeNull()
  })

  it('saves shop categories chosen on the screen', async () => {
    reopen()
    await open('2026-10')
    const shops = within(screen.getByRole('region', { name: /Shops to sort/ }))
    expect(shops.getByRole('button', { name: /Save/ }).hasAttribute('disabled')).toBe(true)

    fireEvent.click(shops.getByRole('button', { name: /^Category for / }))
    fireEvent.click(shops.getByRole('button', { name: 'health' }))
    fireEvent.click(shops.getByRole('button', { name: 'Save 1 shop' }))

    await waitFor(() => expect(screen.queryByRole('region', { name: /Shops to sort/ })).toBeNull())
    expect(JSON.parse(readFileSync(paths.merchantRules, 'utf8')).rules.at(-1).category).toBe('health')
  })

  it('points goals at Savings', async () => {
    await open('2026-10')
    expect(screen.getByRole('link', { name: /goals? reached|of \d+ reached/ }).getAttribute('href')).toBe('#/savings')
  })

  it('has no finance jargon on the page', async () => {
    const page = await open('2026-10')
    expect(page.textContent).not.toMatch(/\bdraft\b|\bflags?\b|budget split|variable|merchant|commitment/i)
  })

  it('scores the month, says what changed since the last one and why, and what would raise it', async () => {
    await open('2026-10')
    const card = within(side())
    expect(card.getByRole('progressbar', { name: 'Month score' }).getAttribute('aria-valuenow')).toBe('72')
    expect(card.getByText('Getting by')).toBeTruthy()
    expect(card.getByText('▼ 15 down from September')).toBeTruthy()
    // What changed: the biggest part first, with this month's reason and last month's.
    const changed = card.getByText('What changed').nextElementSibling!
    expect(within(changed as HTMLElement).getAllByRole('listitem')[0]!.textContent).toContain('Spending')
    expect(within(changed as HTMLElement).getAllByRole('listitem')[0]!.textContent).toContain('Before:')
    const raise = card.getByText('What would raise it').nextElementSibling!
    expect(within(raise as HTMLElement).getAllByRole('listitem').length).toBeLessThanOrEqual(3)
    expect(within(raise as HTMLElement).getAllByRole('listitem')[0]!.textContent).toMatch(/^\+\d/)
  })

  it('lists every part of the score with its points, and shows the trend beside the story', async () => {
    await open('2026-10')
    const card = within(side())
    const parts = card.getByText('Where the points came from').nextElementSibling as HTMLElement
    expect(within(parts).getAllByRole('listitem').length).toBeGreaterThanOrEqual(3)
    expect(within(parts).getAllByRole('listitem')[0]!.textContent).toMatch(/counts \d+%/)
    expect(card.getByText('Score over time')).toBeTruthy()
    expect(card.getByRole('img', { name: /^Month score: from/ })).toBeTruthy()
  })

  it('has nothing to compare the first scored month with, and keeps how it works folded away', async () => {
    const page = await open('2026-07')
    const card = within(side())
    expect(card.getByText(/nothing to compare with yet/)).toBeTruthy()
    expect(card.queryByText('What changed')).toBeNull()
    expect(page.querySelectorAll('details[open]')).toHaveLength(0)
    expect(card.getByText('How this score works').closest('details')!.textContent).toContain('Money health on the Savings page')
  })

  it('marks the score of an open month as not final', async () => {
    reopen()
    await open('2026-10')
    expect(within(side()).getByText('so far')).toBeTruthy()
  })

  it('says when nothing is entered', async () => {
    render(<Review month="2020-01" />)
    expect(await screen.findByText(/Nothing entered for January 2020 yet/)).toBeTruthy()
  })
})
