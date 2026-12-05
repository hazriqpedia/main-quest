import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { configuredDataFolder } from './env.ts'

let repo: string
beforeEach(() => { repo = mkdtempSync(join(tmpdir(), 'main-quest-env-')) })
afterEach(() => rmSync(repo, { recursive: true, force: true }))
const env = (text: string) => writeFileSync(join(repo, '.env'), text)

describe('where the data folder is', () => {
  it('is the default when nothing says otherwise', () => {
    expect(configuredDataFolder({}, repo)).toBeUndefined()
    env('SOMETHING_ELSE=1\n')
    expect(configuredDataFolder({}, repo)).toBeUndefined()
  })

  it('is read from .env, with or without quotes, export or a comment', () => {
    for (const line of ['MAIN_QUEST_DATA=/synced/money', 'MAIN_QUEST_DATA="/synced/money"', "export MAIN_QUEST_DATA='/synced/money'", 'MAIN_QUEST_DATA=/synced/money # my drive']) {
      env(`# my own\n${line}\n`)
      expect(configuredDataFolder({}, repo)).toBe('/synced/money')
    }
  })

  it('understands ~ and a path relative to the repo', () => {
    env('MAIN_QUEST_DATA=~/Drive/main-quest\n')
    expect(configuredDataFolder({}, repo)).toBe(join(homedir(), 'Drive', 'main-quest'))
    env('MAIN_QUEST_DATA=../elsewhere\n')
    expect(configuredDataFolder({}, repo)).toBe(join(repo, '..', 'elsewhere'))
  })

  it('lets the environment variable win, and lets an empty one switch the file off', () => {
    env('MAIN_QUEST_DATA=/from/file\n')
    expect(configuredDataFolder({ MAIN_QUEST_DATA: '/from/variable' }, repo)).toBe('/from/variable')
    expect(configuredDataFolder({ MAIN_QUEST_DATA: '' }, repo)).toBeUndefined()
  })
})
