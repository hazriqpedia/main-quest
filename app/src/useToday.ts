/** The day it is, also in a tab left open: it is looked at again when the tab is, and now and then while it stays open. */
import { useEffect, useState } from 'react'
import { today } from './form.ts'

const EVERY_MS = 60_000

export function useToday(): string {
  const [day, setDay] = useState(today)
  useEffect(() => {
    // The same text changes nothing, so nothing is drawn again until the day turns.
    const look = () => setDay(today())
    const timer = window.setInterval(look, EVERY_MS)
    window.addEventListener('focus', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  return day
}
