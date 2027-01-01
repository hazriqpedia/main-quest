import type { Area, LifeView } from '../../../shared.ts'

export const AREA: Record<Area, string> = {
  career: 'Career',
  money: 'Money',
  health: 'Health',
  travel: 'Travel',
  home: 'Home',
  people: 'People',
  faith: 'Faith',
  other: 'Other',
}

/** The order parts of life are read in. */
export const AREA_ORDER: Area[] = ['career', 'health', 'money', 'travel', 'home', 'people', 'faith', 'other']

export type Verdict = LifeView['goals']['checks'][number]['verdict']
export const VERDICT_WORDS: Record<Verdict, string> = {
  done: 'Done',
  on_track: 'On track',
  doable: 'Doable',
  stretch: 'A stretch',
  at_risk: 'At risk',
  rethink: 'Worth rethinking',
  unclear: 'Can’t tell yet',
}
export type Call = NonNullable<LifeView['goals']['checks'][number]['call']>
/** What to do with a goal, beside whether it can be done. */
export const CALL_WORDS: Record<Call, string> = {
  keep: 'Keep it',
  shrink: 'Ease it',
  raise: 'Room for more',
  sharpen: 'Change it',
  someday: 'It could wait',
}

/** The verdict and the call in one line. A view from before calls has only the first, a draft from before verdicts only the second. */
export function saidWords({ ref, verdict, call }: { ref?: string; verdict?: Verdict; call?: Call }): string {
  // Not knowing yet leaves nothing to advise, and faster weight loss is never offered.
  const told = verdict === 'unclear' || (ref === 'weight_goal' && call === 'raise') ? undefined : call
  return [verdict && VERDICT_WORDS[verdict], told && CALL_WORDS[told]].filter(Boolean).join(' · ')
}

/** Whether a closed row says so: a stretch worth keeping as it is needs nothing from the user. */
export const needsLook = (verdict: Verdict | undefined, call: Call | undefined) =>
  verdict === 'at_risk' || verdict === 'rethink' || (verdict === 'stretch' && call !== 'keep')

export const AREA_STATUS = { strong: 'Strong', steady: 'Steady', needs_care: 'Needs care' } as const

/** Where the chat picks up a question started elsewhere. */
export const ASK_ABOUT = 'main-quest-ask'
/** A whole question started elsewhere, sent as soon as the chat opens. */
export const ASK_NOW = 'main-quest-ask-now'
