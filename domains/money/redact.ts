/**
 * What of a bank's document may be sent to Claude. Pure.
 *
 * It keeps what is needed instead of removing what is private, so something new on a page is left out
 * until it is allowed here:
 *  - a card statement: rows that begin with a date and hold an amount are kept with the shop's name. Of
 *    any other row only known banking words, amounts and dates are kept, so a name or address cannot be;
 *  - a credit report: the parts with the figures. The block that says who it is about is cut out.
 * Then numbers long enough to be a card, an account, an IC or a phone, emails, and the user's own private
 * terms are hidden. Last, `leaksIn` looks again at the finished text, and anything found stops the sending.
 */
import type { PdfPage, PdfWord } from '../../core/pdf-text.ts'

/** Stands where something was hidden. Not a word, so two shops never look alike because of it. */
export const HIDDEN = '•••'

export interface Redacted {
  text: string
  /** Rows on the pages, and how many of them are in the text. */
  rows: number
  kept: number
}

// ---- Rows ----

/** Letters of other alphabets that look Latin. Text recognition mixes them in, and a name written with one would not match a private term. */
const LOOKALIKES: Record<string, string> = Object.fromEntries([...'АВЕКМНОРСТУХІЈЅаеорсухіјѕΑΒΕΖΗΙΚΜΝΟΡΤΥΧο'].map((letter, i) => [letter, 'ABEKMHOPCTYXIJSaeopcyxijsABEZHIKMNOPTYXo'[i]!]))
const latin = (text: string) => text.normalize('NFKC').replace(/[\u0370-\u04ff]/g, (letter) => LOOKALIKES[letter] ?? letter)

/** Words side by side, joined into rows from top to bottom. */
export function rowsOf(words: PdfWord[]): string[] {
  const rows: { y: number; h: number; words: PdfWord[] }[] = []
  for (const word of [...words].sort((a, b) => a.y - b.y)) {
    const row = rows.find((r) => Math.abs(r.y - word.y) < Math.max(r.h, word.h) * 0.5)
    if (row) row.words.push(word)
    else rows.push({ y: word.y, h: word.h, words: [word] })
  }
  return rows.map((r) => r.words.sort((a, b) => a.x - b.x).map((w) => latin(w.text).replace(/\s+/g, ' ').trim()).filter(Boolean).join('  ')).filter(Boolean)
}

// ---- Hiding ----

/** English and Malay, short and long. Not followed by a letter, or "12 MARKET" would be a date. */
const MONTH =
  '(?:jan(?:uary|uari)?|feb(?:ruary|ruari)?|mac|mar(?:ch)?|apr(?:il)?|mei|may|june?|jun|july?|julai|ogos|ogo|aug(?:ust)?|sept?(?:ember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|dis(?:ember)?|dec(?:ember)?)(?![a-z])'
const DATE = new RegExp(`(?<![\\w])(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.-]\\d{1,2}[/.-](?:\\d{4}|\\d{2})|\\d{1,2}[ -]?${MONTH}[ -]?(?:\\d{4}|\\d{2})?)(?![\\w])`, 'gi')
const AMOUNT = /(?<![\w.,])-?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?![\d.])/g
const EMAIL = /[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+/g
/** Groups of digits with a space or dash between: a card, an account, an IC or a phone when there are enough of them. */
const DIGITS = /\d(?:[ -]{0,2}\d)*/g
const LONG = 8
/** A card the bank half hid itself: the digits it left still narrow it down. */
const PART_CARD = /(?<![A-Z0-9*])(?=[\dX* -]*\d)(?=[\d -]*[X*])(?:[\dX*]{4}[ -]?){3}[\dX*]{1,7}(?![A-Z0-9*])/gi

/** Eight digits or more. Single digits in a row are a repayment grid, not a number. */
const isLong = (run: string) => run.replace(/\D/g, '').length >= LONG && run.split(/[ -]+/).some((group) => group.length >= 3)

/** From this many letters and digits, a term is also found inside a longer word. A shorter one would hide parts of ordinary words. */
const INSIDE_WORDS_FROM = 6

/**
 * One private term, however it is printed: "Jalan G-1" is also JALAN G1 and Jalan  G 1. A long term takes
 * the whole word it is found in, so a short name also hides the longer name it is part of.
 */
function termSource(term: string): string {
  const characters = latin(term).match(/[\p{L}\p{N}]/gu) ?? []
  if (!characters.length) return ''
  const only = characters.every((c) => /\d/.test(c)) ? '[\\s/-]*' : "[\\s.,'/-]*"
  const [before, after] = characters.length >= INSIDE_WORDS_FROM ? ['(?<!\\d)[A-Za-z]*', '[A-Za-z]*(?!\\d)'] : ['(?<![A-Za-z0-9])', '(?![A-Za-z0-9])']
  return before + characters.join(only) + after
}

/** A line that is only a figure keeps it out of git. Claude needs the figures, so it is not hidden here; a date of birth is. */
const isFigure = (term: string) => !/\p{L}/u.test(term) && !/^(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})$/.test(term.trim())

