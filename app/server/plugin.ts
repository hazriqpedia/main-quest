import { join } from 'node:path'
import type { Plugin } from 'vite'
import { noteNudge } from '../../core/nudge.ts'
import { dataPaths } from '../../core/paths.ts'
import { nextAsk } from '../../domains/life/goal-track.ts'
import { runDemo } from '../../domains/money/demo.ts'
import { loadMonths } from './dashboardData.ts'
import { applyRolloverFiles, readRollover } from './rollover.ts'
import { readYear } from './yearData.ts'
import { readMoneyYear, saveMoneyYear } from './moneyYear.ts'
import { importHealth } from '../../domains/life/health-import.ts'
import { readHome } from './home.ts'
import { lookDeeper } from './loanLook.ts'
import { isMonth } from '../../core/month.ts'
import { loanScan } from '../../domains/money/loan-scan-file.ts'
import { statementsOf } from '../../domains/money/statement-file.ts'
import { applyProposal, ask, listConversations, readConversation, removeConversation } from './assist.ts'
import {
  RequestError,
  monthStates,
  readRecords,
  belanjaAddedOn,
  saveBelanjaByHand,
  saveStatement,
  removeStatement,
  saveShops,
  saveLog,
  saveProfile,
  saveSetup,
  summarise,
} from './records.ts'
import { readLife, saveLife } from './life.ts'
import { loadAbout, readSavings, saveAbout, saveAccounts } from './savings.ts'
import { closeMonth, previewCredit, previewStatement, readCreditReports, readStatementFacts, readStatements, refresh } from './refresh.ts'
import { applySync, syncMonth } from './belanjaSync.ts'
import { readTax, saveTax } from './tax.ts'
import { readCoffee, removeBag, saveBag, saveCafes, saveCoffeeSettings } from './coffee.ts'
import { readThings, saveThings } from './things.ts'
import { readSplitPage, removeSplit, saveSplit } from './splits.ts'
import { readCredit, removeCreditPdf, saveCredit, saveCreditPdf } from './credit.ts'
import { markChecked } from './checked.ts'
import { answerSuggestion } from './suggestions.ts'
import { decideReceipt, readReceiptsFor } from './receipts.ts'
import { saveEvents } from './events.ts'
import { readPlanReal } from './plan.ts'
import { checkRead, checkWrite } from './security.ts'

const DEMO = join(import.meta.dirname, '..', '..', '.demo')
const MB = 2 ** 20
const MAX_BODY = 2 * MB
/** A bank statement sent as text is about a third larger than the file. */
const MAX_STATEMENT = 15 * MB
let importing = false
/** One answer at a time: each one uses your Claude plan. */
let answering = false

/** Leaves the day the weekly notification may come, if it is on. A failure there never costs the page. */
function tellNudge(paths: ReturnType<typeof dataPaths>, life: ReturnType<typeof readLife>) {
  try {
    noteNudge(nextAsk(life.tracks, life.body_track.weight), paths.base)
  } catch {
    // The notification is a help, not a record.
  }
}

