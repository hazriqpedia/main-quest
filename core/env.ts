import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const REPO = join(import.meta.dirname, '..')

/**
 * A folder named by an environment variable, else by a `NAME=/some/folder` line in the repo's own
 * `.env` (git ignores it, and the guard blocks it). The variable being set, even to nothing, wins
 * over the file, so a test can switch the file off. Each computer has its own `.env`, because a
 * synced folder is at a different path on each.
 */
export function configuredFolder(name: string, env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  if (env[name] !== undefined) return env[name] || undefined
  const file = join(repo, '.env')
  if (!existsSync(file)) return undefined
  const pattern = new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*(.*?)\\s*$`)
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const found = pattern.exec(line)
    if (!found) continue
    const value = found[1]!.replace(/^(["'])(.*)\1$/, '$2').replace(/\s+#.*$/, '')
    if (!value) return undefined
    return resolve(repo, value === '~' ? homedir() : value.startsWith('~/') ? join(homedir(), value.slice(2)) : value)
  }
  return undefined
}

/** Where the data folder is kept, when it is not the default `data/` in the repo (`MAIN_QUEST_DATA`). */
export function configuredDataFolder(env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  return configuredFolder('MAIN_QUEST_DATA', env, repo)
}

/** Where backups go, when not the default (`MAIN_QUEST_BACKUP`). A place, never a key: keys live in Keychain. */
export function configuredBackupFolder(env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  return configuredFolder('MAIN_QUEST_BACKUP', env, repo)
}
