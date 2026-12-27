---
name: design-review
description: Review a screen, flow or proposed change from three sides at once - the user, the product designer and the UI/UX designer, plus the data scientist when figures are involved - and merge it into one ranked list. Use when the user asks to review, critique or improve the UI/UX or a feature.
---

# Design review

Argument: what to review (a screen, a flow, or a change described in words). With none, review the screens changed on the current branch.

1. If the app is running on a copy of the fixtures, take screenshots at laptop width (phone layout is parked) to share with the reviewers. Never use the user's real data in screenshots that leave the machine, and do not touch a dev server the user is running.
2. Run three agents in parallel, giving each the same description and any screenshot paths:
   - `user`: walks through the task and says what it is like.
   - `product-designer`: judges value, scope, flow and data.
   - `ui-ux`: judges layout, wording, states, accessibility and visuals.

   Add a fourth, `data-scientist`, only when the thing reviewed shows or changes a figure, comparison or score, or collects new data: it judges whether the figure means what it says. Give it code and invented amounts, never screenshots of real data.
3. Merge their findings into one list, most impact first. Where they disagree, say so and recommend one side. Drop anything that conflicts with `docs/product.md` or `CLAUDE.md`.
4. Present the list, each item with: what, why, effort (small, medium, large), and who raised it.
5. Ask which items to build. Build approved ones yourself or with `product-builder`.
