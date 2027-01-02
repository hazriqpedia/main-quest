import { join, resolve } from 'node:path'
import { configuredDataFolder } from './env.ts'

/** Every data location in one place. `MAIN_QUEST_DATA` (or the repo's `.env`) moves the root outside the repo. */
export function dataPaths(root = configuredDataFolder()) {
  const base = resolve(root || join(import.meta.dirname, '..', 'data'))
  const money = join(base, 'money')
  const months = join(money, 'months')
  const logs = join(money, 'log')
  const snapshots = join(base, 'snapshots')
  const reviews = join(base, 'reviews')

  return {
    base,
    money,
    rawBelanja: join(money, 'raw', 'belanja'),
    logs,
    months,
    superseded: join(months, '_superseded'),
    snapshots,
    reviews,
    /** Earlier copies of files the app overwrites. */
    history: join(base, 'history'),
    setup: join(money, 'setup.json'),
    goals: join(base, 'goals.json'),
    /** What each dated cost was guessed at, and when; only added to. */
    eventGuesses: join(money, 'event-guesses.json'),
    accounts: join(base, 'accounts.json'),
    /** Goals by year, what happened, learning and wins; Claude's view of them and its facts. */
    life: join(base, 'life.json'),
    lifeView: join(base, 'life.view.json'),
    lifeFacts: join(base, 'life.facts.json'),
    lifeYearFacts: (year: number | string) => join(base, `life-${year}.facts.json`),
    lifeYearView: (year: number | string) => join(base, `life-${year}.view.json`),
    /** A whole year, life and money together: its worked-out figures, and what Claude makes of it. */
    wholeYearFacts: (year: number | string) => join(base, `life-year-${year}.facts.json`),
    wholeYearView: (year: number | string) => join(base, `life-year-${year}.view.json`),
    /** Daily totals taken from an Apple Health export. */
    activity: join(base, 'health.json'),
    /** Conversations with Claude in the app. */
    assist: join(base, 'assist'),
    /** What the user has told us about themselves. */
    about: join(base, 'about-me.json'),
    /** Worked-out figures for the savings advice, and the advice itself. */
    savingsFacts: join(base, 'savings.facts.json'),
    savingsView: join(base, 'savings.view.json'),
    /** The plan beside what happened, and what Claude thinks of the plan. */
    planFacts: join(money, 'plan.facts.json'),
    planView: join(money, 'plan.view.json'),
    /** The loans worked out for Claude, and what Claude thinks of them. */
    loansFacts: join(money, 'loans.facts.json'),
    loansView: join(money, 'loans.view.json'),
    /** A year's tax records (what the user typed), the figures Claude reads, and what Claude thinks of them. */
    tax: (year: number | string) => join(money, `tax-${year}.json`),
    taxFacts: (year: number | string) => join(money, `tax-${year}.facts.json`),
    taxView: (year: number | string) => join(money, `tax-${year}.view.json`),
    /** The credit reports bought (figures only), what is worked out from them, Claude's view of them, and each report as received. */
    credit: join(money, 'credit.json'),
    creditFacts: join(money, 'credit.facts.json'),
    creditView: join(money, 'credit.view.json'),
    creditPdf: (date: string) => join(money, 'raw', 'credit', `ctos-${date}.pdf`),
    /** How money is really spent over many months, worked out for the advice and the fun facts. */
    habitsFacts: join(money, 'habits.facts.json'),
    /** A year looked back on: its worked-out figures, and what Claude thinks of it. */
    yearFacts: (year: number | string) => join(money, `year-${year}.facts.json`),
    yearView: (year: number | string) => join(money, `year-${year}.view.json`),
    /** What the user said about a year: which big buys were worth it, and the note to the next year. */
    yearAnswers: (year: number | string) => join(money, `year-${year}.json`),
    /** Bills split with friends, one file each, and what is worked out from them for Claude. The folder keeps the name of the app it came from. */
    splits: join(base, 'money-splitter', 'projects'),
    split: (id: string) => join(base, 'money-splitter', 'projects', `${id}.json`),
    splitsFacts: join(money, 'splits.facts.json'),
    /** Coffee: one file for each bag, cups at cafés, and the grams in a cup. Claude does not read this folder. */
    coffeeBags: join(base, 'coffee', 'bags'),
    coffeeBag: (id: string) => join(base, 'coffee', 'bags', `${id}.json`),
    coffeeCafes: join(base, 'coffee', 'cafes.json'),
    coffeeSettings: join(base, 'coffee', 'settings.json'),
    /** Things to buy, and things owned, with their warranties. Claude does not read this folder. */
    things: join(base, 'things', 'things.json'),
    profile: join(base, 'profile.json'),
    merchantRules: join(base, 'merchant_rules.json'),
    /** Bills and receipts found in email, waiting for the user to file them on This month. */
    receipts: join(money, 'receipts.json'),
    /** Checks on Review the user looked at and found fine, by month. */
    checked: join(money, 'checked.json'),
    suggestions: join(money, 'suggestions.json'),
    /** Cards whose statement the user has looked over as it is sent to Claude, and when. */
    sendSeen: join(money, 'send-seen.json'),
    state: join(base, 'state.json'),
    log: (month: string) => join(logs, `${month}.json`),
    csv: (month: string) => join(money, 'raw', 'belanja', `${month}.csv`),
    /** When the month was last pulled from Belanja, and up to which day. Written by the sync button; the export itself stays in raw/. */
    belanjaSync: (month: string) => join(money, 'belanja-sync', `${month}.json`),
    /** A card statement as attached, and the lines copied out of it. By the month it is paid. */
    statementPdf: (month: string, card: string) => join(money, 'raw', 'statements', `${month}-${card}.pdf`),
    statementLines: (month: string, card: string) => join(money, 'statements', `${month}-${card}.json`),
    /** Its dates and instalment table, read on this Mac. Kept apart: Claude never gets it, and an older app still reads the lines. */
    statementFacts: (month: string, card: string) => join(money, 'statement-facts', `${month}-${card}.json`),
    /** The inputs as they were when the month was closed. */
    snapshot: (month: string) => join(snapshots, `${month}.json`),
    monthFile: (month: string) => join(months, `${month}.json`),
    draft: (month: string) => join(months, `${month}.draft.json`),
    narrative: (month: string) => join(months, `${month}.narrative.json`),
    /** Worked-out facts for the advice, rebuilt each time. */
    facts: (month: string) => join(months, `${month}.facts.json`),
    review: (month: string) => join(reviews, `${month}.json`),
  }
}

export type DataPaths = ReturnType<typeof dataPaths>
