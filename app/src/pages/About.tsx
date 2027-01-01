const PAGES = [
  ['Dashboard', 'The front page: how this month is going, when pay comes and whether next month fits, then one list of what to do, the soonest first, and what Claude suggests. Beside it, the month’s dates, the months ahead and how you stand.'],
  ['Split a bill', 'The icon beside Ask Claude. Works out each person’s part of a shared bill, checks it against the receipt and makes a picture to send. It is never added to your spending.'],
  ['Coffee', 'The cup icon. Your bags of beans, with the price, the label, how many cups they make, your brews and whether you would buy them again; and the cups you had at cafés. It is never added to your spending, and Claude does not read it.'],
  ['Ask Claude', 'Chat about your own records. It can only read them; anything it suggests is saved only when you tap Save.'],
  ['Life', 'Goals, where you choose the year and see each goal move through it, with its next step; Career, with how long your money would last if pay stopped, career goals, learning and wins; and Health, with what your earlier losses say, the next small step to your goal weight, weekly habits and one sourced tip.'],
  ['Things', 'Under Life. What you plan to buy this year, with its price and link. Tick it once it is yours, then keep when you bought it, what you paid, its serial number, warranty and whether you have the receipt. The Dashboard says when a warranty is about to end. It is never added to your spending or your plan, and Claude does not read it.'],
  ['This month', 'A checklist for one month: tick bills, cards and savings as you pay them until all are paid. At the side: what is still to pay, money in and out, cards, savings against your target, and the Review link. Type what varies, add your Belanja export and attach your card statement here.'],
  ['Planning', 'A usual month: take-home, payments, savings and everyday spending, with what is left. Instant checks and Claude’s view question the plan.'],
  ['Review', 'Opened from This month. How the month is going: spending money left, flags, the card statement check, Claude’s advice and shops to sort. A month that is not closed is a preview. Figures are under See the details.'],
  ['Savings', 'Your savings by where they are held or what they are for, with their history. Tap one for its graph. Below them: a score out of 100 and Claude’s view. Record balance checks, dividends, withdrawals and gold here; ticked savings add themselves.'],
  ['Setup', 'The person icon. Your pay, cards and pay split, then your work, a few facts about you and notes for Claude. At the side, what is still missing and this month’s dates.'],
]

