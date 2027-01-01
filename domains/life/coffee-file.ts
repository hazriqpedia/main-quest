/** The coffee records as kept in the data folder. Only reads. */
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { z } from 'zod'
import { readJson, sha256 } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { bagSchema, cafesSchema, coffeeSettingsSchema, type Bag, type Cafes, type CoffeeSettings } from './coffee-schemas.ts'

interface Kept<T> { value: T; version: string | null }
export interface CoffeeFiles {
  bags: { bag: Bag; version: string }[]
  /** Null when the file is there and cannot be read: it is shown as such, and never written over. */
  cafes: Kept<Cafes> | null
  settings: Kept<CoffeeSettings> | null
  /** Files left out, by name: broken, a link, or not named after the bag inside. */
  unreadable: string[]
}

/** What is at a path, a broken link included, which `existsSync` would call nothing. */
export function kindOf(path: string): 'none' | 'file' | 'other' {
  const found = lstatSync(path, { throwIfNoEntry: false })
  return found === undefined ? 'none' : found.isFile() ? 'file' : 'other'
}

export function readCoffeeFiles(paths: DataPaths): CoffeeFiles {
  const unreadable: string[] = []
  const attempt = <T>(name: string, run: () => T): T | null => {
    try {
      return run()
    } catch {
      unreadable.push(name)
      return null
    }
  }
  const read = <S extends z.ZodType>(path: string, schema: S): Kept<z.infer<S>> => {
    if (kindOf(path) !== 'file') throw new Error('Not a plain file.')
    return { value: readJson(path, schema), version: sha256(readFileSync(path)) }
  }
  const whole = <S extends z.ZodType>(name: string, path: string, schema: S, empty: z.infer<S>): Kept<z.infer<S>> | null =>
    kindOf(path) === 'none' ? { value: empty, version: null } : attempt(name, () => read(path, schema))

  const names = kindOf(paths.coffeeBags) === 'none' ? [] : (attempt('bags', () => readdirSync(paths.coffeeBags)) ?? [])
  const bags = names.filter((name) => name.endsWith('.json') && !name.startsWith('.')).sort().flatMap((name) => {
    const kept = attempt(name, () => {
      const { value, version } = read(join(paths.coffeeBags, name), bagSchema)
      if (`${value.id}.json` !== name) throw new Error('Named after another bag.')
      return { bag: value, version: version! }
    })
    return kept ? [kept] : []
  })
  return {
    bags,
    cafes: whole('cafes.json', paths.coffeeCafes, cafesSchema, { schema_version: 1, cups: [] }),
    settings: whole('settings.json', paths.coffeeSettings, coffeeSettingsSchema, { schema_version: 1, grams_per_cup: [] }),
    unreadable,
  }
}
