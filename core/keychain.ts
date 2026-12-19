/**
 * The backup passphrase, kept in the Mac's Keychain (never in `.env`, the repo or the data folder).
 *
 * The user types it once, into Keychain's own prompt (`npm run backup -- --set-key`), so it never
 * passes through this app, a command line or a chat. Keep a copy in a password manager too: if this
 * Mac is lost, the passphrase is what opens the backups on another one.
 */
import { spawnSync, type SpawnSyncReturns } from 'node:child_process'

export const SERVICE = 'main-quest-backup'
const ACCOUNT = 'main-quest'

type Run = (command: string, args: string[], options: { encoding: 'utf8'; stdio: ('ignore' | 'pipe' | 'inherit')[] }) => SpawnSyncReturns<string>
const defaultRun: Run = (command, args, options) => spawnSync(command, args, options)

/** The passphrase from Keychain, or null when there is none (or this is not a Mac). */
export function keychainPassphrase(platform = process.platform, run: Run = defaultRun): string | null {
  if (platform !== 'darwin') return null
  const found = run('security', ['find-generic-password', '-s', SERVICE, '-a', ACCOUNT, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  if (found.status !== 0) return null
  const value = found.stdout.replace(/\n$/, '')
  return value || null
}

/** Asks Keychain to store a passphrase the user types into its own prompt. True when it was saved. */
export function saveKeychainPassphrase(platform = process.platform, run: Run = defaultRun): boolean {
  if (platform !== 'darwin') throw new Error('Keychain is only on a Mac. Run this on the Mac that holds the data.')
  // -w last, with no value: `security` asks for it twice at the terminal, so it is never in an argument.
  const saved = run('security', ['add-generic-password', '-U', '-s', SERVICE, '-a', ACCOUNT, '-l', 'Main Quest backup passphrase', '-w'], { encoding: 'utf8', stdio: ['inherit', 'inherit', 'inherit'] })
  return saved.status === 0
}

/** Reads a line from the terminal without showing it. For restoring on a Mac whose Keychain does not have it. */
export function askHidden(question: string): Promise<string> {
  const input = process.stdin
  if (!input.isTTY) return Promise.reject(new Error('No passphrase in Keychain, and no terminal to ask in. Run npm run backup -- --set-key first.'))
  process.stdout.write(question)
  return new Promise((resolve, reject) => {
    let value = ''
    input.setRawMode(true)
    input.resume()
    input.setEncoding('utf8')
    const done = (error?: Error) => {
      input.setRawMode(false)
      input.pause()
      input.removeListener('data', onData)
      process.stdout.write('\n')
      if (error) reject(error)
      else resolve(value)
    }
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') return done()
        if (char === '\u0003') return done(new Error('Stopped.'))
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1)
        else value += char
      }
    }
    input.on('data', onData)
  })
}
