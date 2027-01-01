---
paths:
  - "domains/money/things*"
  - "app/server/things*"
  - "app/src/pages/Things*"
  - "app/src/components/things/**"
  - "app/src/components/fields.tsx"
---

# Things

What the user plans to buy and what they own, on one page (Life › Things). Owner: `financial-advisor`.

- **One file,** `things/things.json`. A copy is always kept when a thing is removed, and an unreadable file is never written over.
- **Never part of spending or the plan.** Belanja already records the purchase, so counting it here would count it twice.
- **The app's Claude runs do not read it.** `things/` is left out of the masked copy (`app/server/maskedCopy.ts`), and Life › Year's line is added in `readYear` only, never in the facts files.
- **The guard** looks for its prices, shops and serial numbers, in `history/` too. Names of things are ordinary words and are not looked for.
- **No receipt file is kept,** only whether the user has one (the user's choice, 2027-01-01).
- **A link** is kept only if it is a plain web address (`domains/money/link.ts`). The app never fetches it.
- **What asks for a tap:** a warranty ending within 30 days, until checked (also on the Dashboard); the warranty of something bought in the last 12 months; the receipt of something under warranty. A missing serial number is never chased.
- **Nothing moves by itself:** what was not bought stays, marked "since" its year, until moved or dropped.
