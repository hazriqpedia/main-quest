---
name: life-events
description: Keep the Life Hub Events table current - roll past events forward, add known dates, and flag costs still missing. Use when the user asks what is coming up or to update events, and before a money close.
---

# Life events

Follow `CLAUDE.md`. Notion is the source; you propose, the user approves.

## 1. Read

The Life Hub's Events and Commitments, and the latest month file in `data/money/months/`.

## 2. Work out changes for the next 12 months

- A past event with Yearly `yes`: move it to its next date. Keep the ID and estimated cost; clear Saved after confirming the money was spent.
- A past one-off event: ask whether to remove it.
- Festivals and public holidays the user already tracks (such as Raya): look up the next date with a web search that contains nothing personal. Give the source. If it depends on moon sighting or is not yet announced, write `estimated` in Notes.
- New events only from what the user has said or already has in Notion. Suggest at most a few, as questions.
- Do not add annual renewals: they come from Commitments automatically.
- Never invent a cost. Reuse the cost already in the row, or leave it blank and ask.
- Do not read email or calendars for plans unless the user asks.

## 3. Show one table, then write

List every change as: event, what changes, why, what you still need from the user. Ask once for approval of the batch, then write only what was approved. If there is nothing to change, say so in one line.

## 4. Heads-up

Name what falls in the next three months and which events have no cost, so they get no set-aside figure. Quote set-aside amounts only from a draft or month file.
