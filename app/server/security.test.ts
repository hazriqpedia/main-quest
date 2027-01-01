/**
 * The locks on the real server: started with the app's own config, on invented data, and asked over
 * localhost the way another website or computer would. Rules tested alone say nothing if nobody calls them.
 */
// eslint-disable-next-line no-restricted-imports -- localhost only, to knock on this app's own door
import { request, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net' // eslint-disable-line no-restricted-imports -- a type only
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, resolveConfig, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { assertReadOnly, textOnlyArgs } from './assist.ts'
import { SECURITY_HEADERS } from './security.ts'

const configFile = join(import.meta.dirname, '..', 'vite.config.ts')
let root: string
let server: ViteDevServer
let port: number
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'main-quest-locks-'))
  cpSync(join(import.meta.dirname, '..', '..', 'fixtures', 'data'), join(root, 'records'), { recursive: true })
  writeFileSync(join(root, 'records', 'life.json'), JSON.stringify({ schema_version: 1, goals: [{ id: 'a', year: 2026, title: 'Invented', area: 'home', done: false }], happened: [] }))
  vi.stubEnv('MAIN_QUEST_DATA', join(root, 'records'))
  server = await createServer({ configFile, cacheDir: join(root, 'cache'), logLevel: 'silent', optimizeDeps: { noDiscovery: true, include: [] }, server: { port: 0, strictPort: false, hmr: false, watch: null } })
  await server.listen()
  port = (server.httpServer!.address() as AddressInfo).port
}, 30_000)
afterAll(async () => {
  await server?.close()
  vi.unstubAllEnvs()
  rmSync(root, { recursive: true, force: true })
})

const call = (method: string, path: string, headers: Record<string, string> = {}, body?: string) =>
  new Promise<{ status: number; headers: IncomingHttpHeaders; text: string }>((resolve, reject) => {
    const sent = request({ host: 'localhost', port, method, path, headers }, (answer) => {
      let text = ''
      answer.on('data', (chunk) => (text += chunk))
      answer.on('end', () => resolve({ status: answer.statusCode!, headers: answer.headers, text }))
    })
    sent.on('error', reject)
    sent.end(body)
  })
const own = () => ({ origin: `http://localhost:${port}`, 'content-type': 'application/json' })
const lifeFile = () => readFileSync(join(root, 'records', 'life.json'), 'utf8')

describe('reading the records', () => {
  it('is for the app itself', async () => {
    expect((await call('GET', '/api/months')).status).toBe(200)
    expect((await call('GET', '/api/months', { 'sec-fetch-site': 'same-origin' })).status).toBe(200)
  })

  it.each([
    ['another website', { origin: 'https://example.com', 'sec-fetch-site': 'cross-site' }],
    ['another app on this Mac', { 'sec-fetch-site': 'same-site' }],
    ['a page with no name', { origin: 'null' }],
  ])('is refused to %s, with nothing of the records in the answer', async (_, headers) => {
    for (const path of ['/api/months', '/api/life', '/api/home', '/api/savings']) {
      const answer = await call('GET', path, headers)
      expect(answer.status).toBe(403)
      expect(Object.keys(JSON.parse(answer.text))).toEqual(['error'])
    }
  })

  it('is refused to another name pointed at this computer', async () => {
    const answer = await call('GET', '/api/life', { host: 'evil.example' })
    expect(answer.status).toBe(403)
    expect(answer.text).not.toContain('goals')
  })

  it('never lets another page read an answer', async () => {
    // Vite by itself would allow any page on localhost.
    for (const origin of ['https://example.com', 'http://localhost:5173']) for (const method of ['GET', 'OPTIONS']) {
      const answer = await call(method, '/api/months', { origin, 'access-control-request-method': 'PUT' })
      expect(answer.headers['access-control-allow-origin']).toBeUndefined()
    }
  })

  it('never serves a record as a file', async () => {
    expect(server.config.server.fs.deny).toContain(`${join(root, 'records')}/**`)
    for (const path of [`/@fs${join(root, 'records', 'accounts.json')}`, `/@fs${join(root, 'records', 'accounts.json')}?raw`, `/@fs${join(root, 'records', 'accounts.json')}?import&raw`, '/../.env', '/@fs/etc/passwd']) {
      const answer = await call('GET', path)
      expect(answer.text).not.toMatch(/"accounts"|MAIN_QUEST_DATA=|root:/)
    }
  })
})

describe('changing the records', () => {
  const put = (headers: Record<string, string>) => call('PUT', '/api/life', headers, JSON.stringify({ value: { schema_version: 1, goals: [], happened: [] }, version: null }))

  it('is refused from anywhere else, or when it is not JSON, and changes nothing', async () => {
    const before = lifeFile()
    expect((await put({ 'content-type': 'application/json' })).status).toBe(403)
    expect((await put({ ...own(), origin: 'https://example.com' })).status).toBe(403)
    expect((await put({ ...own(), origin: 'http://localhost:5173' })).status).toBe(403)
    expect((await put({ ...own(), 'content-type': 'text/plain' })).status).toBe(415)
    expect(lifeFile()).toBe(before)
  })

  it('reaches the save service from the app itself, which refuses a stale copy', async () => {
    const before = lifeFile()
    expect((await put(own())).status).toBe(409)
    expect(lifeFile()).toBe(before)
  })

  it('checks every address that writes, also one added later', async () => {
    const source = readFileSync(join(import.meta.dirname, 'plugin.ts'), 'utf8')
    const routes = [...source.matchAll(/route === '(PUT|POST) (\/[a-z-/]+)'/g)].map((m) => [m[1]!, m[2]!] as const)
    expect(routes.length).toBeGreaterThan(25)
    for (const [method, path] of routes) expect([path, (await call(method, `/api${path}`, { 'content-type': 'application/json' }, '{}')).status]).toEqual([path, 403])
  })
})

describe('the page and where it runs', () => {
  it('sends the headers that keep it from calling out', async () => {
    const page = await call('GET', '/', { accept: 'text/html' })
    expect(page.status).toBe(200)
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(page.headers[name.toLowerCase()]).toBe(value)
    expect(SECURITY_HEADERS['Content-Security-Policy']).not.toMatch(/https?:|\*(?!;|$)(?!')/)
  })

  it('will not start where others on the network could reach it', async () => {
    for (const host of [true, '0.0.0.0', '192.168.1.5']) await expect(resolveConfig({ configFile, logLevel: 'silent', server: { host } }, 'serve')).rejects.toThrow(/this computer only/)
  })
})

describe('a Claude run that is only given text', () => {
  it('asks for no tools, settings, servers or saved session', () => {
    const args = textOnlyArgs('Invented.')
    expect(args[args.indexOf('--tools') + 1]).toBe('')
    for (const flag of ['--restricted', '--safe-mode', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands']) expect(args).toContain(flag)
    expect(args[args.indexOf('--permission-prompts') + 1]).toBe('none')
    expect(args.join(' ')).not.toMatch(/dangerously|bypass|--mcp-config |--add-dir/)
  })

  it('is stopped when it starts with any tool or any connected service', () => {
    expect(() => assertReadOnly({ tools: [], mcp_servers: [] }, [])).not.toThrow()
    expect(() => assertReadOnly({ tools: ['Read'] }, [])).toThrow()
    expect(() => assertReadOnly({ tools: ['Read'], mcp_servers: [{ name: 'invented' }] })).toThrow()
  })
})
