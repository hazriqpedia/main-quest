import { useCallback, useEffect, useState } from 'react'
import { addMonths, isMonth } from '../../core/month.ts'
import type { MonthStates } from '../shared.ts'
import { api, demo } from './api.ts'
import { Icon } from './components/icons.tsx'
import { RunBar } from './components/RunBar.tsx'
import { MonthPicker } from './components/MonthPicker.tsx'
import { today } from './form.ts'
import { monthLabel } from './format.ts'
import { useToday } from './useToday.ts'
import { About } from './pages/About.tsx'
import { Assist } from './pages/Assist.tsx'
import { Coffee } from './pages/Coffee.tsx'
import { Things } from './pages/Things.tsx'
import { Dashboard } from './pages/Dashboard.tsx'
import { Life } from './pages/Life.tsx'
import { LifeYear } from './pages/LifeYear.tsx'
import { Loans } from './pages/Loans.tsx'
import { Planning } from './pages/Planning.tsx'
import { Review } from './pages/Review.tsx'
import { Rollover } from './pages/Rollover.tsx'
import { Savings } from './pages/Savings.tsx'
import { MoneyYear } from './pages/MoneyYear.tsx'
import { Tax } from './pages/Tax.tsx'
import { Credit } from './pages/Credit.tsx'
import { Setup } from './pages/Setup.tsx'
import { Split } from './pages/Split.tsx'
import { MonthForm } from './pages/ThisMonth.tsx'

/** The second row: the pages within each area. */
const LIFE = [
  ['life', 'Year'],
  ['life/goals', 'Goals'],
  ['life/career', 'Career'],
  ['life/health', 'Health'],
  ['life/things', 'Things'],
] as const
const FINANCE = [
  ['month', 'This month'],
  ['planning', 'Planning'],
  ['savings', 'Savings'],
  ['loans', 'Loans'],
  ['tax', 'Tax'],
  ['credit', 'Credit'],
  ['money-year', 'Year'],
] as const
type Page = 'home' | (typeof LIFE)[number][0] | (typeof FINANCE)[number][0] | 'review' | 'rollover' | 'split' | 'coffee' | 'ask' | 'setup' | 'about'
const PAGES: string[] = ['life', 'life/goals', 'life/career', 'life/health', 'life/things', 'month', 'planning', 'review', 'rollover', 'savings', 'loans', 'tax', 'credit', 'money-year', 'split', 'coffee', 'ask', 'setup', 'about']

/** The invented data runs to October 2026. */
const DEMO_DAY = '2026-10-31'

/** Where a page moved to, so an old link or bookmark still opens it. */
const MOVED: Record<string, string> = { year: 'life', career: 'life/career', health: 'life/health' }
/** Pages that show one year, named in the address. */
const YEARLY: string[] = ['life', 'life/goals', 'tax', 'money-year']

/**
 * #/ (Dashboard), #/life, #/life/2026, #/life/goals, #/life/goals/2027, #/life/career, #/life/health, #/life/things, #/life/things/<id>,
 * #/month/2026-11, #/planning, #/review/2026-11, #/rollover, #/savings, #/loans, #/tax, #/tax/2026, #/credit,
 * #/money-year/2026, #/split, #/split/<bill>, #/coffee, #/coffee/<bag>, #/ask, #/setup, #/about
 */
