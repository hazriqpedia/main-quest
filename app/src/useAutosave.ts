import { useCallback, useEffect, useRef, useState } from 'react'

const DELAY_MS = 700

/**
 * Saves shortly after typing stops, one save at a time. Call `queue` with the whole form on
 * every edit; nothing is written until the user changes something.
 */
export function useAutosave<T>(save: (value: T) => Promise<void>) {
  const [status, setStatus] = useState('')
  const pending = useRef<{ value: T }>(undefined)
  const timer = useRef<number>(undefined)
  const chain = useRef(Promise.resolve(true))
  const latestSave = useRef(save)

  useEffect(() => {
    latestSave.current = save
  })

  /** Saves what is waiting now. False when that save was refused. */
  const flush = useCallback(() => {
    window.clearTimeout(timer.current)
    chain.current = chain.current.then(async () => {
      const next = pending.current
      if (!next) return true
      pending.current = undefined
      setStatus('Saving…')
      try {
        await latestSave.current(next.value)
        setStatus('Saved')
        return true
      } catch (error) {
        pending.current ??= next
        setStatus(`Not saved: ${(error as Error).message}`)
        return false
      }
    })
    return chain.current
  }, [])

  const queue = useCallback(
    (value: T) => {
      pending.current = { value }
      setStatus('Saving…')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => void flush(), DELAY_MS)
    },
    [flush],
  )

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (pending.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      void flush() // leaving the screen must not drop the last edit
    }
  }, [flush])

  return { status, queue, flush }
}
