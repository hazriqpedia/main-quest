/**
 * First-time setup and health check for one computer.
 *
 *   npm run setup              install, switch the safety hooks on, point at the data folder, check
 *   npm run setup -- --data ~/some/folder   the same, naming the data folder
 *   npm run doctor             only check; changes nothing
 *
 * Runs before `npm ci`, so it uses nothing but Node itself and the two small files in core/.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'

const REPO = resolve(import.meta.dirname, '..')
const args = process.argv.slice(2)
const checkOnly = args.includes('--check')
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
console.log(checkOnly ? 'main-quest doctor' : 'main-quest setup')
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

// ---- 5. The guard ----
if (!existsSync(join(REPO, 'node_modules'))) warn('skipping guard (no dependencies yet)')
else {
  const guard = spawnSync('node', [join(REPO, '.githooks', 'guard.mjs'), 'all'], { cwd: REPO, encoding: 'utf8' })
  if (guard.status === 0) ok((guard.stdout.trim().split('\n').pop() ?? '').trim() || 'guard clean')
  else fail(`guard: ${(guard.stderr || guard.stdout).trim().split('\n').slice(0, 3).join(' | ')}`)
}

console.log(failures ? `\n${failures} problem(s) to fix.` : `\nReady${warnings ? ` (${warnings} warning(s))` : ''}. Start the app with: npm run dev  (http://localhost:5175)`)
process.exit(failures ? 1 : 0)
