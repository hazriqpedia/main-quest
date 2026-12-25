import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { createCipheriv, randomBytes, scryptSync } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { backup, backupName, collect, compareFolders, copyBackup, dateOf, destinationProblem, listBackups, open, readLog, recordDrill, restore, seal, toPrune } from './backup.ts'
import { backupDays } from './backup-place.ts'
import { configuredBackupEvery, configuredBackupFolder } from './env.ts'
import { keychainPassphrase, saveKeychainPassphrase, SERVICE } from './keychain.ts'

// Everything here is invented. A low scrypt cost keeps the tests quick; real backups use the default.
const COST = 2 ** 10
const PASS = 'correct horse battery'
const now = new Date('2030-04-12T10:15:00Z')

let root: string
let data: string
let repo: string
let home: string
let to: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-backup-'))
  data = join(root, 'home', 'Documents', 'Private', 'mq')
  repo = join(root, 'home', 'Developer', 'main-quest')
  home = join(root, 'home')
  to = join(home, 'Backups', 'main-quest')
  mkdirSync(repo, { recursive: true })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

const put = (folder: string, path: string, content: string | Buffer) => {
  mkdirSync(dirname(join(folder, path)), { recursive: true })
  writeFileSync(join(folder, path), content)
}
function fillData() {
  put(data, 'money/setup.json', '{"pay":[{"from":"2030-01","net_rm":4321.5}]}\n')
  put(data, 'state.json', '{"months":[]}\n')
  put(data, 'money/log/2030-04.json', '{"amounts":{"water":38.4}}\n')
  put(data, 'history/money/setup.2030-04-01T090000.json', '{}\n')
  put(data, 'money/raw/statements/2030-04-card.pdf', Buffer.from([0x25, 0x50, 0x44, 0x46, 0, 1, 2, 255]))
}
const run = (args: Partial<Parameters<typeof backup>[0]> = {}) => backup({ data, to, passphrase: PASS, repo, now, home, cost: COST, ...args })

describe('collect', () => {
  it('reads every file once, with its fingerprint, and leaves out Finder junk', () => {
    fillData()
    put(data, '.DS_Store', 'x')
    put(data, 'money/.DS_Store', 'x')
    const { files, skipped, clashes } = collect(data)
    expect(files.map((f) => f.path)).toEqual(['history/money/setup.2030-04-01T090000.json', 'money/log/2030-04.json', 'money/raw/statements/2030-04-card.pdf', 'money/setup.json', 'state.json'])
    expect(files.every((f) => f.sha256.length === 64 && f.size === f.data.length)).toBe(true)
    expect(skipped).toEqual([])
    expect(clashes).toEqual([])
  })

  it('refuses while iCloud is still downloading, so a copy is never silently short', () => {
    fillData()
    put(data, 'money/log/.2030-03.json.icloud', '')
    expect(() => collect(data)).toThrow(/still downloading/)
  })

  it('keeps both sides of a sync clash, and says so', () => {
    fillData()
    put(data, 'money/setup 2.json', '{}\n')
    const { files, clashes } = collect(data)
    expect(files.some((f) => f.path === 'money/setup 2.json')).toBe(true)
    expect(clashes).toEqual(['money/setup 2.json'])
  })

  it('does not follow links', () => {
    fillData()
    put(root, 'outside/secret.txt', 'not data')
    symlinkSync(join(root, 'outside'), join(data, 'linked'))
    const { files, skipped } = collect(data)
    expect(skipped).toEqual(['linked'])
    expect(files.some((f) => f.path.startsWith('linked'))).toBe(false)
  })
})

