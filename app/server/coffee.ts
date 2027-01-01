/** The Coffee page: bags at home, cups at cafés and the grams in a cup. Never part of spending. */
import { readFileSync, rmSync } from 'node:fs'
import { parseWith } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { kindOf, readCoffeeFiles, type CoffeeFiles } from '../../domains/life/coffee-file.ts'
import { bagIdSchema, bagSchema, cafesSchema, coffeeSettingsSchema } from '../../domains/life/coffee-schemas.ts'
import { RequestError, backUp, checkVersion, invalid, save } from './records.ts'

interface Sent { value?: unknown; version?: unknown }

function plain(path: string): string {
  if (kindOf(path) === 'other') throw new RequestError(400, 'That is not a plain file, so it is left alone.')
  return path
}
/** Also what keeps an id from being used as a path. */
function pathOf(paths: DataPaths, id: unknown): string {
  const checked = bagIdSchema.safeParse(id)
  if (!checked.success) throw new RequestError(400, 'That is not a bag of this app.')
  return plain(paths.coffeeBag(checked.data))
}

function notYet(days: (string | undefined)[], now: Date) {
  const today = now.toLocaleDateString('en-CA')
  if (days.some((day) => day !== undefined && day > today)) throw new RequestError(400, 'A day is still to come. Choose today or earlier.')
}

/** True when saving takes a brew or a cup away, so the copy before it must be kept. */
function losesOne(path: string, list: 'brews' | 'cups', kept: { id: string }[]): boolean {
  if (kindOf(path) !== 'file') return false
  try {
    const before = (JSON.parse(readFileSync(path, 'utf8')) as Record<string, { id: string }[]>)[list] ?? []
    return before.some((one) => !kept.some(({ id }) => id === one.id))
  } catch {
    return true
  }
}

export const readCoffee = (paths: DataPaths): CoffeeFiles => readCoffeeFiles(paths)

export function saveBag(paths: DataPaths, body: Sent, now = new Date()) {
  const bag = invalid(() => parseWith(bagSchema, body.value, 'This bag'))
  notYet([bag.bought_on, bag.roasted_on, bag.opened_on, bag.finished_on, ...bag.brews.map((b) => b.on)], now)
  const path = pathOf(paths, bag.id)
  return { version: save(paths, path, bag, body.version, { always: losesOne(path, 'brews', bag.brews) }) }
}

/** Takes a bag away; the copy as it was last stays in the history folder. */
export function removeBag(paths: DataPaths, body: { id?: unknown; version?: unknown }): CoffeeFiles {
  const path = pathOf(paths, body.id)
  checkVersion(path, body.version)
  backUp(paths, path, { always: true })
  rmSync(path, { force: true })
  return readCoffeeFiles(paths)
}

export function saveCafes(paths: DataPaths, body: Sent, now = new Date()) {
  const cafes = invalid(() => parseWith(cafesSchema, body.value, 'These cups'))
  notYet(cafes.cups.map((c) => c.on), now)
  const path = plain(paths.coffeeCafes)
  return { version: save(paths, path, cafes, body.version, { always: losesOne(path, 'cups', cafes.cups) }) }
}

export function saveCoffeeSettings(paths: DataPaths, body: Sent) {
  const settings = invalid(() => parseWith(coffeeSettingsSchema, body.value, 'The grams in a cup'))
  return { version: save(paths, plain(paths.coffeeSettings), settings, body.version) }
}