/** Longest first, so a full name is hidden whole and not only the part another term knows. */
function termPattern(terms: string[]): RegExp | null {
  const sources = terms.filter((term) => !isFigure(term)).sort((a, b) => b.length - a.length).map(termSource).filter(Boolean)
  return sources.length ? new RegExp(sources.join('|'), 'gi') : null
}

/** Runs `change` on the text around dates and amounts, which are never part of a longer number. */
function aroundFigures(text: string, change: (part: string) => string): string {
  const figures = new RegExp(`${DATE.source}|${AMOUNT.source}`, 'gi')
  let from = 0
  let out = ''
  for (const found of text.matchAll(figures)) {
    out += change(text.slice(from, found.index)) + found[0]
    from = found.index + found[0].length
  }
  return out + change(text.slice(from))
}

/** Hides emails, long numbers and private terms in one line. */
export function hide(line: string, terms: string[] = []): string {
  const own = termPattern(terms)
  let text = line.replace(EMAIL, HIDDEN).replace(PART_CARD, HIDDEN)
  if (own) text = text.replace(own, HIDDEN)
  return aroundFigures(text, (part) => part.replace(DIGITS, (run) => (isLong(run) ? HIDDEN : run)))
}

/** What is still private in a finished text, by kind and never by value. Empty means it may be sent. */
export function leaksIn(text: string, terms: string[] = []): string[] {
  const found = new Set<string>()
  if (new RegExp(EMAIL.source).test(text)) found.add('an email address')
  if (new RegExp(PART_CARD.source, 'i').test(text)) found.add('part of a card number')
  if (termPattern(terms)?.test(text)) found.add('one of your private terms')
  for (const line of text.split('\n')) {
    aroundFigures(line, (part) => {
      if ([...part.matchAll(DIGITS)].some(([run]) => isLong(run))) found.add('a long number')
      return part
    })
  }
  return [...found]
}

// ---- The saved records ----

/** In a record these are ids, stamps, dates and years, which a review needs whole. */
const RECORD_FIGURES = new RegExp(
  [
    '\\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\b',
    '\\b[0-9a-f]{32,}\\b',
    '(?<![\\w-])\\d{4}-\\d{2}(?:-\\d{2}(?:T[\\d:.]+Z?)?)?(?![\\w-])',
    '(?<![\\w-])(?:19|20)\\d{2}(?:[ -]{1,3}(?:19|20)\\d{2})+(?![\\w-])',
    '(?<![\\w.])-?\\d+\\.\\d+(?![\\w.])',
    // A number field. The records have none for an IC, a card or an account.
    '(?<=": ?)-?\\d+(?=[,\\s}\\]])',
    AMOUNT.source,
  ].join('|'),
  'gi',
)
/** Longer than on a statement: a balance in sen has 8 digits or 9. An IC, a card, an account and a mobile number have 10 or more. */
const LONG_IN_RECORD = 10
const longInRecord = (run: string) => run.replace(/\D/g, '').length >= LONG_IN_RECORD && isLong(run)

function aroundRecordFigures(text: string, change: (part: string) => string): string {
  let from = 0
  let out = ''
  for (const found of text.matchAll(RECORD_FIGURES)) {
    out += change(text.slice(from, found.index)) + found[0]
    from = found.index + found[0].length
  }
  return out + change(text.slice(from))
}

/** Hides the same private things in a saved record, leaving its ids, dates and figures as they are. */
export function hideInRecord(text: string, terms: string[] = []): string {
  const own = termPattern(terms)
  const plain = text.replace(EMAIL, HIDDEN).replace(PART_CARD, HIDDEN)
  return aroundRecordFigures(own ? plain.replace(own, HIDDEN) : plain, (part) => part.replace(DIGITS, (run) => (longInRecord(run) ? HIDDEN : run)))
}

/** What is still private in a record after hiding, by kind. */
export function leaksInRecord(text: string, terms: string[] = []): string[] {
  const found: string[] = []
  if (new RegExp(EMAIL.source).test(text)) found.push('an email address')
  if (termPattern(terms)?.test(text)) found.push('one of your private terms')
  aroundRecordFigures(text, (part) => {
    if ([...part.matchAll(DIGITS)].some(([run]) => longInRecord(run))) found.push('a long number')
    return part
  })
  return found
}

// ---- Card statements ----

const DAY_MONTH = '(?:0?[1-9]|[12]\\d|3[01])\\.(?:0?[1-9]|1[0-2])'
/**
 * A row that begins with a date. "24.35" is an amount, and the row beside it may name a person, so dots
 * count only with a year, or when a second date follows.
 */
const DATED = new RegExp(
  [
    `\\d{1,2}\\s?[/. -]?\\s?${MONTH}`,
    // Day then month: "15-23" at the start of an address is neither.
    '(?:0?[1-9]|[12]\\d|3[01])\\s?[/-]\\s?(?:0?[1-9]|1[0-2])(?![\\d.,])',
    `${DAY_MONTH}\\.(?:\\d{4}|\\d{2})(?![\\d.,])`,
    `${DAY_MONTH}\\s+${DAY_MONTH}(?![\\d.,])`,
    '\\d{4}-\\d{2}-\\d{2}(?!\\d)',
  ].map((form) => `^\\W{0,3}${form}`).join('|'),
  'i',
)
/** What a purchase cost in another currency, printed on its own row under it. */
const FOREIGN = /^\W{0,3}[\d,]+\.\d{2}\s*(?:USD|EUR|GBP|SGD|AUD|NZD|CAD|JPY|CNY|HKD|TWD|KRW|THB|IDR|PHP|VND|INR|SAR|AED|TRY|CHF|SEK|NOK|DKK)\W*$/i
const has = (pattern: RegExp, text: string) => new RegExp(pattern.source, pattern.flags.replace('g', '')).test(text)

