import type { Area, LifeView } from '../../../shared.ts'

export const AREA: Record<Area, string> = {
  career: 'Career',
  money: 'Money',
  health: 'Health',
  travel: 'Travel',
  home: 'Home',
  faith: 'Faith',
  other: 'Other',
}

/** The order parts of life are read in. */
export const AREA_ORDER: Area[] = ['career', 'health', 'money', 'travel', 'home', 'faith', 'other']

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
/** Verdicts that want a look stand out; the words carry the meaning. */
export const NEEDS_LOOK: Verdict[] = ['stretch', 'at_risk', 'rethink']

export const AREA_STATUS = { strong: 'Strong', steady: 'Steady', needs_care: 'Needs care' } as const

/** Where the chat picks up a question started elsewhere. */
export const ASK_ABOUT = 'main-quest-ask'
/** A whole question started elsewhere, sent as soon as the chat opens. */
export const ASK_NOW = 'main-quest-ask-now'
