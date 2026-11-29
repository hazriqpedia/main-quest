/** Small sums around the pilgrimage. Pure. */

/**
 * The Western year in which the Hajj of a Hijri year falls (it is in the last month). An estimate
 * from the average length of the lunar year, good to within the season.
 */
export function hajjYear(hijri: number): number {
  const startsAt = 622.54 + (hijri - 1) * 0.970224
  return Math.floor(startsAt + 0.89)
}

export function bmiOf(kg: number | null | undefined, cm: number | null | undefined): number | null {
  return kg && cm ? Math.round((kg / (cm / 100) ** 2) * 10) / 10 : null
}
