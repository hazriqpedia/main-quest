import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const REPO = join(import.meta.dirname, '..')

/**
 * A setting from an environment variable, else from a `NAME=value` line in the repo's own `.env`
 * (git ignores it, and the guard blocks it). The variable being set, even to nothing, wins over the
 * file, so a test can switch the file off. Each computer has its own `.env`. Never a secret: those
 * live in Keychain.
 */
export function configuredValue(name: string, env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  if (env[name] !== undefined) return env[name] || undefined
  const file = join(repo, '.env')
  if (!existsSync(file)) return undefined
  const pattern = new RegExp(`^\\s*(?:export\\s+)?${name}\\s*=\\s*(.*?)\\s*$`)
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const found = pattern.exec(line)
    if (!found) continue
    return found[1]!.replace(/^(["'])(.*)\1$/, '$2').replace(/\s+#.*$/, '') || undefined
  }
  return undefined
}

/** A folder named the same way; `~` and paths relative to the repo are understood (not for the variable, which is taken as it is). */
export function configuredFolder(name: string, env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  const value = configuredValue(name, env, repo)
  if (value === undefined || env[name] !== undefined) return value
  return resolve(repo, value === '~' ? homedir() : value.startsWith('~/') ? join(homedir(), value.slice(2)) : value)
}

/** Where the data folder is kept, when it is not the default `data/` in the repo (`MAIN_QUEST_DATA`). */
export function configuredDataFolder(env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  return configuredFolder('MAIN_QUEST_DATA', env, repo)
}

/** Where backups go, when not the default (`MAIN_QUEST_BACKUP`). A place, never a key: keys live in Keychain. */
export function configuredBackupFolder(env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  return configuredFolder('MAIN_QUEST_BACKUP', env, repo)
}

/** A second place each backup is copied to, such as a cloud drive's folder (`MAIN_QUEST_BACKUP_COPY`). */
export function configuredBackupCopyFolder(env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  return configuredFolder('MAIN_QUEST_BACKUP_COPY', env, repo)
}

/** How many months between backups, when not the default (`MAIN_QUEST_BACKUP_EVERY_MONTHS`). Read by `core/backup-due.ts`. */
export function configuredBackupEvery(env: NodeJS.ProcessEnv = process.env, repo = REPO): string | undefined {
  return configuredValue('MAIN_QUEST_BACKUP_EVERY_MONTHS', env, repo)
}
