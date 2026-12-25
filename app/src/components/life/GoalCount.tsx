/** Goals achieved out of those set, one block each. While a year is planned: how many of its places are chosen. */
export function GoalCount({ done, total, words }: { done: number; total: number; words: string }) {
  return (
    <div className="mb-5 w-44 sm:absolute sm:right-0 sm:top-0 sm:mb-0 sm:text-right">
      <p className="tabular-nums">
        <span className="text-4xl font-semibold tracking-tight text-zinc-100">{done}</span>
        <span className="text-4xl font-semibold tracking-tight text-zinc-600">/{total}</span>
        <span className="mt-1 block text-xs text-zinc-500">{words}</span>
      </p>
      <div aria-hidden className="mt-2.5 flex gap-[3px]">
        {Array.from({ length: total }, (_, i) => <i key={i} className={`h-1.5 flex-1 ${i < done ? 'bg-zinc-100' : 'bg-zinc-800'}`} />)}
      </div>
    </div>
  )
}
