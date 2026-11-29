/** What the user has told us, loaded and saved. One file, whichever screen asks. */
import { useCallback, useEffect, useState } from 'react'
import type { About, AboutData } from '../../../shared.ts'
import { api } from '../../api.ts'
import { today } from '../../form.ts'

export function useAbout(onSaved?: () => void) {
  const [data, setData] = useState<AboutData>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    api<AboutData>('about')
      .then((next) => next.about && setData(next))
      .catch((reason: Error) => setError(reason.message))
  }, [])

  const save = useCallback(
    async (change: (about: About) => About) => {
      if (!data) return
      try {
        setData(await api<AboutData>('about', { method: 'PUT', body: { value: change(data.about), version: data.version } }))
        setError(undefined)
        onSaved?.()
      } catch (reason) {
        setError((reason as Error).message)
        throw reason
      }
    },
    [data, onSaved],
  )

  return { about: data?.about, save, error }
}

/** Answers a question, or replaces the earlier answer to it. */
export function answered(about: About, question: string, text: string): About {
  const before = about.notes.find((n) => n.question === question)
  const note = { id: before?.id ?? crypto.randomUUID(), question, text, updated: today() }
  return { ...about, notes: before ? about.notes.map((n) => (n === before ? note : n)) : [...about.notes, note] }
}