/** Words that say which total a figure is. Nothing here can name a person or a place. */
const BANKING = new Set(
  `account accounts amount amounts balance brought carried cash charge charges closing cr credit current date debit dr due fee fees finance forward grand
  interest last limit minimum my new opening outstanding overdue past pay payable payment payments post posting previous purchases rebate retail rm statement
  sub subtotal tax total transaction transactions your
  akaun baharu baki baru bayaran caj had jumlah kena kredit lepas minima penyata sebelum semasa tarikh terdahulu tertunggak`.split(/\s+/),
)
/** A row with none of these is not about what is owed. */
const TOTALS = /\b(balance|total|subtotal|due|statement|minimum|baki|jumlah|penyata|bayaran)\b/i

/** Only known words, amounts and dates of a row that is not a transaction. */
function bankingOnly(row: string): string {
  const figures = new RegExp(`${DATE.source}|${AMOUNT.source}|[A-Za-z]+`, 'gi')
  return [...row.matchAll(figures)].map(([part]) => part).filter((part) => !/^[A-Za-z]+$/.test(part) || BANKING.has(part.toLowerCase())).join(' ')
}

/** A line of small print about balances is mostly other words. */
function mostlyBanking(row: string): boolean {
  const words = row.match(/[A-Za-z]{2,}/g) ?? []
  return words.length > 0 && words.filter((w) => BANKING.has(w.toLowerCase())).length >= words.length * 0.4
}

export function redactStatement(pages: PdfPage[], terms: string[] = []): Redacted {
  const rows = pages.flatMap((page) => rowsOf(page.words))
  const kept = rows.flatMap((row) => {
    if (DATED.test(row) && has(AMOUNT, row)) return [hide(row, terms)]
    if (FOREIGN.test(row)) return []
    const figures = has(AMOUNT, row) || has(DATE, row)
    if (!figures && !(TOTALS.test(row) && mostlyBanking(row))) return []
    const rest = bankingOnly(row)
    return rest ? [hide(rest, terms)] : []
  })
  return { text: kept.join('\n'), rows: rows.length, kept: kept.length }
}

// ---- Credit reports (MyCTOS) ----

const PAGE_TOP = /^(page \d+ of|report no|attention|account\s*:|date\s*:|@)/i
const between = (rows: string[], from: RegExp, to: RegExp) => {
  const start = rows.findIndex((row) => from.test(row))
  if (start < 0) return []
  const length = rows.slice(start + 1).findIndex((row) => to.test(row))
  return rows.slice(start, length < 0 ? undefined : start + 1 + length)
}

/** Who the report is about, as it says so itself: to be sure none of it is in what is kept. */
function identityIn(rows: string[]): string[] {
  return rows
    .filter((row) => /^(name|new id|old id|address)\b/i.test(row))
    .flatMap((row) => row.split('  ').slice(1))
    .map((value) => value.replace(/\s+/g, ' ').trim())
    .filter((value) => value.length >= 5 && !/ccris/i.test(value))
}

export function redactCredit(pages: PdfPage[], terms: string[] = []): Redacted & { identity: string[] } {
  const all = pages.map((page) => rowsOf(page.words))
  const date = all.flat().find((row) => /^date\s*:/i.test(row))
  const kept: string[] = date ? ['REPORT', date] : []
  let identity: string[] = []

  // The snapshot page has two columns: who it is about and the glance on the left, the score on the right.
  const snapshot = pages.find((page) => page.words.some((w) => /affecting my score/i.test(w.text)))
  if (snapshot) {
    const split = snapshot.words.find((w) => /affecting my score/i.test(w.text))!.x - 0.02
    const left = rowsOf(snapshot.words.filter((w) => w.x < split))
    const right = rowsOf(snapshot.words.filter((w) => w.x >= split))
    identity = identityIn(left)
    const score = right.find((row) => /^[3-8]\d{2}$/.test(row))
    if (score) kept.push('CTOS SCORE', score)
    kept.push(...between(right, /affecting my score/i, /score is a credit score/i).filter((row) => !/^[3-8]\d{2}$/.test(row)))
    kept.push(...between(left, /at a glance/i, /^disclaimer/i))
  }

  const figures = all.flatMap((rows) => rows.filter((row) => !PAGE_TOP.test(row)))
  kept.push(...between(figures, /^ccris summary/i, /:\s*legal case/i).filter((row) => !/entity key/i.test(row)))
  return { text: kept.map((row) => hide(row, terms)).join('\n'), rows: all.flat().length, kept: kept.length, identity }
}
