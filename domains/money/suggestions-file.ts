/**
 * What Claude suggested the month before, and what became of it: the next review is told, so that it builds on
 * what worked and drops what was not wanted. The words answered are kept, since an open month's advice can change.
 */
import { existsSync } from 'node:fs'
import { addMonths } from '../../core/month.ts'
import { readJson } from '../../core/files.ts'
import type { DataPaths } from '../../core/paths.ts'
import { narrativeSchema, type Narrative } from '../../core/schemas.ts'
import { closedMonthSchema, suggestionsFileSchema, type SuggestionsFile } from './schemas.ts'

/** As many as a review may suggest to change. */
const ASKED = 3
/** About a season of answers, and no more than Claude needs. */
const EARLIER = 12

export type SuggestionAnswer = SuggestionsFile['answers'][number]['answer']
export interface LastSuggestion {
  /** The month whose review suggested it. */
  month: string
  title: string
  detail: string | null
  answer: SuggestionAnswer | null
}

export const readSuggestions = (paths: DataPaths): SuggestionsFile =>
  existsSync(paths.suggestions) ? readJson(paths.suggestions, suggestionsFileSchema) : { schema_version: 1, answers: [] }

/** The one that mattered most, then what to improve. The same words twice are one suggestion. */
export function suggestedIn(narrative: Pick<Narrative, 'top' | 'improve'>): { title: string; detail: string | null }[] {
  const all = [...(narrative.top ? [narrative.top] : []), ...narrative.improve].map((p) => (typeof p === 'string' ? { title: p, detail: null } : { title: p.title, detail: p.detail }))
  return all.filter((p, i) => all.findIndex((o) => o.title.toLowerCase() === p.title.toLowerCase()) === i).slice(0, ASKED)
}

/** Those of the month before this one. Empty when it has no advice. */
export function lastSuggestions(paths: DataPaths, month: string): LastSuggestion[] {
  const before = addMonths(month, -1)
  const narrative = existsSync(paths.monthFile(before))
    ? readJson(paths.monthFile(before), closedMonthSchema).narrative
    : existsSync(paths.narrative(before)) ? readJson(paths.narrative(before), narrativeSchema) : null
  if (!narrative) return []
  const { answers } = readSuggestions(paths)
  return suggestedIn(narrative).map((s) => ({ month: before, ...s, answer: answers.find((a) => a.month === before && a.title === s.title)?.answer ?? null }))
}

/** For Claude: last month's with what became of them, and the answers before those. */
export function suggestionFacts(paths: DataPaths, month: string) {
  const last = lastSuggestions(paths, month)
  const before = addMonths(month, -1)
  const { answers } = readSuggestions(paths)
  return {
    last_month: last,
    earlier: answers.filter((a) => a.month < before || (a.month === before && !last.some((l) => l.title === a.title))).toSorted((a, b) => a.month.localeCompare(b.month)).slice(-EARLIER),
  }
}
