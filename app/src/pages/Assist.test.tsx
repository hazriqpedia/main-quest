// @vitest-environment jsdom
/** The chat screen against the real chat service, with a stand-in for Claude. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { TextDecoderStream } from 'node:stream/web'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dataPaths, type DataPaths } from '../../../core/paths.ts'
import { applyProposal, ask, listConversations, readConversation, type Runner } from '../../server/assist.ts'
import { Assist } from './Assist.tsx'

let root: string
let paths: DataPaths

const reply = 'Here is an **idea**.\n- one thing\n<img src=x> [link](http://example.com)\n```save\n{"kind":"learning","title":"Invented step"}\n```'
const run: Runner = async function* () {
  yield JSON.stringify({ type: 'system', subtype: 'init', tools: ['Read'], mcp_servers: [] })
  yield JSON.stringify({ type: 'result', is_error: false, result: reply })
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-chat-'))
  cpSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'data'), root, { recursive: true })
  paths = dataPaths(root)
  writeFileSync(paths.life, JSON.stringify({ schema_version: 1, goals: [], happened: [] }))
  vi.stubGlobal('TextDecoderStream', TextDecoderStream)
  vi.stubGlobal('fetch', async (url: string, options?: { method?: string; body?: string }) => {
    const { pathname } = new URL(url, 'http://localhost')
    const sent = options?.body ? JSON.parse(options.body) : undefined
    const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body })
    if (pathname === '/api/assist' && options?.method === 'POST') {
      const lines: string[] = []
      await ask(paths, sent, (event) => lines.push(`${JSON.stringify(event)}\n`), new AbortController().signal, run)
      const encoder = new TextEncoder()
      return { ok: true, status: 200, body: new ReadableStream({ start(c) { for (const l of lines) c.enqueue(encoder.encode(l)); c.close() } }) }
    }
    if (pathname === '/api/assist') return json({ conversations: listConversations(paths) })
    if (pathname === '/api/assist-proposal') return json(applyProposal(paths, sent))
    return json(readConversation(paths, pathname.split('/').at(-1)!))
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  rmSync(root, { recursive: true, force: true })
})

describe('Ask Claude', () => {
  it('survives a browser whose scrollIntoView returns a promise', async () => {
    const before = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = (() => Promise.resolve()) as typeof before
    try {
      const { unmount } = render(<Assist />)
      fireEvent.click(screen.getByRole('button', { name: 'Am I ready if I got laid off?' }))
      expect(await screen.findByText('idea')).toBeTruthy()
      unmount()
    } finally {
      Element.prototype.scrollIntoView = before
    }
  })

  it('answers a starter question and saves a suggestion only on Save', async () => {
    const { container } = render(<Assist />)
    fireEvent.click(screen.getByRole('button', { name: 'Am I ready if I got laid off?' }))
    expect(await screen.findByText('idea')).toBeTruthy()
    // Nothing in an answer becomes a picture or a link.
    expect(container.querySelector('img')).toBeNull()
    expect(screen.queryByRole('link', { name: 'link' })).toBeNull()
    expect(JSON.parse(readFileSync(paths.life, 'utf8')).learning ?? []).toEqual([])

    fireEvent.click(screen.getByRole('button', { name: 'Save: Invented step' }))
    await waitFor(() => expect(JSON.parse(readFileSync(paths.life, 'utf8')).learning[0].title).toBe('Invented step'))
    expect(await screen.findByText('Saved ✓')).toBeTruthy()
    expect(screen.getByText(/sent to Anthropic/)).toBeTruthy()
  })

  it('sends a question started elsewhere as soon as it opens, and only once', async () => {
    sessionStorage.setItem('main-quest-ask-now', 'Explain the invented point')
    render(
      <StrictMode>
        <Assist />
      </StrictMode>,
    )
    expect(await screen.findByText('idea')).toBeTruthy()
    expect(sessionStorage.getItem('main-quest-ask-now')).toBeNull()
    expect(listConversations(paths)).toHaveLength(1)
  })

  it('tells someone looking elsewhere that the answer is ready, without saying what it is', async () => {
    const shown: string[] = []
    vi.stubGlobal('Notification', class {
      static permission = 'granted'
      constructor(title: string) {
        shown.push(title)
      }
      close() {}
    })
    const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    render(<Assist />)
    fireEvent.click(screen.getByRole('button', { name: 'Am I ready if I got laid off?' }))
    await screen.findByText('idea')
    expect(shown).toEqual([])

    focus.mockReturnValue(false)
    fireEvent.change(screen.getByLabelText('Your message'), { target: { value: 'Another invented question' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(shown).toEqual(['Claude has answered.']))
    expect(document.title).toBe('✓ Ready · main-quest')
    focus.mockRestore()
  })
})
