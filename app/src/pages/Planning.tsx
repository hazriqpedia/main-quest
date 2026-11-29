/** Plan a usual month: what comes in, what must be paid, what is bought, and what is left. */
import { useState } from 'react'
import type { Setup } from '../../shared.ts'
import { demo } from '../api.ts'
import { AccountInput } from '../components/AccountInput.tsx'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { MoneyInput } from '../components/MoneyInput.tsx'
import { Everyday } from '../components/planning/Everyday.tsx'
import { Payments } from '../components/planning/Payments.tsx'
import { leftText, PlanSummary } from '../components/planning/PlanSummary.tsx'
import { PlanViewCard } from '../components/planning/PlanViewCard.tsx'
import { TrashButton } from '../components/rows.tsx'
import { Card, Section } from '../components/ui.tsx'
import { field, quiet } from '../form.ts'
import { rm } from '../format.ts'
import { useSetupForm } from '../useSetupForm.ts'

export function Planning({ month }: { month: string }) {
  // The payments as saved, for naming what each card already carries.
  const [commitments, setCommitments] = useState<Setup['commitments']>([])
  const { money, change, status, plan, planView, accounts, error } = useSetupForm(month, (records) => setCommitments(records.setup?.commitments ?? []))

  if (!money || !planView) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  // Names follow what is on screen, so a payment just added or renamed shows at once.
  const onCards = money.rows
    .filter((r) => r.id)
    .map((r) => ({ ...commitments.find((c) => c.id === r.id), id: r.id, name: r.name, card_id: money.cards.find((c) => c.key === r.card)?.id }) as Setup['commitments'][number])
  const cards = money.cards.filter((c) => c.id && c.name.trim())

  const aside = (
    <>
      <PlanSummary plan={plan} cards={cards} />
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

  return (
    <WithAside aside={aside} bar={bar}>
      <PlanViewCard data={planView} />

      {plan && plan.checks.length > 0 && (
        <section aria-label="Check this" className="mb-6">
          <Card className="px-5 py-4">
            <h2 className="mb-2 text-xs uppercase tracking-wider text-zinc-500">Check this</h2>
            <ul className="space-y-1.5 text-sm text-zinc-300">
              {plan.checks.map((check) => (
                <li key={check.code}>{check.message}</li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      {plan?.totals.pay_sen === null && (
        <p className="mb-4 text-sm text-zinc-400">
          Add your pay in <a href="#/setup" className="text-zinc-100 underline">Setup</a> to see what is left.
        </p>
      )}

      <fieldset disabled={demo} className="min-w-0">
        <Everyday money={money} change={change} plan={plan} commitments={onCards} />

        <Section title="Savings each month" icon="savings" aside="Pick an account; ticked months add to it">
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
        </Section>

        <Payments money={money} change={change} plan={plan} />

        <Section title="Budget split" icon="budget" aside="How you want your take-home pay to go">
          <Card className="grid grid-cols-3 gap-3">
            {(['needs', 'wants', 'savings'] as const).map((bucket) => (
              <label key={bucket} className="block text-xs capitalize text-zinc-500">
                {bucket} (%)
                <input inputMode="numeric" aria-label={`${bucket} percent`} className={`${field} mt-1 w-full`} value={money.budget[bucket]} onChange={(e) => change({ budget: { ...money.budget, [bucket]: e.target.value } })} />
                {plan?.budget && <span className="mt-1 block tabular-nums normal-case">{rm(plan.budget[`${bucket}_sen`])}</span>}
              </label>
            ))}
          </Card>
        </Section>
      </fieldset>
    </WithAside>
  )
}
