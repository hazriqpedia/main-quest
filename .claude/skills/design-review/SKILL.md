---
name: design-review
description: Review a screen, flow or proposed change from several sides at once - the user, the product owner, the designer and the page's owner, plus the data scientist when figures are involved and security when data moves - and merge it into one ranked list. Use when the user asks to review, critique or improve the UI/UX or a feature.
---

# Design review

Argument: what to review (a screen, a flow, or a change described in words). With none, review the screens changed on the current branch.

1. If the app is running on a copy of the fixtures, take screenshots at laptop width (phone layout is parked) to share with the reviewers. Never use the user's real data in screenshots that leave the machine, and do not touch a dev server the user is running.
2. Find the page's owner in `docs/ownership.md`. Run these agents in parallel, each once, giving each the same description and any screenshot paths:
   - `user`: walks through the task and says what it is like.
   - `product-owner`: judges value, scope and priority.
   - `designer`: judges flow, layout, wording, states, accessibility and visuals.
   - the page's owner, if it is neither of those: judges whether the page does its job for that area.

   Add `data-scientist` only when the thing reviewed shows or changes a figure, comparison or score, or collects new data: it judges whether the figure means what it says. Give it code and invented amounts, never screenshots of real data. Add `security` only when it changes where data comes from, is kept or goes.
3. Merge their findings into one list, most impact first. Where they disagree, say so and recommend one side. Drop anything that conflicts with `docs/product.md` or `CLAUDE.md`.
4. Present the list, each item with: what, why, effort (small, medium, large), and who raised it.
5. Ask which items to build. A small fix is built at once; anything larger goes through `/deliver`.
