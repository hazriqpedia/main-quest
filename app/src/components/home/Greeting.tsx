/** The Dashboard's large words. The first word changes to "hi" in another language every few seconds. */
import { useEffect, useState } from 'react'
import { OnceFirework } from '../AllPaid.tsx'

const EVERY_MS = 5000

const HELLOS = [
  ['Hai', 'ms'],
  ['Salam', 'ms'],
  ['مرحبا', 'ar'],
  ['你好', 'zh'],
  ['வணக்கம்', 'ta'],
  ['こんにちは', 'ja'],
  ['안녕', 'ko'],
  ['Sawasdee', 'th'],
  ['Hola', 'es'],
  ['Bonjour', 'fr'],
  ['Ciao', 'it'],
] as const

/** The same wish round the world, for the first days of January. Short ones only, so the line does not jump. */
const WISHES = [
  ['Selamat Tahun Baru', 'ms'],
  ['新年快乐', 'zh'],
  ['Bonne année', 'fr'],
  ['あけましておめでとう', 'ja'],
  ['Feliz año nuevo', 'es'],
  ['Buon anno', 'it'],
] as const

/** `hello` is "Hello, Sam", "Hello there", or the day's own words such as "Payday, Sam". */
export function Greeting({ hello, newYear }: { hello: string; newYear?: { year: number; first_day: boolean } | null }) {
  const comma = hello.indexOf(', ')
  const name = comma < 0 ? '' : hello.slice(comma)
  // The day's own word comes first and comes round again, so it is not lost.
  const words: readonly (readonly [string, string])[] = [[comma < 0 ? hello : hello.slice(0, comma), 'en'], ...(newYear && hello.startsWith('Happy New Year') ? WISHES : HELLOS)]
  const [at, setAt] = useState(0)

  useEffect(() => {
    // Stays on the first word for people who prefer less movement.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setAt((now) => now + 1), EVERY_MS)
    return () => window.clearInterval(timer)
  }, [])

  const [word, lang] = words[at % words.length]!
  return (
    <>
      {/* A screen reader hears one steady greeting, not one every five seconds. */}
      <span className="sr-only">{hello}</span>
      <span aria-hidden>
        <span key={at} lang={lang} className="greet inline-block">{word}</span>
        {name} {newYear ? '🎉' : '👋'}
      </span>
      {newYear?.first_day && <span className="ml-2 inline-block align-middle"><OnceFirework id={`new-year-${newYear.year}`} size={36} /></span>}
    </>
  )
}