describe('seal and open', () => {
  const contents = () => ({ made_at: now.toISOString(), files: collect(data).files })

  it('gives back exactly what went in', () => {
    fillData()
    const original = contents()
    const back = open(seal(original, PASS, COST), PASS)
    expect(back.made_at).toBe(original.made_at)
    expect(back.files.map((f) => [f.path, f.sha256, f.data.toString('base64')])).toEqual(original.files.map((f) => [f.path, f.sha256, f.data.toString('base64')]))
  })

  it('shows nothing of the data outside the encryption: no file names, no figures', () => {
    fillData()
    const archive = seal(contents(), PASS, COST)
    const text = archive.toString('latin1')
    for (const leak of ['setup', 'state.json', '4321', 'statements', 'water']) expect(text).not.toContain(leak)
    expect(JSON.parse(archive.subarray(0, archive.indexOf(0x0a)).toString())).toMatchObject({ format: 'main-quest-backup', version: 1, cipher: 'aes-256-gcm', kdf: 'scrypt' })
  })

  it('refuses a wrong passphrase', () => {
    fillData()
    expect(() => open(seal(contents(), PASS, COST), 'another long passphrase')).toThrow(/passphrase is wrong, or the file is damaged/)
  })

  it('refuses a file changed by even one byte, in the body or the header', () => {
    fillData()
    const archive = seal(contents(), PASS, COST)
    const body = Buffer.from(archive)
    body[body.length - 5]! ^= 1
    expect(() => open(body, PASS)).toThrow(/damaged/)
    const header = Buffer.from(archive.toString('latin1').replace('"N":1024', '"N":2048'), 'latin1')
    expect(() => open(header, PASS)).toThrow(/damaged/)
  })

  it('refuses a short passphrase, and files that are not backups', () => {
    fillData()
    expect(() => seal(contents(), 'short', COST)).toThrow(/at least 12/)
    expect(() => open(Buffer.from('{"hello":1}\nxyz'), PASS)).toThrow(/not a Main Quest backup/)
    expect(() => open(Buffer.from('plain text'), PASS)).toThrow(/not a Main Quest backup/)
  })

  it('refuses settings that would make opening it hang', () => {
    const header = { format: 'main-quest-backup', version: 1, cipher: 'aes-256-gcm', kdf: 'scrypt', N: 2 ** 30, r: 8, p: 1, salt: 'AA==', iv: 'AA==' }
    expect(() => open(Buffer.from(`${JSON.stringify(header)}\n${'x'.repeat(40)}`), PASS)).toThrow(/does not accept/)
  })
})

