/**
 * The weekly goal notification (core/nudge.ts).
 *
 *   npm run nudge             say whether it is on
 *   npm run nudge -- on       turn it on, and show one now so macOS can ask to allow it
 *   npm run nudge -- off      turn it off and remove its files
 */
import { spawnSync } from 'node:child_process'
import { agentFile, isOn, LABEL, removeNudge, WORDS, writeNudge } from '../core/nudge.ts'

const wanted = process.argv[2]
if (process.platform !== 'darwin') {
  console.log('The weekly notification is only on a Mac.')
  process.exit(1)
}
const me = `gui/${process.getuid()}`
const launchctl = (...args) => spawnSync('/bin/launchctl', args, { stdio: 'ignore' }).status === 0

if (wanted === 'on') {
  launchctl('bootout', `${me}/${LABEL}`)
  writeNudge()
  if (!launchctl('bootstrap', me, agentFile())) {
    removeNudge()
    console.log('macOS did not accept it, so nothing was turned on.')
    process.exit(1)
  }
  spawnSync('/usr/bin/osascript', ['-e', `display notification "${WORDS}" with title "main-quest"`])
  console.log('On: Sundays at 8 in the evening, only when a goal has gone quiet for 10 days.\nOne was shown just now. If you did not see it, allow Script Editor under System Settings, Notifications.\nOpen the Dashboard once so it knows when to look. Turn it off with: npm run nudge -- off')
} else if (wanted === 'off') {
  launchctl('bootout', `${me}/${LABEL}`)
  removeNudge()
  console.log('Off. Its files were removed.')
} else if (wanted) {
  console.log('Use: npm run nudge -- on, or npm run nudge -- off')
  process.exit(1)
} else console.log(isOn() ? 'The weekly notification is on.' : 'The weekly notification is off. Turn it on with: npm run nudge -- on')
