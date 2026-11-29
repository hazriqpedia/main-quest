const PAGES = [
  ['This month', 'Your pay, bills, cards and savings for one month. Tick things as you pay them; it saves as you type.'],
  ['Review', 'Where the money went, how it compares with earlier months, and the analysis once Claude closes the month.'],
  ['Setup', 'The person icon. About you, work and pay history, and the things you pay regularly. Fill it in once.'],
]

const STEPS = [
  ['Set up', 'Add your pay, cards and payments once.'],
  ['Pay', 'Each month, type what varies and tick what you have paid or transferred.'],
  ['Close', 'After the month ends, run /money-close in Claude Code for the analysis.'],
]

const label = 'text-xs font-medium uppercase tracking-wider text-zinc-500'

export function About() {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-10 py-4">
      <div>
        <h1 className="mb-3 text-2xl font-semibold text-zinc-100">main quest</h1>
        <p className="text-sm leading-relaxed text-zinc-400">
          A private review of your own life, starting with money. No accounts and nothing hosted: your figures are files on
          this computer.
        </p>
      </div>

      <hr className="border-zinc-800" />

      <div className="space-y-5">
        <p className={label}>Pages</p>
        {PAGES.map(([title, text]) => (
          <div key={title}>
            <p className="mb-1 font-medium text-zinc-100">{title}</p>
            <p className="text-sm leading-relaxed text-zinc-400">{text}</p>
          </div>
        ))}
      </div>

      <hr className="border-zinc-800" />

      <div className="space-y-5">
        <p className={label}>How it works</p>
        <ol className="space-y-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-4">
              <span className="mt-0.5 w-4 shrink-0 font-mono text-sm text-zinc-600">{i + 1}.</span>
              <p className="text-sm leading-relaxed">
                <span className="font-medium text-zinc-200">{title}</span>
                <span className="text-zinc-400"> — {text}</span>
              </p>
            </li>
          ))}
        </ol>
      </div>

      <p className="text-xs leading-relaxed text-zinc-600">
        Anything Claude reads is processed by Anthropic. Not financial or medical advice. Made by{' '}
        <a href="https://hazriqpedia.github.io" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-zinc-400">
          Hazriq
        </a>
        . Thanks to Claude for the help.
      </p>
    </div>
  )
}
