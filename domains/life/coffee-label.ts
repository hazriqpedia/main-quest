/**
 * Reads the text of a coffee packet, as copied from a photo, into the fields of a bag. Pure, and never sure:
 * it only offers what it recognises, and the user corrects the rest. Nothing is sent anywhere.
 */
import type { MadeFor, Roast } from './coffee-schemas.ts'

export interface Label {
  roaster?: string
  country?: string
  region?: string
  farm?: string
  variety?: string
  process?: string
  height?: string
  roast?: Roast
  made_for?: MadeFor
  roasted_on?: string
  grams?: number
  says?: string[]
}
type Text = 'roaster' | 'country' | 'region' | 'farm' | 'variety' | 'process'

/** More than any packet says. */
const MOST_TEXT = 3000
const COUNTRIES = ['Bolivia', 'Brazil', 'Burundi', 'Cameroon', 'China', 'Colombia', 'Congo', 'Costa Rica', 'Cuba', 'Dominican Republic', 'Ecuador', 'El Salvador', 'Ethiopia', 'Guatemala', 'Haiti', 'Honduras', 'India', 'Indonesia', 'Jamaica', 'Kenya', 'Laos', 'Malawi', 'Malaysia', 'Mexico', 'Myanmar', 'Nepal', 'Nicaragua', 'Panama', 'Papua New Guinea', 'Peru', 'Philippines', 'Rwanda', 'Taiwan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Uganda', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia']
const PROCESS = /^(?:(?:fully |semi[- ]?|double |pulped |anaerobic |carbonic |black |red |yellow |white |wet |extended )*(?:washed|natural|honey|maceration|hulled|fermentation|anaerobic)|wet[- ]hulled|giling basah)(?: process(?:ed)?)?$/i
const VARIETY = /^(?:(?:red|yellow|pink|orange) )?(?:jarc ?\d+|74\d{3}|sl ?-?\d+|catua[ií]|caturra|bourbon|typica|ge(?:i)?sha|pacamara|pacas|heirloom|castillo|catimor|mundo novo|maragogype|sidra|ruiru ?11|batian|kurume|dega|wolisho|sigararutang|liberica|robusta|arabica)(?:\s*(?:,|&|\+|and)\s*.+)?$/i
const ROASTS: [RegExp, Roast][] = [[/^medium[- /]*light$|^light[- /]*medium$/i, 'medium-light'], [/^medium[- /]*dark$|^dark[- /]*medium$/i, 'medium-dark'], [/^light$/i, 'light'], [/^medium$/i, 'medium'], [/^dark$/i, 'dark']]
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** What a packet calls each thing. The first that fits is taken. */
const KEYS: [RegExp, Text | 'says' | 'roast' | 'date' | 'skip'][] = [
  [/^(?:best before|best by|expiry(?: date)?|exp(?:\.| date)?|use by)\b/i, 'skip'],
  [/^(?:roast(?:ed|ing)?(?: date| on)|date roasted)\b/i, 'date'],
  [/^(?:taste(?: profile| notes?)?|tasting notes?|flavou?rs?(?: profile| notes?)?|cup(?:ping)? (?:profile|notes?)|notes)\b/i, 'says'],
  [/^(?:roast(?:ing)? (?:level|profile|degree)|roast(?=\s*:|$))/i, 'roast'],
  [/^(?:country(?: of origin)?|origin)\b/i, 'country'],
  [/^(?:farm|estate|station|washing station)(?=\s*:|$)/i, 'farm'],
  [/^(?:region|area|district)(?=\s*:|$)/i, 'region'],
  [/^(?:variet(?:y|al|ies|als)|cultivars?)\b/i, 'variety'],
  [/^process(?:ing)?(?: method)?(?=\s*:|$)/i, 'process'],
  [/^(?:roaster|roasted by)\b/i, 'roaster'],
  [/^(?:altitude|elevation|height|net(?: weight| wt\.?)?|weight|producer|farmer|harvest)\b/i, 'skip'],
]

/** "FINCA LA CONTOH" is read as "Finca La Contoh". A code such as SL28 stays as it is. */
const calm = (text: string) => (/[a-z]/.test(text) ? text : text.split(' ').map((w, i, all) => (/\d/.test(w) || /\d/.test(all[i + 1] ?? '') ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(' '))
const first = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const tidy = (text: string) => text.replace(/^[\s.,:;–—-]+|[\s.,:;–—-]+$/g, '').replace(/\s+/g, ' ')
const numbers = (text: string) => text.replaceAll(',', '')

function dayOf(text: string): string | undefined {
  const plain = /\b(\d{1,2})[./-](\d{1,2})[./-](20\d\d)\b/.exec(text)
  const named = /\b(\d{1,2})(?:st|nd|rd|th)?[ -]([a-z]{3})[a-z]*\.?,?[ -](20\d\d)\b/i.exec(text)
  const iso = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(text)
  const [y, m, d] = iso ? [iso[1], iso[2], iso[3]] : plain ? [plain[3], plain[2], plain[1]] : named ? [named[3], MONTHS.indexOf(named[2]!.toLowerCase()) + 1, named[1]] : []
  if (!y) return undefined
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)))
  return date.getUTCMonth() === Number(m) - 1 && date.getUTCDate() === Number(d) ? date.toISOString().slice(0, 10) : undefined
}

