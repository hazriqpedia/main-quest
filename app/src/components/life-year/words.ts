/** Small words shared by the parts of Life › Year. */
export const hours = (value: number) => {
  const minutes = Math.round(value * 60)
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`
}

export { bedtime } from '../../../../domains/life/activity-story.ts'
