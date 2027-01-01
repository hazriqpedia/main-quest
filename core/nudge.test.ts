import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { agentFile, agentPlist, isOn, noteNudge, nudgeFolder, nudgeScript, removeNudge, writeNudge } from './nudge.ts'

let home: string
let folder: string
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'main-quest-nudge-'))
  folder = nudgeFolder(home)
  writeNudge(home)
  // Stands in for the program that shows it.
  writeFileSync(join(home, 'show'), `#!/bin/sh\nprintf '%s\\n' "$2" >> "${join(home, 'shown')}"\n`)
  chmodSync(join(home, 'show'), 0o700)
  writeFileSync(join(folder, 'nudge.sh'), nudgeScript(join(home, 'show')))
})
afterEach(() => rmSync(home, { recursive: true, force: true }))
const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toLocaleDateString('en-CA')
const run = () => {
  expect(spawnSync('/bin/sh', [join(folder, 'nudge.sh')], { encoding: 'utf8' })).toMatchObject({ status: 0, stderr: '' })
  return existsSync(join(home, 'shown')) ? readFileSync(join(home, 'shown'), 'utf8').trim().split('\n').length : 0
}
const note = (from: string | null) => noteNudge(from, '/mine', { home, own: '/mine' })
const aWeekOn = () => utimesSync(join(folder, 'last'), new Date(Date.now() - 7 * 86_400_000), new Date(Date.now() - 7 * 86_400_000))

describe('the weekly notification', () => {
  it('says nothing before the day, or with no day or a broken one', () => {
    expect(run()).toBe(0)
    note(day(-1))
    expect(run()).toBe(0)
    for (const bad of ['', '2031', 'rm -rf ./x', '$(date)']) {
      writeFileSync(join(folder, 'from'), bad)
      expect(run()).toBe(0)
    }
  })

  it('says it once a week in fixed words, and stops after four without the app being opened', () => {
    note(day(0))
    expect([run(), run()]).toEqual([1, 1])
    for (const count of [2, 3, 4, 4]) {
      aWeekOn()
      expect(run()).toBe(count)
    }
    note(day(3))
    aWeekOn()
    expect(run()).toBe(5)
    expect(new Set(readFileSync(join(home, 'shown'), 'utf8').trim().split('\n'))).toEqual(new Set(['display notification "One of your goals could use a small step." with title "main-quest"']))
  })

  it('keeps one date and nothing about a goal, and only for this Mac’s own records', () => {
    note('2031-03-04')
    expect(readFileSync(join(folder, 'from'), 'utf8')).toBe('2031-03-04')
    noteNudge('2031-09-09', '/invented', { home, own: '/mine' })
    noteNudge('2031-09-09', '/invented', { home, own: undefined })
    expect(readFileSync(join(folder, 'from'), 'utf8')).toBe('2031-03-04')
    note(null)
    expect(existsSync(join(folder, 'from'))).toBe(false)
  })

  it('leaves nothing behind when off, and writes nothing until on', () => {
    note(day(0))
    run()
    mkdirSync(join(folder, 'other'))
    removeNudge(home)
    expect(readdirSync(folder)).toEqual(['other'])
    expect([existsSync(agentFile(home)), isOn(home)]).toEqual([false, false])
    note(day(0))
    expect(readdirSync(folder)).toEqual(['other'])
  })

  it('runs a shell script of its own, weekly, and no program that could reach out', () => {
    expect(agentPlist('/Users/a&b')).toContain('/Users/a&amp;b/Library/Application Support/main-quest/nudge.sh')
    expect(agentPlist(home)).not.toMatch(/RunAtLoad|KeepAlive|StartInterval/)
    expect(nudgeScript()).not.toMatch(/curl|node|claude|Documents|http/i)
  })
})
