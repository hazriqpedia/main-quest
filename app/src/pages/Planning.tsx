/** Plan ahead: what a usual month leaves, whether the coming months hold, and what is behind it. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { monthsAhead } from '../../../domains/money/plan-months.ts'
import { planAgainstReal } from '../../../domains/money/plan-real.ts'
import { firstTrouble, planSentence, planTip } from '../../../domains/money/plan-words.ts'
import { applyChanges, triedCosts, type Change } from '../../../domains/money/plan-try.ts'
import { planFor } from '../../../domains/money/plan.ts'
import type { PlanRealData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { AccountInput } from '../components/AccountInput.tsx'
import { Fold } from '../components/Fold.tsx'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { LARGE } from '../components/life/Theme.tsx'
import { MoneyInput } from '../components/MoneyInput.tsx'
import { PageFooter, PageHeader } from '../components/Page.tsx'
import { CardLabel } from '../components/CardLabel.tsx'
import { DatesAndTrips, type Dated } from '../components/planning/DatesAndTrips.tsx'
import { Commute } from '../components/planning/Commute.tsx'
import { Everyday } from '../components/planning/Everyday.tsx'
import { LoansRow } from '../components/planning/LoansRow.tsx'
import { Payments } from '../components/planning/Payments.tsx'
import { PaySplitCard } from '../components/planning/PaySplitCard.tsx'
import { PlanVerdict } from '../components/planning/PlanVerdict.tsx'
import { Road } from '../components/planning/Road.tsx'
import { StayLine } from '../components/planning/StayLine.tsx'
import { TryChange } from '../components/planning/TryChange.tsx'
import { leftText, link, listed, monthWord, titled } from '../components/planning/words.ts'
import { TrashButton } from '../components/rows.tsx'
import { Card } from '../components/ui.tsx'
import { field, letterId, quiet } from '../form.ts'
import { rm } from '../format.ts'
import { useSetupForm } from '../useSetupForm.ts'

/** Where an instant check points: a section of this page, or another screen. */
function whereTo(code: string): { section?: string; href?: string } {
  if (code === 'savings') return { section: 'savings' }
  if (code === 'no_everyday' || code === 'card_without_everyday' || code.startsWith('under_')) return { section: 'everyday' }
  if (code === 'ends') return { href: '#/loans' }
  return {}
}

/** What is being tried, kept in memory while the app is open and never on disk. */
let held: Change[] = []

