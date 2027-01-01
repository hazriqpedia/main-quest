/**
 * One notification a week at most, when a goal has gone quiet (roadmap 120). Off until turned on with
 * `npm run nudge -- on`.
 *
 * macOS does not let a scheduled job read Documents, where the records are, and it should not: so the app
 * leaves one date in a folder of its own, the day a goal would next be worth asking about, and the job
 * reads only that. No goal, name or figure is in it, and nothing here uses the network or Claude.
 */
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { configuredDataFolder } from './env.ts'

export const LABEL = 'local.main-quest.nudge'
export const WORDS = 'One of your goals could use a small step.'
/** After this many without the app being opened it stops: more would only be noise. */
const MOST_IN_A_ROW = 4

export const nudgeFolder = (home = homedir()) => join(home, 'Library', 'Application Support', 'main-quest')
export const agentFile = (home = homedir()) => join(home, 'Library', 'LaunchAgents', `${LABEL}.plist`)
const scriptIn = (folder: string) => join(folder, 'nudge.sh')
export const isOn = (home = homedir()) => existsSync(agentFile(home)) && existsSync(scriptIn(nudgeFolder(home)))

/** Plain shell, so that it needs neither Node nor the repo, which may be in Documents too. */
export const nudgeScript = (notify = '/usr/bin/osascript') => `#!/bin/sh
# main-quest: at most one notification a week, when a goal has gone quiet. Reads one date and nothing else.
# Turn off: npm run nudge -- off
cd "$(dirname "$0")" || exit 0
[ -f from ] || exit 0
from=$(head -c 10 from | tr -d -)
case "$from" in '' | *[!0-9]*) exit 0 ;; esac
[ "\${#from}" -eq 8 ] || exit 0
[ "$(date +%Y%m%d)" -ge "$from" ] || exit 0
[ -n "$(find . -name last -mtime -6)" ] && exit 0
[ -f count ] || : > count
[ "$(wc -c < count)" -lt ${MOST_IN_A_ROW} ] || exit 0
"${notify}" -e 'display notification "${WORDS}" with title "main-quest"' && touch last && printf x >> count
exit 0
`

const xml = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
/** Sunday at 8 in the evening, or when the Mac next wakes. */
export const agentPlist = (home = homedir()) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key><array><string>/bin/sh</string><string>${xml(scriptIn(nudgeFolder(home)))}</string></array>
  <key>StartCalendarInterval</key><dict><key>Weekday</key><integer>0</integer><key>Hour</key><integer>20</integer><key>Minute</key><integer>0</integer></dict>
</dict>
</plist>
`

export function writeNudge(home = homedir()): void {
  const folder = nudgeFolder(home)
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  writeFileSync(scriptIn(folder), nudgeScript(), { mode: 0o700 })
  mkdirSync(join(home, 'Library', 'LaunchAgents'), { recursive: true })
  writeFileSync(agentFile(home), agentPlist(home), { mode: 0o600 })
}

/** Takes away only what this file wrote. */
export function removeNudge(home = homedir()): void {
  for (const name of ['nudge.sh', 'from', 'from.tmp', 'last', 'count']) rmSync(join(nudgeFolder(home), name), { force: true })
  rmSync(agentFile(home), { force: true })
}

/**
 * Leaves the day a goal would next be asked about, each time the goals are opened. Only for this Mac's own
 * records: never for invented data, a test or a restored copy.
 */
export function noteNudge(from: string | null, base: string, { home = homedir(), own = configuredDataFolder({}) }: { home?: string; own?: string | undefined } = {}): void {
  if (base !== own || !isOn(home)) return
  const folder = nudgeFolder(home)
  // The app was opened, so the count of unanswered ones begins again.
  rmSync(join(folder, 'count'), { force: true })
  if (from === null) return rmSync(join(folder, 'from'), { force: true })
  writeFileSync(join(folder, 'from.tmp'), from, { mode: 0o600 })
  renameSync(join(folder, 'from.tmp'), join(folder, 'from'))
}
