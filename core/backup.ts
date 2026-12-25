/**
 * Backup and restore of the whole data folder, as one encrypted file.
 *
 * iCloud is sync, not backup: a bad write or a deletion reaches every computer in seconds, and
 * `history/` sits in the same synced folder. A backup is a copy kept somewhere sync cannot reach.
 *
 * An archive is one file, `main-quest-<UTC time>.mqbackup`:
 *
 *   line 1   a plain JSON header: format, version, cipher and key settings (no personal data)
 *   then     the 16-byte GCM tag, then the encrypted body
 *
 * The body is gzipped JSON: when it was made, and every file with its path, size, SHA-256, time and
 * bytes. AES-256-GCM, with the key made from a passphrase by scrypt; the header is authenticated too,
 * so changing any byte of the file makes it refuse to open. The passphrase lives in Keychain
 * (`keychain.ts`), never in `.env` or the data folder. Nothing here uses the network.
 */
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { backupName, dateOf, listBackups, LOG, readLog, type BackupLog } from './backup-place.ts'
import { sha256 } from './files.ts'

export { backupName, dateOf, defaultBackupFolder, EXTENSION, listBackups, readLog, type BackupLog } from './backup-place.ts'

export const MIN_PASSPHRASE = 12
/** scrypt's cost. About a third of a second on a laptop, which makes guessing a passphrase slow. */
export const DEFAULT_COST = 2 ** 17
const MAX_COST = 2 ** 20
const FORMAT = 'main-quest-backup'
const VERSION = 1

export type BackupFile = { path: string; size: number; sha256: string; mtime_ms: number; data: Buffer }
export type Contents = { made_at: string; files: BackupFile[] }
type Header = { format: string; version: number; cipher: 'aes-256-gcm'; kdf: 'scrypt'; N: number; r: number; p: number; salt: string; iv: string }

// ---- What goes in ----

/** Files the Mac makes by itself and nobody needs back. */
const JUNK = new Set(['.DS_Store'])

/**
 * Every file in the folder, read once, with its fingerprint. Refuses while iCloud is still
 * downloading (`.icloud` placeholders), because the copy would be missing those files without
 * saying so. Links are not followed, and are reported.
 */
export function collect(folder: string): { files: BackupFile[]; skipped: string[]; clashes: string[] } {
  const files: BackupFile[] = []
  const skipped: string[] = []
  const placeholders: string[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name)
      const path = relative(folder, full).split(sep).join('/')
      const info = lstatSync(full)
      if (info.isSymbolicLink()) skipped.push(path)
      else if (info.isDirectory()) walk(full)
      else if (!info.isFile()) skipped.push(path)
      else if (JUNK.has(name)) continue
      else if (name.endsWith('.icloud')) placeholders.push(path)
      else {
        const data = readFileSync(full)
        files.push({ path, size: data.length, sha256: sha256(data), mtime_ms: Math.round(info.mtimeMs), data })
      }
    }
  }
  walk(folder)
  if (placeholders.length) throw new Error(`${placeholders.length} file(s) are still downloading from iCloud. Wait for them, then back up again.`)
  // "name 2.json" next to "name.json" is how iCloud keeps both sides of a clash. Both are kept; the doctor says which.
  const paths = new Set(files.map((f) => f.path))
  const clashes = files.map((f) => f.path).filter((p) => /^(.*) \d+(\.[^./ ]+)?$/.test(p) && paths.has(p.replace(/^(.*) \d+(\.[^./ ]+)?$/, '$1$2')))
  return { files, skipped, clashes }
}

// ---- Sealing and opening ----

const keyFrom = (passphrase: string, salt: Buffer, N: number, r: number, p: number) =>
  scryptSync(passphrase.normalize('NFC'), salt, 32, { N, r, p, maxmem: 256 * N * r + 1024 * 1024 })

