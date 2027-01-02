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
const FRIEND = ['Zaph', 'od'].join('')
const SPLIT_FRIEND = ['Triv', 'ian'].join('')
const PAST_FRIEND = ['Quill', 'ora'].join('')
const PAST_BILL = ['61', '.35'].join('')
const EMPLOYER = ['Initech', 'Holdings'].join(' ')
const SHOP = ['Kedai', 'Rekaan', 'Besar'].join(' ')
const ROASTER = ['Zarniwoop', 'Roasters'].join(' ')
const PAST_CAFE = ['Kafe', 'Slartibart'].join(' ')
const BEANS = ['5', '3.35'].join('')
const THING_SHOP = ['Vogon', 'Appliances'].join(' ')
const PAST_THING_SHOP = ['Magrathea', 'Supplies'].join(' ')
const SERIAL = ['ZX', 'QQ', 'PLUGH'].join('-')
const PAID = ['6', '7.85'].join('')
const RELATIVE_SHOP = ['Warung', 'Pak', 'Contoh'].join(' ')
const OUTING = ['Beeblebrox', 'Reunion'].join(' ')
// Small figures with sen, below what counts as distinctive anywhere in a file.
const BILL = ['1', '31.40'].join('')
const PURCHASE = ['4', '7.30'].join('')
const BIG_PURCHASE = ['2', '47.30'].join('')
const ROUND_BILL = ['1', '50'].join('')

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

  it('takes a size such as 1024 for code, even when the data holds it', () => {
    write('data/money.md', 'Paid 65536 here\n')
    expect(commit('src/size.ts', 'export const MAX = 65536 * 2\n').status).toBe(0)
  })

  it('leaves daily step counts out, and only those, only in health.json and its copies', () => {
    const steps = ['1', '3', '907'].join('')
    const health = JSON.stringify({ days: [{ date: '2031-01-01', steps: Number(steps) }] })
    const blocked = () => commit('src/size.ts', `export const N = ${steps}\n`).status !== 0
    write('data/health.json', health)
    write('data/history/data-health.2031-01-01T00-00-00-000Z.json', health)
    expect(blocked()).toBe(false)
    for (const [file, text] of [
      ['data/money/health.json', health],
      ['data/history/data-life.2031-01-01T00-00-00-000Z.json', health],
      ['data/health.json', JSON.stringify({ days: [], other: Number(steps) })],
      ['data/health.json', `not json ${steps}`],
      ['data/notes.md', `walked ${steps}\n`],
    ] as const) {
      write('data/health.json', '{"days":[]}')
      write(file, text)
      expect(blocked(), `${file} ${text.slice(0, 20)}`).toBe(true)
      write(file, file === 'data/health.json' ? health : '')
    }
  })

  it('takes a port in a local address for code, and nothing else beside it', () => {
    const local = [`http://localhost:${SALARY.slice(0, 4)}/#/x`, `const host = '127.0.0.1:${SALARY.slice(0, 4)}'`, `  port: ${SALARY.slice(0, 4)},`, `Port ${SALARY.slice(0, 4)} is in use`]
    write('data/life.md', `Paid ${SALARY.slice(0, 4)}\n`)
    expect(commit('docs/run.md', `${local.join('\n')}\n`).status).toBe(0)
    expect(commit('docs/pay.md', `http://localhost:80 paid ${SALARY.slice(0, 4)}\n`).status).not.toBe(0)
    expect(commit('docs/report.md', `report: ${SALARY.slice(0, 4)}\n`).status).not.toBe(0)
  })

  it('looks for the name of a dated cost, now or in an earlier copy', () => {
    write('data/goals.json', JSON.stringify({ events: [{ name: OUTING }] }))
    expect(commit('docs/note.md', `Saving for ${OUTING}.\n`).status).not.toBe(0)
    rmSync(join(repo, 'data/goals.json'))
    write('data/history/goals.2030-01-01.json', JSON.stringify({ events: [{ name: OUTING }] }))
    expect(commit('docs/note.md', `Saving for ${OUTING}.\n`).status).not.toBe(0)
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
    'export.xml',
    'server.key',
    'cert.pem',
    'cert.p12',
  ])('blocks the file %s', (path) => {
    expect(commit(path, 'x\n').status).not.toBe(0)
  })

  it.each([
    ['a figure from the data folder', `const pay = ${SALARY}\n`],
    ['the same figure as sen', `const pay = ${Math.round(Number(SALARY) * 100)}\n`],
    ['a private term', `I work at ${TERM}.\n`],
    ['an IC number', `${IC}\n`],
    ['a card number', `${['4111', '1111', '1111', '1111'].join(' ')}\n`],
    ['a phone number', `call ${['012', '345 6789'].join('-')}\n`],
    ['an account number', `${['Account', 'no:'].join(' ')} ${['555', '000', '111', '2'].join('')}\n`],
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

  describe('what it learns from the data folder', () => {
    beforeEach(() => {
      write('data/money/setup.json', JSON.stringify({ commitments: [{ amount_rm: Number(BILL), for_someone: { who: FRIEND } }, { amount_rm: Number(ROUND_BILL) }] }))
      write('data/money-splitter/projects/a.json', JSON.stringify({ friends: [{ name: SPLIT_FRIEND }, { name: 'Mum' }], receipts: [] }))
      write('data/history/projects-gone.2030-01-01.json', JSON.stringify({ friends: [{ name: PAST_FRIEND }], receipts: [{ name: 'Lunch', expectedTotal: Number(PAST_BILL) }] }))
      write('data/coffee/bags/b-a.json', JSON.stringify({ name: 'Some Ordinary Words', roaster: ROASTER, shop: 'The Coffee Shop', region: 'Minas Gerais', process: 'Pulped natural', price_rm: Number(BEANS), brews: [{ grams_in: 38.55 }] }))
      write('data/history/coffee-cafes.2030-01-01.json', JSON.stringify({ cups: [{ drink: 'Orange espresso', cafe: PAST_CAFE }] }))
      write('data/things/things.json', JSON.stringify({ things: [{ name: 'Some Ordinary Lamp', shop: THING_SHOP, serial: SERIAL, paid_rm: Number(PAID) }] }))
      write('data/history/things-things.2030-01-01.json', JSON.stringify({ things: [{ shop: PAST_THING_SHOP }] }))
      write('data/profile.json', JSON.stringify({ career: [{ employer: `${EMPLOYER} Sdn Bhd` }] }))
      write(
        'data/money/raw/belanja/2030-04.csv',
        `Date,Amount,Notes\n2030-04-01,${PURCHASE},Apple Pay - ${SHOP}\n2030-04-02,${BIG_PURCHASE},"${RELATIVE_SHOP} paid: Lunch"\n2030-04-03,9.00,Zed\n`,
      )
    })

    it.each([
      ['a person you pay for', `Ask ${FRIEND} first.\n`],
      ['a friend from a split', `${SPLIT_FRIEND} owes a share.\n`],
      ['a friend from a split deleted since', `${PAST_FRIEND} owes a share.\n`],
      ['a figure from a split deleted since', `Lunch RM ${PAST_BILL}.\n`],
      ['an employer, without its Sdn Bhd', `Worked at ${EMPLOYER}.\n`],
      ['a shop of more than one word', `Lunch at ${SHOP}.\n`],
      ['a coffee roaster', `Beans from ${ROASTER}.\n`],
      ['a café from a cup taken away since', `Mocha at ${PAST_CAFE}.\n`],
      ['a shop something was bought from', `From ${THING_SHOP}.\n`],
      ['a shop from a thing removed since', `From ${PAST_THING_SHOP}.\n`],
      ['a serial number', `Serial ${SERIAL}.\n`],
      ['what a thing cost', `Lamp RM ${PAID}.\n`],
      ['what a bag of coffee cost', `Beans RM ${BEANS}.\n`],
      ['someone who paid you back', `From ${RELATIVE_SHOP}.\n`],
      ['a small bill written as money', `Water RM ${BILL} due.\n`],
      ['a small bill as an amount field', `const bill = { amount_rm: ${BILL} }\n`],
      ['a small bill kept as sen', `const bill = { amount_sen: ${Math.round(Number(BILL) * 100)} }\n`],
      ['a large purchase', `It cost RM${BIG_PURCHASE}.\n`],
    ])('blocks %s', (_name, content) => {
      const result = commit('docs/note.md', content)
      expect(result.status).not.toBe(0)
      expect(result.stderr).toContain('docs/note.md:1')
      expect(result.stderr).not.toContain(content.trim())
    })

    it.each([
      ['a family word', 'Call Mum.\n'],
      ['a round amount', `Phone RM ${ROUND_BILL} a month.\n`],
      ['a small one-off purchase', `Tea RM ${PURCHASE}.\n`],
      ['a number that is not money', `width: ${BILL}px\n`],
      ['ordinary coffee words', 'Some Ordinary Words: Pulped natural from Minas Gerais, an Orange espresso at the coffee shop.\n'],
      ['the grams of a brew', 'Used RM 38.55 of beans.\n'],
      ['a shop of one word', 'Zed is a letter.\n'],
    ])('lets %s through', (_name, content) => {
      expect(commit('docs/note.md', content).stderr).not.toContain('Blocked')
    })

    it('lets a public word through when it is listed, but never a private term', () => {
      write('.githooks/allowed-terms.txt', `# public\n${SHOP}\n${TERM}\n`)
      expect(commit('docs/note.md', `Lunch at ${SHOP}.\n`).status).toBe(0)
      expect(commit('docs/other.md', `Works at ${TERM}.\n`).status).not.toBe(0)
    })
  })

  it('says so when there is nothing of yours to compare against', () => {
    rmSync(join(repo, 'data'), { recursive: true })
    const result = commit('docs/note.md', 'fine\n')
    expect(result.status).toBe(0)
    expect(result.stderr).toContain('only file types and patterns were checked')
  })
})