describe('where backups may go', () => {
  it('is never in or around the data folder, the repo, or anything iCloud syncs', () => {
    const at = (path: string) => destinationProblem(path, { data, repo, home })
    expect(at(join(data, 'backups'))).toMatch(/data folder/)
    expect(at(join(home, 'Documents', 'Private'))).toMatch(/data folder/)
    expect(at(join(repo, 'backups'))).toMatch(/repo/)
    expect(at(join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs', 'b'))).toMatch(/iCloud/)
    expect(at(join(home, 'Documents', 'Backups'))).toMatch(/iCloud/)
    expect(at(join(home, 'Desktop'))).toMatch(/iCloud/)
  })

  it('is fine in ~/Backups, on another drive, or in another service', () => {
    const at = (path: string) => destinationProblem(path, { data, repo, home })
    expect(at(to)).toBeNull()
    expect(at('/Volumes/Spare/main-quest')).toBeNull()
    expect(at(join(home, 'Library', 'CloudStorage', 'GoogleDrive-x', 'My Drive', 'mq'))).toBeNull()
  })

  it('can be named in .env, with how often, and a test switches it off', () => {
    const r = mkdtempSync(join(tmpdir(), 'main-quest-env-'))
    writeFileSync(join(r, '.env'), 'MAIN_QUEST_DATA=/a\nMAIN_QUEST_BACKUP=/Volumes/Spare/mq\nMAIN_QUEST_BACKUP_EVERY_MONTHS=3 # quarterly\n')
    expect(configuredBackupFolder({}, r)).toBe('/Volumes/Spare/mq')
    expect(configuredBackupFolder({ MAIN_QUEST_BACKUP: '' }, r)).toBeUndefined()
    expect(configuredBackupEvery({}, r)).toBe('3')
    expect(configuredBackupEvery({ MAIN_QUEST_BACKUP_EVERY_MONTHS: '' }, r)).toBeUndefined()
    rmSync(r, { recursive: true })
  })
})

describe('names and keeping old ones', () => {
  it('names archives by UTC time, so they sort', () => {
    expect(backupName(now)).toBe('main-quest-2030-04-12T101500Z.mqbackup')
    expect(dateOf(backupName(now))?.toISOString()).toBe(now.toISOString())
    expect(dateOf('main-quest-notes.txt')).toBeNull()
  })

  it('keeps eight weeks, then one a month for two years, and always the newest four', () => {
    const at = (iso: string) => backupName(new Date(iso))
    const names = [
      at('2030-04-10T00:00:00Z'), at('2030-03-01T00:00:00Z'), at('2030-02-20T00:00:00Z'), // inside eight weeks
      at('2030-01-20T00:00:00Z'), at('2030-01-05T00:00:00Z'), // January: keep the newest
      at('2029-06-30T00:00:00Z'), at('2029-06-01T00:00:00Z'),
      at('2027-01-10T00:00:00Z'), // older than two years
      'notes.txt',
    ]
    expect(toPrune(names, now).sort()).toEqual([at('2030-01-05T00:00:00Z'), at('2029-06-01T00:00:00Z'), at('2027-01-10T00:00:00Z')].sort())
    expect(toPrune([at('2020-01-01T00:00:00Z'), at('2019-01-01T00:00:00Z')], now)).toEqual([])
  })
})

describe('a second copy', () => {
  const copy = () => join(home, 'Drive', 'mq')
  const make = () => {
    fillData()
    return run().path
  }

  it('is the same file, readable by the user only, and counts the backup as done', () => {
    const archive = make()
    mkdirSync(join(home, 'Drive'), { recursive: true })
    expect(backupDays(to, copy()).last).toBeNull()
    const { path } = copyBackup({ archive, to: copy(), data, repo, home, now })
    expect(readFileSync(path).equals(readFileSync(archive))).toBe(true)
    expect(statSync(path).mode & 0o777).toBe(0o600)
    expect(backupDays(to, copy()).last).toBe('2030-04-12')
  })

  it('fails when the drive is not there, and will not go where sync would delete it or onto the first', () => {
    const archive = make()
    const at = (folder: string) => () => copyBackup({ archive, to: folder, data, repo, home, now })
    expect(at(copy())).toThrow(/not there/)
    expect(at(join(home, 'Documents', 'mq'))).toThrow(/iCloud/)
    expect(at(to)).toThrow(/folder of its own/)
  })
})

describe('backup', () => {
  it('writes one archive only this user can read, checks it, and logs dates and counts only', () => {
    fillData()
    const result = run()
    expect(result.path).toBe(join(to, 'main-quest-2030-04-12T101500Z.mqbackup'))
    expect(result.files).toBe(5)
    expect(statSync(result.path).mode & 0o777).toBe(0o600)
    expect(open(readFileSync(result.path), PASS).files).toHaveLength(5)
    expect(readdirSync(to).sort()).toEqual(['log.json', 'main-quest-2030-04-12T101500Z.mqbackup'])
    const log = readLog(to)
    expect(log.backups).toEqual([{ at: now.toISOString(), name: 'main-quest-2030-04-12T101500Z.mqbackup', files: 5, bytes: result.bytes }])
    expect(readFileSync(join(to, 'log.json'), 'utf8')).not.toContain('setup')
  })

  it('refuses an empty or undelivered data folder, so it never replaces real backups', () => {
    mkdirSync(data, { recursive: true })
    put(data, 'notes.txt', 'x')
    expect(() => run()).toThrow(/no money\/setup.json or state.json/)
    expect(existsSync(to)).toBe(false)
    rmSync(data, { recursive: true })
    expect(() => run()).toThrow(/does not exist/)
  })

  it('refuses a place sync can reach, before writing anything', () => {
    fillData()
    expect(() => run({ to: join(home, 'Documents', 'mq-backups') })).toThrow(/iCloud/)
    expect(() => run({ to: join(data, 'b') })).toThrow(/data folder/)
  })

  it('never writes over an archive of the same second', () => {
    fillData()
    run()
    expect(() => run()).toThrow()
    expect(listBackups(to)).toHaveLength(1)
  })

  it('drops old archives, but not when this one holds far fewer files than the last', () => {
    fillData()
    run({ now: new Date('2029-01-01T00:00:00Z') })
    run({ now: new Date('2029-01-15T00:00:00Z') })
    const pruned = ['05', '06', '07', '08'].flatMap((day) => run({ now: new Date(`2030-04-${day}T00:00:00Z`) }).pruned)
    pruned.push(...run().pruned)
    expect(pruned).toEqual(['main-quest-2029-01-01T000000Z.mqbackup'])
    expect(listBackups(to)).toHaveLength(6)

    for (const path of ['money/log/2030-04.json', 'history/money/setup.2030-04-01T090000.json', 'money/raw/statements/2030-04-card.pdf']) rmSync(join(data, path))
    const shrunk = run({ now: new Date('2032-01-01T00:00:00Z') })
    expect(shrunk.prune_held).toBe(true)
    expect(shrunk.pruned).toEqual([])
    expect(listBackups(to)).toHaveLength(7)
  })
})

describe('restore', () => {
  it('puts every file back as it was, readable by this user only', () => {
    fillData()
    utimesSync(join(data, 'state.json'), new Date('2030-03-03T03:03:03Z'), new Date('2030-03-03T03:03:03Z'))
    const { path } = run()
    const target = join(root, 'restored')
    expect(restore({ archive: path, to: target, passphrase: PASS, live: data })).toEqual({ made_at: now.toISOString(), files: 5 })
    for (const file of collect(data).files) expect(readFileSync(join(target, file.path))).toEqual(file.data)
    expect(statSync(join(target, 'state.json')).mtime.toISOString()).toBe('2030-03-03T03:03:03.000Z')
    expect(statSync(join(target, 'money/setup.json')).mode & 0o777).toBe(0o600)
    expect(compareFolders(target, data)).toEqual({ same: 5, changed: 0, only_backup: 0, only_live: 0, unreadable: [] })
  })

  it('never restores into the data folder or a folder with files in it', () => {
    fillData()
    const { path } = run()
    expect(() => restore({ archive: path, to: data, passphrase: PASS, live: data })).toThrow(/not the data folder/)
    expect(() => restore({ archive: path, to: join(data, 'inner'), passphrase: PASS, live: data })).toThrow(/not the data folder/)
    put(root, 'busy/keep.txt', 'mine')
    expect(() => restore({ archive: path, to: join(root, 'busy'), passphrase: PASS, live: data })).toThrow(/not empty/)
    expect(readFileSync(join(root, 'busy/keep.txt'), 'utf8')).toBe('mine')
    mkdirSync(join(root, 'empty'))
    expect(restore({ archive: path, to: join(root, 'empty'), passphrase: PASS, live: data }).files).toBe(5)
  })

  it('writes nothing when the passphrase is wrong', () => {
    fillData()
    const { path } = run()
    expect(() => restore({ archive: path, to: join(root, 'r'), passphrase: 'not the passphrase', live: data })).toThrow(/passphrase is wrong/)
    expect(existsSync(join(root, 'r'))).toBe(false)
  })

  it('refuses an archive whose paths would land outside the folder, before writing any of it', () => {
    // A hand-made archive with a good fingerprint and a bad path, sealed the same way as a real one.
    for (const bad of ['../escape.json', '/etc/escape', 'a/../../escape', 'a\\b', '']) {
      const data = Buffer.from('{}')
      const salt = randomBytes(16)
      const iv = randomBytes(12)
      const head = Buffer.from(`${JSON.stringify({ format: 'main-quest-backup', version: 1, cipher: 'aes-256-gcm', kdf: 'scrypt', N: COST, r: 8, p: 1, salt: salt.toString('base64'), iv: iv.toString('base64') })}\n`)
      const body = gzipSync(Buffer.from(JSON.stringify({ made_at: now.toISOString(), files: [
        { path: 'fine.json', size: 2, sha256: '44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a', mtime_ms: 0, data: data.toString('base64') },
        { path: bad, size: 2, sha256: '44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a', mtime_ms: 0, data: data.toString('base64') },
      ] })))
      const cipher = createCipheriv('aes-256-gcm', scryptSync(PASS, salt, 32, { N: COST, r: 8, p: 1 }), iv)
      cipher.setAAD(head)
      const encrypted = Buffer.concat([cipher.update(body), cipher.final()])
      const archive = join(root, 'bad.mqbackup')
      writeFileSync(archive, Buffer.concat([head, cipher.getAuthTag(), encrypted]))
      const target = join(root, 'target')
      expect(() => restore({ archive, to: target, passphrase: PASS })).toThrow(/not allowed|outside/)
      expect(existsSync(target)).toBe(false)
      expect(existsSync(join(root, 'escape.json'))).toBe(false)
    }
  })
})

describe('the drill log and the comparison', () => {
  it('counts what changed since the backup, and names JSON that will not read', () => {
    fillData()
    const { path } = run()
    const target = join(root, 'r')
    restore({ archive: path, to: target, passphrase: PASS })
    put(data, 'money/log/2030-04.json', '{"amounts":{"water":40.1}}\n')
    put(data, 'goals.json', '{}\n')
    rmSync(join(data, 'state.json'))
    put(target, 'money/log/2030-04.json', '{broken')
    expect(compareFolders(target, data)).toEqual({ same: 3, changed: 1, only_backup: 1, only_live: 1, unreadable: ['money/log/2030-04.json'] })
  })

  it('tells the Dashboard the newest backup and the last drill that passed, from names and the log alone', () => {
    expect(backupDays(to)).toEqual({ last: null, drill: null })
    fillData()
    run({ now: new Date('2030-02-01T03:00:00Z') })
    run()
    recordDrill(to, { at: '2030-04-01T03:00:00Z', name: backupName(now), files: 5, ok: true })
    recordDrill(to, { at: '2030-04-11T03:00:00Z', name: backupName(now), files: 5, ok: false })
    const local = (iso: string) => new Date(iso).toLocaleDateString('en-CA')
    expect(backupDays(to)).toEqual({ last: local(now.toISOString()), drill: local('2030-04-01T03:00:00Z') })
  })

  it('keeps drills beside the backups', () => {
    fillData()
    run()
    recordDrill(to, { at: now.toISOString(), name: backupName(now), files: 5, ok: true })
    expect(readLog(to).drills).toEqual([{ at: now.toISOString(), name: backupName(now), files: 5, ok: true }])
    expect(readLog(to).backups).toHaveLength(1)
  })
})

describe('Keychain', () => {
  type Call = { command: string; args: string[]; stdio: unknown }
  const fake = (status: number, stdout = '') => {
    const calls: Call[] = []
    const runner = (command: string, args: string[], options: { stdio: unknown }) => {
      calls.push({ command, args, stdio: options.stdio })
      return { status, stdout, stderr: '', pid: 1, output: [], signal: null }
    }
    return { calls, runner }
  }

  it('reads the passphrase from Keychain on a Mac, and nothing elsewhere', () => {
    const { calls, runner } = fake(0, 'from keychain value\n')
    expect(keychainPassphrase('darwin', runner)).toBe('from keychain value')
    expect(calls[0]).toMatchObject({ command: 'security', args: ['find-generic-password', '-s', SERVICE, '-a', 'main-quest', '-w'] })
    expect(keychainPassphrase('darwin', fake(44).runner)).toBeNull()
    expect(keychainPassphrase('linux', runner)).toBeNull()
    expect(calls).toHaveLength(1)
  })

  it('lets Keychain ask for the passphrase itself, so it is never an argument', () => {
    const { calls, runner } = fake(0)
    expect(saveKeychainPassphrase('darwin', runner)).toBe(true)
    expect(calls[0]!.args.at(-1)).toBe('-w')
    expect(calls[0]!.stdio).toEqual(['inherit', 'inherit', 'inherit'])
    expect(() => saveKeychainPassphrase('linux', runner)).toThrow(/only on a Mac/)
  })
})

describe('the commands', () => {
  const cli = (args: string[], env: Record<string, string>) =>
    spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(import.meta.dirname, 'backup-cli.ts'), ...args], { encoding: 'utf8', env: { ...process.env, ...env } })

  it('lists an empty place, and asks for the Keychain passphrase first where there is none', () => {
    fillData()
    const listed = cli(['backup', '--list'], { MAIN_QUEST_DATA: data, MAIN_QUEST_BACKUP: to })
    expect(listed.stdout).toContain('No backups in')
    expect(listed.stdout).toContain('No restore drill yet')
    if (process.platform !== 'darwin') {
      const made = cli(['backup'], { MAIN_QUEST_DATA: data, MAIN_QUEST_BACKUP: to })
      expect(made.status).toBe(1)
      expect(made.stderr).toContain('--set-key')
      expect(existsSync(to)).toBe(false)
    }
  })

  it('does not run without a command it knows', () => {
    const made = cli(['nonsense'], { MAIN_QUEST_DATA: data, MAIN_QUEST_BACKUP: to })
    expect(made.status).toBe(1)
    expect(made.stdout).toContain('Usage')
  })
})

// The archive itself must never be committed.
it('the guard blocks archives', () => {
  const guard = readFileSync(join(import.meta.dirname, '..', '.githooks', 'guard.mjs'), 'utf8')
  expect(guard).toContain("'backup archive'")
})