export function seal(contents: Contents, passphrase: string, cost = DEFAULT_COST): Buffer {
  if (passphrase.length < MIN_PASSPHRASE) throw new Error(`The backup passphrase must be at least ${MIN_PASSPHRASE} characters.`)
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const header: Header = { format: FORMAT, version: VERSION, cipher: 'aes-256-gcm', kdf: 'scrypt', N: cost, r: 8, p: 1, salt: salt.toString('base64'), iv: iv.toString('base64') }
  const head = Buffer.from(`${JSON.stringify(header)}\n`)
  const body = gzipSync(Buffer.from(JSON.stringify({
    made_at: contents.made_at,
    files: contents.files.map(({ data, ...file }) => ({ ...file, data: data.toString('base64') })),
  })))
  const cipher = createCipheriv('aes-256-gcm', keyFrom(passphrase, salt, header.N, header.r, header.p), iv)
  cipher.setAAD(head)
  const encrypted = Buffer.concat([cipher.update(body), cipher.final()])
  return Buffer.concat([head, cipher.getAuthTag(), encrypted])
}

/** Opens an archive and checks every file against its fingerprint. Throws on a wrong passphrase or any damage. */
export function open(archive: Buffer, passphrase: string): Contents {
  const end = archive.indexOf(0x0a)
  if (end < 0 || end > 4096) throw new Error('This is not a Main Quest backup.')
  const head = archive.subarray(0, end + 1)
  let header: Header
  try {
    header = JSON.parse(head.toString('utf8')) as Header
  } catch {
    throw new Error('This is not a Main Quest backup.')
  }
  if (header.format !== FORMAT) throw new Error('This is not a Main Quest backup.')
  if (header.version !== VERSION || header.cipher !== 'aes-256-gcm' || header.kdf !== 'scrypt') throw new Error(`This backup was made by a newer version (format ${header.version}). Update the app, then restore.`)
  if (!Number.isInteger(header.N) || header.N < 2 || header.N > MAX_COST || header.r !== 8 || header.p !== 1) throw new Error('This backup has settings this app does not accept.')
  const tag = archive.subarray(end + 1, end + 17)
  const encrypted = archive.subarray(end + 17)
  let body: Buffer
  try {
    const decipher = createDecipheriv('aes-256-gcm', keyFrom(passphrase, Buffer.from(header.salt, 'base64'), header.N, header.r, header.p), Buffer.from(header.iv, 'base64'))
    decipher.setAAD(head)
    decipher.setAuthTag(tag)
    body = Buffer.concat([decipher.update(encrypted), decipher.final()])
  } catch {
    throw new Error('The backup would not open: the passphrase is wrong, or the file is damaged.')
  }
  const parsed = JSON.parse(gunzipSync(body).toString('utf8')) as { made_at: string; files: (Omit<BackupFile, 'data'> & { data: string })[] }
  const files = parsed.files.map((file) => {
    const data = Buffer.from(file.data, 'base64')
    if (data.length !== file.size || sha256(data) !== file.sha256) throw new Error(`The backup is damaged: ${file.path} does not match its fingerprint.`)
    return { ...file, data }
  })
  return { made_at: parsed.made_at, files }
}

// ---- Where backups go ----


const inside = (child: string, parent: string) => {
  const path = relative(parent, child)
  return path === '' || (!path.startsWith('..') && !isAbsolute(path))
}

/**
 * Why a folder cannot hold backups, or null. A backup must be somewhere sync cannot delete it: not
 * in the data folder, not in the repo, and not anywhere iCloud syncs (iCloud Drive, and Documents
 * and Desktop, which this Mac syncs). Another drive, or another service, is fine: the file is encrypted.
 */
export function destinationProblem(destination: string, { data, repo, home = homedir() }: { data: string; repo: string; home?: string }): string | null {
  const dest = resolve(destination)
  if (inside(dest, resolve(data)) || inside(resolve(data), dest)) return 'Backups cannot go in the data folder (or around it): sync would delete them with it.'
  if (inside(dest, resolve(repo))) return 'Backups cannot go in the repo.'
  for (const synced of ['Library/Mobile Documents', 'Documents', 'Desktop']) {
    if (inside(dest, join(home, synced))) return `Backups cannot go in ~/${synced}: iCloud syncs it, so a deletion would reach the backups too. Use ~/Backups/main-quest, an external drive, or another service's folder.`
  }
  return null
}

// ---- Keeping and dropping old archives ----

const DAY = 24 * 60 * 60 * 1000

/**
 * Which archives to delete. Kept: the newest four whatever their age, everything from the last
 * eight weeks, and the newest of each month for two years before that.
 */
