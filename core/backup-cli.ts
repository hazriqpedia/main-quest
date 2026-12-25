/**
 * Backup and restore from the terminal. On the Mac that holds the data:
 *
 *   npm run backup -- --set-key          once: type a passphrase into Keychain's prompt (keep a copy in a password manager)
 *   npm run backup                       copy the data folder into an encrypted archive, check it, drop old ones
 *   npm run backup -- --to /Volumes/X    the same, to another place (default ~/Backups/main-quest, or MAIN_QUEST_BACKUP in .env)
 *   npm run backup -- --list             the archives there, newest first (--copy: in MAIN_QUEST_BACKUP_COPY, the second place)
 *   npm run restore -- --drill           restore the newest into a temp folder, compare it with the data, run the doctor on it, delete it
 *   npm run restore -- <archive> --to <new folder>   restore one archive into a new or empty folder
 *
 * Restore never writes into the data folder. To use a restored copy, look it over, then point
 * MAIN_QUEST_DATA at it or swap the folders by hand.
 */
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { backup, compareFolders, copyBackup, defaultBackupFolder, listBackups, readLog, recordDrill, restore } from './backup.ts'
import { addMonthsTo, backupEvery } from './backup-due.ts'
import { configuredBackupCopyFolder, configuredBackupEvery, configuredBackupFolder } from './env.ts'
import { askHidden, keychainPassphrase, saveKeychainPassphrase } from './keychain.ts'
import { dataPaths } from './paths.ts'

const REPO = resolve(import.meta.dirname, '..')
const [command, ...args] = process.argv.slice(2)
const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const copy = configuredBackupCopyFolder()
// `--copy` looks at the second place, so a drill can start from there.
const folder = resolve(option('--to') ?? (args.includes('--copy') && copy ? copy : (configuredBackupFolder() ?? defaultBackupFolder())))
const data = dataPaths().base
const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

const NO_KEY = 'No backup passphrase in Keychain yet. Run: npm run backup -- --set-key'

