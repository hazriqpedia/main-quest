// @vitest-environment jsdom
/** The real screen on the invented months: the answer first, the detail folded. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { BELANJA_FIND, BELANJA_SUMMARY } from '../../../domains/money/belanja-sync.ts'
import { runDemo } from '../../../domains/money/demo.ts'
import { facts } from '../../../domains/money/pipeline.ts'
import type { Runner } from '../../server/assist.ts'
import { syncMonth } from '../../server/belanjaSync.ts'
import { loadMonths } from '../../server/dashboardData.ts'
import { markChecked } from '../../server/checked.ts'
import { answerSuggestion } from '../../server/suggestions.ts'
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
    if (new URL(url, 'http://localhost').pathname === '/api/check') {
      return { ok: true, status: 200, json: async () => markChecked(paths, new URL(url, 'http://localhost').searchParams.get('month')!, JSON.parse(options!.body!)) }
    }
    if (new URL(url, 'http://localhost').pathname === '/api/suggestion') {
      return { ok: true, status: 200, json: async () => answerSuggestion(paths, new URL(url, 'http://localhost').searchParams.get('month')!, JSON.parse(options!.body!)) }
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
/** The score in the header's corner. */
const corner = () => screen.getByRole('button', { name: /month score/ })
const unfold = (title: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${title}`) }))
const region = (name: string | RegExp) => within(screen.getByRole('region', { name }))
const claude = () => region('Claude’s view')
const behind = () => {
  unfold('Behind the score')
  return region('Behind the score')
}
/** Back to an open month with nothing ticked. */
const reopen = () => {
  rmSync(paths.monthFile('2026-10'), { force: true })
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

describe('Review: check these first', () => {
  const first = () => within(screen.getByRole('region', { name: 'Check these first' }))
  const lines: [string, string, number][] = [['2026-09-22', 'STREAMING CONTOH', 35], ['2026-09-24', 'SPAYLATER REPAYMENT', 123.7], ['2026-10-05', 'UNRECORDED GADGET', 911.3]]

  it('puts a short ranked list above the full lists, and moves on when one is fine', async () => {
    reopen()
    statement('2026-10', lines)
    await open('2026-10')
    const titles = () => first().getAllByRole('listitem').map((li) => li.querySelector('p')!.textContent)
    const before = titles()
    expect(before[0]).toContain('SPayLater took more than your plans')
    expect(first().getByText(/Unrecorded Gadget/)).toBeTruthy()
    // The full lists are folded under Cards and bills.
    unfold('Cards and bills')
    expect(screen.getByRole('region', { name: 'Statement check' })).toBeTruthy()

    fireEvent.click(first().getByRole('button', { name: /fine: SPayLater/ }))
    fireEvent.click(await first().findByText('1 marked fine'))
    expect(JSON.parse(readFileSync(paths.checked, 'utf8')).checked).toMatchObject([{ month: '2026-10', key: 'later:SPayLater:2026-09' }])
    fireEvent.click(first().getByRole('button', { name: /Bring back/ }))
    await waitFor(() => expect(titles()).toEqual(before))
  })

  it('asks for nothing in a closed month, but keeps its lists', async () => {
    statement('2026-10', lines)
    await open('2026-10')
    expect(screen.queryByRole('region', { name: 'Check these first' })).toBeNull()
    unfold('Cards and bills')
    expect(screen.getByRole('region', { name: 'Statement check' })).toBeTruthy()
  })

  it('only takes a check that is there', () => {
    expect(() => markChecked(paths, '2026-10', { key: 'nothing', done: true })).toThrow('has changed')
    expect(() => markChecked(paths, '../x', { key: 'nothing', done: true })).toThrow('Month')
  })
})

describe('Review: regular payments', () => {
  const regular = () => within(screen.getByRole('region', { name: 'Regular payments' }))

  it('lists what repeats outside the plan and what was not charged', async () => {
    statement('2026-09', [['2026-08-20', 'DEMOCLOUD.COM', 17.25], ['2026-08-22', 'STREAMING CONTOH', 35]])
    statement('2026-10', [['2026-09-20', 'DEMOCLOUD.COM', 17.25], ['2026-09-28', 'CONTOH MART', 8.25]])
    await open('2026-10')
    unfold('Cards and bills')
    const missing = within(regular().getByRole('region', { name: 'Not charged this time' }))
    expect(missing.getByText('Streaming')).toBeTruthy()
    expect(missing.getByText(/Last charged 22 Aug 2026/)).toBeTruthy()
    expect(within(regular().getByRole('region', { name: 'Repeats, not in your plan' })).getByText(/2 months in a row/)).toBeTruthy()
    expect(regular().getByRole('link', { name: 'Update your plan' }).getAttribute('href')).toBe('#/planning')
  })

  it('says when there is nothing earlier to compare with', async () => {
    statement('2026-10', [['2026-09-22', 'STREAMING CONTOH', 35]])
    await open('2026-10')
    unfold('Cards and bills')
    expect(regular().getByText('Nothing stands out on the statements read.')).toBeTruthy()
    expect(regular().getByText(/statement of the month before/)).toBeTruthy()
  })

  it('stays away with no statement, or one that does not add up', async () => {
    statement('2026-10', [['2026-09-22', 'STREAMING CONTOH', 35]], 99)
    await open('2026-10')
    unfold('Cards and bills')
    expect(screen.queryByRole('region', { name: 'Regular payments' })).toBeNull()
  })
})

describe('Review', () => {
  it('answers first, with the detail closed', async () => {
    const page = await open('2026-10')

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You had RM 1,599.90 of spending money left.')
    expect(page.querySelectorAll('details[open]')).toHaveLength(0)
    expect(page.querySelectorAll('[aria-expanded="true"]')).toHaveLength(0)
    unfold('Month by month')
    expect(screen.getByText('You paid out RM 250.00 more than your recent average (your last 3 months).')).toBeTruthy()
  })

  describe('a month that went over', () => {
    /** Saving far more than there was room for. */
    const goOver = (more: object = {}) => {
      reopen()
      const log = JSON.parse(readFileSync(paths.log('2026-10'), 'utf8'))
      writeFileSync(paths.log('2026-10'), JSON.stringify({
        ...log,
        savings: [{ name: 'Emergency fund', amount_rm: 2500, account_id: 'emergency-fund' }],
        settled: ['rent', 'electricity', 'demo-card', 'saving-emergency-fund'],
        ...more,
      }))
    }

    it('says so in red, why, and what was really saved, with nothing green', async () => {
      goOver()
      const page = await open('2026-10')
      expect(screen.getByRole('heading', { level: 1 }).querySelector('.text-red-400')!.textContent).toMatch(/^RM /)
      expect(screen.getByText('Bills and savings left RM 480.00 to spend. You spent RM 880.10.')).toBeTruthy()
      expect(screen.getByRole('link', { name: 'September' }).parentElement!.textContent).toMatch(/^Against September, which had/)
      expect(screen.getByText('Moved to savings').closest('li')!.textContent).toContain('RM 2,000.00 more')
      expect(screen.getByText(/was really saved/)).toBeTruthy()
      expect(page.querySelector('.text-green-400')).toBeNull()
      expect(screen.queryByText('Compared with usual')).toBeNull()
    })

    it('shows where the pay went, with bills on the card inside the card', async () => {
      statement('2026-10', [['2026-09-22', 'STREAMING CONTOH', 35], ['2026-09-24', 'SPAYLATER REPAYMENT', 120]])
      goOver()
      await open('2026-10')
      const pay = within(screen.getByRole('region', { name: 'Where your pay goes' }))
      expect(pay.getByText('Credit cards').parentElement!.textContent).toBe('Credit cards20%RM 780.00')
      expect(pay.getByText('Short').parentElement!.textContent).toBe('Short7%RM 300.00')
      expect(pay.getByText('RM 300.00').className).toContain('text-red-400')
      expect(pay.queryByText('Bills')).toBeNull()
      expect(pay.getByText('On the card statements: RM 35.00 of bills and RM 120.00 of pay later.')).toBeTruthy()
      expect(pay.getByText(/different sum from the headline/)).toBeTruthy()
      // The bar says it, so the old sentence is gone.
      expect(screen.queryByText(/^In your bank/)).toBeNull()
    })

    it('measures the month against the same everyday plan as Planning, way to the office included', async () => {
      goOver()
      const setup = JSON.parse(readFileSync(paths.setup, 'utf8'))
      writeFileSync(paths.setup, JSON.stringify({
        ...setup,
        everyday: [{ id: 'food', name: 'Food', amount_rm: 700, category: 'food' }],
        commute: { days_per_week: 3, chosen: 'train', options: [{ id: 'train', name: 'Train', monthly_rm: 80, per_day_rm: 0 }] },
      }))
      await open('2026-10')
      expect(screen.getByText(/^You planned RM 780\.00 and went RM 100\.10 past it/)).toBeTruthy()
    })

    it('says each thing once: no warning repeats the headline or the why', async () => {
      goOver()
      await open('2026-10')
      expect(screen.getAllByText(/overspent by/)).toHaveLength(1)
      expect(screen.queryByText(/cost RM .* more than usual/)).toBeNull()
    })

    it('asks for a note when there is none, and never shows one back', async () => {
      goOver()
      await open('2026-10')
      expect(screen.getByRole('link', { name: /Add a note/ }).getAttribute('href')).toBe('#/month/2026-10')
      cleanup()
      goOver({ notes: 'Invented: a wedding.' })
      await open('2026-10')
      expect(screen.queryByText('Invented: a wedding.')).toBeNull()
      expect(screen.queryByRole('link', { name: /Add a note/ })).toBeNull()
    })

    it('says what matters most, from the figures until Claude has written', async () => {
      goOver()
      await open('2026-10')
      const box = screen.getByRole('region', { name: 'Most important this month' })
      expect(within(box).getByText(/^Start with /)).toBeTruthy()
      const why = screen.getByRole('heading', { name: 'What pushed it over' })
      expect(why.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })
  })

  it('keeps Claude at the foot, after what waits for a tap, with the full lists folded', async () => {
    statement('2026-10', [['2026-09-22', 'STREAMING CONTOH', 35], ['2026-09-24', 'CONTOH MART', 8.25]])
    reopen()
    await open('2026-10')
    const foot = screen.getByRole('region', { name: 'Claude’s view' })
    const todo = screen.getByRole('region', { name: 'To do' })
    expect(todo.compareDocumentPosition(foot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(foot.closest('footer')).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Cards and bills/ }).getAttribute('aria-expanded')).toBe('false')
    unfold('Cards and bills')
    expect(screen.getByText(/not in Belanja$/, { selector: 'summary span' })).toBeTruthy()
  })

  it('lists what was spent by kind, biggest first', async () => {
    await open('2026-10')
    const amounts = region('What you spent on').getAllByRole('listitem').map((li) => Number(li.textContent!.match(/RM ([\d,.]+)/)![1]!.replace(',', '')))
    expect(amounts.length).toBeGreaterThan(1)
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a))
  })

  it('shows three facts at most, with nothing to turn', async () => {
    await open('2026-10')
    const card = region('Worth knowing')
    expect(card.getAllByRole('listitem')).toHaveLength(3)
    expect(card.queryByRole('button')).toBeNull()
  })

  it('states the facts from the exports, never as Claude typed them', async () => {
    await open('2026-10')
    // The facts are worked out from the exports, never typed by Claude.
    expect(region('Worth knowing').getByText(/RM 310\.00 at Sample Burger/)).toBeTruthy()
  })

  it('shows Claude’s quip beside the fact it picked, and no fact it made up', async () => {
    const written = JSON.parse(readFileSync(paths.narrative('2026-10'), 'utf8'))
    writeFileSync(paths.narrative('2026-10'), JSON.stringify({ ...written, fun: [{ id: 'biggest', quip: 'Worth every sen, we hope.' }, { id: 'invented', quip: 'No such fact.' }] }))
    reopen()
    await open('2026-10')
    expect(screen.getByText('Worth every sen, we hope.')).toBeTruthy()
    expect(screen.queryByText('No such fact.')).toBeNull()
    expect(region('Worth knowing').getAllByRole('listitem')).toHaveLength(3)
  })

  it('marks only the saved percentage, and never in red', async () => {
    await open('2026-10')

    const share = screen.getByText('13%', { selector: 'strong' })
    expect(share.className).not.toContain('text-red-400')
    expect(share.parentElement!.textContent).toContain('20% is the share you set, not a rule.')
  })

  it('shows Claude’s advice for a closed month, with no preview label', async () => {
    await open('2026-10')
    expect(screen.getByRole('heading', { name: 'Claude’s view' })).toBeTruthy()
    expect(screen.queryByText(/preview/)).toBeNull()
  })

  it('lets a closed month be closed again, with a reason, so its advice can be written afresh', async () => {
    await open('2026-10')
    fireEvent.click(screen.getByRole('button', { name: 'Close October 2026 again' }))
    expect(screen.getByLabelText(/Why is it being corrected/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Close again' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('labels an open month a preview and lists what is still to pay', async () => {
    reopen()
    await open('2026-10')

    expect(screen.getByText(/October 2026 · preview, can still change/)).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('You have RM 1,599.90 of spending money left.')
    expect(screen.getByText(/^Counts what is still to pay/)).toBeTruthy()
    const todo = region('To do')
    expect(todo.getByText('Still to pay')).toBeTruthy()
    expect(todo.getByRole('link', { name: 'Tick them in October’s payments' }).getAttribute('href')).toBe('#/month/2026-10')
    expect(screen.queryByText(/^Not paid yet:/)).toBeNull()
  })

  it('shows the whole advice for a preview, and says when it is out of date', async () => {
    reopen() // the closed month's text stays on disk, written for other figures
    await open('2026-10')
    const advice = claude()

    for (const tab of ['Doing well', 'To improve', 'Worth considering', 'Keep an eye on', 'Ahead']) {
      expect(advice.getByRole('tab', { name: new RegExp(`^${tab}`) })).toBeTruthy()
    }
    expect(advice.getByRole('heading', { name: 'Claude is asking' })).toBeTruthy()
    expect(advice.getByText('Set a weekly limit for eating out')).toBeTruthy()
    expect(advice.getByText('Food is where this month differed most.')).toBeTruthy()
    expect(advice.getByText(/Is the year-end trip booked/)).toBeTruthy()
    expect(advice.getByText(/Things have changed since/)).toBeTruthy()
    expect(advice.queryByText(/Claude Code/)).toBeNull()
  })

  /** What Belanja would send for October: one invented purchase, fetched by the real sync. */
  const october: Runner = async function* () {
    const call = (id: string, name: string, input: object) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } })
    const out = (id: string, value: object) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: JSON.stringify(value) }] } })
    const range = { start: '2026-10-01', end: '2026-10-31' }
    yield* [
      { type: 'system', subtype: 'init', tools: ['ToolSearch'] },
      call('f', BELANJA_FIND, { start_date: range.start }),
      out('f', { transactions: [{ id: 'o1', date: '2026-10-30', type: 'expense', amount: 21.17, category_id: 'food', note: 'Kedai Contoh' }], has_more: false }),
      call('s', BELANJA_SUMMARY, {}),
      out('s', { spending: 21.17, entries: 1, ...range }),
      { type: 'result', is_error: false, result: 'done' },
    ].map((event) => JSON.stringify(event))
  }
  /** The page's own server, with Belanja and Claude played by the test. */
  const serve = (asked: { path: string; body: object }[], refreshed: { status: number; body: object }) => {
    const earlier = fetch
    vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
      const path = new URL(url, 'http://localhost').pathname
      if (path !== '/api/belanja-sync' && path !== '/api/refresh') return earlier(url, options)
      const body = JSON.parse(options!.body!)
      asked.push({ path, body })
      if (path === '/api/refresh') return { ok: refreshed.status === 200, status: refreshed.status, json: async () => refreshed.body }
      const result = await syncMonth(paths, body, new AbortController().signal, october, new Date(2026, 10, 5))
      return { ok: true, status: 200, json: async () => result }
    })
  }

  it('brings in the latest from Belanja, then refreshes the advice, from one button', async () => {
    const asked: { path: string; body: object }[] = []
    serve(asked, { status: 200, body: { kind: 'money' } })
    reopen()
    rmSync(paths.csv('2026-10'), { force: true })
    const page = await open('2026-10')
    expect(page.textContent).not.toContain('Belanja counted through')
    fireEvent.click(claude().getByRole('button', { name: 'Refresh' }))

    await waitFor(() => expect(asked).toHaveLength(2))
    expect(asked).toEqual([
      { path: '/api/belanja-sync', body: { month: '2026-10', save_new: true } },
      { path: '/api/refresh', body: { kind: 'money', month: '2026-10' } },
    ])
    expect(readFileSync(paths.csv('2026-10'), 'utf8')).toContain('Kedai Contoh')
    expect(await screen.findByText(/Belanja counted through 31 Oct$/)).toBeTruthy()
    expect(await screen.findByText(/Added 1 purchase from Belanja/)).toBeTruthy()
  })

  it('shows the reason when Claude could not write it, with the purchases kept', async () => {
    serve([], { status: 502, body: { error: 'That took too long.' } })
    reopen()
    rmSync(paths.csv('2026-10'), { force: true })
    await open('2026-10')
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))

    expect((await screen.findByRole('alert')).textContent).toBe('That took too long.')
    expect(readFileSync(paths.csv('2026-10'), 'utf8')).toContain('Kedai Contoh')
  })

  it('puts the most important point up the page, sized from the facts, and the rest in tabs', async () => {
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
    const advice = claude()

    expect(region('Most important this month').getByText('Look at food first')).toBeTruthy()
    expect(advice.queryByText('Look at food first')).toBeNull()
    expect(advice.getByRole('tab', { name: /^To improve\s*3/ }).getAttribute('aria-selected')).toBe('true')
    expect(advice.getByRole('tab', { name: /^Worth considering\s*3/ })).toBeTruthy()
    expect(advice.getByText('Point 3')).toBeTruthy()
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
    fireEvent.click(screen.getByRole('button', { name: /^Name \d+ shops?$/ }))
    const shops = region(/Filed as other/)
    expect(shops.getByRole('button', { name: /Save/ }).hasAttribute('disabled')).toBe(true)

    fireEvent.click(shops.getByRole('button', { name: /^Category for / }))
    expect(shops.queryByRole('button', { name: 'other' })).toBeNull()
    fireEvent.click(shops.getByRole('button', { name: 'health' }))
    fireEvent.click(shops.getByRole('button', { name: 'Save 1 shop' }))

    await waitFor(() => expect(screen.queryByRole('region', { name: /Filed as other/ })).toBeNull())
    expect(JSON.parse(readFileSync(paths.merchantRules, 'utf8')).rules.at(-1).category).toBe('health')
  })

  it('says nothing was spent less until the month’s purchases are all in', async () => {
    const csv = readFileSync(paths.csv('2026-10'), 'utf8').split('\n')
    writeFileSync(paths.csv('2026-10'), csv.filter((line, i) => i === 0 || line.slice(0, 10) <= '2026-10-12').join('\n'))
    reopen()
    await open('2026-10')

    const spent = within(screen.getByRole('region', { name: 'What you spent on' }))
    expect(spent.queryByText('less by')).toBeNull()
  })

  it('shows amounts without comparing until there are six full months', async () => {
    reopen()
    await open('2026-10')

    const spent = within(screen.getByRole('region', { name: 'What you spent on' }))
    // Too little to judge, so the month is set beside the one before, with no verdict.
    expect(spent.getByText('against September · no usual yet: 3 of 6 full months')).toBeTruthy()
    expect(spent.getAllByText(/^(more|less) by$/).length).toBeGreaterThan(0)
  })

  it('has no finance jargon on the page', async () => {
    const page = await open('2026-10')
    expect(page.textContent).not.toMatch(/\bdraft\b|\bflags?\b|budget split|variable|merchant|commitment/i)
  })

  it('scores the month, says what changed since the last one and why, and what would raise it', async () => {
    // Older months like July, so there is enough to say what is usual.
    const july = readFileSync(paths.csv('2026-07'), 'utf8')
    for (const month of ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']) writeFileSync(paths.csv(month), july.replaceAll('2026-07-', `${month}-`))
    await open('2026-10')
    expect(corner().textContent).toContain('72/100')
    expect(corner().textContent).toContain('Getting by')
    const card = behind()
    expect(card.getByText('▼ 14 down from September')).toBeTruthy()
    // What changed: the biggest part first, with this month's reason and last month's.
    const changed = card.getByText('What changed the score').nextElementSibling!
    expect(within(changed as HTMLElement).getAllByRole('listitem')[0]!.textContent).toContain('Spending')
    expect(within(changed as HTMLElement).getAllByRole('listitem')[0]!.textContent).toContain('Before:')
    const raise = card.getByText('What would raise it').nextElementSibling!
    expect(within(raise as HTMLElement).getAllByRole('listitem').length).toBeLessThanOrEqual(3)
    expect(within(raise as HTMLElement).getAllByRole('listitem')[0]!.textContent).toMatch(/^\+\d/)
  })

  it('lists every part of the score with its points, and shows the trend beside the story', async () => {
    await open('2026-10')
    const parts = behind().getByText('Where the points came from').nextElementSibling as HTMLElement
    expect(within(parts).getAllByRole('listitem').length).toBeGreaterThanOrEqual(3)
    expect(within(parts).getAllByRole('listitem')[0]!.textContent).toMatch(/counts \d+%/)
    expect(region('Score over time').getByRole('img', { name: /^Month score: from/ })).toBeTruthy()
  })

  it('has nothing to compare the first scored month with, and keeps how it works folded away', async () => {
    const page = await open('2026-07')
    const card = behind()
    expect(card.getByText(/nothing to compare with yet/)).toBeTruthy()
    expect(card.queryByText('What changed the score')).toBeNull()
    expect(page.querySelectorAll('details[open]')).toHaveLength(0)
    expect(card.getByText('How this score works').closest('details')!.textContent).toContain('Money health on the Savings page')
  })

  it('marks the score of an open month as not final', async () => {
    reopen()
    await open('2026-10')
    expect(corner().textContent).toContain('not final')
  })

  it('says when nothing was recorded in a month gone by, with no figures from today’s plan', async () => {
    render(<Review month="2020-01" />)
    expect(await screen.findByText(/Nothing was recorded for January 2020/)).toBeTruthy()
    expect(screen.queryByText(/to spend after bills and savings/)).toBeNull()
  })
})

describe('last month’s suggestions', () => {
  const narrate = (improve: unknown[], top?: object) => {
    const file = JSON.parse(readFileSync(paths.monthFile('2026-09'), 'utf8'))
    writeFileSync(paths.monthFile('2026-09'), JSON.stringify({ ...file, narrative: { ...file.narrative, top, improve } }))
  }
  const saved = () => JSON.parse(readFileSync(paths.suggestions, 'utf8')).answers

  it('asks about three at most, once each, and one tap is kept with its words and told to Claude', async () => {
    reopen()
    narrate([{ title: 'invented top', detail: 'd' }, { title: 'Plain line', detail: 'As first said' }, { title: 'Third', detail: 'd' }, 'Fourth'], { title: 'Invented top', detail: 'd' })
    await open('2026-10')
    const asked = within(screen.getByRole('region', { name: 'Suggested in September 2026' }))
    expect(asked.getAllByRole('listitem')).toHaveLength(3)
    const row = () => within(asked.getByRole('group', { name: 'What became of: Plain line' }))
    fireEvent.click(row().getByRole('button', { name: 'It worked' }))
    await waitFor(() => expect(row().getByRole('button', { name: 'It worked' }).getAttribute('aria-pressed')).toBe('true'))
    expect(saved()).toMatchObject([{ month: '2026-09', title: 'Plain line', detail: 'As first said', answer: 'worked' }])
    expect(facts(paths, '2026-10').suggestions.last_month.map((s) => s.answer)).toEqual([null, 'worked', null])
    // The detail written again under the same title: the answer was about the old one, which is kept.
    narrate([{ title: 'Plain line', detail: 'Said anew' }])
    expect(saved()).toMatchObject([{ detail: 'As first said' }])
    // Written again since: what was answered stays known by its words.
    narrate(['Something else'])
    expect(facts(paths, '2026-10').suggestions).toMatchObject({ last_month: [{ title: 'Something else', answer: null }], earlier: [{ title: 'Plain line', answer: 'worked' }] })
    expect(() => answerSuggestion(paths, '2026-10', { title: 'Plain line', answer: 'tried' })).toThrow(/changed/)
  })

  it('takes an answer back with the same tap, and asks nothing once the month is closed', async () => {
    narrate(['Plain line'])
    await open('2026-10')
    expect(screen.queryByText(/^Suggested in/)).toBeNull()
    cleanup()
    reopen()
    answerSuggestion(paths, '2026-10', { title: 'Plain line', answer: 'skipped' })
    await open('2026-10')
    fireEvent.click(screen.getByRole('button', { name: 'Skipped it', pressed: true }))
    await waitFor(() => expect(saved()).toEqual([]))
  })
})

describe('the month ahead', () => {
  const on = (day: string) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${day}T12:00:00`))
  }
  afterEach(() => void vi.useRealTimers())
  const block = (month: string) => within(screen.getByRole('region', { name: month }))

  it('ends the latest month with what the next has to spend, and one limit', async () => {
    on('2026-11-02')
    await open('2026-10')
    // 4,000 pay less rent 900, electricity 110, streaming 35 and 500 saved; the plan gives 1,200 to spend.
    expect(block('November').getByText(/^RM [\d,.]+ to spend after bills and savings\. You spent RM [\d,.]+ in October\./)).toBeTruthy()
    expect(block('November').getByText('Keep everyday spending within RM 1,200.00, your plan.')).toBeTruthy()
    expect(block('November').queryByRole('link', { name: /Start/ })).toBeNull()
  })

  it('fills a month that has begun with nothing entered, and gives the same limit as the month before', async () => {
    on('2026-11-02')
    render(<Review month="2026-11" />)
    await screen.findByRole('region', { name: 'November' })
    expect(block('November').getByText('Keep everyday spending within RM 1,200.00, your plan.')).toBeTruthy()
    expect(block('November').getByRole('link', { name: 'Start November’s payments' }).getAttribute('href')).toBe('#/month/2026-11')
  })

  it('reads what Belanja already has against the limit, before the payments are started', async () => {
    const november = readFileSync(paths.csv('2026-10'), 'utf8').replaceAll('2026-10', '2026-11')
    writeFileSync(paths.csv('2026-11'), november)
    on('2026-11-29')
    await open('2026-11')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^RM [\d,.]+ spent so far$/)
    expect(screen.getByText(/^Your limit for everyday spending is RM 1,200\.00\. November’s payments are not started\.$/)).toBeTruthy()
    expect(block('Rest of November').getByText(/of your RM 1,200\.00 limit used, counted to \d+ November\.$/)).toBeTruthy()
    // With no card bill entered there is nothing to say about the bank.
    expect(screen.queryByText(/leave your bank/)).toBeNull()
    expect(block('Rest of November').getByRole('link', { name: 'Start November’s payments' })).toBeTruthy()
    expect(region('To pay in November').getByText('Rent')).toBeTruthy()
    expect(region('What you spent on')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /month score/ })).toBeNull()
    const data = loadMonths(paths)
    expect(data.months.map((m) => m.month)).not.toContain('2026-11')
    expect(existsSync(paths.log('2026-11'))).toBe(false)
  })

  it('names what lands in a later month, with no button to start it', async () => {
    on('2026-11-02')
    render(<Review month="2026-12" />)
    await screen.findByRole('region', { name: 'December' })
    expect(block('December').getByText(/^Road tax is due: RM 240\.00\. Once a year, so RM 20\.00 a month/)).toBeTruthy()
    // The trip is not in the plan, so it is named and never taken off.
    expect(block('December').getByText('Year-end trip, about RM 1,500.00, is not in the plan.')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/^RM [\d,.]+ to spend$/)
    expect(block('December').queryByRole('link', { name: /Start/ })).toBeNull()
  })

  it('says how the limit stands while the month runs, and shows no score', async () => {
    const october = (path: string) => readFileSync(path, 'utf8').replaceAll('2026-10', '2026-11')
    const log = JSON.parse(october(paths.log('2026-10')))
    writeFileSync(paths.log('2026-11'), JSON.stringify({ ...log, settled: [], card_statements: [], ticked_at: {} }))
    writeFileSync(paths.csv('2026-11'), october(paths.csv('2026-10')))
    on('2026-11-29')
    await open('2026-11')
    expect(screen.getByText(/November 2026 · so far, can still change/)).toBeTruthy()
    expect(block('Rest of November').getByText(/of your RM 1,200\.00 limit used, counted to \d+ November\.$/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /month score/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Behind the score/ })).toBeNull()
  })

  it('says nothing ahead on an older month', async () => {
    on('2026-11-02')
    await open('2026-09')
    expect(screen.queryByRole('region', { name: 'October' })).toBeNull()
  })
})
