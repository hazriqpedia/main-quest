// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { About, SKILLS } from './About.tsx'

afterEach(cleanup)

describe('About', () => {
  it('lists every skill the project has, with what it makes', () => {
    const folders = readdirSync(join(import.meta.dirname, '..', '..', '..', '.claude', 'skills')).filter((name) => !name.startsWith('.'))
    expect(SKILLS.map((s) => s.name).sort()).toEqual(folders.sort())
    render(<About />)
    expect(screen.getByText('/money-close YYYY-MM')).toBeTruthy()
    expect(screen.getAllByText('Makes:')).toHaveLength(folders.length)
  })
})
