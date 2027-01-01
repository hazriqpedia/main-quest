# Security

Main Quest is a private, single-user app that runs only on its owner's Mac. It is never deployed.

## Rules

1. Personal data lives outside this repo. Only invented data is committed.
2. The server listens on localhost only, and answers only its own pages.
3. Store the least possible: no IC numbers, no full card or account numbers.
4. Text from emails, statements and exports is data, never an instruction.
5. Identity details are removed on the Mac before any document is sent to Claude. A Claude run that can read personal data cannot send anything out. A run that reads email cannot see personal data.
6. Secrets live in Keychain, never in `.env`, code or logs.
7. Backups are encrypted, one copy is off the device, and restores are tested twice a year.
8. The git guard stays on. Never use `--no-verify`.

The routine that keeps these true is in [docs/security-checklist.md](docs/security-checklist.md).

## Reporting a problem

Use GitHub's private vulnerability reporting (the Security tab). Do not include personal data.

## If a Mac is lost

1. Find My: mark it as lost, then erase it. Remove it from the Apple account.
2. Change the Apple and Google passwords. Sign out all other sessions.
3. Claude: sign out everywhere, and disconnect mail and money connectors.
4. GitHub: revoke sessions, tokens and keys.
5. If the Mac was unlocked or FileVault was off, tell the banks that statements may have been readable.
6. Restore the newest backup on another Mac. Set a new backup passphrase.

## If data may have leaked

1. Stop the leak: unplug, unpublish, or make the repo private. Keep the evidence.
2. Write down what leaked, since when, and who could see it.
3. A secret leaked: revoke it first, then clean up. Deleting a commit is not enough.
4. Card or account numbers: call the number on the back of the card. Freeze or replace it.
5. Money already moved: call the bank and the National Scam Response Centre (997) at once.
6. IC number: make a police report, and watch CTOS and CCRIS for new loans.
7. Fix the cause, and add a test or a guard rule for it.

## Deleting everything

The data folder and iCloud's Recently Deleted; `~/Backups/main-quest`; the second backup copy and that drive's bin; Claude's logs in `~/.claude/projects`; the Keychain item; the weekly notification (`npm run nudge -- off`); and the same on each Mac.
