---
name: deliver
description: Take one piece of work on main-quest from idea to done with its owner - brief, consults, build, sign-offs, and the roadmap updated. Use when the user asks to deliver, build or start an item from the roadmap (by number or in words), or asks for a change to the app that affects a screen, a figure or data.
---

# Deliver

Argument: a number from the list in `docs/roadmap-2027.md`, or a request in words. With none, run `product-owner` with "what should we do next?" and let the user choose.

Agents cannot call each other. You, the main session, run each one and pass on the brief and what the others said. **Nothing from the data folder goes into a brief, a consult or a report:** use code and invented amounts.

## 0. Small fix?

A bug fix or a wording change that alters no figure, no data flow and no layout: `engineer` builds it, the owner signs off, then step 6's checks. Skip the rest. If it turns out bigger, start again at step 1.

## 1. Find the owner

`docs/ownership.md` says who. A new tab, or work across areas, goes to `product-owner`. For a request that is not on the list, `product-owner` first says whether it should be, with what priority, and where; it takes the next free number.

## 2. The brief

Run `user` on the task as it is today, then the owner. The owner returns, in under a page:

- the user's problem, in the user's words
- the smallest version, and what is left out
- the screens and data it touches
- the measure that will show it worked
- who must be consulted, and the question for each

Show the user the brief. Go on only when they agree to it.

## 3. Consults

Run the ones named in the brief in parallel, each with the brief and its question. Always add `designer` if the user will see a difference, `data-scientist` if a figure or stored data changes, and `security` if data moves somewhere new, or a Claude run, connector, package, program call or backup changes. Each answers **agree**, **agree with a change**, or **block** with a reason.

## 4. Disagreements

- `product-owner` decides, with a dated entry for `docs/decisions.md` naming who disagreed and why. If it is one of the two sides, ask the user.
- A `security` block based on "Never loosen these" in `CLAUDE.md` or on `SECURITY.md` goes to the user. Never build round it.

Tell the user what changed in the brief, in a few lines.

## 5. Build

`git fetch`, then a branch from the latest `main`. If another session is using the folder, work in a separate one (`git worktree`). Set the item to `building`. `engineer`, or you by its rules, builds only what the brief says.

## 6. Before it is done

1. The owner answers its own checklist, line by line, from the finished change.
2. `designer` signs off what is seen, `security` a changed data flow, `data-scientist` a changed figure. `user` tries it again.
3. `npm run test:run`, `npm run lint`, `npm run typecheck`, `npm run check:screens`, `npm run guard`.

A sign-off that asks for a change goes back to step 5. After two rounds, ask the user.

## 7. Close it

- The item becomes `built` with the date and moves to the foot of the list. Whatever was left out becomes a new `proposed` item with a priority from `product-owner`, or is dropped.
- The owner's notes in `docs/owners/2027/` are corrected, and a choice that was made goes in `docs/decisions.md`.
- Do not commit or push unless the user asks.

## Report

The item's number and owner; what the user can do now that they could not before; each sign-off and by whom; what the checks said, including any that was skipped; which item moved; and what still needs the user's eyes.
