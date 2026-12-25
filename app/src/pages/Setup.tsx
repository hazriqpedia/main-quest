/** The facts that rarely change, in two groups: money, then you. Saves as you type. */
import { useEffect, useRef, useState } from 'react'
import { monthDates, type CardDays } from '../../../domains/home/month-dates.ts'
import { greeting, setupTodos, youCard, type SetupTodo } from '../../../domains/home/setup.ts'
import { SCORE_QUESTIONS } from '../../../domains/money/health.ts'
import type { Commitment, HomeData, Profile, ScoreQuestion } from '../../shared.ts'
import { Ask } from '../components/about/Ask.tsx'
import { Hajj, KnownAboutYou } from '../components/about/KnownAboutYou.tsx'
import { useAbout } from '../components/about/useAbout.ts'
import { api, demo } from '../api.ts'
import { Fold } from '../components/Fold.tsx'
import { SaveLine, WithAside } from '../components/Layout.tsx'
import { PageFooter, PageHeader } from '../components/Page.tsx'
import { JobsCard, PayCard, type JobRow } from '../components/PayAndWork.tsx'
import { Cards } from '../components/setup/Cards.tsx'
import { Help, Sources } from '../components/setup/Footer.tsx'
import { PaySplit } from '../components/setup/PaySplit.tsx'
import { ToDo, YourCard } from '../components/setup/Side.tsx'
import { Card, Section } from '../components/ui.tsx'
import { YourMonth } from '../components/YourMonth.tsx'
import { amount, field, show, today as todayNow } from '../form.ts'
import { shortDate } from '../format.ts'
import { useAutosave } from '../useAutosave.ts'
import { useSetupForm } from '../useSetupForm.ts'

const LEARNING = [
  ['skills', 'Skills'],
  ['certifications', 'Certifications'],
  ['education', 'Education'],
  ['languages', 'Languages'],
] as const
type Learning = (typeof LEARNING)[number][0]

type AboutForm = { name: string; birthday: string; height: string; jobs: JobRow[] } & Record<Learning, string>

const lines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/
const key = () => crypto.randomUUID()

const toAbout = (profile: Profile | null): AboutForm => ({
  name: profile?.about.name ?? '',
  birthday: profile?.about.birthday ?? '',
  height: show(profile?.about.height_cm),
  skills: (profile?.skills ?? []).join('\n'),
  certifications: (profile?.certifications ?? []).join('\n'),
  education: (profile?.education ?? []).join('\n'),
  languages: (profile?.languages ?? []).join('\n'),
  jobs: [...(profile?.career ?? [])]
    .sort((a, b) => b.from.localeCompare(a.from))
    .map((j, i) => ({ key: `j${i}`, from: j.from, to: j.to ?? '', employer: j.employer, role: j.role ?? '', highlights: (j.highlights ?? []).join('\n'), check: j.check_month ?? false })),
})

/** Weight is recorded on Health; its history, and any other, is kept as it is. */
function toProfile(form: AboutForm, before: Profile | null): Profile {
  const height = amount(form.height, 'Height')
  return {
    ...before,
    schema_version: 1,
    about: { ...(form.name.trim() ? { name: form.name.trim() } : {}), ...(form.birthday ? { birthday: form.birthday } : {}), ...(height ? { height_cm: height } : {}) },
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
    weight: before?.weight ?? [],
    skills: lines(form.skills),
    certifications: lines(form.certifications),
    education: lines(form.education),
    languages: lines(form.languages),
  }
}

const labelled = 'block text-xs text-zinc-500'
const LARGE = 'text-3xl font-semibold tracking-tight sm:text-5xl'
const group = 'mt-10 text-xs uppercase tracking-wider text-zinc-500 first:mt-0'
const QUESTIONS = Object.keys(SCORE_QUESTIONS) as ScoreQuestion[]

const day = (text: string) => {
  const value = Number(text)
  return Number.isInteger(value) && value >= 1 && value <= 31 ? value : undefined
}

