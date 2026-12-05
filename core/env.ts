import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const REPO = join(import.meta.dirname, '..')

/**
 * Where the data folder is kept, when it is not the default `data/` in the repo: the
 * `MAIN_QUEST_DATA` environment variable, else a `MAIN_QUEST_DATA=/some/folder` line in the repo's
 * own `.env` (git ignores it, and the guard blocks it). The variable being set, even to nothing,
 * wins over the file, so a test can switch the file off. Each computer has its own `.env`, because
 * a synced folder is at a different path on each.
 */
export function configuredDataFolder(env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  if (env.MAIN_QUEST_DATA !== undefined) return env.MAIN_QUEST_DATA || undefined
  const file = join(repo, '.env')
  if (!existsSync(file)) return undefined
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const found = /^\s*(?:export\s+)?MAIN_QUEST_DATA\s*=\s*(.*?)\s*$/.exec(line)
    if (!found) continue
    const value = found[1]!.replace(/^(["'])(.*)\1$/, '$2').replace(/\s+#.*$/, '')
    if (!value) return undefined
    return resolve(repo, value === '~' ? homedir() : value.startsWith('~/') ? join(homedir(), value.slice(2)) : value)
  }
  return undefined
}
