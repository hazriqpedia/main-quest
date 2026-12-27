/** Every screen, skill, rule and doc has one owner, and the one list of work is well formed. Reads the repo's own docs only. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..')
const read = (...path: string[]) => readFileSync(join(ROOT, ...path), 'utf8')
const names = (...path: string[]) => readdirSync(join(ROOT, ...path)).filter((name) => !name.startsWith('.'))

const OWNERS = ['product-owner', 'data-scientist', 'life-coach', 'financial-advisor', 'security', 'designer', 'engineer']
const OPEN = ['proposed', 'planned', 'building']
const CLOSED = ['built', 'dropped', 'merged']
const PRIORITIES = ['High', 'Medium', 'Low']

/** The rows of every table in a piece of Markdown, without headings and rules. */
const rows = (text: string) =>
  text.split('\n').filter((line, i, all) => line.startsWith('|') && !/^\|[-|]+\|$/.test(line) && !/^\|[-|]+\|$/.test(all[i + 1] ?? ''))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
const ownership = read('docs', 'ownership.md')
const section = (title: string) => ownership.split(`\n## ${title}\n`)[1]?.split('\n## ')[0] ?? ''
/** What a table of `names` | owner says, one entry per name, so a name listed twice shows twice. */
const listed = (title: string) => rows(section(title)).flatMap(([what = '', owner = '']) => [...what.matchAll(/`([^`]+)`/g)].map(([, name]) => ({ name, owner })))
const ownersOf = (title: string, name: string) => listed(title).filter((entry) => entry.name === name).map((entry) => entry.owner)

const one = (title: string, things: string[]) => {
  expect(things.length).toBeGreaterThan(0)
  const wrong = things.map((name) => ({ name, owners: ownersOf(title, name) })).filter(({ owners }) => owners.length !== 1 || !OWNERS.includes(owners[0] ?? ''))
  expect(wrong).toEqual([])
}

describe('ownership', () => {
  it('gives every screen in the app one owner', () => {
    const pages = /const PAGES: string\[\] = \[([^\]]*)\]/.exec(read('app', 'src', 'App.tsx'))
    const addresses = ['#/', ...[...(pages?.[1] ?? '').matchAll(/'([^']+)'/g)].map(([, page]) => `#/${page}`)]
    const table = rows(section('Screens')).map(([, address = '', owner = '']) => ({ address: address.replaceAll('`', ''), owner }))
    expect(addresses.length).toBeGreaterThan(1)
    expect(table.map(({ address }) => address).filter((address) => address !== 'planned').sort()).toEqual(addresses.sort())
    expect(table.filter(({ owner }) => !OWNERS.includes(owner))).toEqual([])
  })

  it('gives every skill, rule and doc one owner', () => {
    one('Skills', names('.claude', 'skills'))
    one('Rules', names('.claude', 'rules'))
    const docs = readdirSync(join(ROOT, 'docs'), { withFileTypes: true }).filter((entry) => entry.isFile() && /\.(md|html)$/.test(entry.name)).map((entry) => `docs/${entry.name}`)
    one('Docs', [...docs, ...names('docs', 'reference').map((name) => `docs/reference/${name}`), 'CLAUDE.md', 'README.md', 'SECURITY.md'])
  })

  it('has a persona and a file of notes for each owner, and only the engineer can change files', () => {
    for (const owner of OWNERS) {
      const persona = read('.claude', 'agents', `${owner}.md`)
      expect(persona).toContain(`name: ${owner}\n`)
      expect(/^tools: (.*)$/m.exec(persona)?.[1]).toBe(owner === 'engineer' ? undefined : 'Read, Grep, Glob')
    }
    for (const year of names('docs', 'owners')) expect(names('docs', 'owners', year).sort()).toEqual(OWNERS.map((owner) => `${owner}.md`).sort())
  })
})

describe('the one list', () => {
  for (const file of names('docs').filter((name) => /^roadmap-\d{4}\.md$/.test(name))) {
    it(`is well formed in ${file}`, () => {
      const list = read('docs', file).split('\n## The list\n')[1]?.split('\n## ')[0] ?? ''
      const [before = '', closed = ''] = list.split('\n### Built or dropped\n')
      const [open = '', asked = ''] = before.split('\n### To close, if the user agrees\n')
      const todo = rows(open).map(([number = '', what = '', owner = '', priority = '', status = '', , , , needs = '']) => ({ number, what, owner, priority, status, needs }))
      const leaving = rows(asked).map(([number = '', what = '', owner = '']) => ({ number, what, owner, status: 'asked', needs: '' }))
      const done = rows(closed).map(([number = '', what = '', owner = '', status = '']) => ({ number, what, owner, status, needs: '' }))
      expect(todo.length).toBeGreaterThan(0)
      const items = [...todo, ...leaving, ...done]
      expect(items.filter((item) => !/^\d+$/.test(item.number) || !item.what || !OWNERS.includes(item.owner))).toEqual([])
      expect(todo.filter((item) => !OPEN.includes(item.status) || !PRIORITIES.includes(item.priority))).toEqual([])
      expect(done.filter((item) => !CLOSED.includes(item.status))).toEqual([])
      const numbers = items.map((item) => item.number)
      expect(numbers.filter((number, i) => numbers.indexOf(number) !== i)).toEqual([])
      // What an item waits for is on the list too.
      const waits = items.flatMap((item) => [...item.needs.matchAll(/\d+/g)].map(([number]) => number))
      expect(waits.filter((number) => !numbers.includes(number))).toEqual([])
    })
  }

  it('points only to files that exist', () => {
    const links = names('docs').filter((name) => /^(roadmap-\d{4}|ownership)\.md$/.test(name)).flatMap((name) => [...read('docs', name).matchAll(/\]\(((?!https?:)[^)#]+)/g)].map(([, path = '']) => path))
    expect(links.filter((path) => !existsSync(join(ROOT, 'docs', path)))).toEqual([])
  })
})