export function Planning({ month }: { month: string }) {
  const { money, change, replace, retry, setup, live, events, saveDates, status, planView, reloadView, liveLoans, typed, accounts, error } = useSetupForm(month)
  const [opened, setOpened] = useState<Set<string>>(() => new Set(['everyday']))
  const [real, setReal] = useState<PlanRealData>()
  /** Kinds that had a line when the page opened. */
  const [guessed, setGuessed] = useState<Set<string>>()
  const header = useRef<HTMLDivElement>(null)
  const [changes, setChanges] = useState<Change[]>(held)
  const [trying, setTrying] = useState(held.length > 0)
  const [undo, setUndo] = useState<() => void>()

  useEffect(() => {
    // Without it the page still plans; only the usual is missing.
    api<PlanRealData>('plan-real').then(setReal).catch(() => setReal({ full: [], closeness: null }))
  }, [])
  if (setup && !guessed) setGuessed(new Set(setup.everyday.map((e) => e.category)))

  const months = useMemo(() => (setup ? monthsAhead(() => setup, month, events, typed) : []), [setup, month, events, typed])
  const set = (next: Change[]) => {
    held = next
    setChanges(next)
  }
  const tried = useMemo(
    () => (setup && changes.length ? monthsAhead((at) => applyChanges(setup, changes, at), month, [...events, ...triedCosts(changes)], typed) : undefined),
    [setup, changes, month, events, typed],
  )
  const triedPlan = useMemo(() => (setup && changes.length ? planFor(applyChanges(setup, changes, month), month, [], typed) : null), [setup, changes, month, typed])
  const against = useMemo(() => (setup && real ? planAgainstReal(setup, month, real.full) : null), [setup, month, real])

  if (!money || !planView) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  const isOpen = (id: string) => opened.has(id)
  const toggle = (id: string) => setOpened((now) => { const next = new Set(now); if (!next.delete(id)) next.add(id); return next })
  const reveal = (id: string) => {
    setOpened((now) => new Set(now).add(id))
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView?.({ block: 'start' }))
  }

  const plan = live
  const pay = plan?.totals.pay_sen ?? null
  const balance = plan?.totals.balance_sen ?? null
  const said = plan ? planSentence(plan, months, against) : { text: 'Add your pay in Setup to see what is left.', tone: null }
  const tip = setup && plan ? planTip(setup, plan, months, against) : null
  const noEveryday = setup !== null && setup.everyday.length === 0
  const large = pay === null ? 'Add your pay' : balance !== null && balance < 0 ? `Over by ${rm(-balance)}` : balance === 0 ? 'RM 0.00 left' : `${rm(balance)} ${noEveryday ? 'before everyday spending' : 'left'}`
  const tone = said.tone === 'red' ? 'text-red-400' : said.tone === 'amber' ? 'text-amber-400' : 'text-zinc-400'

  const under = against?.kinds.filter((k) => k.off === 'low' && k.lines.length > 0).map((k) => titled(k.category)) ?? []
  const freed = months[0] ? plan?.forecast[0]?.finished ?? [] : []
  // What ends is on the months, so it is not said again here.
  const checks = (plan?.checks ?? []).filter((c) => c.code !== 'ends').map((c) => ({ ...c, ...whereTo(c.code) }))
  const hasTodo = checks.length > 0 || under.length > 0
  const saving = money.savings.reduce((sum, row) => sum + (Number(row.amount.replaceAll(',', '')) || 0), 0)

  /** Makes the tried changes the plan. A one-time cost is saved as a date; a saving that starts later stays in the trial. */
  const keep = async () => {
    const later = changes.filter((c) => c.kind === 'amount' && c.from && c.from > month)
    const now = changes.filter((c) => !later.includes(c))
    const costs = triedCosts(now)
    const before = events
    if (costs.length) await saveDates([...events, ...costs.map((c) => ({ ...c, id: letterId('date') }))])
    const back = now.some((c) => c.kind !== 'once') ? replace(applyChanges(setup!, now, month)) : undefined
    set(later)
    setUndo(() => () => {
      back?.()
      if (costs.length) void saveDates(before)
      set(changes)
      setUndo(undefined)
    })
  }

  /** Money a finished installment frees, tried as a higher saving from the month it is free. */
  const giveJob = (_name: string, sen: number, from: string) => {
    const saving = setup!.savings_plan[0]
    set([...changes, { kind: 'amount', target: `saving:${saving?.name ?? 'Savings'}`, amount_rm: (saving?.amount_rm ?? 0) + sen / 100, from }])
    setTrying(true)
  }

  // The same month the sentence names.
  const named = firstTrouble(months)
  const stay = [
    pay === null ? 'Add your pay' : `${leftText(balance)}${balance !== null && balance >= 0 ? ' left' : ''}`,
    named ? `${monthWord(named.month)} ${rm(named.short_sen)} short` : '',
    status,
  ].filter(Boolean).join(' · ')

  const aside = (
    <>
      {hasTodo && (
        <Card>
          <section aria-label="To do">
            <CardLabel icon="todo">To do</CardLabel>
            <ul className="divide-y divide-zinc-800/50 text-sm text-zinc-300">
              {under.length > 0 && (
                <li className="py-2 first:pt-0 last:pb-0">
                  <button type="button" className={`${link} text-left`} onClick={() => reveal('everyday')}>Planned under your usual: {listed(under)}</button>
                </li>
              )}
              {checks.map((c) => (
                <li key={c.code} className="py-2 first:pt-0 last:pb-0">
                  {c.section || c.href ? (
                    <a href={c.href ?? `#${c.section}`} className={link} onClick={(event) => { if (c.section) { event.preventDefault(); reveal(c.section) } }}>{c.message}</a>
                  ) : (
                    c.message
                  )}
                </li>
              ))}
            </ul>
          </section>
        </Card>
      )}
      <PaySplitCard plan={plan} />
      {tip && (
        <Card>
          <section aria-label="Worth a try">
            <CardLabel icon="idea">Worth a try</CardLabel>
            <p className="text-sm text-zinc-300">{tip.text}</p>
            {tip.change && <button type="button" className={`${link} mt-2 text-sm`} onClick={() => { set([...changes, tip.change!]); setTrying(true) }}>Try it</button>}
          </section>
        </Card>
      )}
      {real?.closeness && (
        <Card>
          <section aria-label="How close you came">
            <CardLabel icon="analysis">How close you came</CardLabel>
            <p className="text-sm text-zinc-300">
              {monthWord(real.closeness.month)}: you spent {rm(real.closeness.spent_sen)} of {rm(real.closeness.planned_sen)} planned.
            </p>
          </section>
        </Card>
      )}
      <SaveLine status={status} />
      {status.startsWith('Not saved') && <button type="button" className={`${quiet} underline`} onClick={retry}>Try again</button>}
    </>
  )

  return (
    <>
      <div ref={header}>
        <PageHeader>
          <p className="text-sm text-zinc-400">{live?.differs.length ? 'Left this month' : 'Left in a usual month'}</p>
          <section aria-label="Left in this plan">
            <h1 className={`${LARGE} mt-1 tabular-nums ${balance !== null && balance < 0 ? 'text-red-400' : ''}`}>{large}</h1>
          </section>
          <p className={`mt-2 max-w-3xl text-sm ${tone}`}>
            {said.text}
            {pay === null && <> <a href="#/setup" className={link}>Open Setup</a></>}
          </p>
        </PageHeader>
      </div>
      <StayLine watch={header}>{stay}</StayLine>

      <WithAside flow slim aside={aside}>
      <Road
        months={months}
        trial={trying ? tried : undefined}
        sheet={plan?.sheet ?? []}
        freed={freed}
        onJob={setup ? giveJob : undefined}
        action={
          <>
            {undo && <button type="button" className={`${link} mr-4`} onClick={undo}>Kept. Undo</button>}
            {setup && pay !== null && !trying && <button type="button" className={link} onClick={() => setTrying(true)}>Try a change{changes.length ? ` · ${changes.length}` : ''}</button>}
          </>
        }
      >
        {trying && setup && plan && (
          <TryChange
            setup={setup}
            month={month}
            changes={changes}
            set={set}
            before={plan}
            after={triedPlan ?? plan}
            real={months}
            tried={tried ?? months}
            canKeep={!demo}
            onKeep={() => void keep()}
            onClose={() => setTrying(false)}
          />
        )}
      </Road>

        <fieldset disabled={demo} className="min-w-0">
        <DatesAndTrips events={events as Dated[]} today={month} save={saveDates} open={isOpen('dates')} onToggle={() => toggle('dates')} />

          <Payments money={money} change={change} plan={plan} isOpen={isOpen} toggle={toggle} />
          <LoansRow loans={liveLoans} />

          <Everyday
            money={money}
            change={change}
            plan={plan}
            real={against}
            guessed={guessed ?? new Set()}
            open={isOpen('everyday')}
            onToggle={() => toggle('everyday')}
          >
            <Commute money={money} change={change} plan={plan} open={isOpen('commute')} onToggle={() => toggle('commute')} />
          </Everyday>

          <Fold
            id="savings"
            title="Savings each month"
            icon="savings"
            open={isOpen('savings')}
            onToggle={() => toggle('savings')}
            summary={<><span className="text-base tabular-nums text-zinc-100">{rm(Math.round(saving * 100))}</span></>}
          >
            <p className="mb-3 text-xs text-zinc-500">Pick an account; ticked months add to it.</p>
            <Card className="space-y-2">
              {money.savings.map((row) => {
                const edit = (next: Partial<typeof row>) => change({ savings: money.savings.map((s) => (s.key === row.key ? { ...s, ...next } : s)) })
                return (
                  <div key={row.key}>
                    <div className="group flex items-center gap-2">
                      <AccountInput className={`${field} flex-1`} value={row.name} accounts={accounts} onChange={(name, goal) => edit({ name, goal })} />
                      <MoneyInput label={`${row.name} monthly saving`} value={row.amount} onChange={(text) => edit({ amount: text })} />
                      <TrashButton label={`Remove ${row.name || 'saving'}`} onClick={() => change({ savings: money.savings.filter((s) => s.key !== row.key) })} />
                    </div>
                    {row.name.trim() && !accounts.some((a) => a.id === row.goal) && (
                      <p className="mt-1 text-xs text-zinc-500">
                        Not one of your accounts, so no balance changes. <a href="#/savings" className={link}>Add it on Savings</a>
                      </p>
                    )}
                  </div>
                )
              })}
              <button type="button" className={quiet} onClick={() => change({ savings: [...money.savings, { key: crypto.randomUUID(), name: '', amount: '', goal: '' }] })}>+ Saving</button>
            </Card>
          </Fold>
        </fieldset>
      </WithAside>

      <PageFooter>
        <PlanVerdict data={planView} onRefreshed={() => void reloadView()} />
      </PageFooter>
    </>
  )
}
