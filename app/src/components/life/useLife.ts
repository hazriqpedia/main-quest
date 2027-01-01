/** Life records, loaded once and saved on each action. */
import { useCallback, useEffect, useState } from 'react'
import type { Life, LifeData } from '../../../shared.ts'
import { api } from '../../api.ts'
import { useToday } from '../../useToday.ts'

export function useLife() {
  const [data, setData] = useState<LifeData>()
  const [error, setError] = useState<string>()
  const [problem, setProblem] = useState<string>()

  const load = useCallback(() => {
    api<LifeData>('life')
      .then(setData)
      .catch((reason: Error) => setError(reason.message))
  }, [])
  // Also when a day turns in an open tab: what can be ticked today is the server's to say.
  const day = useToday()
  useEffect(load, [load, day])

  const write = useCallback(
    async (change: (life: Life) => Life) => {
      if (!data) return
      try {
        setData(await api<LifeData>('life', { method: 'PUT', body: { value: change(data.life), version: data.version } }))
        setProblem(undefined)
      } catch (reason) {
        setProblem((reason as Error).message)
        throw reason
      }
    },
    [data],
  )

  return { data, error, problem, write, load }
}

export type Write = ReturnType<typeof useLife>['write']
