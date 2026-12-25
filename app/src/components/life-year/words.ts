/** Small words shared by the parts of Life › Year. */
export const hours = (value: number) => {
  const minutes = Math.round(value * 60)
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

/** "23:40" -> "11.40 pm" */
export function bedtime(bed: string): string {
  const hour = Number(bed.slice(0, 2))
  return `${hour % 12 || 12}.${bed.slice(3)} ${hour < 12 ? 'am' : 'pm'}`
}
