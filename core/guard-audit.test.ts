/** The audit (`npm run guard`) and its list of reviewed old findings, in throwaway repos with invented data. The hooks themselves are in guard.test.ts. */
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const GUARD = join(import.meta.dirname, '..', '.githooks', 'guard.mjs')
// Built from parts so this file never holds the shapes the guard looks for.
const IC = ['900101', '14', '1234'].join('-')
const FIGURE = ['8', '271', '46'].join('') // an invented amount, put in the invented data folder below

let repo: string
let data: string
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' })
const write = (name: string, text: string) => {
  mkdirSync(join(repo, name, '..'), { recursive: true })
  writeFileSync(join(repo, name), text)
}
const guard = (mode: string) => spawnSync('node', [GUARD, mode], { cwd: repo, encoding: 'utf8', env: { ...process.env, MAIN_QUEST_DATA: data } })

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'main-quest-guard-'))
  data = mkdtempSync(join(tmpdir(), 'main-quest-guard-data-'))
  git('init', '-q')
  git('config', 'user.email', 'invented@example.com')
  git('config', 'user.name', 'Invented')
  writeFileSync(join(data, 'accounts.json'), JSON.stringify({ balance: Number(FIGURE) / 100 }))
  writeFileSync(join(data, 'private-terms.txt'), 'Invented Private Term\n')
})
afterEach(() => {
  rmSync(repo, { recursive: true, force: true })
  rmSync(data, { recursive: true, force: true })
})

describe('the audit of history', () => {
  const commit = (name: string, text: string) => {
    write(name, text)
    git('add', '-f', name)
    git('-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'invented')
    return git('rev-parse', '--short', 'HEAD').trim()
  }

  it('finds something in an old commit even when it was removed later', () => {
    commit('a.ts', `const x = ${Number(FIGURE) / 100}\n`)
    write('a.ts', 'const x = 1\n')
    git('add', 'a.ts')
    git('-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'removed')
    expect(guard('all').status).toBe(1)
  })

  it('can set aside one coincidental figure in one file of one commit, and nothing else', () => {
    const sha = commit('a.test.ts', `const x = ${Number(FIGURE) / 100}\n`)
    write('a.test.ts', 'const x = 1\n') // the file as it is now is clean; only the old commit is in question
    write('.githooks/guard-reviewed.txt', `${sha} a.test.ts\n`)
    expect(guard('all').status).toBe(0)
    // A different file in the same commit is not covered.
    write('.githooks/guard-reviewed.txt', `${sha} other.ts\n`)
    expect(guard('all').status).toBe(1)
  })

  it('never sets aside an IC number or a file type, however it is listed', () => {
    const sha = commit('notes.md', `number ${IC}\n`)
    const pdf = commit('x.pdf', 'x')
    git('rm', '-q', '-f', 'notes.md', 'x.pdf')
    write('.githooks/guard-reviewed.txt', `${sha} notes.md\n${pdf} x.pdf\n`)
    const result = guard('all')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('IC number')
    expect(result.stderr).toContain('export or document')
  })

  it('warns when the hooks are not switched on, and when it has nothing of yours to compare with', () => {
    commit('a.ts', 'export {}\n')
    const result = spawnSync('node', [GUARD, 'all'], { cwd: repo, encoding: 'utf8', env: { ...process.env, MAIN_QUEST_DATA: join(data, 'missing') } })
    expect(result.status).toBe(0)
    expect(result.stderr).toContain('NOT checked')
    expect(result.stderr).toContain('only file types and patterns')
  })
})
