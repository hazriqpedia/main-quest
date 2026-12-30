/** Bills saved to a file, and brought in from one. A file may come from anyone, so all of it is checked before any of it is saved. */
import { splitSchema, type Split } from '../../../../domains/money/schemas.ts'

const MAX_BYTES = 2 * 2 ** 20
const MAX_BILLS = 200

export function download(name: string, href: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = href
  link.click()
}

/** A bill's name as a file name. */
export const fileName = (name: string) => name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'bill'

/** Which person is you is left out: in someone else's hands it would mean them. */
function forOthers(bill: Split): Split {
  const copy = { ...bill }
  delete copy.me
  return copy
}

/** `.backup.json` is a name the git guard refuses, so a copy saved into the repo by mistake stays out of it. */
export function saveCopy(name: string, bills: Split | Split[]) {
  const href = URL.createObjectURL(new Blob([JSON.stringify(Array.isArray(bills) ? bills.map(forOthers) : forOthers(bills), null, 2)], { type: 'application/json' }))
  download(`${fileName(name)}.backup.json`, href)
  setTimeout(() => URL.revokeObjectURL(href), 10_000)
}

/** One bill or a list of them, as saved here or by money_splitter. */
export async function readCopy(file: File): Promise<Split[]> {
  if (file.size > MAX_BYTES) throw new Error('That file is too large to be shared bills.')
  let value: unknown
  try {
    value = JSON.parse(await file.text())
  } catch {
    throw new Error('That is not a file of shared bills.')
  }
  const list = Array.isArray(value) ? value : [value]
  if (list.length === 0) throw new Error('There are no bills in that file.')
  if (list.length > MAX_BILLS) throw new Error(`That file holds more than ${MAX_BILLS} bills.`)
  const bills = list.map((one, i) => {
    const read = splitSchema.safeParse(one)
    if (!read.success) throw new Error(`${list.length === 1 ? 'The bill in that file' : `Bill ${i + 1} in that file`} cannot be read: ${read.error.issues[0]!.message}. Nothing was brought in.`)
    return forOthers(read.data)
  })
  if (new Set(bills.map((b) => b.id)).size !== bills.length) throw new Error('That file holds the same bill twice. Nothing was brought in.')
  return bills
}
