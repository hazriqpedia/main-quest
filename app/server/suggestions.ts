/** Keeps what became of one of last month's suggestions, or takes the answer back. */
import type { DataPaths } from '../../core/paths.ts'
import { SUGGESTION_ANSWERS } from '../../domains/money/schemas.ts'
import { lastSuggestions, readSuggestions } from '../../domains/money/suggestions-file.ts'
import { checkMonth, RequestError, save, versionOf } from './records.ts'

export function answerSuggestion(paths: DataPaths, month: string, body: Record<string, unknown>, now = new Date()) {
  checkMonth(month)
  const answer = body.answer === null ? null : SUGGESTION_ANSWERS.find((a) => a === body.answer)
  if (typeof body.title !== 'string' || answer === undefined) throw new RequestError(400, 'Say which suggestion, and what became of it.')
  const asked = lastSuggestions(paths, month).find((s) => s.title === body.title)
  if (!asked) throw new RequestError(409, 'That suggestion has changed. Reload to see it as it is now.')
  const file = readSuggestions(paths)
  const rest = file.answers.filter((a) => a.month !== asked.month || a.title !== asked.title)
  const answers = answer === null ? rest : [...rest, { month: asked.month, title: asked.title, detail: asked.detail, answer, on: now.toLocaleDateString('en-CA') }]
  save(paths, paths.suggestions, { ...file, answers }, versionOf(paths.suggestions))
  return { answer }
}