export function readLabel(text: string): Label {
  const found: Label = {}
  const says: string[] = []
  const set = (field: Text, value: string) => {
    const clean = calm(tidy(value))
    if (clean && !found[field]) found[field] = clean
  }
  const taste = (value: string) => says.push(...value.split(/\s*[,.;•·/&+]\s*/).map(tidy).filter((t) => t && /[a-z]/i.test(t)).map((t) => first(calm(t))))

  const parts = text.slice(0, MOST_TEXT).normalize('NFKC').split(/\r?\n/).slice(0, 60).map((line) => line.replace(/[\p{Cc}\p{Cf}]/gu, ' '))
    // A bar between two things is often read as the letter I or l.
    .flatMap((line) => line.split(/(?:^|\s)[|¦Il](?=\s|$)|[|¦]/))
    .map((part) => part.trim()).filter((part) => part && !/^(?:https?:|www\.)|^\S+\.[a-z]{2,}(?:\/\S*)?$/i.test(part))

  /** The heading the last lines stood under, until the next one. */
  let under: (typeof KEYS)[number][1] | null = null
  for (const part of parts) {
    let rest = part
    const key = KEYS.find(([shape]) => shape.test(rest))
    if (key) {
      under = key[1]
      rest = rest.replace(key[0], '')
    }
    const day = dayOf(rest)
    if (day || /\b\d{1,2}[./-]\d{1,2}[./-]20\d\d\b/.test(rest)) {
      if (day && under !== 'skip') found.roasted_on ??= day
      under = null
      continue
    }
    const weight = /(?<![\d.,])(\d+(?:\.\d+)?)\s*(kg|g|gm|grams?)\b/i.exec(rest)
    if (weight) {
      const grams = Math.round(Number(weight[1]) * (/^kg$/i.test(weight[2]!) ? 1000 : 1))
      if (grams > 0) found.grams ??= grams
      rest = rest.replace(weight[0], '')
    }
    const height = /(\d[\d,]{2,})(?:\s*[-–~]\s*(\d[\d,]{2,}))?\s*(?:m\.?a\.?s\.?l\.?|met(?:re|er)s?|m)(?![a-z])/i.exec(rest)
    if (height) {
      const shown = (n: string) => Number(numbers(n)).toLocaleString('en-US')
      found.height ??= `${shown(height[1]!)}${height[2] ? `–${shown(height[2])}` : ''} m`
      rest = rest.replace(height[0], '')
    }
    rest = tidy(rest)
    if (!rest) continue

    const made = /^(espresso|filter|omni)(?: roast)?$/i.exec(rest)
    const level = ROASTS.find(([shape]) => shape.test(rest.replace(/\s*roast(?:ed)?$/i, '')))
    if (made) found.made_for ??= made[1]!.toLowerCase() === 'omni' ? 'both' : (made[1]!.toLowerCase() as MadeFor)
    else if (level) found.roast ??= level[1]
    else if (under === 'says') taste(rest)
    else if (under === 'roaster' || under === 'country' || under === 'region' || under === 'farm' || under === 'variety' || under === 'process') {
      set(under, rest)
      under = null
    } else if (PROCESS.test(rest)) set('process', rest)
    else if (VARIETY.test(rest)) set('variety', rest)
    else if (/\b(?:roasters?|roastery|coffee co\.?)$/i.test(rest)) set('roaster', rest)
    else {
      const country = COUNTRIES.find((c) => new RegExp(`^${c}\\b`, 'i').test(rest))
      if (country && !found.country) {
        found.country = country
        const region = tidy(rest.slice(country.length))
        if (region) set('region', region)
        else under = 'region' // The region is often the next line.
      } else if (rest.includes(',')) taste(rest)
    }
  }
  if (says.length) found.says = [...new Set(says)].slice(0, 12)
  return found
}
