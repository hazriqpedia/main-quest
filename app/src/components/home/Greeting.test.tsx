// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Greeting } from './Greeting.tsx'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const shown = (root: HTMLElement) => root.querySelector('[aria-hidden]')!.textContent
const wait = (seconds: number) => act(() => void vi.advanceTimersByTime(seconds * 1000))

describe('Greeting', () => {
  it('changes its first word every five seconds, keeps the name, and comes back round', () => {
    vi.useFakeTimers()
    const { container } = render(<Greeting hello="Payday, Sam" />)
    expect(shown(container)).toBe('Payday, Sam 👋')
    wait(5)
    expect(shown(container)).toBe('Hai, Sam 👋')
    wait(5 * 11)
    expect(shown(container)).toBe('Payday, Sam 👋')
    expect(container.querySelector('.sr-only')!.textContent).toBe('Payday, Sam')
  })

  it('stands still for people who prefer less movement', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const { container } = render(<Greeting hello="Hello there" />)
    wait(30)
    expect(shown(container)).toBe('Hello there 👋')
  })
})
