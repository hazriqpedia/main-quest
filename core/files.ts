import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { z } from 'zod'

// Everything this app and its scripts create is readable by this user only (files 600, folders 700).
try {
  process.umask(0o077)
} catch {
  // Not allowed in a worker thread, which only tests use.
}

export function sha256(content: string | Buffer): string {
  return createHash('sha256').update(content).digest('hex')
}

export function parseWith<T extends z.ZodType>(schema: T, value: unknown, label: string): z.infer<T> {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new Error(`${label} does not match its schema:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}

export function readJson<T extends z.ZodType>(path: string, schema: T): z.infer<T> {
  if (!existsSync(path)) throw new Error(`Missing file: ${path}`)
  let value: unknown
  try {
    value = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error(`Invalid JSON in ${path}: ${(error as Error).message}`, { cause: error })
  }
  return parseWith(schema, value, path)
}

const serialize = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`

/** Atomic overwrite, for derived files. */
export function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(`${path}.tmp`, serialize(value))
  renameSync(`${path}.tmp`, path)
}

/** Fails if the file exists, for records that are written once. */
export function writeJsonOnce(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, serialize(value), { flag: 'wx' })
}
