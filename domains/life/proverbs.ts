/** Malay proverbs, with what they mean. Common sayings with no author, so none can be credited wrongly. */
export type Fits = 'moved' | 'walking' | 'saving' | 'finished' | 'any'
export interface Proverb {
  text: string
  meaning: string
  fits: Fits
}

export const PROVERBS: Proverb[] = [
  { text: 'Jauh perjalanan, luas pemandangan.', meaning: 'The farther you travel, the wider your view.', fits: 'moved' },
  { text: 'Alah bisa tegal biasa.', meaning: 'What is hard grows easy once it is a habit.', fits: 'walking' },
  { text: 'Sikit-sikit, lama-lama jadi bukit.', meaning: 'Little by little, it becomes a hill.', fits: 'saving' },
  { text: 'Genggam bara api, biar sampai jadi arang.', meaning: 'Hold the ember until it turns to charcoal: finish what you started.', fits: 'finished' },
  { text: 'Kalau tidak dipecahkan ruyung, manakan dapat sagunya.', meaning: 'Without splitting the trunk, there is no sago.', fits: 'any' },
  { text: 'Di mana ada kemahuan, di situ ada jalan.', meaning: 'Where there is a will, there is a way.', fits: 'any' },
  { text: 'Biar lambat, asal selamat.', meaning: 'Slow is fine, as long as you arrive safely.', fits: 'any' },
]

/** The first reason that is true of the year, else one that stays the same all year. */
export function proverbFor(year: number, is: Record<Exclude<Fits, 'any'>, boolean>): Proverb {
  const any = PROVERBS.filter((p) => p.fits === 'any')
  return PROVERBS.find((p) => p.fits !== 'any' && is[p.fits]) ?? any[year % any.length]!
}
