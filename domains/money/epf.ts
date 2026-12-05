/**
 * What can be taken out of EPF, and when. Pure. Public rules only (docs/reference/epf.md):
 * Akaun Fleksibel can be withdrawn any time; Akaun Sejahtera once, in part or whole, from 50 to 54;
 * Akaun Persaraan from 55, when all three merge into Akaun 55.
 */
export interface EpfSplit {
  persaraan: number
  sejahtera: number
  fleksibel: number
}

export interface EpfOpening {
  amount: number
  /** The day the person turns that age. Null when no birthday is known. */
  date: string | null
  open: boolean
}

export interface EpfAccess {
  /** False when i-Akaun's three amounts were never entered: all of it is then treated as locked. */
  split_known: boolean
  parts: EpfSplit
  /** What could be taken out today: Fleksibel, plus anything whose age has been reached. */
  now: number
  from_50: EpfOpening & { window_end: string | null }
  from_55: EpfOpening
}

/** The day someone born on `birthday` turns `age`; 29 February falls on 1 March in years without one. */
export function turns(birthday: string, age: number): string {
  const [year, month, day] = birthday.split('-').map(Number) as [number, number, number]
  const date = new Date(Date.UTC(year + age, month - 1, day))
  return date.toISOString().slice(0, 10)
}

const sum = (split: EpfSplit) => split.persaraan + split.sejahtera + split.fleksibel

/**
 * `balance` is what the EPF account holds now. The split is from the last time the three accounts
 * were typed in, so it is scaled to today's balance: later dividends and contributions are spread
 * in the same proportions, which is close but not exact. Amounts stay in the balance's own unit.
 */
export function epfAccess({ split, balance, birthday, today }: { split: EpfSplit | null; balance: number; birthday: string | null; today: string }): EpfAccess {
  const total = split ? sum(split) : 0
  const known = Boolean(split) && total > 0
  const fleksibel = known ? Math.round((balance * split!.fleksibel) / total) : 0
  const sejahtera = known ? Math.round((balance * split!.sejahtera) / total) : 0
  const parts: EpfSplit = { fleksibel, sejahtera, persaraan: balance - fleksibel - sejahtera }

  const day50 = birthday ? turns(birthday, 50) : null
  const day55 = birthday ? turns(birthday, 55) : null
  const open55 = day55 !== null && today >= day55
  // The 50 to 54 window ends on the day before the 55th birthday; after that it is part of Akaun 55.
  const open50 = day50 !== null && today >= day50
  const windowEnd = day55 ? new Date(Date.parse(day55) - 86_400_000).toISOString().slice(0, 10) : null

  return {
    split_known: known,
    parts,
    now: parts.fleksibel + (open50 ? parts.sejahtera : 0) + (open55 ? parts.persaraan : 0),
    from_50: { amount: parts.sejahtera, date: day50, window_end: windowEnd, open: open50 },
    from_55: { amount: parts.persaraan, date: day55, open: open55 },
  }
}