export function toPrune(names: string[], now: Date): string[] {
  const dated = names.map((name) => ({ name, at: dateOf(name) })).filter((b): b is { name: string; at: Date } => b.at !== null).sort((a, b) => b.at.getTime() - a.at.getTime())
  const keep = new Set<string>()
  const months = new Set<string>()
  dated.forEach((b, i) => {
    const age = now.getTime() - b.at.getTime()
    const month = b.at.toISOString().slice(0, 7)
    if (i < 4 || age <= 56 * DAY) keep.add(b.name)
    else if (age <= 2 * 366 * DAY && !months.has(month)) keep.add(b.name)
    months.add(month)
  })
  return dated.filter((b) => !keep.has(b.name)).map((b) => b.name)
}

// ---- The log beside the archives (dates and counts only) ----

function writeLog(folder: string, log: BackupLog) {
  const path = join(folder, LOG)
  writeFileSync(`${path}.tmp`, `${JSON.stringify({ backups: log.backups.slice(-100), drills: log.drills.slice(-100) }, null, 2)}\n`, { mode: 0o600 })
  renameSync(`${path}.tmp`, path)
}

export function recordDrill(folder: string, drill: BackupLog['drills'][number]) {
  const log = readLog(folder)
  log.drills.push(drill)
  writeLog(folder, log)
}

// ---- Backing up ----

export type BackupResult = { path: string; files: number; bytes: number; skipped: string[]; clashes: string[]; pruned: string[]; prune_held: boolean }

/**
 * Copies the data folder into one encrypted archive, reads it back and checks every file, then
 * drops old archives. Refuses an empty folder, so a folder iCloud has not delivered never replaces
 * real backups. Old archives are not dropped when this one holds far fewer files than the last.
 */
export function backup({ data, to, passphrase, repo, now = new Date(), home, cost }: { data: string; to: string; passphrase: string; repo: string; now?: Date; home?: string; cost?: number }): BackupResult {
  if (!existsSync(data)) throw new Error(`The data folder ${data} does not exist. If iCloud is still syncing, wait and try again.`)
  const problem = destinationProblem(to, { data, repo, home })
  if (problem) throw new Error(problem)
  const { files, skipped, clashes } = collect(data)
  if (!files.some((f) => /^(money\/setup|state)\.json$/.test(f.path))) {
    throw new Error('The data folder has no money/setup.json or state.json: it is empty, or iCloud has not delivered it yet. Nothing was backed up.')
  }
  const archive = seal({ made_at: now.toISOString(), files }, passphrase, cost)

  mkdirSync(to, { recursive: true, mode: 0o700 })
  const path = join(to, backupName(now))
  if (existsSync(path)) throw new Error(`${path} already exists. Wait a second and run it again.`)
  writeFileSync(`${path}.tmp`, archive, { mode: 0o600, flag: 'wx' })
  renameSync(`${path}.tmp`, path)

  // Read back what is on disk, not what is in memory.
  const back = open(readFileSync(path), passphrase)
  const wanted = new Map(files.map((f) => [f.path, f.sha256]))
  if (back.files.length !== files.length || back.files.some((f) => wanted.get(f.path) !== f.sha256)) {
    throw new Error(`The backup ${path} did not read back the same. Keep the older backups; nothing was dropped.`)
  }

  const log = readLog(to)
  const last = log.backups.at(-1)
  const prune_held = Boolean(last && files.length < last.files / 2)
  const pruned = prune_held ? [] : toPrune(listBackups(to).map((b) => b.name), now)
  for (const name of pruned) rmSync(join(to, name))
  log.backups.push({ at: now.toISOString(), name: backupName(now), files: files.length, bytes: archive.length })
  writeLog(to, log)
  return { path, files: files.length, bytes: archive.length, skipped, clashes, pruned, prune_held }
}

// ---- A second copy, somewhere else ----

/**
 * Copies one finished archive to a second place, such as a cloud drive's folder, checks it is the same
 * byte for byte, and prunes there as at home. The file is already encrypted. The folder above must
 * exist: a drive that is not signed in must fail, not quietly get an ordinary folder in its place.
 */
