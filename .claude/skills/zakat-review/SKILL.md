---
name: zakat-review
description: Look at the savings through zakat in Kuala Lumpur - which accounts zakat touches, how Tabung Haji and ASNB handle it, how past rates compare between providers once zakat is counted, and whether more ASNB savings makes sense. Use when the user asks about zakat, ASB or ASNB, Tabung Haji's zakat, whether to save more in ASNB, or comparing providers' returns.
---

# Zakat review

Follow `CLAUDE.md`. Kuala Lumpur's zakat authority is **PPZ-MAIWP**. This skill reports what it and the providers publish, with sources, and weighs it against the user's own savings. It gives **no religious rulings**: where a rule is unclear or sources disagree, say so and tell the user to ask a PPZ-MAIWP officer (1-300-88-5757). The result goes into the file the Savings screen shows; the user reads it there, not in the terminal.

## 1. Read

```
npm run money:savings
```

- `data/savings.facts.json`: each account (balance, purpose, `holds`, `change_year`, `rate_pct`, `growth`, `monthly_sen`), `spread`, `net_worth`, and `public`: **`public.zakat`** (nisab, rates, ASNB Class B, Tabung Haji) and **`public.rates`** (past years by provider, with `basis`).
- `docs/reference/zakat.md`: how it works, with dates and sources. **Read it first.** Update it, dated, when you learn something.
- `data/about-me.json`: faith, wishes, what they said about Tabung Haji and ASNB, and answers already given. **Follow it; never ask again what is answered.** Where they have said how good a return is (for example "after zakat"), test that against the sources, do not just repeat it.
- The previous `data/savings.view.json` and `docs/reference/tax.md` (zakat is a tax *rebate*).

## 2. Check what is stale

Search the web only if needed, in **general words** ("PPZ-MAIWP nisab 2027", "ASNB Class B zakat Wilayah Persekutuan"). Never put the user's figures, accounts, age or name in a search. Prefer zakat.com.my, hasil.gov.my, asnb or tabunghaji sites; say when only media confirm. Then update `domains/money/benchmarks.ts` (figure, `SOURCES` key, dates), run the tests, and say what changed. Check in particular:

- **Nisab** is posted once a year, in the new year. If `public.zakat.year` is behind, look for it.
- **ASNB Class B and Wilayah Persekutuan.** Sources conflict on whether PPZ-MAIWP accepts it (`federal_territories_confirmed`). Look for a PPZ-MAIWP or Mufti Wilayah statement.
- Each new year's rates (TH in March, EPF in February, ASB in December) go into `public.rates`.

## 3. Judge

**What zakat touches** (kinds, from `holds`, `purpose` and the account name; `docs/reference/zakat.md` has the detail). Say per kind whether PPZ-MAIWP says it is zakatable, only on withdrawal (EPF), paid for the holder (Tabung Haji), unclear, or **not covered in the sources** (unit trusts, robo-advisers, PRS, e-wallet funds). Never fill a gap from memory. Crypto counts only if Shariah-verified; ask if unknown.

**Tabung Haji.** Explain plainly: TH pays zakat on depositors' behalf (1979 national fatwa; MKI 2024), says they need not pay again, and announces its rate **after** that zakat. Name the August 2026 dispute once, neutrally, and that the government said the practice is valid. Say what is *not* known: the zakat base (the RM95.3 million against RM3.22 billion distributed suggests zakat on profit, not 2.5% of balances; that is an inference for TH to confirm) and that no separate purification was found. Do not rule on whether paying again is needed.

**ASB and ASNB.** Lay out the two routes side by side (PPZ-MAIWP pay-it-yourself on principal plus income; ASNB Class B at 2.57% of income, opt-in, **cannot be reversed**), and that whether Class B covers a Kuala Lumpur holder is unresolved. Never suggest switching to Class B before PPZ-MAIWP confirms it. Say which ASNB products the sources name, and that others (for example "Ria") are not named: it needs checking.

**Compare providers across years** with `public.rates`, and say plainly it is not like for like: TH's rate is after zakat, ASB's and EPF's are before. Quote years and rates from the file; say which years are only from news snippets. Say which provider paid most and least in the years given, how steady each was, and what each was doing in the bad years (2018 for TH; 2020 for ASB). Any net-of-zakat figure or gap **must come from the facts**, not your head: see Numbers.

**Should they save more in ASNB?** Frame it as a question, never an instruction.

- What is the money for (`purpose`), and does ASNB fit it? A cushion must be reachable and the fund's income is not guaranteed; if you do not know how fast units can be sold, say so. Check `spread`: how much already sits in ASNB, and in funds from the same house.
- Does their total zakatable wealth reach nisab? Which accounts would count? Does the user already pay zakat another way (salary, an annual lump sum, through the app)? If unanswered, ask.
- What would zakat cost on the extra money under each route, against what it is expected to earn, compared with Tabung Haji and EPF, using the rates table.
- Past rates are not promises. Hajj, cushion, tax-relief dates and any wish in `about-me.json` come first.
- "Leave ASNB as is", "ask PPZ-MAIWP first" and "put it in Tabung Haji or EPF instead" are valid answers when true.

**Dates:** nisab changes in January; tax rebate claim (media say pay by 31 December, not confirmed on LHDN's pages); ASNB and TH announcements.

## Numbers

Scripts do the math (`CLAUDE.md`). Quote only: figures in `public.zakat`, `public.rates`, the account facts, and the reference. **Do not compute** zakat due, a net rate, a nisab test or a gap yourself, even though it is simple. If `savings.facts.json` has no zakat figures (today it does not: there is no `zakat` block), say that plainly in the file and the reply, show the **rule** in words, and propose adding `domains/money/zakat.ts` with tests, deciding first how each account maps to a zakat kind. The one example per RM100 in the reference is illustrative and for explaining, not for this user.

## 4. Write

Put it in `data/savings.view.json`, **keeping what is already there** (read it first; this skill adds, it does not replace the savings review). Keep `schema_version`, `based_on` and the existing fields; add to:

- `spotlights` and `well`: leave as they are. `ignored`: add a zakat point only if something due is plainly being left, up to 3 in total.
- `points`: up to 3 in total; if full, replace the weakest, and say so. Zakat-first points start "Zakat:".
- `accounts`: add a one- or two-sentence zakat note into the account's `why`, or a `step`, only for accounts zakat touches.
- `options`: up to 4 in total. Each has a `good`, a `watch_out`, and a `source` that is one of `source_names` (for example `zakat_asb`, `zakat_asnb_class_b`, `zakat_th`, `th_2025`, `epf_history`), never an address.
- `questions`: up to 3 in total, standing alone, only what changes your advice (for example: do you already pay zakat another way; have you asked PPZ-MAIWP about Class B).
- `summary`: add one sentence about zakat; update `written_on`.

Tone: everyday words (`PLAIN_WORDS` in `core/plain.ts`), "you", warm, respectful of faith, never preachy. No guilt. Encourage where earned. If a sentence would be true for anyone, cut it. Not financial or religious advice.

## Reply

Say it is on Savings (`http://localhost:5175/#/savings`). Give the one thing that matters about zakat and ASNB, say what only PPZ-MAIWP or TH can confirm, list what only the user can answer, say plainly that zakat amounts are not in the facts yet (if still true), and link the public sources used.
