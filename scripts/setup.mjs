/**
 * First-time setup and health check for one computer.
 *
 *   npm run setup              install, switch the safety hooks on, point at the data folder, check
 *   npm run setup -- --data ~/some/folder   the same, naming the data folder
 *   npm run doctor             only check; changes nothing
 *   (--drill, from npm run restore -- --drill: checking a restored copy, so the backup and guard
 *   checks, which are about this Mac and the repo rather than the copy, are left out)
 *
 * Runs before `npm ci`, so it uses nothing but Node itself and a few small files in core/ that need no packages.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'

const REPO = resolve(import.meta.dirname, '..')
const args = process.argv.slice(2)
const checkOnly = args.includes('--check') || args.includes('--drill')
const drill = args.includes('--drill')
const named = args.includes('--data') ? args[args.indexOf('--data') + 1] : undefined
const DEFAULT_FOLDER = '~/Documents/Private/main-quest'

let failures = 0
let warnings = 0
const ok = (text) => console.log(`  ok    ${text}`)
const warn = (text) => { warnings++; console.log(`  warn  ${text}`) }
const fail = (text) => { failures++; console.log(`  FAIL  ${text}`) }
const run = (command, commandArgs) => spawnSync(command, commandArgs, { cwd: REPO, stdio: 'inherit' }).status === 0
const quiet = (command, commandArgs) => execFileSync(command, commandArgs, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const expand = (path) => (path === '~' ? homedir() : path.startsWith('~/') ? join(homedir(), path.slice(2)) : resolve(path))

// ---- 1. Tools ----
console.log(drill ? 'main-quest doctor, on the restored copy' : checkOnly ? 'main-quest doctor' : 'main-quest setup')
const wanted = Number(readFileSync(join(REPO, '.nvmrc'), 'utf8').trim().split('.')[0])
const have = Number(process.versions.node.split('.')[0])
if (have >= wanted) ok(`Node ${process.versions.node}`)
else {
  fail(`Node ${process.versions.node} is too old; this needs ${wanted} or newer (brew install node, or nvm install)`)
  process.exit(1) // nothing below can run
}
try { ok(quiet('git', ['--version'])) } catch { fail('git is not installed (xcode-select --install)') }

// ---- 2. Dependencies and safety hooks ----
if (!existsSync(join(REPO, 'node_modules'))) {
  if (checkOnly) fail('dependencies are not installed: run npm run setup')
  else if (run('npm', ['ci'])) ok('dependencies installed')
  else fail('npm ci failed (if it mentions edgesOut, try: npm ci --legacy-peer-deps)')
} else ok('dependencies installed')

let hooks = ''
try { hooks = quiet('git', ['config', 'core.hooksPath']) } catch { /* not set */ }
if (hooks === '.githooks') ok('git safety hooks are on')
else if (checkOnly) fail('git safety hooks are off: commits and pushes are NOT checked. Run npm run setup')
else {
  run('git', ['config', 'core.hooksPath', '.githooks'])
  ok('git safety hooks switched on')
}

// ---- 3. Where the data lives ----
const { configuredDataFolder } = await import('../core/env.ts')
const envFile = join(REPO, '.env')
let folder = named ? expand(named) : configuredDataFolder()

if (!folder && !checkOnly) {
  const candidate = expand(DEFAULT_FOLDER)
  if (existsSync(candidate)) {
    folder = candidate
    appendFileSync(envFile, `${existsSync(envFile) ? '\n' : ''}# Where this computer keeps the private data. Per machine; git ignores this file.\nMAIN_QUEST_DATA=${DEFAULT_FOLDER}\n`)
    ok(`.env written: data is in ${DEFAULT_FOLDER}`)
  }
} else if (named && !checkOnly) {
  const line = `MAIN_QUEST_DATA=${named}\n`
  const current = existsSync(envFile) ? readFileSync(envFile, 'utf8') : ''
  writeFileSync(envFile, /^\s*(export\s+)?MAIN_QUEST_DATA\s*=/m.test(current) ? current.replace(/^\s*(export\s+)?MAIN_QUEST_DATA\s*=.*$/m, line.trim()) : `${current}${current && !current.endsWith('\n') ? '\n' : ''}${line}`)
  ok(`.env written: data is in ${named}`)
}

if (!folder) {
  const local = join(REPO, 'data')
  if (existsSync(local)) warn('data is in the repo\'s own data/ folder, which iCloud/Git cannot share between computers; move it and set MAIN_QUEST_DATA')
  else fail(`no data folder found. Wait for iCloud to deliver ${DEFAULT_FOLDER} (or copy it over), then run npm run setup again`)
} else if (!existsSync(folder)) {
  fail(`${folder} does not exist yet. If iCloud is still syncing, wait and run again. The app will refuse to start rather than create an empty copy that clashes with the real one`)
} else {
  ok(`data folder: ${folder}`)
  const files = []
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const child = join(dir, name)
      if (statSync(child).isDirectory()) walk(child)
      else files.push(child)
    }
  }
  walk(folder)
  const placeholders = files.filter((f) => /\.icloud$/.test(f))
  // "name 2.json" next to "name.json" is how iCloud (or a branch switch) keeps both sides of a clash.
  const set = new Set(files)
  const clashes = files.filter((f) => /^(.*) \d+(\.[^./ ]+)?$/.test(f) && set.has(f.replace(/^(.*) \d+(\.[^./ ]+)?$/, '$1$2')))
  if (placeholders.length) fail(`${placeholders.length} file(s) are still downloading from iCloud; wait, then run again`)
  if (clashes.length) fail(`${clashes.length} sync clash copy(ies) such as "${relative(folder, clashes[0])}": compare with the original, keep the right one, delete the other`)
  if (files.length === 0 || !files.some((f) => /(^|\/)(setup|state)\.json$/.test(f))) {
    fail('the data folder has no setup.json or state.json: it is empty, or iCloud has not delivered it yet')
  } else if (!placeholders.length && !clashes.length) ok(`${files.length} data files, none missing or clashing`)
  if (!relative(REPO, folder).startsWith('..')) ok('data folder is inside the repo (git-ignored)')
}

