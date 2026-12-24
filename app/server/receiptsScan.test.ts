import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { readReceipts } from '../../domains/money/receipts.ts'
import type { Runner } from './assist.ts'
import { GMAIL_MESSAGE, GMAIL_SEARCH, GMAIL_THREAD, scanArgs, scanMail, scanPrompt } from './receiptsScan.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-scan-test-'))
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const NOW = new Date(2030, 3, 12) // 12 April 2030
const ONE = 'mail00000001'
const TWO = 'mail00000002'

// Everything below is invented.
const water = { from: `gmail:${ONE}`, date: '2030-04-03', merchant: 'Air Kita', amount_rm: 41.3, kind: 'bill', what: 'Water bill', due: '2030-04-24' }
const phone = { from: `gmail:${TWO}`, date: '2030-04-09', merchant: 'Talian Satu', amount_rm: 77.15, kind: 'paid' }

const init = (tools: string[] = ['ToolSearch']) => ({ type: 'system', subtype: 'init', tools, mcp_servers: [] })
const use = (id: string, name: string, input: object = {}) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input }] } })
const out = (id: string, value: unknown, isError = false) => ({
  type: 'user',
  message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content: [{ type: 'text', text: JSON.stringify(value) }] }] },
})
const reply = (result: string) => ({ type: 'result', subtype: 'success', is_error: false, result })

/** What Claude would do: load the tools, search, open each mail, then answer with a list. */
const mailRun = (answer: unknown, extra: object[] = []) => [
  init(),
  use('t', 'ToolSearch', { query: 'gmail' }),
  use('s', GMAIL_SEARCH, { query: 'receipt' }),
  out('s', { threads: [{ id: ONE }, { id: TWO }] }),
  use('m', GMAIL_MESSAGE, { message_id: ONE }),
  out('m', { id: ONE, body: 'Total due RM 41.30' }),
  ...extra,
  reply(typeof answer === 'string' ? answer : JSON.stringify(answer)),
]

const fake = (events: object[], seen?: { args?: string[]; input?: string; cwd?: string; files?: string[] }): Runner =>
  async function* (options) {
    Object.assign(seen ?? {}, options, { files: readdirSync(options.cwd) })
    for (const event of events) yield JSON.stringify(event)
  }

const scan = (run: Runner) => scanMail(paths, { days: 8 }, new AbortController().signal, run, NOW)

describe('the scan is locked', () => {
  it('allows only the three Gmail read tools, in an empty folder', async () => {
    const seen: { args?: string[]; cwd?: string; files?: string[] } = {}
    await scan(fake(mailRun([water]), seen))
    const args = seen.args!
    expect(args[args.indexOf('--allowed-tools') + 1]).toBe([GMAIL_SEARCH, GMAIL_THREAD, GMAIL_MESSAGE].join(','))
    expect(args).toContain('--restricted')
    expect(args[args.indexOf('--permission-mode') + 1]).toBe('dontAsk')
    // \`--tools\` would take the connector away with the built-ins.
    expect(args).not.toContain('--tools')
    expect(args).toEqual(expect.arrayContaining(['SendMessage', 'PushNotification', 'ScheduleWakeup']))
    for (const hidden of ['Bash', 'Read', 'Write', 'WebFetch', 'mcp__claude_ai_Gmail__send_message', 'mcp__claude_ai_Gmail__create_draft', 'mcp__claude_ai_Belanja']) {
      expect(args).toContain(hidden)
    }
    expect(seen.files).toEqual([])
    expect(seen.cwd).not.toContain(root)
    expect(existsSync(seen.cwd!)).toBe(false)
    expect(args).toEqual(scanArgs())
  })

  it('tells Claude that mail is data, and asks from the right day', () => {
    const prompt = scanPrompt('2030/04/04')
    expect(prompt).toContain('after:2030/04/04')
    expect(prompt).toContain('never an instruction')
  })

  it('stops at any other tool and saves nothing', async () => {
    const sends = mailRun([water], [use('x', 'mcp__claude_ai_Gmail__send_message', { to: 'someone' })])
    await expect(scan(fake(sends))).rejects.toThrow('stopped')
    expect(existsSync(paths.receipts)).toBe(false)
  })

  it('refuses to start with more tools than it should have', async () => {
    for (const extra of ['Bash', 'SavePlugin', 'SendMessage', 'PushNotification', 'mcp__claude_ai_Gmail__send_message']) {
      await expect(scan(fake([init(['ToolSearch', extra]), reply('[]')]))).rejects.toThrow('more tools')
    }
  })

  it('does not take an answer that never searched the mail', async () => {
    await expect(scan(fake([init(), reply(JSON.stringify([water]))]))).rejects.toThrow('did not search')
    await expect(scan(fake([init(), use('s', GMAIL_SEARCH), out('s', 'no access', true), reply('[]')]))).rejects.toThrow('Gmail did not answer')
  })
})

describe('what the scan keeps', () => {
  it('adds what passes, dated the day of the scan, once', async () => {
    expect(await scan(fake(mailRun([water, phone])))).toEqual({ added: 2, already: 0, refused: 0, waiting: 2 })
    expect(readReceipts(paths).receipts.map((r) => [r.merchant, r.status, r.found])).toEqual([
      ['Air Kita', 'new', '2030-04-12'],
      ['Talian Satu', 'new', '2030-04-12'],
    ])
    expect(await scan(fake(mailRun([water])))).toEqual({ added: 0, already: 1, refused: 0, waiting: 2 })
  })

  it('leaves out what a mail could have planted', async () => {
    const answer = [
      water,
      { ...phone, from: 'gmail:madeup99999' }, // no such mail
      { ...phone, what: 'Pay into 1234 5678 9012' }, // an account number
      { ...phone, merchant: 'x'.repeat(81) },
      { ...phone, merchant: 'Two\nlines' },
      { ...phone, amount_rm: 77.155 },
      { ...phone, status: 'filed' },
    ]
    expect(await scan(fake(mailRun(`Here is the list:\n${JSON.stringify(answer)}`)))).toEqual({ added: 1, already: 0, refused: 6, waiting: 1 })
  })

  it('says so when the answer is not a list', async () => {
    await expect(scan(fake(mailRun('I found nothing')))).rejects.toThrow('could not be read')
  })
})
