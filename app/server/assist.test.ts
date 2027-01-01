import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { applyProposal, ask, claudeArgs, listConversations, readConversation, removeConversation, type AskEvent, type Runner } from './assist.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-ask-'))
  cpSync(join(import.meta.dirname, '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const init = (tools = ['Glob', 'Grep', 'Read']) => ({ type: 'system', subtype: 'init', tools, mcp_servers: [] })
const delta = (text: string) => ({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } })
const result = (text: string) => ({ type: 'result', subtype: 'success', is_error: false, result: text })
const fake = (events: object[], seen?: { args?: string[]; input?: string; cwd?: string }): Runner =>
  async function* (options) {
    Object.assign(seen ?? {}, options)
    for (const event of events) yield JSON.stringify(event)
  }

async function send(message: string, run: Runner, id?: string, signal = new AbortController().signal) {
  const events: AskEvent[] = []
  await ask(paths, { id, message }, (e) => events.push(e), signal, run)
  return events
}
const done = (events: AskEvent[]) => events.find((e) => e.type === 'done')!.conversation

const answer = `You are doing fine.
\`\`\`save
{"kind":"goal","title":"Invented goal","area":"travel","year":2031}
\`\`\`
\`\`\`save
{"kind":"delete-everything"}
\`\`\``

describe('the chat is locked down', () => {
  it('asks for reading tools only, with no settings, servers or saved sessions', () => {
    const args = claudeArgs().join(' ')
    for (const flag of ['--restricted', '--safe-mode', '--strict-mcp-config', '--tools Read,Grep,Glob', '--permission-prompts none', '--no-session-persistence', '--disable-slash-commands']) {
      expect(args).toContain(flag)
    }
    expect(args).not.toMatch(/dangerously|bypass|--mcp-config /)
  })

  it('runs in a masked copy, never in the data folder, and hides private terms in what is typed', async () => {
    writeFileSync(join(paths.base, 'private-terms.txt'), 'Zzyzx\n')
    const seen: { cwd?: string; input?: string } = {}
    await send('Hello there from Zzyzx', fake([init(), result('Hi.')], seen))
    expect(seen.cwd!.startsWith(paths.base)).toBe(false)
    expect(existsSync(seen.cwd!)).toBe(false)
    expect(seen.input).toContain('Hello there from •••')
  })

  it('is told that weight and habits are goals they already have', () => {
    const system = claudeArgs().at(-1)!
    expect(system).toContain('weight_goal')
    expect(system).toMatch(/never say a health goal is missing/i)
  })

  it('stops if Claude starts with any other tool', async () => {
    const events = await send('Hello', fake([init(['Read', 'Bash']), delta('x'), result('x')]))
    expect(events.at(-1)).toMatchObject({ type: 'error' })
    expect(events.some((e) => e.type === 'done' || e.type === 'text')).toBe(false)
  })
})

describe('a conversation', () => {
  it('streams, keeps both sides, and turns save blocks into cards', async () => {
    const events = await send('How am I doing?', fake([init(), delta('You are'), delta(' doing fine.'), result(answer)]))
    expect(events.filter((e) => e.type === 'text').map((e) => e.text)).toEqual(['You are', ' doing fine.'])
    const conversation = done(events)
    expect(conversation.messages.map((m) => [m.from, m.text])).toEqual([['you', 'How am I doing?'], ['claude', 'You are doing fine.']])
    expect(conversation.messages[1]!.proposals).toEqual([{ kind: 'goal', title: 'Invented goal', area: 'travel', year: 2031 }])
    expect(listConversations(paths).map((c) => c.title)).toEqual(['How am I doing?'])
    expect(existsSync(paths.life)).toBe(false) // answering never writes your records
  })

  it('sends what was said before with the next message', async () => {
    const first = done(await send('First question', fake([init(), result('First answer.')])))
    const seen: { input?: string } = {}
    const second = done(await send('Second question', fake([init(), result('Second answer.')], seen), first.id))
    expect(second.messages).toHaveLength(4)
    expect(seen.input).toContain('First answer.')
  })

  it('keeps what it had when you stop it', async () => {
    const stop = new AbortController()
    const run: Runner = async function* () {
      yield JSON.stringify(init())
      yield JSON.stringify(delta('Half an'))
      stop.abort()
    }
    const events = await send('Tell me', run, undefined, stop.signal)
    expect(done(events).messages[1]).toMatchObject({ text: 'Half an', stopped: true })
  })

  it('says so when Claude cannot answer', async () => {
    const events = await send('Hi', fake([init(), { type: 'result', subtype: 'error', is_error: true, result: 'Not signed in.' }]))
    expect(events.at(-1)).toEqual({ type: 'error', error: 'Not signed in.' })
  })

  it('will not read a name that is not a conversation, and can delete one', async () => {
    expect(() => readConversation(paths, '../about-me')).toThrow()
    const { id } = done(await send('Hi', fake([init(), result('Hello.')])))
    removeConversation(paths, id)
    expect(listConversations(paths)).toEqual([])
  })
})

describe('saving what Claude suggests', () => {
  const suggest = (proposal: object) => fake([init(), result(`Try this.\n\`\`\`save\n${JSON.stringify(proposal)}\n\`\`\``)])

  it('saves a goal only when asked, and only once', async () => {
    writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
    const { id } = done(await send('Idea?', suggest({ kind: 'goal', title: 'Invented goal', area: 'travel', year: 2031 })))
    expect(JSON.parse(readFileSync(paths.life, 'utf8')).goals).toEqual([])

    const saved = applyProposal(paths, { id, message: 1, index: 0, action: 'save' })
    expect(saved.messages[1]!.proposals![0]!.status).toBe('saved')
    expect(JSON.parse(readFileSync(paths.life, 'utf8')).goals).toMatchObject([{ title: 'Invented goal', year: 2031, done: false }])
    expect(() => applyProposal(paths, { id, message: 1, index: 0, action: 'save' })).toThrow('already')
  })

  it('keeps a note about you', async () => {
    const { id } = done(await send('Remember', suggest({ kind: 'note', text: 'An invented wish.' })))
    applyProposal(paths, { id, message: 1, index: 0, action: 'save' })
    expect(JSON.parse(readFileSync(paths.about, 'utf8')).notes.at(-1).text).toBe('An invented wish.')
  })

  it('puts a step into a goal that is open now, in front, under its real name', async () => {
    const year = new Date().getFullYear()
    const goal = (id: string, extra: object = {}) => ({ id, year, title: `Invented ${id}`, area: 'other', done: false, steps: [{ id: 's', text: 'Big step' }], ...extra })
    const life = (goals: object[]) => writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals, happened: [] }))
    const stored = () => JSON.parse(readFileSync(paths.life, 'utf8')).goals[0].steps.map((s: { text: string }) => s.text)
    life([goal('kite'), goal('over', { done: true }), goal('later', { someday: true }), goal('gone', { let_go: true }), goal('old', { year: year - 1 })])
    const step = (id: string) => suggest({ kind: 'step', goal: id, goal_title: 'A name it made up', text: 'Tiny step' })
    for (const id of ['over', 'later', 'gone', 'old', 'weight_goal', 'nothing']) expect(done(await send('Help', step(id))).messages[1]).not.toHaveProperty('proposals')

    const { id, messages } = done(await send('I stopped', step('kite')))
    expect(messages[1]!.proposals).toEqual([{ kind: 'step', goal: 'kite', goal_title: 'Invented kite', text: 'Tiny step' }])
    expect(stored()).toEqual(['Big step'])
    applyProposal(paths, { id, message: 1, index: 0, action: 'save' })
    expect(stored()).toEqual(['Tiny step', 'Big step'])

    // Finished since the card was shown: nothing is written.
    const again = done(await send('More', suggest({ kind: 'step', goal: 'kite', text: 'Other step' })))
    life([goal('kite', { done: true })])
    expect(() => applyProposal(paths, { id: again.id, message: 1, index: 0, action: 'save' })).toThrow('not open any more')
    expect(stored()).toEqual(['Big step'])
  })

  it('can be turned down', async () => {
    const { id } = done(await send('Idea?', suggest({ kind: 'learning', title: 'Invented step' })))
    expect(applyProposal(paths, { id, message: 1, index: 0, action: 'dismiss' }).messages[1]!.proposals![0]!.status).toBe('dismissed')
    expect(existsSync(paths.life)).toBe(false)
  })
})