export function copyBackup({ archive, to, data, repo, prune = true, now = new Date(), home }: { archive: string; to: string; data: string; repo: string; prune?: boolean; now?: Date; home?: string }): { path: string; pruned: string[] } {
  const problem = destinationProblem(to, { data, repo, home })
  if (problem) throw new Error(problem)
  if (resolve(to) === resolve(dirname(archive))) throw new Error('The second copy needs a folder of its own, somewhere other than the first.')
  if (!existsSync(dirname(resolve(to)))) throw new Error(`${dirname(resolve(to))} is not there. Is the drive signed in and running?`)
  mkdirSync(to, { recursive: true, mode: 0o700 })
  const path = join(to, basename(archive))
  const bytes = readFileSync(archive)
  writeFileSync(`${path}.tmp`, bytes, { mode: 0o600 })
  renameSync(`${path}.tmp`, path)
  if (sha256(readFileSync(path)) !== sha256(bytes)) throw new Error(`The copy at ${path} did not read back the same.`)
  const pruned = prune ? toPrune(listBackups(to).map((b) => b.name), now) : []
  for (const name of pruned) rmSync(join(to, name))
  return { path, pruned }
}

// ---- Restoring ----

/** A path from an archive, made safe: relative, inside the target, no `..`. */
function safePath(target: string, path: string): string {
  if (!path || path.includes('\0') || path.includes('\\') || isAbsolute(path) || path.split('/').some((part) => part === '' || part === '.' || part === '..')) {
    throw new Error(`The backup holds a path that is not allowed: ${JSON.stringify(path)}. Nothing more was restored.`)
  }
  const full = resolve(target, path)
  if (!inside(full, target) || full === target) throw new Error(`The backup holds a path outside the folder: ${JSON.stringify(path)}.`)
  return full
}

/**
 * Restores an archive into a new or empty folder, never over one with files in it, and never into
 * the live data folder. To use it, look it over, then point MAIN_QUEST_DATA at it (or swap folders
 * by hand). Files are readable by this user only.
 */
export function restore({ archive, to, passphrase, live }: { archive: string; to: string; passphrase: string; live?: string }): { made_at: string; files: number } {
  const target = resolve(to)
  if (live && (inside(target, resolve(live)) || inside(resolve(live), target))) throw new Error('Restore into a new folder, not the data folder. Look it over first, then swap by hand.')
  if (existsSync(target) && (!statSync(target).isDirectory() || readdirSync(target).length > 0)) throw new Error(`${target} is not empty. Restore into a new or empty folder.`)
  const contents = open(readFileSync(archive), passphrase)
  const planned = contents.files.map((file) => ({ file, full: safePath(target, file.path) }))
  mkdirSync(target, { recursive: true, mode: 0o700 })
  for (const { file, full } of planned) {
    mkdirSync(dirname(full), { recursive: true, mode: 0o700 })
    writeFileSync(full, file.data, { mode: 0o600, flag: 'wx' })
    const when = new Date(file.mtime_ms)
    utimesSync(full, when, when)
  }
  for (const { file, full } of planned) {
    if (sha256(readFileSync(full)) !== file.sha256) throw new Error(`${file.path} did not restore correctly.`)
  }
  return { made_at: contents.made_at, files: contents.files.length }
}

/** How a restored folder differs from the live one: counts, and which JSON files would not parse. */
export function compareFolders(restored: string, live: string): { same: number; changed: number; only_backup: number; only_live: number; unreadable: string[] } {
  const fingerprints = (folder: string) => new Map(existsSync(folder) ? collectLoose(folder).map((f) => [f.path, f.sha256]) : [])
  const a = fingerprints(restored)
  const b = fingerprints(live)
  let same = 0
  let changed = 0
  let only_backup = 0
  for (const [path, sha] of a) {
    if (!b.has(path)) only_backup++
    else if (b.get(path) === sha) same++
    else changed++
  }
  const only_live = [...b.keys()].filter((path) => !a.has(path)).length
  const unreadable = [...a.keys()].filter((path) => path.endsWith('.json')).filter((path) => {
    try {
      JSON.parse(readFileSync(join(restored, path), 'utf8'))
      return false
    } catch {
      return true
    }
  })
  return { same, changed, only_backup, only_live, unreadable }
}

/** Like collect, but never refuses: for comparing, where a placeholder is just a missing file. */
function collectLoose(folder: string): { path: string; sha256: string }[] {
  const out: { path: string; sha256: string }[] = []
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const info = lstatSync(full)
      if (info.isDirectory()) walk(full)
      else if (info.isFile() && !JUNK.has(name) && !name.endsWith('.icloud')) out.push({ path: relative(folder, full).split(sep).join('/'), sha256: sha256(readFileSync(full)) })
    }
  }
  walk(folder)
  return out
}
