import { join } from 'node:path'
import type { Plugin } from 'vite'
import { dataPaths } from '../../core/paths.ts'
import { runDemo } from '../../domains/money/demo.ts'
import type { DashboardData } from '../shared.ts'
import { loadMonths } from './dashboardData.ts'

const DEMO = join(import.meta.dirname, '..', '..', '.demo')

/**
 * GET /api/dashboard            your data
 * GET /api/dashboard?data=fixtures   invented data, generated into .demo/
 *
 * Registered inside configureServer, so it sits behind Vite's host check.
 */
export function dashboardApi(): Plugin {
  return {
    name: 'main-quest-dashboard-api',
    configureServer(server) {
      server.middlewares.use('/api/dashboard', (request, response) => {
        const send = (status: number, body: unknown) => {
          response.statusCode = status
          response.setHeader('Content-Type', 'application/json')
          response.setHeader('Cache-Control', 'no-store')
          response.end(JSON.stringify(body))
        }
        if (request.method !== 'GET') return send(405, { error: 'The dashboard is read-only.' })

        try {
          const query = new URL(request.url ?? '/', 'http://localhost').searchParams
          const source = query.get('data') === 'fixtures' ? 'fixtures' : 'data'
          if (source === 'fixtures') runDemo(DEMO)
          const paths = source === 'fixtures' ? dataPaths(DEMO) : dataPaths()
          send(200, { source, ...loadMonths(paths) } satisfies DashboardData)
        } catch (error) {
          send(500, { error: (error as Error).message })
        }
      })
    },
  }
}