async function main() {
  if (command === 'backup' && args.includes('--set-key')) {
    console.log('Keychain will ask for the passphrase twice. Use at least 12 characters, and save it in your password manager too:\nwithout it, no backup can be opened on another Mac.')
    if (!saveKeychainPassphrase()) throw new Error('Keychain did not save it.')
    const saved = keychainPassphrase()
    if (!saved || saved.length < 12) throw new Error('Saved, but it is shorter than 12 characters. Run --set-key again with a longer one.')
    console.log('Saved in Keychain. Next: npm run backup')
    return
  }

  if (command === 'backup' && args.includes('--list')) {
    const backups = listBackups(folder)
    const log = readLog(folder)
    console.log(backups.length ? `${backups.length} backup(s) in ${folder}:` : `No backups in ${folder} yet.`)
    for (const b of backups) console.log(`  ${b.name}  ${size(b.bytes)}`)
    const drill = log.drills.at(-1)
    console.log(drill ? `Last restore drill: ${drill.at.slice(0, 10)}, ${drill.ok ? 'passed' : 'FAILED'}.` : 'No restore drill yet: npm run restore -- --drill')
    return
  }

  if (command === 'backup') {
    const passphrase = keychainPassphrase()
    if (!passphrase) throw new Error(NO_KEY)
    const result = backup({ data, to: folder, passphrase, repo: REPO })
    console.log(`Backed up ${result.files} files (${size(result.bytes)}) to ${result.path}`)
    console.log('Read back and checked: every file matches.')
    if (copy && !option('--to')) {
      try {
        const second = copyBackup({ archive: result.path, to: copy, data, repo: REPO, prune: !result.prune_held })
        console.log(`Copied to ${second.path} and checked.`)
      } catch (error) {
        console.error(`FAIL  the second copy was not made: ${(error as Error).message}`)
        process.exitCode = 1
      }
    } else if (!copy) console.log('Note: there is no second copy. If this Mac is lost, so is this backup: see MAIN_QUEST_BACKUP_COPY in the README.')
    const every = backupEvery(configuredBackupEvery())
    if (every.problem) console.log(`Note: ${every.problem}.`)
    console.log(`Next one by ${addMonthsTo(new Date().toLocaleDateString('en-CA'), every.months)} (every ${every.months} month${every.months === 1 ? '' : 's'}; the Dashboard reminds you).`)
    if (result.skipped.length) console.log(`Left out ${result.skipped.length} link(s) or special file(s), which are not data.`)
    if (result.clashes.length) console.log(`Note: ${result.clashes.length} sync clash copy(ies) were backed up as they are. npm run doctor says which.`)
    if (result.prune_held) console.log('Old backups were kept: this one has far fewer files than the last. Check the data folder.')
    else if (result.pruned.length) console.log(`Dropped ${result.pruned.length} old backup(s); kept the last 8 weeks and one a month before that.`)
    return
  }

  if (command === 'restore') {
    const passphrase = keychainPassphrase() ?? (await askHidden('Backup passphrase: '))
    if (args.includes('--drill')) return drill(passphrase)
    const archive = args.find((a) => !a.startsWith('--') && a !== option('--to'))
    const to = option('--to')
    if (!archive || !to) throw new Error('Usage: npm run restore -- <archive> --to <new folder>   or   npm run restore -- --drill')
    const result = restore({ archive: resolve(archive), to: resolve(to), passphrase, live: data })
    console.log(`Restored ${result.files} files, as they were on ${result.made_at.slice(0, 16).replace('T', ' ')} UTC, into ${resolve(to)}`)
    console.log(`Check it with: MAIN_QUEST_DATA="${resolve(to)}" npm run doctor`)
    return
  }

  console.log('Usage: npm run backup [-- --to <folder> | --list | --set-key]   or   npm run restore -- --drill | <archive> --to <new folder>')
  process.exitCode = 1
}

/** The restore drill: newest archive into a temp folder, compared with the data and checked by the doctor, then deleted. */
function drill(passphrase: string) {
  const newest = listBackups(folder)[0]
  if (!newest) throw new Error(`No backups in ${folder} to drill with. Run npm run backup first.`)
  const temp = mkdtempSync(join(tmpdir(), 'main-quest-drill-'))
  const to = join(temp, 'data')
  let ok = false
  let files = 0
  try {
    const result = restore({ archive: join(folder, newest.name), to, passphrase, live: data })
    files = result.files
    console.log(`Restored ${result.files} files from ${newest.name} into a temp folder.`)
    const diff = compareFolders(to, data)
    console.log(`Against the data folder now: ${diff.same} the same, ${diff.changed} changed since, ${diff.only_backup} only in the backup, ${diff.only_live} new since.`)
    if (diff.unreadable.length) console.log(`  FAIL  ${diff.unreadable.length} JSON file(s) would not read: ${diff.unreadable.slice(0, 3).join(', ')}`)
    console.log('Running the doctor on the restored copy:')
    const doctor = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(REPO, 'scripts', 'setup.mjs'), '--drill'], { cwd: REPO, stdio: 'inherit', env: { ...process.env, MAIN_QUEST_DATA: to } })
    ok = diff.unreadable.length === 0 && doctor.status === 0
    console.log(ok ? '\nDrill passed: the backup opens, every file checks out, and the doctor is happy with it.' : '\nDrill FAILED: see above. The backup itself is unchanged.')
    if (!ok) process.exitCode = 1
  } finally {
    if (args.includes('--keep')) console.log(`Kept the restored copy at ${to}`)
    else rmSync(temp, { recursive: true, force: true })
    recordDrill(folder, { at: new Date().toISOString(), name: newest.name, files, ok })
  }
}

main().catch((error: Error) => {
  console.error(error.message)
  process.exitCode = 1
})
