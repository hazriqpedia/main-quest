/**
 * Which shop a purchase was at. Banks print the branch, the town and a number after the name, so one
 * chain arrives under dozens of names. Pure.
 */
import { TAP } from './regular.ts'

const tidy = (text: string) => text.replace(TAP, '').replace(/\s+/g, ' ').trim()
const letters = (text: string) => (text.match(/\p{L}/gu) ?? []).length
/** What a branch, a number or a bracket starts with. */
const BREAK = /\s*[-–(@:]\s*|\s+\d{3,}/g
/** Towns and the country, when nothing marks where the name ends. */
const PLACE = /\s+(kuala lumpur|petaling jaya|shah alam|subang jaya|putrajaya|cyberjaya|ampang|bangsar|cheras|kajang|kepong|klang|puchong|rawang|sentul|setapak|wp kl|selangor|ipoh|johor bahru|kuching|melaka|penang|seremban|my|sg)$/i
/** The way it was paid, which says nothing of where. */
const NO_SHOP = /^(\(no note\)|apple pay|google pay|qr ?pay|grabpay|duitnow|transfer|payment|refund|bank transfer)$/i

/** The name without its branch, exactly as it stands at the start of the merchant's own text. */
export function stemOf(merchant: string): string {
  const text = tidy(merchant)
  let stem = text
  for (const hit of text.matchAll(BREAK)) {
    // "7-Eleven" and "K-Mart" are not cut: too little is left to be a name.
    if (letters(text.slice(0, hit.index)) >= 3) {
      stem = text.slice(0, hit.index)
      break
    }
  }
  for (let next = stem.replace(PLACE, ''); next !== stem && letters(next) >= 3; next = stem.replace(PLACE, '')) stem = next
  return stem.trim()
}

/** The same for every branch and spelling of one shop. */
export const shopKey = (merchant: string) => stemOf(merchant).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim()

export const isShop = (merchant: string) => !NO_SHOP.test(stemOf(merchant))

/** A name to show: as Belanja wrote it when it did, since banks print in capitals. */
export function shopName(merchants: string[]): string {
  const stems = merchants.map(stemOf)
  const capitals = (text: string) => (text.match(/\p{Lu}/gu) ?? []).length
  // "McDemo" before "Mcdemo": the one with more capitals was written with more care.
  const written = stems.filter((s) => s !== s.toUpperCase()).sort((a, b) => capitals(b) - capitals(a))[0]
  return written ?? (stems[0] ?? '').toLowerCase().replace(/(^|[\s.])\p{L}/gu, (c) => c.toUpperCase())
}
