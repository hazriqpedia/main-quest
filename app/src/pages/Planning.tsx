/** Plan a usual month: what comes in, what must be paid, what is bought, and what is left. */
import { useState } from 'react'
import { demo } from '../api.ts'
import { AccountInput } from '../components/AccountInput.tsx'
import { Fold } from '../components/Fold.tsx'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { MoneyInput } from '../components/MoneyInput.tsx'
import { Everyday } from '../components/planning/Everyday.tsx'
import { LoansRow } from '../components/planning/LoansRow.tsx'
import { Payments } from '../components/planning/Payments.tsx'
import { leftText, PlanSummary } from '../components/planning/PlanSummary.tsx'
import { PlanHero } from '../components/planning/PlanHero.tsx'
import { PlanViewCard, type Look } from '../components/planning/PlanViewCard.tsx'
import { TrashButton } from '../components/rows.tsx'
import { Card } from '../components/ui.tsx'
import { field, quiet } from '../form.ts'
import { rm } from '../format.ts'
import { useSetupForm } from '../useSetupForm.ts'

/** Where an instant check points: a section of this page, or another screen. */
function whereTo(code: string): Pick<Look, 'section' | 'href'> {
  if (code === 'savings') return { section: 'savings' }
  if (code === 'no_everyday' || code === 'card_without_everyday' || code.startsWith('under_')) return { section: 'everyday' }
  if (code === 'ends') return { href: '#/loans' }
  return {}
}

export function Planning({ month }: { month: string }) {
  const { money, change, status, plan, planView, reloadView, loans, accounts, error } = useSetupForm(month)
  const [opened, setOpened] = useState<Set<string>>(new Set())

  if (!money || !planView) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  const isOpen = (id: string) => opened.has(id)
  const toggle = (id: string) => setOpened((now) => { const next = new Set(now); if (!next.delete(id)) next.add(id); return next })
  const reveal = (id: string) => {
    setOpened((now) => new Set(now).add(id))
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }))
  }

  const aside = (
    <>
      <PlanSummary plan={plan} />
      <SaveLine status={status} />
    </>
  )
  const bar = (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span>
        <span className="text-xs text-zinc-500">Left in this plan </span>
        <span className="font-semibold tabular-nums">{leftText(plan?.totals.balance_sen ?? null)}</span>
      </span>
      <span className="text-xs text-zinc-500">{status}</span>
    </div>
  )
  const looks: Look[] = (plan?.checks ?? []).map((check) => ({ ...check, ...whereTo(check.code) }))
  const saving = money.savings.reduce((sum, row) => sum + (Number(row.amount.replaceAll(',', '')) || 0), 0)

  return (
    <WithAside aside={aside} bar={bar}>
      <PlanHero plan={plan} />
      <PlanViewCard data={planView} looks={looks} onLook={reveal} onRefreshed={() => void reloadView()} />

      {plan?.totals.pay_sen === null && (
        <p className="mb-4 text-sm text-zinc-400">
          Add your pay in <a href="#/setup" className="text-zinc-100 underline">Setup</a> to see what is left.
        </p>
      )}

      <fieldset disabled={demo} className="min-w-0">
        <Payments money={money} change={change} plan={plan} isOpen={isOpen} toggle={toggle} />
        <LoansRow loans={loans} />

        <Fold
          id="savings"
          title="Savings each month"
          icon="savings"
          open={isOpen('savings')}
          onToggle={() => toggle('savings')}
          summary={<span className="tabular-nums">{money.savings.length} · {rm(Math.round(saving * 100))} a month</span>}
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
                      Not one of your accounts, so no balance changes. <a href="#/savings" className="text-zinc-300 underline">Add it on Savings</a>
                    </p>
                  )}
                </div>
              )
            })}
            <button type="button" className={quiet} onClick={() => change({ savings: [...money.savings, { key: crypto.randomUUID(), name: '', amount: '', goal: '' }] })}>+ Saving</button>
          </Card>
        </Fold>

        <Everyday money={money} change={change} plan={plan} open={isOpen('everyday')} onToggle={() => toggle('everyday')} />

        <Fold
          id="split"
          title="How your pay is shared"
          icon="budget"
          open={isOpen('split')}
          onToggle={() => toggle('split')}
          summary={<span className="tabular-nums">{money.budget.needs} / {money.budget.wants} / {money.budget.savings}</span>}
        >
          <p className="mb-3 text-xs text-zinc-500">How you want your take-home pay to go.</p>
          <Card className="grid grid-cols-3 gap-3">
            {(['needs', 'wants', 'savings'] as const).map((bucket) => (
              <label key={bucket} className="block text-xs capitalize text-zinc-500">
                {bucket} (%)
                <input inputMode="numeric" aria-label={`${bucket} percent`} className={`${field} mt-1 w-full`} value={money.budget[bucket]} onChange={(e) => change({ budget: { ...money.budget, [bucket]: e.target.value } })} />
                {plan?.budget && <span className="mt-1 block tabular-nums normal-case">{rm(plan.budget[`${bucket}_sen`])}</span>}
              </label>
            ))}
          </Card>
        </Fold>
      </fieldset>
    </WithAside>
  )
}
