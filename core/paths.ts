import { join, resolve } from 'node:path'

/** Every data location in one place. `MAIN_QUEST_DATA` moves the root outside the repo. */
export function dataPaths(root = process.env.MAIN_QUEST_DATA) {
  const base = resolve(root || join(import.meta.dirname, '..', 'data'))
  const money = join(base, 'money')
  const months = join(money, 'months')
  const snapshots = join(base, 'notion-snapshots')
  const reviews = join(base, 'reviews')

  return {
    base,
    rawBelanja: join(money, 'raw', 'belanja'),
    months,
    superseded: join(months, '_superseded'),
    snapshots,
    reviews,
    merchantRules: join(base, 'merchant_rules.json'),
    state: join(base, 'state.json'),
    csv: (month: string) => join(money, 'raw', 'belanja', `${month}.csv`),
    snapshot: (month: string) => join(snapshots, `${month}.json`),
    monthFile: (month: string) => join(months, `${month}.json`),
    draft: (month: string) => join(months, `${month}.draft.json`),
    narrative: (month: string) => join(months, `${month}.narrative.json`),
    review: (month: string) => join(reviews, `${month}.json`),
  }
}

export type DataPaths = ReturnType<typeof dataPaths>
