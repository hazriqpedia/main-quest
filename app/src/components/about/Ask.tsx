/** One question of the money check-up, asked wherever its answer is shown. */
import { SCORE_QUESTIONS } from '../../../../domains/money/health.ts'
import type { ScoreQuestion } from '../../../shared.ts'
import { demo } from '../../api.ts'
import { toggleOff, toggleOn } from '../../form.ts'

export function Ask({ id, value, onPick }: { id: ScoreQuestion; value: number | null; onPick: (value: number) => void }) {
  const { question, options } = SCORE_QUESTIONS[id]
  return (
    <div role="group" aria-label={question}>
      <p className="text-sm text-zinc-300">{question}</p>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {options.map(([label, points]) => (
          <button key={label} type="button" disabled={demo} aria-pressed={value === points} className={value === points ? toggleOn : toggleOff} onClick={() => onPick(points)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
