/** Real commits and pushes in a throwaway repo. Every "secret" here is invented. */
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const HOOKS = join(import.meta.dirname, '..', '.githooks')
// Assembled at run time so this file does not trip the guard itself.
const SALARY = ['43', '21.75'].join('')
const TERM = ['Acme', 'Widgets'].join('')
const IC = ['900101', '14', '5678'].join('-')
const IC_BARE = ['900101', '145678'].join('')
const EMAIL = ['someone', 'mail.com'].join('@')
const NOTION = `https://app.notion.com/p/Page-${'a1'.repeat(16)}`

let root: string
let repo: string

let dataFolder = ''

function git(...args: string[]) {
  const env = { ...process.env, MAIN_QUEST_DATA: dataFolder, GIT_CONFIG_GLOBAL: '/dev/null' }
  return spawnSync('git', args, { cwd: repo, encoding: 'utf8', env })
}

function write(path: string, content: string) {
  mkdirSync(dirname(join(repo, path)), { recursive: true })
  writeFileSync(join(repo, path), content)
}

function commit(path: string, content: string, message = 'change') {
  write(path, content)
  git('add', '-f', path)
  const result = git('commit', '-m', message)
  if (result.status !== 0) git('reset', '-q')
  return result
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-guard-'))
  repo = join(root, 'repo')
  dataFolder = ''
  mkdirSync(repo)
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@example.com')
  git('config', 'core.hooksPath', '.githooks')
  cpSync(HOOKS, join(repo, '.githooks'), { recursive: true })
  write('data/life.md', `Salary ${SALARY}\n`)
  write('data/private-terms.txt', `# comment\n${TERM}\n`)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('guard', () => {
  it('stops every commit while a named data folder has not arrived or is empty', () => {
    dataFolder = join(root, 'not-synced-yet')
    expect(commit('docs/note.md', 'Rent is 1500 in 2026.\n').status).not.toBe(0)
    mkdirSync(dataFolder)
    expect(commit('docs/note.md', 'Rent is 1500 in 2026.\n').status).not.toBe(0)
  })

  it('checks against a named data folder that has arrived', () => {
    dataFolder = join(root, 'synced')
    mkdirSync(dataFolder)
    writeFileSync(join(dataFolder, 'private-terms.txt'), `${TERM}\n`)
    expect(commit('docs/note.md', 'Rent is 1500 in 2026.\n').status).toBe(0)
    expect(commit('docs/other.md', `Works at ${TERM}\n`).status).not.toBe(0)
  })

  it('lets ordinary files through', () => {
    expect(commit('docs/note.md', 'Rent is 1500 in 2026.\n').status).toBe(0)
  })

  it.each([
    'data/life.md',
    'notes/salary.pdf',
    'export.csv',
    'screenshot.png',
    'moneyPersonal_appData_backup.json',
    'docs/life-hub.md',
  ])('blocks the file %s', (path) => {
    expect(commit(path, 'x\n').status).not.toBe(0)
  })

  it.each([
    ['a figure from the data folder', `const pay = ${SALARY}\n`],
    ['the same figure as sen', `const pay = ${Math.round(Number(SALARY) * 100)}\n`],
    ['a private term', `I work at ${TERM}.\n`],
    ['an IC number', `${IC}\n`],
    ['an IC number written without dashes', `id ${IC_BARE}\n`],
    ['an email address', `${EMAIL}\n`],
    ['a Notion link', `${NOTION}\n`],
  ])('blocks %s inside an ordinary file', (_name, content) => {
    const result = commit('docs/note.md', content)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('docs/note.md:1')
    expect(result.stderr).not.toContain(content.trim())
  })

  it('lets a long number that does not read as a date through', () => {
    expect(commit('docs/note.md', `order ${['123456', '789012'].join('')}\n`).status).toBe(0)
  })

  it('also checks fixtures for real figures', () => {
    expect(commit('fixtures/sample.csv', `amount\n${SALARY}\n`).status).not.toBe(0)
  })

  it('checks the commit message', () => {
    expect(commit('docs/note.md', 'fine\n', `pay is now ${SALARY}`).status).not.toBe(0)
  })

  it('stops a push of a commit that skipped the hooks, even if later removed', () => {
    const remote = join(root, 'remote.git')
    spawnSync('git', ['init', '-q', '--bare', remote])
    git('remote', 'add', 'origin', remote)
    write('docs/note.md', `${SALARY}\n`)
    git('add', 'docs/note.md')
    git('commit', '--no-verify', '-qm', 'sneaky')
    write('docs/note.md', 'clean\n')
    git('commit', '-qam', 'tidy')

    const result = git('push', 'origin', 'main')
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain('docs/note.md')
  })
})
