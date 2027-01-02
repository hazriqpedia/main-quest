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
import { join, relative, resolve } from 'node:path'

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
  [/\.mqbackup(\.tmp)?$/i, 'backup archive'],
  [/\.xml$/i, 'export (XML, such as Apple Health)'],
  [/\.(key|pem|p12|pfx)$/i, 'key or certificate file'],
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
  [/(?<![\w.])(?:\+?60[ -]?|0)1\d[ -]\d{3,4}[ -]?\d{4}(?![\w.])|\+601\d{8,9}(?!\d)/, 'looks like a Malaysian phone number'],
  [/\b(?:account|akaun|acc|a\/c)\.? ?(?:no\b|number\b|#)[^\d\n]{0,12}\d{9,}/i, 'looks like an account number'],
  [/notion\.(so|site|com)\/\S*[0-9a-f]{32}/i, 'link to a private Notion page'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/\b(sk-ant-|ghp_|github_pat_|ntn_|secret_)[A-Za-z0-9_-]{16,}/, 'access token'],
  [/\b[A-Za-z0-9._%+-]+@(?!example\.com\b|anthropic\.com\b)[A-Za-z0-9.-]+\.(com|my|net|org|io)\b(?!:)/, 'email address'],
]

/** 13 to 19 digits, spaced or not, that pass the check every payment card number passes. */
function hasCardNumber(line) {
  return [...line.matchAll(/(?<![\w.])[3-6]\d{3}(?:[ -]?\d){9,15}(?![\w.])/g)].some(([run]) => {
    const digits = run.replace(/\D/g, '').split('').reverse().map(Number)
    const sum = digits.reduce((total, d, i) => total + (i % 2 ? (d * 2 > 9 ? d * 2 - 9 : d * 2) : d), 0)
    return digits.length <= 19 && sum % 10 === 0
  })
}

// ---- 3. Your own values, read from the data folder ----

const NUMBER = /(?<![\w.])(\d{1,3}(,\d{3})+|\d+)(\.\d+)?(?![\w]|\.\d)/g

/** A port in a local address is part of the code, not money, whatever else it happens to equal. */
const PORT = /(\b(?:localhost|127\.0\.0\.1):|\bport\b\s*[:=]?\s*)\d{2,5}(?![\w]|[.,]\d)/gi

/** Only distinctive figures: round amounts and years would match ordinary code. */
function distinctive(text) {
  const value = Number(text.replaceAll(',', ''))
  const digits = String(value).replace('.', '').replace(/^0+/, '').replace(/0+$/, '').length
  const isYear = Number.isInteger(value) && value >= 1900 && value <= 2100
  // 1024, 2048 and the like are sizes in code, whoever's figure they also happen to be.
  const isSize = Number.isInteger(value) && value >= 1024 && Number.isInteger(Math.log2(value))
  return !isYear && !isSize && (digits >= 5 || (value >= 1000 && digits >= 4)) ? value : undefined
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

/** Daily step counts are not personal (the user, 2027-01-02) and match ordinary code. Only `days[].steps`, only in health.json and its copies in history/. */
const STEP_FILES = /^(health\.json|history\/[^/]*-health\.\d{4}-\d\d-\d\dT[\d-]+Z\.json)$/

function ownText(file, text) {
  const steps = STEP_FILES.test(relative(DATA, file).replaceAll('\\', '/'))
  if (!steps && !/\.facts\.json$/i.test(file)) return text
  try {
    const value = JSON.parse(text)
    if (steps) for (const day of value.days) delete day.steps
    else for (const key of PUBLIC_COPIES) delete value[key]
    return JSON.stringify(value)
  } catch {
    return text // unreadable or another shape: everything counts
  }
}

// Names and smaller amounts are not found by the rule above, so they are read from the fields that hold them.

/** Words for family and friends say nothing on their own. */
const FAMILY = ['me', 'myself', 'mum', 'mom', 'dad', 'mak', 'abah', 'ayah', 'ibu', 'aunt', 'uncle', 'wife', 'husband', 'sister', 'brother', 'kakak', 'abang', 'adik', 'parents', 'family', 'friend', 'friends']

const linesOf = (path) => (existsSync(path) ? readFileSync(path, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : [])

/** Words that are in your data and are public anyway. It never waives private-terms.txt. */
const PUBLIC_WORDS = new Set([...FAMILY, ...linesOf(join(ROOT, '.githooks', 'allowed-terms.txt'))].map((word) => word.toLowerCase()))

/** Bills, payments and balances: figures that are yours, even when small. */
const BILLED = /(^|\/)(money\/(setup|receipts|credit)\.json|money\/log\/[^/]+\.json|accounts\.json|profile\.json|money-splitter\/projects\/[^/]+\.json|history\/projects-[^/]+\.json|coffee\/(bags\/[^/]+|cafes)\.json|history\/(bags-b-|coffee-cafes\.)[^/]+\.json|things\/things\.json|history\/things-things\.[^/]+\.json)$/
/** From this many ringgit a billed figure is checked, and any figure from the second. Both need sen: round ones match ordinary code. */
const BILLED_FROM_RM = 20
const ANY_FROM_RM = 100

function addSmall(small, rm, billed) {
  const sen = Math.round(Math.abs(rm) * 100)
  if (Number.isFinite(sen) && sen % 100 !== 0 && sen >= (billed ? BILLED_FROM_RM : ANY_FROM_RM) * 100) small.add(sen)
}

// `names` maps each name to what it is and where the data has it. A finding says that, never the name,
// so it can be judged without printing anything private.

/** A shop is only looked for when its name is long enough not to be an ordinary word. */
function addPlace(names, place, kind) {
  const text = place.trim()
  if (text.length >= 10 && text.split(/\s+/).filter((word) => /[A-Za-z]{2}/.test(word)).length >= 2) names.set(text, kind)
}

/** Words that say nothing of whose shop it is. A name made only of these is not looked for. */
const COFFEE_WORDS = new Set(['the', 'my', 'coffee', 'cafe', 'kafe', 'kopi', 'kedai', 'shop', 'store', 'online', 'roaster', 'roasters', 'roastery', 'espresso', 'bar', 'house', 'bean', 'beans', 'specialty', 'farm', 'finca', 'estate', 'station', 'washing', 'home', 'office'])

function addCoffeePlace(names, text, kind = 'a coffee roaster, shop, café or farm') {
  const plain = (word) => word.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '')
  if (text.split(/\s+/).some((word) => plain(word).length > 1 && !COFFEE_WORDS.has(plain(word)))) addPlace(names, text, kind)
}

function fromJson(file, value, names, small) {
  const billed = BILLED.test(file)
  // Earlier copies too: a bill that was deleted still names people.
  const splitter = /money-splitter\/projects\/|\/history\/projects-/.test(file)
  const statement = /money\/statements\//.test(file)
  // Earlier copies in history/ are named after the file they replaced.
  const inbox = /money[/-]receipts\b/.test(file)
  const coffee = /\/(coffee\/(bags\/|cafes\.)|history\/(bags-b-|coffee-cafes\.))/.test(file)
  const things = /\/(things\/things\.|history\/things-things\.)/.test(file)
  const visit = (node, path) => {
    if (Array.isArray(node)) return node.forEach((item) => visit(item, `${path}[]`))
    if (node && typeof node === 'object') return Object.entries(node).forEach(([key, item]) => visit(item, `${path}.${key}`))
    const key = path.split('.').pop()
    // Grams and seconds are not money.
    if (coffee && typeof node === 'number' && key !== 'price_rm') return
    if (typeof node === 'number') return addSmall(small, /_sen$/.test(key) ? node / 100 : node, billed)
    if (typeof node !== 'string') return
    if (path.endsWith('.for_someone.who')) names.set(node.trim(), 'a person you pay for (Setup)')
    else if (splitter && path === '.friends[].name') names.set(node.trim(), 'a friend on a shared bill')
    else if (/^employer$/i.test(key)) names.set(node.trim().replace(/\s+(sdn\.?\s*bhd|bhd|berhad|plt|ltd|inc|llc)\.?$/i, ''), 'your employer')
    else if (coffee && ['roaster', 'shop', 'farm', 'cafe'].includes(key)) addCoffeePlace(names, node)
    else if (things && key === 'shop') addCoffeePlace(names, node, 'a shop you bought from')
    // Short ones would match ordinary code.
    else if (things && key === 'serial') { if (node.trim().length >= 6) names.set(node.trim(), 'a serial number of something you own') }
    else if (/(^|\/)(goals\.json|history\/[^/]*goals[^/]*\.json)$/.test(file) && path === '.events[].name') addPlace(names, node, 'an event you are planning')
    else if (key === 'merchant') addPlace(names, node, inbox ? 'a shop in your receipts inbox' : 'a shop in your records')
    else if (statement && key === 'description') addPlace(names, node, 'a line on a card statement')
    else if (splitter && path === '.receipts[].name') addPlace(names, node, 'a receipt on a shared bill')
  }
  visit(value, '')
}

/** One line of an export. Quoted fields may hold commas. */
const fields = (line) => [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)].map((m) => m[1].replace(/^"(.*)"$/, '$1').replaceAll('""', '"'))

function fromCsv(text, names, small) {
  const [head, ...rows] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(fields)
  const column = (name) => head?.findIndex((h) => h.trim() === name) ?? -1
  for (const row of rows) {
    for (const name of ['Amount', 'Paid', 'Others']) addSmall(small, Number((row[column(name)] ?? '').replaceAll(',', '')), false)
    let note = (row[column('Notes')] ?? '').replace(/^Apple Pay - /i, '')
    // "<name> paid: <shop>" is how a repayment is written.
    const repaid = /^(.+?) paid: (.*)$/.exec(note)
    if (repaid) {
      names.set(repaid[1].trim(), 'a person in a Belanja export')
      note = repaid[2].replace(/^Apple Pay - /i, '')
    }
    addPlace(names, note, 'a shop in a Belanja export')
  }
}

function privateValues() {
  const numbers = new Set()
  const small = new Set()
  const names = new Map()
  const terms = []
  for (const file of readTree(DATA)) {
    const text = ownText(file, readFileSync(file, 'utf8'))
    if (file === join(DATA, 'private-terms.txt')) {
      terms.push(...linesOf(file))
      continue
    }
    if (/\.json$/i.test(file)) {
      try {
        fromJson(file.replaceAll('\\', '/'), JSON.parse(text), names, small)
      } catch {
        // A broken or half-synced file is still read for its figures below.
      }
    } else if (/\.csv$/i.test(file)) fromCsv(text, names, small)
    // Hashes are long digit runs that mean nothing.
    for (const [match] of text.replace(/\b[0-9a-f]{32,}\b/gi, '').matchAll(NUMBER)) {
      const value = distinctive(match)
      if (value === undefined) continue
      numbers.add(value)
      numbers.add(Math.round(value * 100)) // the same amount stored as sen
    }
  }
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const asWords = (list) => (list.length ? new RegExp(`(?<![A-Za-z0-9])(?:${list.map(escape).join('|')})(?![A-Za-z0-9])`, 'i') : null)
  const found = [...names.keys()].filter((name) => name.length >= 3 && /[A-Za-z]/.test(name) && !PUBLIC_WORDS.has(name.toLowerCase()))
  const kinds = new Map(found.map((name) => [name.toLowerCase(), names.get(name)]))
  return { numbers, small, terms: asWords(terms), termCount: terms.length, names: asWords(found), kinds, nameCount: found.length }
}

/** Where a number reads as money: an amount field, after RM, or written with sen. Elsewhere a small one is just a number. */
const AS_RINGGIT = [
  /(?:_rm|amount|amounts\.\w+|balance|price|total)["'\]]?\s*[:=]\s*["']?(\d[\d_,]*(?:\.\d+)?)/gi,
  /\bRM\s?(\d[\d,]*(?:\.\d+)?)/g,
  /(?<![\w.])(\d[\d,]*\.\d{2})(?![\w]|\.\d)/g,
]
const AS_SEN = /_sen["'\]]?\s*[:=]\s*(\d[\d_]*)/gi

function hasSmallFigure(line, small) {
  const clean = (text) => Number(text.replace(/[,_]/g, ''))
  return (
    AS_RINGGIT.some((shape) => [...line.matchAll(shape)].some((m) => small.has(Math.round(clean(m[1]) * 100)))) ||
    [...line.matchAll(AS_SEN)].some((m) => small.has(clean(m[1])))
  )
}

const mine = privateValues()
const problems = []

// Without the data there is nothing to compare against, so a named folder that is missing or empty
// (a synced folder that has not arrived yet) must stop the commit, not quietly weaken the check.
const NOTHING_OF_YOURS = mine.numbers.size === 0 && mine.small.size === 0 && mine.termCount === 0 && mine.nameCount === 0
if (NAMED && NOTHING_OF_YOURS) {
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
const nameProblem = (kind) => `${kind ?? 'a name from your data folder'} (a public brand goes in .githooks/allowed-terms.txt; anything else comes out of the text)`

function scanText(label, text, { lockfile = false } = {}) {
  if (lockfile) return // generated from the registry: version numbers and hashes only
  text.split('\n').forEach((line, i) => {
    const at = `${label}:${i + 1}`
    for (const [pattern, what] of PATTERNS) if (pattern.test(line)) problems.push(`${at}  ${what}`)
    if (hasCardNumber(line)) problems.push(`${at}  looks like a payment card number`)
    if (mine.terms?.test(line)) problems.push(`${at}  a term from private-terms.txt`)
    const named = mine.names?.exec(line)
    if (named) problems.push(`${at}  ${nameProblem(mine.kinds.get(named[0].toLowerCase()))}`)
    for (const [match] of line.replace(PORT, '$1').matchAll(NUMBER)) {
      if (mine.numbers.has(Number(match.replaceAll(',', '')))) problems.push(`${at}  ${FIGURE}`)
    }
    if (hasSmallFigure(line, mine.small)) problems.push(`${at}  ${FIGURE}`)
  })
}

function scanFile(path, read, label = path) {
  const reason = pathProblem(path)
  if (reason) return void problems.push(`${label}  ${reason}`)
  if (IMAGE.test(path)) return
  scanText(label, read(), { lockfile: path === 'package-lock.json' })
}

/** Dependabot signs its commits with GitHub's public support address. Only that exact line is let through. */
const BOT_SIGN_OFF = /^Signed-off-by: dependabot\[bot\] <support@github\.com>$/gm

/** Every file and message in the given commits, including content later removed. */
function scanCommits(range) {
  for (const sha of git('rev-list', ...range).split('\n').filter(Boolean)) {
    const short = sha.slice(0, 7)
    scanText(`commit ${short} message`, git('log', '-1', '--format=%B', sha).replace(/^Co-Authored-By:.*$/gim, '').replace(BOT_SIGN_OFF, ''))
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
  console.log(`Clean. Checked against ${mine.numbers.size + mine.small.size} private figures, ${mine.nameCount} names and ${mine.termCount} private terms.`)
}

// Said in every mode: a machine without your data (a cloud session, a fresh clone) must not look as if it checked.
if (NOTHING_OF_YOURS) console.error('Warning: nothing of yours to compare against, so only file types and patterns were checked. Is the data folder where the guard looks (data/ or MAIN_QUEST_DATA)?')