/** Every skill in `.claude/skills`; a test keeps this list complete. */
export const SKILLS = [
  {
    name: 'money-close',
    argument: 'YYYY-MM',
    what: 'Reviews a month of money. Reads an attached card statement and checks it against Belanja. Once the month has ended, also saves it for good.',
    makes: 'Personal advice, warnings, questions, shop categories and the statement check, on Review and the Dashboard.',
    when: 'Any time for a preview; after the month ends to close it.',
  },
  {
    name: 'receipts-scan',
    what: 'Looks through your Gmail for bills and receipts from the past week and adds them to the receipts inbox. The part that reads mail can do nothing else, and it never changes a month.',
    makes: 'New receipts under From your email on This month, for you to put into a bill or set aside.',
    when: 'Whenever you ask; once a week suits. Nothing runs it by itself.',
  },
  {
    name: 'plan-review',
    what: 'Questions your monthly plan: what does not match what you really spend, what clashes with your goals, and what it is building toward. Meant to disagree when your records do.',
    makes: 'Claude’s view on Planning and the Dashboard, with things to try and questions to answer.',
    when: 'After changing the plan, and monthly.',
  },
  {
    name: 'loans-review',
    what: 'Judges your loans, installments and buy-now-pay-later: how far along they are, what the Debt score says and why, what they cost, when you are free, and what the freed money could do.',
    makes: 'Claude’s view on Loans, with things to try and questions to answer.',
    when: 'After adding or changing a loan, and monthly.',
  },
  {
    name: 'credit-review',
    what: 'Looks over the credit reports you bought: the score and what is moving it, how much of each card’s limit is used, what each loan says, whether the report matches your records, and whether a new report is due.',
    makes: 'Claude’s view on Credit, with things to try and questions to answer. It never opens the PDF.',
    when: 'After attaching a new report, about once a year.',
  },
  {
    name: 'tax-review',
    what: 'Looks over a year’s tax records: what is recorded against each relief and the room left, what your records hold that is not in yet, receipts missing, and what is worth doing before the year ends.',
    makes: 'Claude’s view on Tax, for that year, with things to try and questions to answer.',
    when: 'In the last months of the year, and before filing.',
  },
  {
    name: 'savings-review',
    what: 'Looks over your savings: whether to worry, how you compare for your age in Malaysia, each account, spread, and Hajj. May look up public figures.',
    makes: 'The score, Claude’s view, a few options for new money and questions, on Savings.',
    when: 'Monthly, or after updating your balances.',
  },
  {
    name: 'zakat-review',
    what: 'Looks at your savings through zakat in Kuala Lumpur: what it touches, how Tabung Haji and ASNB handle it, and how past rates compare between providers. May look up public figures. Gives no rulings.',
    makes: 'Zakat points, notes on accounts, options and questions added to Claude’s view on Savings.',
    when: 'When weighing more ASNB or Tabung Haji, and each January when the nisab changes.',
  },
  {
    name: 'life-year-review',
    argument: 'YYYY',
    what: 'Looks back on a whole year, life and money together: what went well, what to change, how one part touched another, and what to do next.',
    makes: 'Claude’s view on Life › Year.',
    when: 'At the end of the year, or for any earlier year.',
  },
  {
    name: 'life-review',
    what: 'Judges each goal (does it make sense, can it be done, does your monthly plan support it, is it healthy), says whether to keep, ease, raise or change it, and offers a plan with small steps, using goals, work, money and health. Picks up a newer Apple Health export.',
    makes: 'Claude’s view on Goals, Career, Health and the Dashboard, with suggestions you can add and questions to answer.',
    when: 'Monthly, or after changing goals or answering questions.',
  },
  {
    name: 'year-review',
    argument: 'YYYY',
    what: 'Looks back on a whole year: how much came in and was kept, what it was spent on, what went well, what to change, what to do first in January, and tax reliefs worth checking.',
    makes: 'Claude’s view on Finance › Year and Life › Your year, once one month of the year is closed.',
    when: 'At the end of the year, or before tax time.',
  },
  {
    name: 'merchant-rules',
    what: 'Sorts shops that have no category, so less is filed under “other”.',
    makes: 'A list of proposed categories; saved only after you agree.',
    when: 'When Review says shops have no category.',
  },
  {
    name: 'life-events',
    what: 'Keeps the dates ahead current: rolls past ones forward and flags costs you have not given.',
    makes: 'The Ahead list on the Dashboard and Coming up on Review; it asks before changing anything.',
    when: 'Now and then, or when plans change. A money close runs it too.',
  },
  {
    name: 'design-review',
    what: 'Reviews a screen from several sides: you, product, design and whoever owns the page. For improving the app, not about your records.',
    makes: 'One ranked list of improvements in the chat; nothing changes until you pick.',
    when: 'When a screen feels wrong.',
  },
  {
    name: 'deliver',
    argument: 'number or idea',
    what: 'Takes one improvement to the app from idea to done: its owner writes a short brief, the others check it, it is built and signed off. For improving the app, not about your records.',
    makes: 'A finished change on its own branch, and an up-to-date roadmap. You agree to the brief first.',
    when: 'When you want something from the roadmap built, or have a new idea.',
  },
]

const STEPS = [
  ['Set up', 'Add your pay and cards in Setup, and plan your payments and spending on Planning.'],
  ['Pay', 'Each month, type what varies and tick what you have paid or transferred. For a shared bill, keep only your part in Belanja.'],
  ['Attach', 'Add the Belanja export, and the card statement when it arrives.'],
  ['Review', 'Press Refresh on Review for Claude’s advice, any time. After the month ends, Close the month to keep it for good.'],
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

      <hr className="border-zinc-800" />

      <div className="space-y-5">
        <div>
          <p className={label}>Skills</p>
          <p className="mt-1 text-sm leading-relaxed text-zinc-400">
            The app has a button for each of these, so you rarely need them: Refresh on Review, Planning, Savings and Goals, Read it on a card statement, and Close on Review. To work from the terminal instead, type one in Claude Code, opened in the main-quest folder. What it writes appears in the app.
          </p>
        </div>
        {SKILLS.map((skill) => (
          <div key={skill.name}>
            <p className="mb-1">
              <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-sm text-zinc-100">
                /{skill.name}
                {skill.argument && ` ${skill.argument}`}
              </code>
            </p>
            <p className="text-sm leading-relaxed text-zinc-400">{skill.what}</p>
            <dl className="mt-1 space-y-0.5 text-xs leading-relaxed">
              <div><dt className="inline text-zinc-500">Makes: </dt><dd className="inline text-zinc-400">{skill.makes}</dd></div>
              <div><dt className="inline text-zinc-500">When: </dt><dd className="inline text-zinc-400">{skill.when}</dd></div>
            </dl>
          </div>
        ))}
        <p className="text-xs text-zinc-500">For a quick question there is no skill to remember: use <a href="#/ask" className="underline underline-offset-2">Ask Claude</a>.</p>
      </div>

      <hr className="border-zinc-800" />

      <p className="text-xs leading-relaxed text-zinc-600">
        Anything Claude reads, in a review or in Ask Claude, is processed by Anthropic. Not financial or medical advice. Made by{' '}
        <a href="https://hazriqpedia.github.io" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-zinc-400">
          Hazriq
        </a>
        . Thanks to Claude for the help.
      </p>
    </div>
  )
}