// ---- 4. Things that leak or corrupt ----
try { quiet('git', ['check-ignore', '-q', '.env']); ok('.env is ignored by git') } catch { if (existsSync(envFile)) fail('.env is NOT ignored by git') }
const protectedFolders = ['Documents', 'Desktop'].map((name) => join(homedir(), name) + sep)
if (protectedFolders.some((p) => (REPO + sep).startsWith(p))) {
  warn('the repo itself is in an iCloud-synced folder (Documents/Desktop): iCloud also syncs node_modules and .git, and branch switches leave "name 2" copies. A folder like ~/Developer avoids that')
}

// ---- Who can read the records, and copies left behind ----
if (!drill) {
  const { lstatSync, chmodSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { configuredDataFolder } = await import('../core/env.ts')
  const folder = configuredDataFolder() ?? join(REPO, 'data')
  const open = []
  const walk = (path) => {
    const info = lstatSync(path)
    if (info.isSymbolicLink()) return
    if (info.mode & 0o077) open.push([path, info.isDirectory() ? 0o700 : 0o600])
    if (info.isDirectory()) for (const name of readdirSync(path)) walk(join(path, name))
  }
  if (existsSync(folder)) walk(folder)
  if (!open.length) ok('your records are readable by you only')
  else if (checkOnly) warn(`${open.length} record file(s) or folder(s) can be read by other accounts on this Mac: run npm run setup to close them`)
  else {
    for (const [path, mode] of open) chmodSync(path, mode)
    ok(`closed ${open.length} record file(s) and folder(s) to other accounts`)
  }
  const left = readdirSync(tmpdir()).filter((name) => name.startsWith('main-quest-drill-'))
  if (left.length) warn(`${left.length} restore drill folder(s) with your records are left in ${tmpdir()}: look, then delete them`)
}

// ---- 5. Backup (sync is not backup) ----
if (!drill) {
  const { configuredBackupCopyFolder, configuredBackupEvery, configuredBackupFolder } = await import('../core/env.ts')
  const { defaultBackupFolder, backupDays } = await import('../core/backup-place.ts')
  const { backupEvery, DRILL_EVERY_MONTHS, dueAfter } = await import('../core/backup-due.ts')
  const every = backupEvery(configuredBackupEvery())
  if (every.problem) warn(every.problem)
  const place = configuredBackupFolder() ?? defaultBackupFolder()
  const today = new Date().toLocaleDateString('en-CA')
  const copy = configuredBackupCopyFolder()
  if (!copy) warn('no second backup copy: name a cloud drive folder as MAIN_QUEST_BACKUP_COPY in .env')
  const days = backupDays(place, copy)
  const backup = dueAfter(days.last, every.months, today)
  if (!backup.last) warn(`no backup yet in ${place}${copy ? ` with its copy in ${copy}` : ''}: run npm run backup -- --set-key once, then npm run backup`)
  else if (backup.due) warn(`the last backup was ${backup.last} and the next was due ${backup.next}: run npm run backup`)
  else ok(`last backup ${backup.last}, next by ${backup.next} (every ${every.months} month${every.months === 1 ? '' : 's'}), in ${place}`)
  const drilled = dueAfter(days.drill, DRILL_EVERY_MONTHS, today)
  if (backup.last && drilled.due) warn(drilled.last ? `the last restore drill was ${drilled.last}; one was due ${drilled.next}: run npm run restore -- --drill` : 'no restore drill yet: run npm run restore -- --drill')
  else if (drilled.last) ok(`last restore drill passed ${drilled.last}, next by ${drilled.next}`)
}

// ---- The weekly notification ----
if (!drill && process.platform === 'darwin') {
  const { isOn, LABEL } = await import('../core/nudge.ts')
  const loaded = spawnSync('/bin/launchctl', ['print', `gui/${process.getuid()}/${LABEL}`], { stdio: 'ignore' }).status === 0
  if (isOn() && loaded) ok('the weekly goal notification is on')
  else if (isOn() || loaded) warn('the weekly goal notification is half set up: run npm run nudge -- on, or -- off')
  else ok('the weekly goal notification is off (turn it on with npm run nudge -- on)')
}

// ---- 6. The guard ----
if (drill) { /* the guard checks the repo, not the restored copy */ }
else if (!existsSync(join(REPO, 'node_modules'))) warn('skipping guard (no dependencies yet)')
else {
  const guard = spawnSync('node', [join(REPO, '.githooks', 'guard.mjs'), 'all'], { cwd: REPO, encoding: 'utf8' })
  if (guard.status === 0) ok((guard.stdout.trim().split('\n').pop() ?? '').trim() || 'guard clean')
  else fail(`guard: ${(guard.stderr || guard.stdout).trim().split('\n').slice(0, 3).join(' | ')}`)
}

if (drill) console.log(failures ? `\n${failures} problem(s) in the restored copy.` : '\nThe restored copy reads as a sound data folder.')
else console.log(failures ? `\n${failures} problem(s) to fix.` : `\nReady${warnings ? ` (${warnings} warning(s))` : ''}. Start the app with: npm run dev  (http://localhost:5175)`)
process.exit(failures ? 1 : 0)
