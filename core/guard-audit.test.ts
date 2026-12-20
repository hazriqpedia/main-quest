/** The audit (`npm run guard`) and its list of reviewed old findings, in throwaway repos with invented data. The hooks themselves are in guard.test.ts. */
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
    // The plain default (no data/ yet) only warns; a folder named on purpose that is missing blocks, see below.
    const result = spawnSync('node', [GUARD, 'all'], { cwd: repo, encoding: 'utf8', env: { ...process.env, MAIN_QUEST_DATA: '' } })
    expect(result.status).toBe(0)
    expect(result.stderr).toContain('NOT checked')
    expect(result.stderr).toContain('only file types and patterns')
  })

  it('blocks when the named data folder is missing, rather than checking against nothing', () => {
    commit('a.ts', 'export {}\n')
    const result = spawnSync('node', [GUARD, 'all'], { cwd: repo, encoding: 'utf8', env: { ...process.env, MAIN_QUEST_DATA: join(data, 'missing') } })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('missing or empty')
  })

  it('follows the data folder named in .env, so figures kept outside the repo are still compared', () => {
    write('.gitignore', '.env\n')
    write('.env', `MAIN_QUEST_DATA=${data}\n`)
    const without = { ...process.env }
    delete without.MAIN_QUEST_DATA
    commit('a.test.ts', `const x = ${Number(FIGURE) / 100}\n`)
    const result = spawnSync('node', [GUARD, 'all'], { cwd: repo, encoding: 'utf8', env: without })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('also appears in your data folder')
  })
})

describe('public figures copied into worked-out facts', () => {
  // Invented. A facts file holds a copy of a public figure, and also one of the user's own.
  const PUBLIC_FIGURE = '7342.19'
  const OWN_FIGURE = '5918.64'
  const commit = (text: string) => {
    write('benchmarks.ts', text)
    git('add', 'benchmarks.ts')
    git('-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'invented')
  }
  beforeEach(() => {
    writeFileSync(join(data, 'thing.facts.json'), JSON.stringify({ public: { price: Number(PUBLIC_FIGURE) }, bnpl: { fee: Number(PUBLIC_FIGURE) }, mine: { balance: Number(OWN_FIGURE) } }))
  })

  it('does not count as the user’s own, so a public figure is not blocked by its own copy', () => {
    commit(`export const price = ${PUBLIC_FIGURE}\n`)
    expect(guard('all').status).toBe(0)
  })

  it('still counts everything else in the same file', () => {
    commit(`export const balance = ${OWN_FIGURE}\n`)
    expect(guard('all').status).toBe(1)
  })

  it('counts a public-looking key in any other kind of file', () => {
    writeFileSync(join(data, 'accounts.json'), JSON.stringify({ public: { price: Number(PUBLIC_FIGURE) } }))
    commit(`export const price = ${PUBLIC_FIGURE}\n`)
    expect(guard('all').status).toBe(1)
  })
})

describe('a name from the data', () => {
  const SHOP = 'Invented Corner Shop'
  const receipts = (merchant: string) => {
    mkdirSync(join(data, 'money'), { recursive: true })
    writeFileSync(join(data, 'money', 'receipts.json'), JSON.stringify({ receipts: [{ merchant }] }))
  }
  const commit = (text: string) => {
    write('notes.md', text)
    git('add', 'notes.md')
    git('-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', 'invented')
  }
  // The list as it is committed, so a provider dropped from it is noticed.
  beforeEach(() => write('.githooks/allowed-terms.txt', readFileSync(join(GUARD, '..', 'allowed-terms.txt'), 'utf8')))

  it('is reported with what it is and where the data has it, and never the name', () => {
    receipts(SHOP)
    commit(`Bought at ${SHOP}.\n`)
    const result = guard('all')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('a shop in your receipts inbox')
    expect(result.stderr).not.toContain('Invented')
  })

  it('lets a public pay-later provider through, even once the data has it', () => {
    receipts('Grab PayLater')
    commit('A rule for SPayLater, Atome and GRAB PAYLATER repayment lines.\n')
    expect(guard('all').status).toBe(0)
  })
})
