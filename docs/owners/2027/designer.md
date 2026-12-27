# Designer: 2027

**Mission.** Each screen answers its one question in a few seconds.

What it owns: [ownership.md](../../ownership.md). What comes next, and what is done: [the one list](../../roadmap-2027.md#the-list). This file holds only the notes behind those items, so it gives no order and no status.

## Notes

### Navigation (item 30)

```
Today   Dashboard · Life · Finance · ✳ · Setup · About
        Finance: This month · Planning · Savings · Loans · Tax · Credit   (Review has no tab)
        Life:    Goals · Career · Health · Your year

2027    Home · Money · Life · ✳ Ask · Setup
        Money: This month (Checklist | Review) · Plan · Savings · Borrowing · Tax
        Life:  Goals · Career · Health · Safety net · Your year
```

- **Money, not Finance:** the plain word the docs already use. **Home,** as narrow screens already say.
- **Review inside This month,** as a two-way switch: visible without adding a tab.
- **Borrowing = Loans + Credit:** what you owe and how lenders see you, on one page. The yearly report stops taking up a tab.
- **Ask** gets a word beside the ✳. **About** moves into Setup as Help.

### The question each screen answers

A screen is done when this is answered in a few seconds. What each screen gains is in its owner's notes.

| Tab | Answers |
|---|---|
| **Home** | Am I okay, and what is the one thing to do? |
| **This month** | Did I pay everything? |
| **Review** | How did the month go, and why? |
| **Plan** | Is my usual month realistic? |
| **Savings** | Am I saving enough, for the right things? |
| **Borrowing** | What do I owe, when am I free, how do lenders see me? |
| **Tax** | What can I claim this year? |
| **Goals** | What am I aiming for, is it moving, what do I do next? |
| **Career** | Am I growing, and am I ready if work changes? |
| **Health** | Is my body heading where I want it to? |
| **Safety net** | What if something goes wrong? |
| **Your year** | How did this year go? |
| **Ask** | I have a question about my records |
| **Setup** | What does the app know, and is it current? |
| **Start 2027** | What do I carry into the new year? |

### Across every screen (items 59, 63, 62, 20, 61)

- **Contrast:** text that carries meaning in zinc-400 or brighter, not zinc-500 on the near-black background. 12px is the smallest label.
- **Every Refresh says how long it will take and how much of the plan it will use** before it starts.
- **Instant tab switches:** show the last data at once and refresh behind it.
- **A recovery screen** instead of a blank page when a file fails to load (section 10).
- **⌘K** to jump to any tab, month or action. A Mac-only app can afford one keyboard habit.

### Design 2.0 (item 58)

Which screens have moved, and what is left: section 13 of [the 2.0 standard](../../main-quest-minimal-design-2.0.md). Move a screen when its owner next changes it, rather than all at once.

### One word per thing (item 60)

"Instalment" is spelled two ways on screen; Malaysian banks write "instalment". Code ids stay as they are.

## Proposed for 2027

Written 2026-12-27, from the code, as the starting point for a brief. Letters (new A, B, C) are the owner's own; items 99 to 105 in the list came from them. **Where this differs from the list, the list wins.**

- **30, CHANGE.** Not worth it as written, because the names are learned. New wording: "Review is a tab again, and Ask and Setup have words beside their icons." S, Q1, needs product-owner. Drop the renames (Money, Home, Plan, Your year) and the merged Borrowing page.
  - Already built: About moved into Setup (`app/src/components/setup/Footer.tsx:30`).
  - Review takes the tab Credit gives up (new B), so Finance stays at seven. Until then it has eight.
- **58, CHANGE.** Not a project of its own. New wording: "This month and Review move to 2.0 with item 3, Credit with new B; any other screen when its owner next changes it." No separate size. Review is missing from the table in section 13 of the 2.0 standard; I will add it.
- **59, CHANGE.** M to S, Q1. Zinc-500 text is about 4:1 on our background, under the 4.5:1 minimum, and is used 486 times. Smallest version: brighten that one colour in `app/src/index.css`, then raise the 44 labels at 10–11px to 12px, except where a chart has no room. Check that muted and secondary text still look different.
- **60, MERGE into 59** as "Text is easy to read and says one thing". The wrong spelling shows in only about four places (`Loans.tsx:75`, `About.tsx:35`, `LoansRow.tsx:10` and `:15`, `domains/money/plan.ts:215`). Add the words the user did not understand:
  - "Restore drill" becomes "Check that your backup opens"
  - "Money review" becomes "Close November"
  - "total not confirmed" becomes "check your payslip for the total"
  - "Which relief?" becomes "Choose a tax relief"
- **61, DROP.** A shortcut must be remembered, and a monthly app gives little practice. Words in the navigation solve the same problem.

### New items

**A. Every unpaid bill by name on the Dashboard, last month's too.**
- **Problem:** the row says "Pay 5 bills" (`domains/money/next.ts:174`). It reads only the current month, and shows nothing if that month has no entries yet (`app/server/home.ts:76`, `:153`). On 1 January an unpaid December bill is therefore not named.
- **Smallest version:** names under the title, soonest first, plus the same row for last month until it is closed. Neither ever folds.
- **Measure:** no unpaid bill is missing from the Dashboard, held by a test on 1 January.
- S, Now. Owner: product-owner, with financial-advisor.

**B. Credit on one short page, opened from Loans, with no tab.**
- **Problem:** a once-a-year report has a permanent tab, and shows each card and loan up to three times (`Credit.tsx:172`, `:187`, `:346`, `:397`).
- **Smallest version:** remove the side cards "Loans" and "Since the first report", and the "What the latest report lists" section. Keep any late payment under Worth a look. Loans gets one row: score, date, "Open".
- **Measure:** each card and loan has one place for its details.
- M, Q2. Owner: financial-advisor.

**C. About becomes half a page of Help.**
- **Problem:** it lists 15 terminal commands and leaves out Loans, Tax, Credit and Finance › Year.
- **Smallest version:** keep the four steps, the privacy line and the disclaimer. Delete the page list and the skill list; the skills go to `README.md`.
- **Measure:** no terminal command on About.
- S, Q1. Needs product-owner (`CLAUDE.md:88` requires the skill list), and engineer for the README and `About.test.tsx`.

## Needs from other owners

- Each page's owner: the one question its screen answers, agreed before a move to 2.0.
- `product-owner`: the call on navigation.

## Open questions

- Is navigation worth changing at all, now that the old names are learned?
