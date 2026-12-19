import { useCallback, useEffect, useState } from 'react'
import { addMonths, isMonth } from '../../core/month.ts'
import type { MonthStates } from '../shared.ts'
import { api, demo } from './api.ts'
import { Icon } from './components/icons.tsx'
import { MonthPicker } from './components/MonthPicker.tsx'
import { today } from './form.ts'
import { About } from './pages/About.tsx'
import { Assist } from './pages/Assist.tsx'
import { Dashboard } from './pages/Dashboard.tsx'
import { Life } from './pages/Life.tsx'
import { Loans } from './pages/Loans.tsx'
import { Planning } from './pages/Planning.tsx'
import { Review } from './pages/Review.tsx'
import { Rollover } from './pages/Rollover.tsx'
import { Savings } from './pages/Savings.tsx'
import { Tax } from './pages/Tax.tsx'
import { Credit } from './pages/Credit.tsx'
import { Setup } from './pages/Setup.tsx'
import { MonthForm } from './pages/ThisMonth.tsx'
import { YearInReview } from './pages/YearInReview.tsx'

/** The second row: the pages within each area. */
const LIFE = [
  ['life', 'Goals'],
  ['career', 'Career'],
  ['health', 'Health'],
  ['year', 'Your year'],
] as const
const FINANCE = [
  ['month', 'This month'],
  ['planning', 'Planning'],
  ['savings', 'Savings'],
  ['loans', 'Loans'],
  ['tax', 'Tax'],
  ['credit', 'Credit'],
] as const
type Page = 'home' | (typeof LIFE)[number][0] | (typeof FINANCE)[number][0] | 'review' | 'year' | 'rollover' | 'ask' | 'setup' | 'about'
const PAGES: string[] = ['life', 'career', 'health', 'month', 'planning', 'review', 'year', 'rollover', 'savings', 'loans', 'tax', 'credit', 'ask', 'setup', 'about']

const THIS_MONTH = demo ? '2026-10' : today().slice(0, 7) // the invented data runs to October 2026

/** Early in a month you are usually finishing the one before. */
function startingMonth() {
  if (demo) return THIS_MONTH
  return Number(today().slice(8)) <= 7 ? addMonths(THIS_MONTH, -1) : THIS_MONTH
}

/** #/ (Dashboard), #/life, #/life/2026, #/career, #/health, #/month/2026-11, #/planning, #/review/2026-11, #/year/2026, #/rollover, #/savings, #/loans, #/tax, #/tax/2026, #/credit, #/ask, #/setup, #/about */
function readHash(): { page: Page; month: string | undefined; year: number | undefined } {
  const [page, rest] = window.location.hash.replace(/^#\/?/, '').split('/')
  return {
    page: page && PAGES.includes(page) ? (page as Page) : 'home',
    month: rest && isMonth(rest) ? rest : undefined,
    year: (page === 'year' || page === 'life' || page === 'tax') && rest && /^\d{4}$/.test(rest) ? Number(rest) : undefined,
  }
}

export function App() {
  const [route, setRoute] = useState(readHash)
  const [remembered, setRemembered] = useState(() => readHash().month ?? startingMonth())
  const [states, setStates] = useState<MonthStates>({})
  const month = route.month ?? remembered

  useEffect(() => {
    const update = () => {
      const next = readHash()
      setRoute(next)
      if (next.month) setRemembered(next.month)
    }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  const refreshStates = useCallback(() => {
    api<MonthStates>('months').then(setStates).catch(() => undefined)
  }, [])
  useEffect(refreshStates, [refreshStates, month])

  const go = useCallback(
    (page: Page, next = month) => {
      window.location.hash = page === 'month' || page === 'review' ? `#/${page}/${next}` : `#/${page}`
    },
    [month],
  )
  const changeMonth = useCallback((next: string) => go(route.page, next), [go, route.page])
  const monthly = route.page === 'month' || route.page === 'review'
  // Review has no tab of its own: it is opened from This month.
  const tab = route.page === 'review' ? 'month' : route.page
  const finance = monthly || route.page === 'savings' || route.page === 'planning' || route.page === 'loans' || route.page === 'tax' || route.page === 'credit'
  const lifePage = route.page === 'life' || route.page === 'career' || route.page === 'health' ? route.page : null
  // Your year looks across money and life; it sits with Life, where the year's goals are.
  const lifeArea = Boolean(lifePage) || route.page === 'year'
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
            <a href={`#/month/${month}`} aria-current={finance ? 'page' : undefined} className={link(finance)}>
              Finance
            </a>
            <a href="#/ask" aria-label="Ask Claude" title="Ask Claude" aria-current={route.page === 'ask' ? 'page' : undefined} className={link(route.page === 'ask')}>
              <span aria-hidden className="text-base leading-none">✳</span>
            </a>
            <span aria-hidden className="hidden select-none text-zinc-700 sm:inline">|</span>
            <a href="#/setup" aria-label="Setup" title="Setup" aria-current={route.page === 'setup' ? 'page' : undefined} className={link(route.page === 'setup')}>
              <Icon name="about" size={18} className="text-current" />
            </a>
            <a href="#/about" aria-current={route.page === 'about' ? 'page' : undefined} className={link(route.page === 'about')}>
              About
            </a>
          </nav>
        </div>
        {area && (
          <div className="border-t border-zinc-800/40">
            <div className="mx-auto flex h-11 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
              <nav aria-label={area} className="flex gap-3 whitespace-nowrap text-sm sm:gap-4">
                {(finance ? FINANCE : LIFE).map(([id, label]) => (
                  <a key={id} href={id === 'month' ? `#/${id}/${month}` : `#/${id}`} aria-current={route.page === id ? 'page' : tab === id ? 'true' : undefined} className={link(tab === id)}>
                    {label}
                  </a>
                ))}
              </nav>
              {monthly && <MonthPicker month={month} thisMonth={THIS_MONTH} states={states} onChange={changeMonth} />}
              {(route.page === 'life' || route.page === 'tax') && <div id="picker-slot" />}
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
        {route.page === 'ask' && <Assist />}
        {route.page === 'setup' && <Setup month={THIS_MONTH} />}
        {route.page === 'about' && <About />}
        {route.page === 'rollover' && <Rollover />}
        {route.page === 'year' && <YearInReview key={route.year} year={route.year ?? Number(today().slice(0, 4))} />}
        {route.page === 'savings' && <Savings />}
        {route.page === 'loans' && <Loans month={THIS_MONTH} />}
        {route.page === 'credit' && <Credit />}
        {route.page === 'tax' && <Tax key={route.year} year={route.year ?? Number(today().slice(0, 4))} />}
        {route.page === 'planning' && <Planning month={THIS_MONTH} />}
        {lifePage && <Life key={lifePage} page={lifePage} year={route.year} />}
        {route.page === 'review' && (
          <>
            <a href={`#/month/${month}`} className="mb-4 inline-block text-sm text-zinc-400 hover:text-zinc-100">
              ← This month
            </a>
            <Review key={month} month={month} />
          </>
        )}
        {route.page === 'month' && <MonthForm key={month} month={month} today={demo ? '2026-10-31' : today()} onSaved={refreshStates} />}
      </main>

      <footer className="shrink-0 py-6 text-center text-xs font-medium text-zinc-600">Made with &lt;3 in KL by @Hazriq</footer>
    </div>
  )
}
