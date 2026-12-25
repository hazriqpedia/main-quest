/**
 * Where backups are and what they are called. Plain Node only, because the doctor
 * (`scripts/setup.mjs`) reads it before dependencies are installed.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const EXTENSION = '.mqbackup'
export const LOG = 'log.json'

/** `main-quest-2030-04-12T101500Z.mqbackup`, in UTC, so the names sort by time. */
export const backupName = (at: Date) => `main-quest-${at.toISOString().slice(0, 19).replace(/:/g, '')}Z${EXTENSION}`
const NAME = /^main-quest-(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})(\d{2})Z\.mqbackup$/

export function dateOf(name: string): Date | null {
  const found = NAME.exec(name)
  return found ? new Date(`${found[1]}T${found[2]}:${found[3]}:${found[4]}Z`) : null
}

/** The archives in a folder, newest first. */
export function listBackups(folder: string): { name: string; at: Date; bytes: number }[] {
  if (!existsSync(folder)) return []
  return readdirSync(folder)
    .map((name) => ({ name, at: dateOf(name) }))
    .filter((b): b is { name: string; at: Date } => b.at !== null)
    .map((b) => ({ ...b, bytes: statSync(join(folder, b.name)).size }))
    .sort((a, b) => b.at.getTime() - a.at.getTime())
}

export const defaultBackupFolder = (home = homedir()) => join(home, 'Backups', 'main-quest')

/** A local `YYYY-MM-DD`, as the Dashboard counts days. */
const localDay = (at: Date) => at.toLocaleDateString('en-CA')

/** When the newest backup was made and the last drill passed, as local days. Reads names and the log only, never an archive. */
export function backupDays(folder: string, copy?: string): { last: string | null; drill: string | null } {
  // With a second place named, a backup counts only once it is in both.
  const newest = copy ? listBackups(copy).find((b) => listBackups(folder).some((a) => a.name === b.name)) : listBackups(folder)[0]
  const drill = readLog(folder).drills.filter((d) => d.ok).map((d) => d.at).sort().at(-1)
  return { last: newest ? localDay(newest.at) : null, drill: drill ? localDay(new Date(drill)) : null }
}

export type BackupLog = {
  backups: { at: string; name: string; files: number; bytes: number }[]
  drills: { at: string; name: string; files: number; ok: boolean }[]
}
export function readLog(folder: string): BackupLog {
  const path = join(folder, LOG)
  if (!existsSync(path)) return { backups: [], drills: [] }
  try {
    const value = JSON.parse(readFileSync(path, 'utf8')) as Partial<BackupLog>
    return { backups: value.backups ?? [], drills: value.drills ?? [] }
  } catch {
    return { backups: [], drills: [] }
  }
}