async function readBody(request: AsyncIterable<unknown>, limit = MAX_BODY): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    size += (chunk as Buffer).length
    if (size > limit) throw new RequestError(413, 'That file is too large.')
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
 *   GET  /api/home                 the Dashboard
 *   POST /api/health-import        read the newest export from the folder used last time
 *   GET  /api/assist, GET /api/assist/<id>   conversations
 *   POST /api/assist               a message; answers with one event per line
 *   POST /api/assist-proposal | assist-delete
 *   GET  /api/dashboard            closed months and drafts
 *   GET  /api/year?year=           one year looked back on: money, goals, learning, wins, weight
 *   GET  /api/money-year?year=     one year of buying, with Claude's view of it; PUT answers one thing: {worth: {key, worth_it}} or {note}, version
 *   GET  /api/rollover?year=       what starting the next year would carry over; writes nothing
 *   POST /api/rollover             apply the chosen items: {year, ids}
 *   GET  /api/records?month=       what the screens edit
 *   GET  /api/loan-scan?month=     loans the records show that the list does not; writes nothing
 *   POST /api/loan-look            Claude's second look at the same records: {month}; writes nothing
 *   GET  /api/months               which months are open or closed
 *   GET  /api/savings, PUT /api/accounts
 *   GET  /api/life, PUT /api/life    goals by year, learning, wins
 *   GET  /api/tax?year=, PUT /api/tax?year=   one year's tax records, with what the records could add
 *   GET  /api/credit, PUT /api/credit   the credit reports as figures; PUT /api/credit-pdf attaches one, POST /api/credit-pdf-remove, POST /api/read-credit reads it once
 *   GET  /api/about, PUT /api/about  what the user has told us
 *   PUT  /api/shops                categories the user agreed to
 *   POST /api/refresh              write Claude's view: {kind: money|plan|loans|tax|credit|savings|life|year, month?}
 *   POST /api/statement-preview    a statement as it would be sent to Claude, private parts out: {month, card}; asks nothing. POST /api/credit-preview {date}
 *   POST /api/statement-facts      its dates and instalment table, read on this Mac: {month, card}; asks Claude nothing
 *   POST /api/read-statement       read attached card statements into lines: {month, card?, seen?}
 *   POST /api/close-month          close an ended month, or correct a closed one with a reason
 *   PUT  /api/statement?month=     attach a card statement; POST /api/statement-remove
 *   GET  /api/receipts?month=      bills found in email, waiting to be filed; PUT /api/receipt {id, decision, version}
 *   PUT  /api/check?month=         mark a check on Review as fine, or bring it back: {key, done}
 *   PUT  /api/suggestion?month=    what became of one of last month's suggestions: {title, answer}
 *   GET  /api/splits               bills shared with friends; PUT /api/split {value, version, replace?} saves one, POST /api/split-remove {id, version}
 *   GET  /api/coffee               bags, cups at cafés and the grams in a cup; PUT /api/coffee-bag | coffee-cafes | coffee-settings {value, version}, POST /api/coffee-bag-remove {id, version}
 *   GET  /api/things               what is to be bought and what is owned; PUT /api/things {value, version} saves all of it
 *   GET  /api/plan-real            what was spent by kind in each complete month, for Planning
 *   PUT  /api/events               dated costs typed on Planning: {events, version}; the goals beside them are left as they are
 *   PUT  /api/setup | profile | log | belanja   (log and belanja answer with new totals)
 *   POST /api/belanja-sync         pull a month from Belanja through Claude and say what would change: {month, save_new?}
 *   POST /api/belanja-sync/apply   save what was pulled, once the person has seen it: {month}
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
          checkRead(request.headers)
          if (demo) runDemo(DEMO, { loans: true, life: true, splits: true, coffee: true, things: true })
          const paths = demo ? dataPaths(DEMO) : dataPaths()
          // The invented data ends here, so every page of it is read as of this day.
          const asOf = demo ? new Date(2026, 9, 31, 12) : undefined

          if (route === 'GET /dashboard') {
            return send(200, { source: demo ? 'fixtures' : 'data', ...loadMonths(paths, asOf) })
          }
          if (route === 'GET /year') {
            const year = Number(url.searchParams.get('year'))
            if (!Number.isInteger(year) || year < 1950 || year > 2100) return send(400, { error: 'Give a year, like ?year=2026.' })
            return send(200, readYear(paths, year, asOf))
          }
          if (route === 'GET /money-year') return send(200, readMoneyYear(paths, Number(url.searchParams.get('year')), asOf))
          if (route === 'GET /rollover') {
            const asked = url.searchParams.get('year')
            if (asked !== null && !/^\d{4}$/.test(asked)) return send(400, { error: 'Give a year, like ?year=2026.' })
            return send(200, readRollover(paths, asked ? Number(asked) : undefined, asOf))
          }
          if (route === 'GET /home') return send(200, readHome(paths, asOf))
          if (route === 'GET /assist') return send(200, { conversations: demo ? [] : listConversations(paths) })
          if (request.method === 'GET' && url.pathname.startsWith('/assist/')) {
            return send(200, readConversation(paths, url.pathname.slice('/assist/'.length)))
          }
          if (route === 'GET /records') return send(200, readRecords(paths, month))
          if (route === 'GET /plan-real') return send(200, readPlanReal(paths))
          if (route === 'GET /loan-scan') {
            if (!isMonth(month)) return send(400, { error: 'Give a month, like ?month=2026-11.' })
            return send(200, loanScan(paths, month))
          }
          if (route === 'GET /months') return send(200, monthStates(paths))
          if (route === 'GET /savings') return send(200, readSavings(paths, asOf))
          if (route === 'GET /about') return send(200, loadAbout(paths))
          if (route === 'GET /life') {
            const life = readLife(paths, asOf)
            if (!demo) tellNudge(paths, life)
            return send(200, life)
          }
          if (route === 'GET /credit') return send(200, readCredit(paths, asOf))
          if (route === 'GET /tax') return send(200, readTax(paths, Number(url.searchParams.get('year')), asOf))
          if (route === 'GET /splits') return send(200, readSplitPage(paths))
          if (route === 'GET /coffee') return send(200, readCoffee(paths))
          if (route === 'GET /things') return send(200, readThings(paths))
          if (route === 'GET /receipts') return send(200, readReceiptsFor(paths, month))

          if (request.method === 'GET') return send(404, { error: 'No such address.' })
          checkWrite(request.headers)
          if (demo) return send(403, { error: 'Invented data cannot be changed.' })
          const body = await readBody(request, route === 'PUT /statement' || route === 'PUT /credit-pdf' ? MAX_STATEMENT : MAX_BODY)

          if (route === 'POST /health-import') {
            // Takes no path from the browser: only the folder already used.
            if (importing) return send(409, { error: 'Already reading the export.' })
            importing = true
            try {
              await importHealth(paths)
            } finally {
              importing = false
            }
            return send(200, readHome(paths))
          }
          if (route === 'POST /assist') {
            if (answering) return send(409, { error: 'Claude is still answering another message.' })
            answering = true
            // Closing the page or pressing Stop ends Claude too.
            const stop = new AbortController()
            response.on('close', () => stop.abort())
            try {
              await ask(
                paths,
                body,
                (event) => {
                  if (response.destroyed) return
                  if (!response.headersSent) {
                    response.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' })
                  }
                  response.write(`${JSON.stringify(event)}\n`)
                },
                stop.signal,
              )
            } finally {
              answering = false
            }
            return void response.end()
          }
          if (route === 'POST /refresh') {
            // Shares the chat's one-at-a-time rule: both use Claude.
            if (answering) return send(409, { error: 'Claude is still working on something else.' })
            answering = true
            const stop = new AbortController()
            response.on('close', () => stop.abort())
            try {
              return send(200, await refresh(paths, body, stop.signal))
            } finally {
              answering = false
            }
          }
          if (route === 'POST /belanja-sync') {
            // Claude fetches the month from Belanja; it shares the one-at-a-time rule with the chat and the refresh buttons.
            if (answering) return send(409, { error: 'Claude is still working on something else.' })
            answering = true
            const stop = new AbortController()
            response.on('close', () => stop.abort())
            try {
              return send(200, await syncMonth(paths, body, stop.signal))
            } finally {
              answering = false
            }
          }
          if (route === 'POST /belanja-sync/apply') return send(200, applySync(paths, body))
          if (route === 'POST /statement-preview' || route === 'POST /credit-preview') {
            // Read on this Mac only. Asked with a POST so that no other page can fetch it.
            const stop = new AbortController()
            response.on('close', () => stop.abort())
            return send(200, await (url.pathname === '/statement-preview' ? previewStatement : previewCredit)(paths, body, stop.signal))
          }
          if (route === 'POST /statement-facts') {
            const stop = new AbortController()
            response.on('close', () => stop.abort())
            return send(200, await readStatementFacts(paths, body, stop.signal))
          }
          if (route === 'POST /read-statement') {
            if (answering) return send(409, { error: 'Claude is still working on something else.' })
            answering = true
            const stop = new AbortController()
            response.on('close', () => stop.abort())
            try {
              return send(200, await readStatements(paths, body, stop.signal))
            } finally {
              answering = false
            }
          }
          if (route === 'POST /loan-look') {
            if (answering) return send(409, { error: 'Claude is still working on something else.' })
            answering = true
            const stop = new AbortController()
            response.on('close', () => stop.abort())
            try {
              return send(200, await lookDeeper(paths, body, stop.signal))
            } finally {
              answering = false
            }
          }
          if (route === 'POST /read-credit') {
            if (answering) return send(409, { error: 'Claude is still working on something else.' })
            answering = true
            const stop = new AbortController()
            response.on('close', () => stop.abort())
            try {
              await readCreditReports(paths, body, stop.signal)
              return send(200, readCredit(paths))
            } finally {
              answering = false
            }
          }
          if (route === 'PUT /credit') {
            saveCredit(paths, body.value, body.version)
            return send(200, readCredit(paths))
          }
          if (route === 'PUT /credit-pdf') {
            saveCreditPdf(paths, body.date, body.pdf)
            return send(200, readCredit(paths))
          }
          if (route === 'POST /credit-pdf-remove') {
            removeCreditPdf(paths, body.date)
            return send(200, readCredit(paths))
          }
          if (route === 'POST /close-month') return send(200, closeMonth(paths, body))
          if (route === 'POST /assist-proposal') return send(200, applyProposal(paths, body))
          if (route === 'POST /assist-delete') {
            removeConversation(paths, String(body.id))
            return send(200, { conversations: listConversations(paths) })
          }
          if (route === 'PUT /setup') {
            const version = saveSetup(paths, body.value, body.version)
            // The screen asks for the plan of the month it is showing.
            // `readRecords` also refuses a month that is not one.
            const seen = month ? readRecords(paths, month) : null
            return send(200, { version, plan: seen?.plan ?? null, planView: seen?.planView ?? null, loans: seen?.loans ?? null, loansView: seen?.loansView ?? null })
          }
          if (route === 'PUT /events') return send(200, saveEvents(paths, body.events, body.version))
          if (route === 'PUT /shops') {
            return send(200, { version: saveShops(paths, body.value, body.version) })
          }
          if (route === 'POST /rollover') return send(200, applyRolloverFiles(paths, body))
          if (route === 'PUT /life') {
            saveLife(paths, body.value, body.version)
            const life = readLife(paths)
            tellNudge(paths, life)
            return send(200, life)
          }
          if (route === 'PUT /tax') {
            const year = Number(url.searchParams.get('year'))
            saveTax(paths, year, body.value, body.version)
            return send(200, readTax(paths, year))
          }
          if (route === 'PUT /money-year') {
            const year = Number(url.searchParams.get('year'))
            saveMoneyYear(paths, year, body)
            return send(200, readMoneyYear(paths, year))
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
          if (route === 'PUT /statement') {
            saveStatement(paths, month, body.card, body.pdf)
            return send(200, { statements: statementsOf(paths, month) })
          }
          if (route === 'PUT /suggestion') return send(200, answerSuggestion(paths, month, body))
          if (route === 'PUT /check') return send(200, markChecked(paths, month, body))
          if (route === 'PUT /split') return send(200, saveSplit(paths, body))
          if (route === 'POST /split-remove') return send(200, removeSplit(paths, body))
          if (route === 'PUT /things') return send(200, saveThings(paths, body))
          if (route === 'PUT /coffee-bag') return send(200, saveBag(paths, body))
          if (route === 'POST /coffee-bag-remove') return send(200, removeBag(paths, body))
          if (route === 'PUT /coffee-cafes') return send(200, saveCafes(paths, body))
          if (route === 'PUT /coffee-settings') return send(200, saveCoffeeSettings(paths, body))
          if (route === 'PUT /receipt') return send(200, decideReceipt(paths, body))
          if (route === 'POST /statement-remove') {
            removeStatement(paths, month, body.card, body.for_good === true)
            return send(200, { statements: statementsOf(paths, month) })
          }
          if (route === 'PUT /belanja') {
            const rows = saveBelanjaByHand(paths, month, body.csv, body.correcting === true)
            return send(200, { rows, added_on: belanjaAddedOn(paths, month), ...summarise(paths, month) })
          }
          return send(404, { error: 'No such address.' })
        } catch (error) {
          const status = error instanceof RequestError ? error.status : 500
          if (response.headersSent) return void response.end()
          send(status, { error: (error as Error).message })
        }
      })
    },
  }
}
