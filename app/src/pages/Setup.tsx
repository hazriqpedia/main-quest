import { useRef, useState } from 'react'
import type { Profile } from '../../shared.ts'
import { KnownAboutYou } from '../components/about/KnownAboutYou.tsx'
import { api, demo } from '../api.ts'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { WorkAndPay, type JobRow } from '../components/WorkAndPay.tsx'
import { TrashButton } from '../components/rows.tsx'
import { Card, Section } from '../components/ui.tsx'
import { amount, field, quiet, show, today } from '../form.ts'
import { rm } from '../format.ts'
import { useAutosave } from '../useAutosave.ts'
import { useSetupForm } from '../useSetupForm.ts'

const LEARNING = [
  ['skills', 'Skills'],
  ['certifications', 'Certifications'],
  ['education', 'Education'],
  ['languages', 'Languages'],
] as const
type Learning = (typeof LEARNING)[number][0]

type AboutForm = { birthday: string; height: string; weight: string; jobs: JobRow[] } & Record<Learning, string>

const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const key = () => crypto.randomUUID()

const toAbout = (profile: Profile | null): AboutForm => ({
  birthday: profile?.about.birthday ?? '',
  height: show(profile?.about.height_cm),
  weight: show(profile?.weight.find((w) => w.date === today())?.kg),
  skills: (profile?.skills ?? []).join('\n'),
  certifications: (profile?.certifications ?? []).join('\n'),
  education: (profile?.education ?? []).join('\n'),
  languages: (profile?.languages ?? []).join('\n'),
  jobs: [...(profile?.career ?? [])]
    .sort((a, b) => b.from.localeCompare(a.from))
    .map((j, i) => ({ key: `j${i}`, from: j.from, to: j.to ?? '', employer: j.employer, role: j.role ?? '', highlights: (j.highlights ?? []).join('\n'), check: j.check_month ?? false })),
})

/** Weight is a history: typing one records it under today's date. Other history is kept as is. */
function toProfile(form: AboutForm, before: Profile | null): Profile {
  const height = amount(form.height, 'Height')
  const kg = amount(form.weight, 'Weight')
  const earlier = (before?.weight ?? []).filter((w) => w.date !== today())
  return {
    ...before,
    schema_version: 1,
    about: { ...(form.birthday ? { birthday: form.birthday } : {}), ...(height ? { height_cm: height } : {}) },
    career: form.jobs
      .filter((j) => !(j.fresh && !j.employer.trim()))
      .map((j) => {
        const employer = j.employer.trim()
        if (!employer) throw new Error('A job needs an employer name. Use the trash icon to remove it.')
        if (!MONTH.test(j.from)) throw new Error(`${employer}: choose the month you started.`)
        if (j.to && !MONTH.test(j.to)) throw new Error(`${employer}: choose the month you left, or leave it empty.`)
        const highlights = j.highlights.split('\n').map((h) => h.trim()).filter(Boolean)
        return {
          from: j.from,
          ...(j.to ? { to: j.to } : {}),
          employer,
          ...(j.role.trim() ? { role: j.role.trim() } : {}),
          ...(highlights.length ? { highlights } : {}),
          ...(j.check ? { check_month: true } : {}),
        }
      }),
    weight: kg ? [...earlier, { date: today(), kg }] : earlier,
    skills: lines(form.skills),
    certifications: lines(form.certifications),
    education: lines(form.education),
    languages: lines(form.languages),
  }
}

function ageFrom(birthday: string): number | null {
  if (!birthday) return null
  const now = today()
  const years = Number(now.slice(0, 4)) - Number(birthday.slice(0, 4))
  return now.slice(5) < birthday.slice(5) ? years - 1 : years
}

const labelled = 'block text-xs text-zinc-500'

