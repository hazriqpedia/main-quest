// Opens every screen in a real browser and fails if one is blank or logs an error. Tests, lint and
// typecheck run in Node, where a screen that cannot load in a browser still passes them.
// Invented data in a temp folder, its own port: the real data and a running dev server are not touched.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'
import { runDemo } from '../domains/money/demo.ts'

const repo = join(import.meta.dirname, '..')

const chrome = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((path) => path && existsSync(path))

if (!chrome) {
  console.warn('screens: SKIPPED, no Chrome here (set CHROME_PATH). Run npm run check:screens on your own machine.')
  process.exit(0)
}

/** The router's own list, so a new page is opened without anyone remembering to add it here. */
const listed = /const PAGES: string\[\] = \[([^\]]*)\]/.exec(readFileSync(join(repo, 'app', 'src', 'App.tsx'), 'utf8'))
if (!listed) throw new Error('screens: cannot find PAGES in app/src/App.tsx; update scripts/screens.mjs.')
const pages = [...listed[1].matchAll(/'([^']+)'/g)].map((found) => found[1])
// Also a few addresses inside the invented months, where there is more to draw.
const routes = ['', ...pages, 'month/2026-10', 'review/2026-10', 'review/2026-11', 'review/2027-03', 'life/2026', 'life/2025', 'life/goals/2027', 'tax/2026', 'split/demo-dinner', 'split/demo-beach', 'coffee/b-demo-open', 'coffee/b-demo-new', 'life/things/t-demo-phones', 'life/things/t-demo-monitor']

const temp = mkdtempSync(join(tmpdir(), 'main-quest-screens-'))
const data = join(temp, 'data')
runDemo(data, { loans: true, life: true, splits: true, coffee: true, things: true })
process.env.MAIN_QUEST_DATA = data

const server = await createServer({
  configFile: join(repo, 'app', 'vite.config.ts'),
  cacheDir: join(repo, 'node_modules', '.vite-screens'),
  logLevel: 'silent',
  server: { port: 0, strictPort: false, hmr: false, watch: null },
})
await server.listen()
const origin = `http://localhost:${server.httpServer.address().port}`

// Chrome is driven over a pipe: nothing listens for a debugger, and no package is needed.
const browser = spawn(
  chrome,
  ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${join(temp, 'chrome')}`, '--no-first-run', '--disable-background-networking'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
)
const [, , , toBrowser, fromBrowser] = browser.stdio

const waiting = new Map()
let onEvent = () => {}
let nextId = 0
let buffer = ''
fromBrowser.setEncoding('utf8')
fromBrowser.on('data', (chunk) => {
  const parts = (buffer + chunk).split('\0')
  buffer = parts.pop()
  for (const part of parts) {
    const message = JSON.parse(part)
    if (message.id === undefined) onEvent(message)
    else waiting.get(message.id)?.(message)
  }
})

function send(method, params = {}, sessionId) {
  const id = ++nextId
  toBrowser.write(`${JSON.stringify({ id, method, params, sessionId })}\0`)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`screens: the browser did not answer ${method}.`)), 20_000)
    waiting.set(id, (message) => {
      clearTimeout(timer)
      waiting.delete(id)
      if (message.error) reject(new Error(`screens: ${method}: ${message.error.message}`))
      else resolve(message.result)
    })
  })
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const broken = []

try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const page = (method, params) => send(method, params, sessionId)
  for (const domain of ['Runtime', 'Log', 'Network']) await page(`${domain}.enable`)

  for (const route of routes) {
    const errors = []
    const pending = new Set()
    let quietSince = Date.now()
    onEvent = ({ method, params }) => {
      if (method === 'Runtime.exceptionThrown') {
        const { exception, text } = params.exceptionDetails
        errors.push(exception?.description ?? text)
      } else if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
        errors.push(params.args.map((arg) => arg.value ?? arg.description).join(' '))
      } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
        errors.push(`${params.entry.text} ${params.entry.url ?? ''}`)
      } else if (method === 'Network.requestWillBeSent') {
        pending.add(params.requestId)
      } else if (method === 'Network.loadingFinished' || method === 'Network.loadingFailed') {
        pending.delete(params.requestId)
      } else return
      quietSince = Date.now()
    }

    // From a blank page each time: moving between #/ addresses alone would not reload the app.
    await page('Page.navigate', { url: 'about:blank' })
    await sleep(50)
    pending.clear()
    errors.length = 0
    await page('Page.navigate', { url: `${origin}/#/${route}` })

    let shown = false
    for (const started = Date.now(); Date.now() - started < 20_000; ) {
      await sleep(100)
      if (errors.length === 0 && (pending.size > 0 || Date.now() - quietSince < 400)) continue
      const { result } = await page('Runtime.evaluate', {
        expression: "document.getElementById('root')?.innerText.trim().length > 0",
      })
      shown = result.value === true
      if (shown || errors.length > 0) break
    }
    if (!shown) errors.unshift('the screen is blank')
    if (errors.length > 0) broken.push({ route, errors })
  }
} finally {
  browser.kill()
  await server.close()
  rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
}

if (broken.length > 0) {
  console.error(`screens: ${broken.length} of ${routes.length} failed in the browser.`)
  for (const { route, errors } of broken.slice(0, 3)) {
    console.error(`  #/${route}`)
    for (const error of errors.slice(0, 3)) console.error(`    ${String(error).split('\n')[0].slice(0, 200)}`)
  }
  process.exit(1)
}
console.log(`screens: all ${routes.length} load.`)
process.exit(0)