function readHash(): { page: Page; month: string | undefined; year: number | undefined; bill: string | undefined; coffee: string | undefined; thing: string | undefined } {
  const parts = window.location.hash.replace(/^#\/?/, '').split('/')
  const nested = parts.slice(0, 2).join('/')
  const page = parts.length > 1 && PAGES.includes(nested) ? nested : (parts[0] ?? '')
  const rest = parts[page.includes('/') ? 2 : 1]
  const year = rest && /^\d{4}$/.test(rest) ? Number(rest) : undefined
  // A year still to come has goals to plan, and nothing to look back on.
  const to = MOVED[page] ?? (page === 'life' && year !== undefined && year > Number(today().slice(0, 4)) ? 'life/goals' : undefined)
  if (to) {
    window.history.replaceState(null, '', `#/${to}${year === undefined ? '' : `/${year}`}`)
    return readHash()
  }
  return {
    page: PAGES.includes(page) ? (page as Page) : 'home',
    month: rest && isMonth(rest) ? rest : undefined,
    year: YEARLY.includes(page) ? year : undefined,
    bill: page === 'split' && rest ? rest : undefined,
    coffee: page === 'coffee' && rest ? rest : undefined,
    thing: page === 'life/things' && rest ? rest : undefined,
  }
}

export function App() {
  const [route, setRoute] = useState(readHash)
  const real = useToday()
  const now = demo ? DEMO_DAY : real
  const thisMonth = now.slice(0, 7)
  const thisYear = Number(now.slice(0, 4))
  const [states, setStates] = useState<MonthStates>({})
  const month = route.month ?? thisMonth
  const before = addMonths(thisMonth, -1)

  useEffect(() => {
    const update = () => setRoute(readHash())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  const refreshStates = useCallback(() => {
    api<MonthStates>('months').then(setStates).catch(() => undefined)
  }, [])
  useEffect(refreshStates, [refreshStates, month])

  const go = (page: Page, next = month) => {
    window.location.hash = page === 'month' || page === 'review' ? `#/${page}/${next}` : `#/${page}`
  }
  const changeMonth = (next: string) => go(route.page, next)
  const monthly = route.page === 'month' || route.page === 'review'
  // Review has no tab of its own: it is opened from This month.
  const tab = route.page === 'review' ? 'month' : route.page
  const finance = monthly || route.page === 'savings' || route.page === 'planning' || route.page === 'loans' || route.page === 'tax' || route.page === 'credit' || route.page === 'money-year'
  const lifePage = route.page === 'life/goals' ? 'goals' : route.page === 'life/career' ? 'career' : route.page === 'life/health' ? 'health' : null
  // Starting the next year is opened from Life, and leads back to it.
  const lifeArea = Boolean(lifePage) || route.page === 'life' || route.page === 'life/things' || route.page === 'rollover'
  const area = finance ? 'Finance' : lifeArea ? 'Life' : null
  const link = (active: boolean) => (active ? 'text-zinc-100' : 'text-zinc-500 hover:text-zinc-200')

  return (
    // The header height, so side columns and scrolled-to rows clear it.
    <div className="flex min-h-screen flex-col" style={{ '--header': area ? '6.25rem' : '3.5rem' } as React.CSSProperties}>
      <header className="sticky top-0 z-20 border-b border-zinc-800/60 bg-[#09090b]/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <a href="#/" className="flex items-center gap-3">
            <img src="/mark.svg" width={32} height={32} alt="main quest" />
            <img src="/wordmark.svg" width={108} height={14} alt="" className="hidden sm:block" />
          </a>
          <nav aria-label="Main" className="ml-auto flex items-center gap-3 text-sm sm:gap-5">
            <a href="#/" aria-label="Dashboard" aria-current={route.page === 'home' ? 'page' : undefined} className={link(route.page === 'home')}>
              <span className="sm:hidden">Home</span>
              <span className="hidden sm:inline">Dashboard</span>
            </a>
            <a href="#/life" aria-current={lifeArea ? 'page' : undefined} className={link(lifeArea)}>
              Life
            </a>
            <a href={`#/month/${thisMonth}`} aria-current={finance ? 'page' : undefined} className={link(finance)}>
              Finance
            </a>
            <a href="#/split" aria-label="Split a bill" title="Split a bill" aria-current={route.page === 'split' ? 'page' : undefined} className={link(route.page === 'split')}>
              <Icon name="split" size={17} className="text-current" />
            </a>
            <a href="#/coffee" aria-label="Coffee" title="Coffee" aria-current={route.page === 'coffee' ? 'page' : undefined} className={link(route.page === 'coffee')}>
              <Icon name="coffee" size={17} className="text-current" />
            </a>
            <a href="#/ask" aria-label="Ask Claude" title="Ask Claude" aria-current={route.page === 'ask' ? 'page' : undefined} className={link(route.page === 'ask')}>
              <Icon name="ai" size={17} className="text-current" />
            </a>
            <span aria-hidden className="hidden select-none text-zinc-700 sm:inline">|</span>
            <a href="#/setup" aria-label="Setup" title="Setup" aria-current={route.page === 'setup' ? 'page' : undefined} className={link(route.page === 'setup')}>
              <Icon name="about" size={18} className="text-current" />
            </a>
          </nav>
        </div>
        {area && (
          <div className="border-t border-zinc-800/40">
            <div className="mx-auto flex h-11 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
              <nav aria-label={area} className="flex gap-3 whitespace-nowrap text-sm sm:gap-4">
                {(finance ? FINANCE : LIFE).map(([id, label]) => (
                  <a key={id} href={id === 'month' ? `#/${id}/${thisMonth}` : `#/${id}`} aria-current={route.page === id ? 'page' : tab === id ? 'true' : undefined} className={link(tab === id)}>
                    {label}
                  </a>
                ))}
              </nav>
              {monthly && <MonthPicker month={month} thisMonth={thisMonth} states={states} onChange={changeMonth} />}
              {YEARLY.includes(route.page) && <div id="picker-slot" />}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {demo && (
          <p className="mb-4 text-center text-sm text-zinc-500">
            Invented data. Nothing can be saved. <a href="/" className="text-zinc-300 underline">Use yours</a>
          </p>
        )}
        {route.page === 'home' && <Dashboard />}
        {route.page === 'split' && <Split id={route.bill} today={now} />}
        {route.page === 'coffee' && <Coffee at={route.coffee} today={now} />}
        {route.page === 'ask' && <Assist />}
        {route.page === 'life/things' && <Things at={route.thing} today={now} />}
        {route.page === 'setup' && <Setup month={thisMonth} today={now} />}
        {route.page === 'about' && <About />}
        {route.page === 'rollover' && <Rollover />}
        {route.page === 'life' && <LifeYear key={route.year} year={route.year ?? thisYear} />}
        {route.page === 'savings' && <Savings />}
        {route.page === 'loans' && <Loans month={thisMonth} />}
        {route.page === 'credit' && <Credit />}
        {route.page === 'tax' && <Tax key={route.year} year={route.year ?? thisYear} />}
        {route.page === 'money-year' && <MoneyYear key={route.year} year={route.year ?? thisYear} />}
        {route.page === 'planning' && <Planning month={thisMonth} />}
        {lifePage && <Life key={lifePage} page={lifePage} year={route.year} />}
        {route.page === 'review' && (
          <>
            <a href={`#/month/${month}`} className="mb-4 inline-block text-sm text-zinc-400 hover:text-zinc-100">
              ← {monthLabel(month).split(' ')[0]}’s payments
            </a>
            <Review key={month} month={month} />
          </>
        )}
        {route.page === 'month' && month === thisMonth && states[before] === 'open' && (
          <p className="mb-4 text-sm text-zinc-400">
            {monthLabel(before)} is still open. <a href={`#/month/${before}`} className="text-zinc-200 underline decoration-zinc-600 underline-offset-4 hover:text-zinc-100">Finish it</a>
          </p>
        )}
        {route.page === 'month' && <MonthForm key={month} month={month} today={now} onSaved={refreshStates} />}
      </main>

      <RunBar />
      <footer className="shrink-0 py-6 text-center text-xs font-medium text-zinc-600">Made with &lt;3 in KL by @Hazriq</footer>
    </div>
  )
}
