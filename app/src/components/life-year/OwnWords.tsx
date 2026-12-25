/** One line the user wrote, as they typed it, and a proverb that fits the year. */
import type { YearData } from '../../../shared.ts'
import { Card } from '../ui.tsx'

const from = ({ from, about }: NonNullable<YearData['own_words']>) =>
  from === 'win' ? 'A win you wrote down' : from === 'why' ? `Why you set “${about}”` : about ? `Your answer to “${about}”` : 'Something you told Claude'

export function OwnWords({ data }: { data: YearData }) {
  const { own_words, proverb } = data
  return (
    <Card className="space-y-5 p-5">
      {own_words && (
        <figure>
          <blockquote className="text-lg leading-relaxed text-zinc-100">“{own_words.text}”</blockquote>
          <figcaption className="mt-1.5 text-xs text-zinc-500">{from(own_words)}</figcaption>
        </figure>
      )}
      <figure className={own_words ? 'border-t border-zinc-800/50 pt-5' : ''}>
        <blockquote lang="ms" className="text-lg leading-relaxed text-zinc-100">{proverb.text}</blockquote>
        <figcaption className="mt-1.5 text-sm text-zinc-400">{proverb.meaning} <span className="text-xs text-zinc-500">A Malay proverb.</span></figcaption>
      </figure>
    </Card>
  )
}
