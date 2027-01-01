/** Web addresses the user saves: only ones safe to open. No disk code here, so screens can use it. */
import { z } from 'zod'
import { HIDDEN_CHARACTERS } from './schemas.ts'

/** A web address the user can open. Anything else, such as `javascript:`, is refused. */
export const linkSchema = z.string().trim().max(2000).refine((text) => {
  if (/\s/.test(text) || new RegExp(HIDDEN_CHARACTERS, 'u').test(text)) return false
  try {
    const url = new URL(text)
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
  } catch {
    return false
  }
}, 'is not a web address that starts with https://')

/** A shop's address without what follows an order around. Null when it is not one the app would keep. */
export function cleanLink(text: string): string | null {
  const typed = text.trim()
  const whole = /^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`
  if (!linkSchema.safeParse(whole).success) return null
  const url = new URL(whole)
  url.hash = ''
  for (const key of [...url.searchParams.keys()]) if (!['variant', 'id'].includes(key)) url.searchParams.delete(key)
  return url.hostname.includes('.') ? url.href : null
}
