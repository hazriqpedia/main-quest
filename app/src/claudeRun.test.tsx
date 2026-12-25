// @vitest-environment jsdom
/** A run of Claude outlives the screen that started it, and says when it ends. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Said } from '../shared.ts'
import { forgetRuns } from './claudeRun.ts'
import { CloseMonth } from './components/CloseMonth.tsx'
import { UpdateAll } from './components/home/UpdateAll.tsx'
import { RefreshLine } from './components/RefreshLine.tsx'
import { RunBar } from './components/RunBar.tsx'

type Reply = { ok: boolean; status: number; body: object }
let waiting: { path: string; end: (reply?: Partial<Reply>) => Promise<void> }[]
let shown: { title: string; click: () => void }[]
let away: boolean
let permission: NotificationPermission
const ask = vi.fn(async () => permission)

beforeEach(() => {
  waiting = []
  shown = []
  away = false
  permission = 'granted'
  ask.mockClear()
  window.location.hash = '#/planning'
  document.title = 'main-quest'
  vi.spyOn(document, 'hasFocus').mockImplementation(() => !away)
  vi.stubGlobal('fetch', (url: string, options: { signal?: AbortSignal }) =>
    new Promise((resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new Error('aborted')))
      waiting.push({
        path: new URL(url, 'http://localhost').pathname.replace('/api/', ''),
        end: (reply) => act(async () => {
          const { ok = true, status = 200, body = {} } = reply ?? {}
          resolve({ ok, status, json: async () => body })
          await new Promise((done) => setTimeout(done, 0))
        }),
      })
    }))
  vi.stubGlobal('Notification', class {
    static get permission() { return permission }
    static requestPermission = ask
    onclick: (() => void) | null = null
    constructor(title: string, options?: object) {
      shown.push({ title: `${title} ${JSON.stringify(options ?? {})}`, click: () => this.onclick?.() })
    }
    close() {}
  })
})
afterEach(() => {
  cleanup()
  forgetRuns()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const line = (onDone = () => {}, kind: 'plan' | 'savings' = 'plan') => <RefreshLine kind={kind} exists changed={false} subject={kind === 'plan' ? 'the plan' : 'a view of the savings'} onDone={onDone} />
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const refused = { ok: false, status: 502, body: { error: 'Invented private reason.' } }
const bar = () => screen.queryByRole('region', { name: 'Claude at work' })
const start = async () => {
  press('Refresh')
  await waitFor(() => expect(waiting).toHaveLength(1))
}

describe('a run and the screens', () => {
  it('goes on when its screen is left, and is still there on coming back', async () => {
    const first = vi.fn()
    const page = render(line(first))
    render(<RunBar />)
    await start()
    page.unmount()
    expect(bar()!.textContent).toContain('Claude is writing the plan')
    const second = vi.fn()
    render(line(second))
    expect(screen.getByText(/Claude is reading your records and writing the plan/)).toBeTruthy()
    await waiting[0]!.end()
    expect(second).toHaveBeenCalledTimes(1)
    expect(first).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeTruthy()
  })

  it('says it failed, and why, even to someone who had left', async () => {
    const page = render(line())
    render(<RunBar />)
    await start()
    page.unmount()
    window.location.hash = '#/savings'
    await waiting[0]!.end(refused)
    expect(bar()!.textContent).toContain('Claude could not write the plan.')
    render(line())
    expect(screen.getByRole('alert').textContent).toBe('Invented private reason.')
  })

  it('tells someone on another screen that it is ready, with the way back', async () => {
    render(line())
    render(<RunBar />)
    await start()
    window.location.hash = '#/savings'
    await waiting[0]!.end()
    expect(bar()!.textContent).toContain('Claude finished writing the plan.')
    expect(screen.getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('#/planning')
    press('Dismiss')
    expect(bar()).toBeNull()
  })

  it('does not repeat on other screens what was seen to end', async () => {
    render(<>{line()}<RunBar /></>)
    await start()
    await waiting[0]!.end()
    const go = (hash: string) => act(() => { window.location.hash = hash; window.dispatchEvent(new Event('hashchange')) })
    go('#/savings')
    expect(bar()).toBeNull()
    await waitFor(() => press('Refresh'))
    await waitFor(() => expect(waiting).toHaveLength(2))
    go('#/planning')
    await waiting[1]!.end()
    expect(bar()!.textContent).toContain('finished')
    go('#/savings')
    expect(bar()).toBeNull()
    go('#/planning')
    expect(bar()).toBeNull()
  })

  it('lets only one run at a time start', async () => {
    render(<>{line()}{line(undefined, 'savings')}</>)
    fireEvent.click(screen.getAllByRole('button', { name: 'Refresh' })[0]!)
    await waitFor(() => expect(waiting).toHaveLength(1))
    expect((screen.getByRole('button', { name: 'Refresh' }) as HTMLButtonElement).disabled).toBe(true)
    await waiting[0]!.end()
    expect((screen.getAllByRole('button', { name: 'Refresh' })[0] as HTMLButtonElement).disabled).toBe(false)
  })

  it('can be stopped from the bar, except while a month is being locked', async () => {
    render(<><CloseMonth month="2026-10" adviceIsCurrent={false} onDone={() => {}} /><RunBar /></>)
    press('Close October 2026')
    press('Close October 2026')
    await waitFor(() => expect(waiting).toHaveLength(1))
    expect(bar()!.textContent).toContain('Stop')
    await waiting[0]!.end()
    expect(waiting[1]!.path).toBe('close-month')
    expect(bar()!.textContent).not.toContain('Stop')
    await waiting[1]!.end()
  })
})

describe('being told when it ends', () => {
  it('notifies someone looking elsewhere, and a click leads back', async () => {
    render(line())
    await start()
    window.location.hash = '#/savings'
    away = true
    await waiting[0]!.end()
    expect(shown.map((s) => s.title)).toEqual([expect.stringContaining('Claude finished writing the plan.')])
    expect(document.title).toBe('✓ Ready · main-quest')
    const focus = vi.spyOn(window, 'focus').mockImplementation(() => {})
    shown[0]!.click()
    expect(focus).toHaveBeenCalled()
    expect(window.location.hash).toBe('#/planning')
    away = false
    act(() => void window.dispatchEvent(new Event('focus')))
    expect(document.title).toBe('main-quest')
  })

  it('never puts the reason of a failure in a notification', async () => {
    render(line())
    await start()
    away = true
    await waiting[0]!.end(refused)
    expect(shown[0]!.title).toContain('Claude could not write the plan.')
    expect(shown[0]!.title).not.toContain('Invented private reason')
    expect(document.title).toBe('! Not written · main-quest')
  })

  it('stays quiet when the app is in view, when stopped, and without permission', async () => {
    render(line())
    await start()
    await waiting[0]!.end()
    expect(document.title).toBe('main-quest')
    press('Refresh')
    await waitFor(() => expect(waiting).toHaveLength(2))
    away = true
    press('Stop')
    await screen.findByRole('button', { name: 'Refresh' })
    permission = 'denied'
    press('Refresh')
    await waitFor(() => expect(waiting).toHaveLength(3))
    await waiting[2]!.end()
    expect(shown).toEqual([])
    // The tab still says so.
    expect(document.title).toBe('✓ Ready · main-quest')
  })

  it('notifies once for Update all, at the end', async () => {
    const says = ['Plan', 'Savings'].map((from) => ({ from, href: '#/x', older: true, title: 't', detail: 'd' }) as Said)
    render(<UpdateAll says={says} onDone={() => {}} />)
    press('Update all')
    await waitFor(() => expect(waiting).toHaveLength(1))
    away = true
    await waiting[0]!.end()
    expect(shown).toEqual([])
    await waiting[1]!.end()
    expect(shown).toHaveLength(1)
  })

  it('asks for permission only on a tap, and only while there is something to wait for', async () => {
    permission = 'default'
    render(<>{line()}<RunBar /></>)
    expect(bar()).toBeNull()
    await start()
    expect(ask).not.toHaveBeenCalled()
    permission = 'denied'
    press('Tell me when it is done')
    expect(ask).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/Notifications are off/)).toBeTruthy()
    await waiting[0]!.end()
  })

  it('works in a browser without notifications', async () => {
    vi.stubGlobal('Notification', undefined)
    render(<>{line()}<RunBar /></>)
    await start()
    expect(screen.queryByRole('button', { name: 'Tell me when it is done' })).toBeNull()
    away = true
    await waiting[0]!.end()
    expect(document.title).toBe('✓ Ready · main-quest')
  })
})
