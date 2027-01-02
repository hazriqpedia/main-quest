/** Small words shared by Planning's parts. */
import { monthLabel, rm } from '../../format.ts'

/** Below nothing is said in words, not with a minus sign. */
export const leftText = (sen: number | null) => (sen !== null && sen < 0 ? `over by ${rm(-sen)}` : rm(sen))
export const monthWord = (month: string) => monthLabel(month).split(' ')[0]!
export const listed = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)
export const titled = (word: string) => `${word[0]!.toUpperCase()}${word.slice(1)}`
export const link = 'cursor-pointer text-zinc-300 underline decoration-zinc-700 underline-offset-4 hover:text-zinc-100'
