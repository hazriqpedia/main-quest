/**
 * Stops personal data from entering git. Plain JavaScript so any Node can run it.
 *
 *   node .githooks/guard.mjs staged              pre-commit
 *   node .githooks/guard.mjs message <file>      commit-msg
 *   node .githooks/guard.mjs push                pre-push (ref lines on stdin)
 *   node .githooks/guard.mjs all                 audit: every committable file and all history
 *
 * The private values it looks for are read from your data folder at run time.
 * This file contains none of them, and matches are never printed.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
const list = (...args) => git(...args).split('\0').filter(Boolean)
const ROOT = git('rev-parse', '--show-toplevel').trim()

/** The same rule as core/env.ts: the variable, else a MAIN_QUEST_DATA line in .env, else data/. */
function dataFolder() {
  let value = process.env.MAIN_QUEST_DATA
  if (value === undefined && existsSync(join(ROOT, '.env'))) {
    for (const line of readFileSync(join(ROOT, '.env'), 'utf8').split('\n')) {
      const found = /^\s*(?:export\s+)?MAIN_QUEST_DATA\s*=\s*(.*?)\s*$/.exec(line)
      if (found) { value = found[1].replace(/^(["'])(.*)\1$/, '$2').replace(/\s+#.*$/, ''); break }
    }
  }
  if (value === '~' || value?.startsWith('~/')) value = join(homedir(), value.slice(2))
  return resolve(ROOT, value || 'data')
}
const DATA = dataFolder()
/** True when the folder was named on purpose (variable or .env), as opposed to the plain data/ default. */
const NAMED = process.env.MAIN_QUEST_DATA !== undefined
  ? Boolean(process.env.MAIN_QUEST_DATA)
  : existsSync(join(ROOT, '.env')) && /^\s*(?:export\s+)?MAIN_QUEST_DATA\s*=\s*\S/m.test(readFileSync(join(ROOT, '.env'), 'utf8'))

// ---- 1. Files that must never be committed ----

const ALLOWED_FOLDERS = /^fixtures\//
const BLOCKED_PATHS = [
  [/(^|\/)(data|\.demo)(\/|$)/i, 'data folder'],
  [/\.(csv|tsv|pdf|numbers|xlsx?|zip)$/i, 'export or document'],
  [/(^|\/)(life-hub[^/]*|moneyPersonal_appData[^/]*|[^/]*\.backup\.json)$/i, 'personal export'],
  [/(^|\/)\.env(\.[^/]*)?$/i, 'environment file'],
]
const IMAGE = /\.(png|jpe?g|heic|gif|webp)$/i

function pathProblem(path) {
  if (ALLOWED_FOLDERS.test(path)) return
  if (IMAGE.test(path) && !path.startsWith('assets/')) return 'image outside assets/ (screenshots can show data)'
  return BLOCKED_PATHS.find(([pattern]) => pattern.test(path))?.[1]
}

// ---- 2. Things that look sensitive wherever they appear ----

const PATTERNS = [
  [/\b\d{6}-\d{2}-\d{4}\b/, 'looks like a Malaysian IC number'],
  // Credit reports print it with no dashes: six digits that read as a date (YYMMDD), then six more.
  [/\b\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{6}\b/, 'looks like a Malaysian IC number written without dashes'],
  [/notion\.(so|site|com)\/\S*[0-9a-f]{32}/i, 'link to a private Notion page'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/\b(sk-ant-|ghp_|github_pat_|ntn_|secret_)[A-Za-z0-9_-]{16,}/, 'access token'],
  [/\b[A-Za-z0-9._%+-]+@(?!example\.com\b|anthropic\.com\b)[A-Za-z0-9.-]+\.(com|my|net|org|io)\b(?!:)/, 'email address'],
]

// ---- 3. Your own values, read from the data folder ----

const NUMBER = /(?<![\w.])(\d{1,3}(,\d{3})+|\d+)(\.\d+)?(?![\w]|\.\d)/g

/** Only distinctive figures: round amounts and years would match ordinary code. */
function distinctive(text) {
  const value = Number(text.replaceAll(',', ''))
  const digits = String(value).replace('.', '').replace(/^0+/, '').replace(/0+$/, '').length
  const isYear = Number.isInteger(value) && value >= 1900 && value <= 2100
  return !isYear && (digits >= 5 || (value >= 1000 && digits >= 4)) ? value : undefined
}

function readTree(path, files = []) {
  if (!existsSync(path)) return files
  for (const name of readdirSync(path)) {
    const child = join(path, name)
    if (statSync(child).isDirectory()) readTree(child, files)
    else if (/\.(md|json|csv|txt)$/i.test(name)) files.push(child)
  }
  return files
}

/**
 * Worked-out facts files carry a copy of the public figures from `domains/money/benchmarks.ts`
 * under these keys. They are not the user's, and a public figure would otherwise match itself.
 * Only these two top-level keys, only in `*.facts.json`; everything else in those files still counts.
 */
const PUBLIC_COPIES = ['public', 'bnpl']

function ownText(file, text) {
  if (!/\.facts\.json$/i.test(file)) return text
  try {
    const facts = JSON.parse(text)
    for (const key of PUBLIC_COPIES) delete facts[key]
    return JSON.stringify(facts)
  } catch {
    return text
  }
}

function privateValues() {
  const numbers = new Set()
  const terms = []
  for (const file of readTree(DATA)) {
    const text = ownText(file, readFileSync(file, 'utf8'))
    if (file === join(DATA, 'private-terms.txt')) {
      for (const line of text.split('\n').map((l) => l.trim())) {
        if (line && !line.startsWith('#')) terms.push(line)
      }
      continue
    }
    // Hashes are long digit runs that mean nothing.
    for (const [match] of text.replace(/\b[0-9a-f]{32,}\b/gi, '').matchAll(NUMBER)) {
      const value = distinctive(match)
      if (value === undefined) continue
      numbers.add(value)
      numbers.add(Math.round(value * 100)) // the same amount stored as sen
    }
  }
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return {
    numbers,
    terms: terms.map((term) => new RegExp(`(?<![A-Za-z0-9])${escape(term)}(?![A-Za-z0-9])`, 'i')),
  }
}

const mine = privateValues()
const problems = []

// Without the data there is nothing to compare against, so a named folder that is missing or empty
// (a synced folder that has not arrived yet) must stop the commit, not quietly weaken the check.
if (NAMED && mine.numbers.size === 0 && mine.terms.length === 0) {
  problems.push('data folder  is named by MAIN_QUEST_DATA but missing or empty, so personal figures cannot be checked (still syncing? run npm run doctor)')
}

/**
 * Old commits cannot be changed, so a figure that was looked at and found to be a coincidence
 * (invented test amounts that happen to equal a real one) is listed in guard-reviewed.txt as
 * `<sha> <path>`. Only this one kind can be waived there: never a pattern, a term or a file.
 */
const reviewed = new Set(
  existsSync(join(ROOT, '.githooks', 'guard-reviewed.txt'))
    ? readFileSync(join(ROOT, '.githooks', 'guard-reviewed.txt'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    : [],
)
const FIGURE = 'a figure that also appears in your data folder'

function scanText(label, text, { lockfile = false } = {}) {
  if (lockfile) return // generated from the registry: version numbers and hashes only
  text.split('\n').forEach((line, i) => {
    const at = `${label}:${i + 1}`
    for (const [pattern, what] of PATTERNS) if (pattern.test(line)) problems.push(`${at}  ${what}`)
    if (mine.terms.some((term) => term.test(line))) problems.push(`${at}  a term from private-terms.txt`)
    for (const [match] of line.matchAll(NUMBER)) {
      if (mine.numbers.has(Number(match.replaceAll(',', '')))) problems.push(`${at}  ${FIGURE}`)
    }
  })
}

function scanFile(path, read, label = path) {
  const reason = pathProblem(path)
  if (reason) return void problems.push(`${label}  ${reason}`)
  if (IMAGE.test(path)) return
  scanText(label, read(), { lockfile: path === 'package-lock.json' })
}

/** Every file and message in the given commits, including content later removed. */
function scanCommits(range) {
  for (const sha of git('rev-list', ...range).split('\n').filter(Boolean)) {
    const short = sha.slice(0, 7)
    scanText(`commit ${short} message`, git('log', '-1', '--format=%B', sha).replace(/^Co-Authored-By:.*$/gim, ''))
    for (const path of list('diff-tree', '--root', '--no-commit-id', '-r', '-z', '--name-only', '--diff-filter=ACMRT', sha)) {
      const before = problems.length
      scanFile(path, () => git('show', `${sha}:${path}`), `commit ${short} ${path}`)
      // A waiver only ever covers a figure in that very file of that very commit.
      if (reviewed.has(`${short} ${path}`)) {
        const kept = problems.slice(before).filter((p) => !p.endsWith(`  ${FIGURE}`))
        problems.length = before
        problems.push(...kept)
      }
    }
  }
}

const [mode, argument] = process.argv.slice(2)

if (mode === 'staged') {
  for (const path of list('diff', '--cached', '--name-only', '-z', '--diff-filter=ACMRT')) {
    scanFile(path, () => git('show', `:${path}`))
  }
} else if (mode === 'message') {
  const message = readFileSync(argument, 'utf8').replace(/^#.*$/gm, '').replace(/^Co-Authored-By:.*$/gim, '')
  scanText('commit message', message)
} else if (mode === 'push') {
  for (const line of readFileSync(0, 'utf8').split('\n').filter(Boolean)) {
    const [, local, , remote] = line.split(' ')
    if (/^0+$/.test(local)) continue // deleting a branch sends nothing
    scanCommits(/^0+$/.test(remote) ? [local, '--not', '--remotes'] : [local, `^${remote}`])
  }
} else if (mode === 'all') {
  process.chdir(ROOT)
  for (const path of list('ls-files', '-co', '--exclude-standard', '-z')) {
    if (existsSync(path)) scanFile(path, () => readFileSync(path, 'utf8'))
  }
  if (git('rev-list', '--all', '--max-count=1').trim()) scanCommits(['--all'])
} else {
  console.error('usage: guard.mjs staged | message <file> | push | all')
  process.exit(2)
}

if (problems.length > 0) {
  console.error('Blocked: this may contain personal data (values are not shown).')
  for (const problem of [...new Set(problems)].slice(0, 40)) console.error(`  ${problem}`)
  console.error('Fix the file. Do not bypass with --no-verify unless you have checked the line yourself.')
  process.exit(1)
}

if (mode === 'all') {
  // The hooks only run when git is pointed at them; `npm install` does that, a bare clone does not.
  let hooks = ''
  try { hooks = git('config', 'core.hooksPath').trim() } catch { /* not set */ }
  if (hooks !== '.githooks') console.error('Warning: git is not using .githooks here, so commits and pushes are NOT checked. Run: npm run prepare')
  if (mine.numbers.size === 0 && mine.terms.length === 0) console.error('Warning: no private figures or terms were found, so only file types and patterns were checked. Is the data folder where the guard looks (data/ or MAIN_QUEST_DATA)?')
  console.log(`Clean. Checked against ${mine.numbers.size} private figures and ${mine.terms.length} private terms.`)
}
