import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dataPaths, type DataPaths } from '../../core/paths.ts'
import { importHealth, newerExport } from './health-import.ts'

let root: string
let paths: DataPaths
let folder: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-health-'))
  paths = dataPaths(join(root, 'data'))
  folder = join(root, 'exports')
  mkdirSync(folder)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function exportZip(name: string, exported: string, body: string) {
  const work = mkdtempSync(join(root, 'zip-'))
  mkdirSync(join(work, 'apple_health_export'))
  writeFileSync(join(work, 'apple_health_export', 'export.xml'), `<HealthData>\n <ExportDate value="${exported} 09:00:00 +0800"/>\n${body}\n</HealthData>\n`)
  execFileSync('zip', ['-qr', join(folder, name), 'apple_health_export'], { cwd: work })
}
const walk = ' <Workout workoutActivityType="HKWorkoutActivityTypeWalking" sourceName="Ring" startDate="2031-03-02 08:00:00 +0800" endDate="2031-03-02 08:32:00 +0800"/>'

describe('importing an export', () => {
  it('keeps daily totals and remembers the folder for next time', async () => {
    exportZip('first.zip', '2031-03-03', walk)
    await importHealth(paths, folder)
    const stored = JSON.parse(readFileSync(paths.activity, 'utf8'))
    expect(stored).toMatchObject({ through: '2031-03-03', source_folder: folder, days: [{ date: '2031-03-02', walk_min: 32 }] })

    await expect(importHealth(paths)).resolves.toMatchObject({ through: '2031-03-03' })
  })

  it('changes nothing for an empty or older export', async () => {
    exportZip('new.zip', '2031-03-03', walk)
    await importHealth(paths, join(folder, 'new.zip'))
    exportZip('old.zip', '2031-03-01', walk)
    exportZip('empty.zip', '2031-03-09', '')
    await expect(importHealth(paths, join(folder, 'old.zip'))).rejects.toThrow('older')
    await expect(importHealth(paths, join(folder, 'empty.zip'))).rejects.toThrow('nothing was changed')
    expect(JSON.parse(readFileSync(paths.activity, 'utf8')).through).toBe('2031-03-03')
  })

  it('notices a newer export in the folder', async () => {
    exportZip('first.zip', '2031-03-03', walk)
    await importHealth(paths, folder)
    expect(newerExport(paths)).toBe(false)
    exportZip('second.zip', '2031-04-03', walk)
    utimesSync(join(folder, 'second.zip'), new Date(), new Date(Date.now() + 60_000))
    expect(newerExport(paths)).toBe(true)
  })

  it('says what to do when there is no export', async () => {
    await expect(importHealth(paths)).rejects.toThrow('Say where the export is')
    await expect(importHealth(paths, folder)).rejects.toThrow('No zip file')
  })
})
