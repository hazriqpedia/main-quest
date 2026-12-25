/** Reads the export waiting in the folder used last time, from the Dashboard or Health. */
import { useState } from 'react'
import type { HomeData } from '../../../shared.ts'
import { api } from '../../api.ts'

export function useHealthImport(onImported: (home: HomeData) => void) {
  const [reading, setReading] = useState(false)
  const [failed, setFailed] = useState<string>()
  const read = async () => {
    setReading(true)
    setFailed(undefined)
    try {
      onImported(await api<HomeData>('health-import', { method: 'POST' }))
    } catch (reason) {
      setFailed((reason as Error).message)
    }
    setReading(false)
  }
  return { reading, failed, read, label: reading ? 'Reading… about a minute' : 'Import it' }
}