export function Setup({ month }: { month: string }) {
  const [about, setAbout] = useState<AboutForm>()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [openRow, setOpenRow] = useState<string>()
  const profileVersion = useRef<string | null>(null)
  const { money, change, status: moneyStatus, plan, error } = useSetupForm(month, (records) => {
    profileVersion.current = records.profileVersion
    setProfile(records.profile)
    setAbout(toAbout(records.profile))
  })

  const aboutSave = useAutosave<AboutForm>(async (form) => {
    const value = toProfile(form, profile)
    const result = await api<{ version: string }>('profile', { method: 'PUT', body: { value, version: profileVersion.current } })
    profileVersion.current = result.version
    setProfile(value)
  })

  if (!money || !about) return <p className="text-sm text-zinc-500">{error ?? 'Loading…'}</p>

  const changeAbout = (next: Partial<AboutForm>) => {
    const updated = { ...about, ...next }
    setAbout(updated)
    aboutSave.queue(updated)
  }
  const age = ageFrom(about.birthday)
  const weighIns = (profile?.weight ?? []).filter((w) => w.date !== today()).slice(-3).reverse()
  const statuses = [moneyStatus, aboutSave.status]
  const status = statuses.find((s) => s.startsWith('Not saved')) ?? statuses.find(Boolean) ?? ''

  const steps: [string, string, boolean][] = [
    ['about', 'About you', Boolean(about.birthday || about.height)],
    ['known', 'What Claude knows', false],
    ['work', 'Work and pay', money.pay.length > 0 && about.jobs.length > 0],
    ['cards', 'Credit cards', money.cards.length > 0],
    ['split', 'How your pay is shared', true],
  ]

  const aside = (
    <>
      <Card>
        {steps.map(([id, label, done]) => (
          <a key={id} href={`#/setup`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) }} className="flex justify-between py-0.5 text-sm text-zinc-300 hover:text-zinc-100">
            {label} <span className="text-zinc-500">{done ? '✓' : ''}</span>
          </a>
        ))}
      </Card>
      <p className="px-1 text-xs text-zinc-500">
        Payments, savings and getting to the office are on <a href="#/planning" className="text-zinc-300 underline">Planning</a>.
      </p>
      <SaveLine status={status} />
    </>
  )
  const bar = <p className="text-xs text-zinc-500">{status}</p>

  return (
    <WithAside aside={aside} bar={bar}>
      <fieldset disabled={demo} className="min-w-0">
        <p className="text-sm text-zinc-400">Fill this in once. It saves as you type, and every month is prepared from it.</p>
        <nav className="mt-3 flex flex-wrap gap-2 lg:hidden">
          {steps.map(([id, label]) => (
            <button key={id} type="button" className={quiet} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })}>{label}</button>
          ))}
        </nav>

        <div id="about" className="scroll-mt-20 pt-6">
          <Section title="About you" icon="about" aside="Background for advice. All optional">
            <Card className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <label className={labelled}>
                Birthday{age !== null && ` · ${age}`}
                <input type="date" className={`${field} mt-1 w-full`} value={about.birthday} onChange={(e) => changeAbout({ birthday: e.target.value })} />
              </label>
              <label className={labelled}>
                Height (cm)
                <input inputMode="decimal" className={`${field} mt-1 w-full`} value={about.height} onChange={(e) => changeAbout({ height: e.target.value })} />
              </label>
              <label className={labelled}>
                Weight today (kg)
                <input inputMode="decimal" className={`${field} mt-1 w-full`} placeholder={weighIns[0] ? `last ${weighIns[0].kg}` : ''} value={about.weight} onChange={(e) => changeAbout({ weight: e.target.value })} />
              </label>
              {weighIns.length > 0 && (
                <p className="col-span-full text-xs text-zinc-500">
                  Earlier: {weighIns.map((w) => `${w.kg} kg on ${w.date}`).join(' · ')}
                </p>
              )}
            </Card>
          </Section>
        </div>

        <div id="known" className="scroll-mt-20">
          <Section title="What Claude knows about you" icon="notes" aside="Used in every review">
            <KnownAboutYou />
          </Section>
        </div>

        <div id="work" className="scroll-mt-20">
          <Section title="Work and pay" icon="work" aside="Tap a line to change it">
            <WorkAndPay
              month={month}
              payday={money.payday}
              onPayday={(payday) => change({ payday })}
              pay={money.pay}
              onPay={(pay) => change({ pay })}
              jobs={about.jobs}
              onJobs={(jobs) => changeAbout({ jobs })}
              plan={plan}
              openRow={openRow}
              setOpenRow={setOpenRow}
              newKey={key}
            />
          </Section>
        </div>

        <details className="mt-3 rounded-xl border border-zinc-800/50 bg-zinc-900/50 px-4 py-3">
          <summary className="cursor-pointer text-sm text-zinc-300">
            Skills and learning
            <span className="text-xs text-zinc-500">
              {LEARNING.filter(([id]) => lines(about[id]).length > 0).map(([id, label]) => ` · ${lines(about[id]).length} ${label.toLowerCase()}`)}
            </span>
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {LEARNING.map(([id, label]) => (
              <label key={id} className={labelled}>
                {label}, one per line
                <textarea rows={4} aria-label={label} className={`${field} mt-1 w-full`} value={about[id]} onChange={(e) => changeAbout({ [id]: e.target.value })} />
              </label>
            ))}
          </div>
        </details>

        <div id="cards" className="scroll-mt-20">
          <Section title="Credit cards" icon="cards" aside="Statement day: when it is issued. Due day: when you must pay">
            <Card className="space-y-2">
              {money.cards.map((card) => {
                const info = plan?.cards[card.id]
                return (
                  <div key={card.key} className="group flex flex-wrap items-center gap-2">
                    <input aria-label="Card name" placeholder="Card name" className={`${field} w-32`} value={card.name} onChange={(e) => change({ cards: money.cards.map((c) => (c.key === card.key ? { ...c, name: e.target.value } : c)) })} />
                    {(['statementDay', 'dueDay'] as const).map((which) => (
                      <label key={which} className="flex items-center gap-1.5 text-xs text-zinc-500">
                        {which === 'statementDay' ? 'Statement' : 'Due'}
                        <input inputMode="numeric" aria-label={`${card.name} ${which === 'statementDay' ? 'statement day' : 'due day'}`} placeholder="day" className={`${field} w-14 text-center`} value={card[which]} onChange={(e) => change({ cards: money.cards.map((c) => (c.key === card.key ? { ...c, [which]: e.target.value } : c)) })} />
                      </label>
                    ))}
                    <span className="flex-1 text-xs text-zinc-500">
                      {info && info.count > 0 ? `${info.count} payment${info.count === 1 ? '' : 's'} charged to it · about ${rm(info.monthly_sen)} a month` : 'Nothing linked yet'}
                    </span>
                    <TrashButton
                      label={`Remove ${card.name || 'card'}`}
                      onClick={() => {
                        if (card.name && !window.confirm(`Remove ${card.name}? Its payments and everyday lines move to bank.`)) return
                        const toBank = <T extends { card: string }>(row: T) => (row.card === card.key ? { ...row, card: '' } : row)
                        change({ cards: money.cards.filter((c) => c.key !== card.key), rows: money.rows.map(toBank), everyday: money.everyday.map(toBank) })
                      }}
                    />
                  </div>
                )
              })}
              <button type="button" className={quiet} onClick={() => change({ cards: [...money.cards, { key: key(), id: '', name: '', statementDay: '', dueDay: '' }] })}>+ Card</button>
            </Card>
          </Section>
        </div>

        <div id="split" className="scroll-mt-20">
          <Section title="How your pay is shared" icon="budget" aside="Needs, wants and savings, in % of take-home. Adds up to 100">
            <Card className="grid grid-cols-3 gap-3">
              {(['needs', 'wants', 'savings'] as const).map((bucket) => (
                <label key={bucket} className={`${labelled} capitalize`}>
                  {bucket} (%)
                  <input inputMode="numeric" aria-label={`${bucket} percent`} className={`${field} mt-1 w-full`} value={money.budget[bucket]} onChange={(e) => change({ budget: { ...money.budget, [bucket]: e.target.value } })} />
                  {plan?.budget && <span className="mt-1 block tabular-nums normal-case">{rm(plan.budget[`${bucket}_sen`])}</span>}
                </label>
              ))}
              {plan?.split && (
                <p className="col-span-full text-xs text-zinc-500">
                  Your plan now: <span className="tabular-nums text-zinc-300">{plan.split.parts.map((p) => p.pct).join(' / ')}</span> ·{' '}
                  <a href="#/planning" className="text-zinc-300 underline">see it on Planning</a>
                </p>
              )}
            </Card>
          </Section>
        </div>
      </fieldset>
    </WithAside>
  )
}