export function Setup({ month, today = todayNow() }: { month: string; today?: string }) {
  const [about, setAbout] = useState<AboutForm>()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [payments, setPayments] = useState<Commitment[]>([])
  const [savedOn, setSavedOn] = useState<string | null>(null)
  const [openRow, setOpenRow] = useState<string>()
  const [checkUp, setCheckUp] = useState(false)
  const [upkeep, setUpkeep] = useState<HomeData['upkeep']>()
  const profileVersion = useRef<string | null>(null)
  const { money, change, status: moneyStatus, plan, error } = useSetupForm(month, (records) => {
    profileVersion.current = records.profileVersion
    setProfile(records.profile)
    setAbout(toAbout(records.profile))
    setSavedOn(records.setupSavedOn)
    setPayments(records.setup?.commitments ?? [])
  })
  const told = useAbout()

  useEffect(() => {
    // Without it the page still works; only the sources are left out.
    api<HomeData>('home').then((home) => setUpkeep(home.upkeep)).catch(() => undefined)
  }, [])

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
  const statuses = [moneyStatus, aboutSave.status]
  const status = statuses.find((s) => s.startsWith('Not saved')) ?? statuses.find(Boolean) ?? ''
  const saved = status === 'Saved' ? todayNow() : savedOn

  const payday = day(money.payday)
  const cards: CardDays[] = money.cards.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), statementDay: day(c.statementDay), dueDay: day(c.dueDay) }))
  const you = youCard({ birthday: about.birthday, jobs: about.jobs, today })
  const dates = monthDates({ payday, cards, payments, today })
  const answered = told.about ? QUESTIONS.filter((id) => told.about!.score[id] !== undefined).length : null
  const backup = upkeep?.find((item) => item.id === 'backup')
  const todos = setupTodos({
    hasPay: money.pay.some((p) => p.net.trim()),
    payday,
    cards,
    birthday: about.birthday,
    hasJob: you.employer !== null,
    payToCheck: money.pay.filter((p) => p.check).length,
    jobsToCheck: about.jobs.filter((j) => j.check).length,
    unanswered: answered === null ? null : QUESTIONS.length - answered,
    backupDue: backup ? !backup.next || backup.next <= todayNow() : null,
  })
  const goTo = (section: SetupTodo['section']) => {
    if (section === 'checkup') setCheckUp(true)
    requestAnimationFrame(() => document.getElementById(section)?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }
  const rows = { month, openRow, setOpenRow, newKey: key }
  const clear = 'scroll-mt-[calc(var(--header,3.5rem)+1rem)]'

  // Short beside a long form, so it stays in view.
  const aside = (
    <div className="space-y-4 lg:sticky lg:top-[calc(var(--header,3.5rem)+1.5rem)] lg:max-h-[calc(100vh-var(--header,3.5rem)-2.5rem)] lg:overflow-y-auto">
      <ToDo items={todos} onOpen={goTo} />
      <YourMonth {...dates} today={today} />
      <YourCard you={you} />
      <p className="px-1 text-xs text-zinc-500">
        Payments, savings and getting to the office are on <a href="#/planning" className="text-zinc-300 underline">Planning</a>.
      </p>
    </div>
  )

  return (
    <>
      <PageHeader>
        <p className="text-sm text-zinc-400">Your setup{saved && ` · saved ${shortDate(saved)}`}</p>
        <h1 className={`${LARGE} mt-1`}>{greeting({ name: about.name, birthday: about.birthday, payday, today })}.</h1>
        <p className="mt-2 max-w-3xl text-sm text-zinc-400">Finance and Life are worked out from what is on this page.</p>
      </PageHeader>

      <WithAside aside={aside} flow slim>
        <fieldset disabled={demo} className="min-w-0">
          <p className={group}>Money</p>
          <div id="pay" className={clear}>
            <Section title="Pay" icon="income" aside="Every month is prepared from it">
              <PayCard {...rows} payday={money.payday} onPayday={(next) => change({ payday: next })} pay={money.pay} onPay={(pay) => change({ pay })} plan={plan} />
            </Section>
          </div>
          <div id="cards" className={clear}>
            <Section title="Cards" icon="cards" aside="Due dates and statement checks">
              <Cards money={money} change={change} plan={plan} openRow={openRow} setOpenRow={setOpenRow} newKey={key} />
            </Section>
          </div>
          <Section title="Pay split" icon="budget" aside="What Review and Planning aim for">
            <PaySplit money={money} change={change} plan={plan} />
          </Section>

          <p className={group}>You</p>
          <div id="work" className={clear}>
            <Section title="Work" icon="work" aside="Used by Life and Career">
              <JobsCard {...rows} jobs={about.jobs} onJobs={(jobs) => changeAbout({ jobs })} />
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
            </Section>
          </div>
          <div id="about" className={clear}>
            <Section title="About you" icon="about" aside="Age, EPF dates and scores">
              <Card className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <label className={`${labelled} col-span-2 sm:col-span-1`}>
                    Name
                    <input className={`${field} mt-1 w-full`} placeholder="What to call you" value={about.name} onChange={(e) => changeAbout({ name: e.target.value })} />
                  </label>
                  <label className={labelled}>
                    Birthday
                    <input type="date" className={`${field} mt-1 w-full`} value={about.birthday} onChange={(e) => changeAbout({ birthday: e.target.value })} />
                  </label>
                  <label className={labelled}>
                    Height (cm)
                    <input inputMode="decimal" className={`${field} mt-1 w-full`} value={about.height} onChange={(e) => changeAbout({ height: e.target.value })} />
                  </label>
                </div>
                <Hajj about={told.about} save={told.save} />
              </Card>
            </Section>
          </div>
        </fieldset>

        <Fold
          id="checkup"
          title="Money check-up"
          icon="pulse"
          figure={answered === null ? undefined : { value: `${answered} of ${QUESTIONS.length}`, words: 'answered, for your money score' }}
          open={checkUp}
          onToggle={() => setCheckUp(!checkUp)}
        >
          <Card className="space-y-4">
            {QUESTIONS.map((id) => (
              <Ask key={id} id={id} value={told.about?.score[id] ?? null} onPick={(value) => void told.save((before) => ({ ...before, score: { ...before.score, [id]: value } })).catch(() => undefined)} />
            ))}
          </Card>
        </Fold>

        <Section title="Notes for Claude" icon="notes" aside="Read before every view">
          <KnownAboutYou {...told} />
        </Section>
      </WithAside>

      <PageFooter>
        <div><Sources upkeep={upkeep ?? []} /></div>
        <div><Help /></div>
      </PageFooter>

      {/* Stays in view however far down the edit was. */}
      <div className={`fixed bottom-3 right-4 z-20 max-w-xs ${status ? 'rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5' : ''}`}>
        <SaveLine status={status} />
      </div>
    </>
  )
}
