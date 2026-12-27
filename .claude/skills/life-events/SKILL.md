---
name: life-events
description: Keep the events list current - roll past events forward, add known dates, and flag costs still missing. Use when the user asks what is coming up or to update events, and before a money close.
---

# Life events

Follow `CLAUDE.md`. Events live in `data/goals.json` under `events`. You propose, the user approves.

## 1. Read

`data/goals.json`, the yearly commitments in `data/money/setup.json`, and the latest month file.

## 2. Work out changes for the next 12 months

- A past event with `yearly: true`: move it to its next date. Keep the `id` and estimated cost; remove `saved_rm` after confirming it was spent.
- A past one-off event: ask whether to remove it, but only once the month it fell in is closed (`data/money/months/YYYY-MM.json` exists), or is more than three months old. Removing it sooner takes away the allowance that month's score makes for it. A yearly one can move on at any time: the score still finds it.
- Festivals the user tracks or asks for (such as Raya): look up the date with a web search that contains nothing personal. Give the source. If it depends on moon sighting or is not announced, set `notes` to `estimated`.
- New events only from what the user has said. Suggest at most a few, as questions.
- Do not add yearly payments: they come from Planning automatically.
- Never invent a cost. Keep the existing one, or leave it out and ask.
- Do not read email or calendars for plans unless the user asks.

## 3. Show one table, then write

List every change as: event, what changes, why, what you need from the user. Ask once for the batch, then write only what was approved. Each event needs `id` (lowercase and dashes), `name` and `date`. If nothing needs changing, say so in one line.

## 4. Heads-up

Name what falls in the next three months and which events have no cost. Quote set-aside amounts only from a draft or month file.
