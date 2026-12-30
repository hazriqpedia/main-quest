/** Split a bill with friends: every shared bill, or one of them open. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Split as Bill } from '../../../domains/money/schemas.ts'
import type { SplitsData } from '../../shared.ts'
import { api, demo } from '../api.ts'
import { BillList } from '../components/split/BillList.tsx'
import { BillView } from '../components/split/BillView.tsx'
import { readCopy } from '../components/split/copies.ts'
import { newBill } from '../components/split/edit.ts'
import { SaveStatus } from '../components/SaveStatus.tsx'
import { useAutosave } from '../useAutosave.ts'

export function Split({ id, today }: { id: string | undefined; today: string }) {
  const [data, setData] = useState<{ bills: Bill[]; unreadable: string[]; name: string | null }>()
  const [message, setMessage] = useState<string>()
  /** Each file as this page last saw it, so it cannot write over a change made elsewhere. */
  const versions = useRef(new Map<string, string>())

  const show = useCallback((read: SplitsData) => {
    versions.current = new Map(read.bills.map((b) => [b.bill.id, b.version]))
    setData({ bills: read.bills.map((b) => b.bill), unreadable: read.unreadable, name: read.name })
  }, [])
  useEffect(() => {
    api<SplitsData>('splits').then(show).catch((error: Error) => setMessage(error.message))
  }, [show])

  const write = useCallback(async (bill: Bill, replace = false) => {
    const { version } = await api<{ version: string }>('split', { method: 'PUT', body: { value: bill, version: versions.current.get(bill.id) ?? null, replace } })
    versions.current.set(bill.id, version)
  }, [])
  const { status, queue, flush } = useAutosave<Bill>(write)
  // One bill waits to be saved at a time, so it is saved before another is opened.
  useEffect(() => { void flush() }, [id, flush])

  const put = (changed: Bill[]) =>
    setData((d) => d && { ...d, bills: [...d.bills.filter((b) => !changed.some((c) => c.id === b.id)), ...changed] })

  const start = async (name: string, day: string) => {
    const bill = newBill(name, day, data!.name)
    try {
      await write(bill)
      setMessage(undefined)
      put([bill])
      window.location.hash = `#/split/${bill.id}`
    } catch (error) {
      setMessage((error as Error).message)
    }
  }

  const bringIn = async (file: File) => {
    const done: Bill[] = []
    try {
      const found = await readCopy(file)
      const here = new Map(data!.bills.map((b) => [b.id, b]))
      const already = found.filter((b) => here.has(b.id))
      const ask = already.length === 1 ? `${here.get(already[0]!.id)!.name} is already here. Replace it?` : `${already.length} of these bills are already here. Replace them?\n\nCancel leaves them as they are.`
      const replace = already.length === 0 || window.confirm(ask)
      for (const bill of found.filter((b) => replace || !here.has(b.id))) {
        // A file never says which person is you. What you said here stays, if that person is still on it.
        const me = here.get(bill.id)?.me
        const kept = me && bill.friends.some((f) => f.id === me) ? { ...bill, me } : bill
        await write(kept, here.has(bill.id))
        done.push(kept)
      }
      setMessage(done.length ? `${done.length === 1 ? `${done[0]!.name} was` : `${done.length} bills were`} brought in.` : undefined)
    } catch (error) {
      setMessage(`${(error as Error).message}${done.length ? ` ${done.length} came in before that.` : ''}`)
    }
    if (done.length) put(done)
  }

  const remove = async (bill: Bill) => {
    try {
      await flush()
      show(await api<SplitsData>('split-remove', { method: 'POST', body: { id: bill.id, version: versions.current.get(bill.id) ?? null } }))
      setMessage(undefined)
      window.location.hash = '#/split'
    } catch (error) {
      setMessage((error as Error).message)
    }
  }

  if (!data) return <p role={message ? 'alert' : undefined} className="text-sm text-zinc-500">{message ?? 'Loading…'}</p>
  const open = id === undefined ? undefined : data.bills.find((b) => b.id === id)
  return (
    <>
      {id !== undefined && message && <p role="alert" className="mb-4 text-sm text-zinc-300">{message}</p>}
      {open ? (
        <BillView
          key={open.id}
          bill={open}
          name={data.name}
          onChange={(bill) => {
            put([bill])
            if (!demo) queue(bill)
          }}
          onDelete={() => void remove(open)}
        />
      ) : id !== undefined ? (
        <p className="text-sm text-zinc-400">That bill is not here. It may have been deleted. <a href="#/split" className="text-zinc-200 underline underline-offset-4">All shared bills</a></p>
      ) : (
        <BillList bills={data.bills} unreadable={data.unreadable} name={data.name} today={today} onStart={(name, day) => void start(name, day)} onFile={(file) => void bringIn(file)} message={message} />
      )}
      <SaveStatus status={status} />
    </>
  )
}
