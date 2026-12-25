/**
 * The standard page: a header with the large words on the left and one score on the right, a body in
 * one column or two (`WithAside`), and a footer in one or two. Full width, ruled between the three.
 */
import { Children, type ReactNode } from 'react'

/** More parts than this and each block stands for a tenth. */
const BLOCKS = 10

export interface PageScore {
  value: number
  total: number
  words: string
  /** Where the score is explained. */
  onOpen?: () => void
}

export function Score({ value, total, words, onOpen }: PageScore) {
  const blocks = Math.min(total, BLOCKS)
  const filled = total > BLOCKS ? Math.round((value / total) * BLOCKS) : value
  const inner = (
    <>
      <span className="block tabular-nums">
        <span className="text-4xl font-semibold tracking-tight text-zinc-100">{value}</span>
        <span className="text-4xl font-semibold tracking-tight text-zinc-600">/{total}</span>
        <span className="mt-1 block text-xs text-zinc-500">{words}</span>
      </span>
      <span aria-hidden className="mt-2.5 flex gap-[3px]">
        {Array.from({ length: blocks }, (_, i) => <i key={i} className={`h-1.5 flex-1 ${i < filled ? 'bg-zinc-100' : 'bg-zinc-800'}`} />)}
      </span>
    </>
  )
  const place = 'mb-5 block w-44 sm:absolute sm:right-0 sm:top-0 sm:mb-0 sm:text-right'
  return onOpen ? <button type="button" className={`${place} cursor-pointer`} onClick={onOpen}>{inner}</button> : <div className={place}>{inner}</div>
}

/** Its title carries `LARGE`, which keeps room for the score. */
export function PageHeader({ score, children }: { score?: PageScore | undefined; children: ReactNode }) {
  return (
    <header className="relative mb-8 border-b border-zinc-800 pb-8">
      {score && <Score {...score} />}
      {children}
    </header>
  )
}

export function PageFooter({ children }: { children: ReactNode }) {
  const two = Children.toArray(children).length === 2
  return <footer className={`mt-10 border-t border-zinc-800 pt-8 [&_section:first-of-type]:mt-0 ${two ? 'grid gap-8 md:grid-cols-2' : ''}`}>{children}</footer>
}
