import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { draft } from '../../domains/money/pipeline.ts'
import { loadMonths } from './dashboardData.ts'

let root: string
let paths: DataPaths

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-app-'))
  runDemo(root)
  paths = dataPaths(root)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const summary = () => loadMonths(paths).months.map((m) => `${m.month} ${m.status}`)

describe('loadMonths', () => {
  it('prefers the closed month over its draft', () => {
    expect(summary()).toEqual(['2026-07 closed', '2026-08 closed', '2026-09 closed', '2026-10 closed'])
  })

  it('shows the draft of a month that is not closed', () => {
    rmSync(paths.monthFile('2026-10'))
    draft(paths, '2026-10')
    expect(summary().at(-1)).toBe('2026-10 draft')
  })

  it('reports a broken closed file instead of showing its draft', () => {
    writeFileSync(paths.monthFile('2026-10'), '{')
    const result = loadMonths(paths)
    expect(result.months).toHaveLength(3)
    expect(result.problems[0]).toContain('2026-10.json')
  })

  it('is empty when there is no data yet', () => {
    expect(loadMonths(dataPaths(join(root, 'nothing')))).toEqual({ months: [], problems: [] })
  })
})
