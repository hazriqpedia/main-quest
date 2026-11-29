import { join } from 'node:path'
import type { Plugin } from 'vite'
import { dataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { loadMonths } from './dashboardData.ts'
import {
  RequestError,
  monthStates,
  planOf,
  readRecords,
  saveBelanja,
  saveShops,
  saveLog,
  saveProfile,
  saveSetup,
  summarise,
} from './records.ts'
import { readLife, saveLife } from './life.ts'
import { loadAbout, readSavings, saveAbout, saveAccounts } from './savings.ts'
import { checkWrite } from './security.ts'

const DEMO = join(import.meta.dirname, '..', '..', '.demo')
const MAX_BODY = 2 * 1024 * 1024

async function readBody(request: AsyncIterable<unknown>): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    size += (chunk as Buffer).length
    if (size > MAX_BODY) throw new RequestError(413, 'That file is too large.')
    chunks.push(chunk as Buffer)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
  } catch {
    throw new RequestError(400, 'The request was not valid JSON.')
  }
}

/**
 * The local API. `?data=fixtures` serves invented data and refuses every write.
 *
 *   GET  /api/dashboard            closed months and drafts
 *   GET  /api/records?month=       what the screens edit
 *   GET  /api/months               which months are open or closed
 *   GET  /api/savings, PUT /api/accounts
 *   GET  /api/life, PUT /api/life    goals by year, learning, wins
 *   GET  /api/about, PUT /api/about  what the user has told us
 *   PUT  /api/shops                categories the user agreed to
 *   PUT  /api/setup | profile | log | belanja   (log and belanja answer with new totals)
 *
 * Registered inside configureServer, so it sits behind Vite's host check.
 */
export function localApi(): Plugin {
  return {
    name: 'main-quest-api',
    configureServer(server) {
      server.middlewares.use('/api', async (request, response) => {
        const send = (status: number, body: unknown) => {
          response.statusCode = status
          response.setHeader('Content-Type', 'application/json')
          response.setHeader('Cache-Control', 'no-store')
          response.end(JSON.stringify(body))
        }

        try {
          const url = new URL(request.url ?? '/', 'http://localhost')
          const demo = url.searchParams.get('data') === 'fixtures'
          const month = url.searchParams.get('month') ?? ''
          const route = `${request.method} ${url.pathname}`
          if (demo) runDemo(DEMO)
          const paths = demo ? dataPaths(DEMO) : dataPaths()

          if (route === 'GET /dashboard') {
            return send(200, { source: demo ? 'fixtures' : 'data', ...loadMonths(paths) })
          }
          if (route === 'GET /records') return send(200, readRecords(paths, month))
          if (route === 'GET /months') return send(200, monthStates(paths))
          if (route === 'GET /savings') return send(200, readSavings(paths))
          if (route === 'GET /about') return send(200, loadAbout(paths))
          if (route === 'GET /life') return send(200, readLife(paths))

          if (request.method === 'GET') return send(404, { error: 'No such address.' })
          checkWrite(request.headers)
          if (demo) return send(403, { error: 'Invented data cannot be changed.' })
          const body = await readBody(request)

          if (route === 'PUT /setup') {
            const version = saveSetup(paths, body.value, body.version)
            // The screen asks for the plan of the month it is showing.
            return send(200, { version, plan: month ? (readRecords(paths, month), planOf(paths, month)) : null })
          }
          if (route === 'PUT /shops') {
            return send(200, { version: saveShops(paths, body.value, body.version) })
          }
          if (route === 'PUT /life') {
            saveLife(paths, body.value, body.version)
            return send(200, readLife(paths))
          }
          if (route === 'PUT /about') {
            saveAbout(paths, body.value, body.version)
            return send(200, loadAbout(paths))
          }
          if (route === 'PUT /accounts') {
            saveAccounts(paths, body.value, body.version)
            return send(200, readSavings(paths))
          }
          if (route === 'PUT /profile') {
            return send(200, { version: saveProfile(paths, body.value, body.version) })
          }
          if (route === 'PUT /log') {
            const version = saveLog(paths, month, body.value, body.version, body.correcting === true)
            return send(200, { version, ...summarise(paths, month) })
          }
          if (route === 'PUT /belanja') {
            const rows = saveBelanja(paths, month, body.csv, body.correcting === true)
            return send(200, { rows, ...summarise(paths, month) })
          }
          return send(404, { error: 'No such address.' })
        } catch (error) {
          const status = error instanceof RequestError ? error.status : 500
          send(status, { error: (error as Error).message })
        }
      })
    },
  }
}
