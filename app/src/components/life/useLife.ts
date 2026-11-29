/** Life records, loaded once and saved on each action. */
import { useCallback, useEffect, useState } from 'react'
import type { Life, LifeData } from '../../../shared.ts'
import { api } from '../../api.ts'

export function useLife() {
  const [data, setData] = useState<LifeData>()
  const [error, setError] = useState<string>()
  const [problem, setProblem] = useState<string>()

  const load = useCallback(() => {
    api<LifeData>('life')
      .then(setData)
      .catch((reason: Error) => setError(reason.message))
  }, [])
  useEffect(load, [load])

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
