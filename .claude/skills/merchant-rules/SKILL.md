---
name: merchant-rules
description: Categorize new merchants and shrink "other" by proposing additions to merchant_rules.json. Use when a draft lists unmatched merchants or the user wants to fix categories.
---

# Merchant rules

Follow `CLAUDE.md`.

1. Read `unmatched_merchants` in the latest `data/money/months/*.draft.json`, `data/merchant_rules.json`, and `docs/categories.md`.
2. Propose one rule per merchant, largest total first, as a table: merchant, total, category, match text. Where you cannot tell what a merchant is, ask. Do not search the web for merchant names without permission.
3. Wait for approval, then update `data/merchant_rules.json`.
4. Run `npm run money:draft -- YYYY-MM` again and report what is still unmatched.

Rule format:

```json
{ "match": "text in the merchant name", "category": "food", "commitment_id": "optional" }
```

- Matching ignores case; the longest `match` wins.
- Keep `match` specific enough not to catch other merchants.
- `commitment_id` is only for merchants that are a fixed commitment already listed in Notion (an electricity bill logged in Belanja too). Those rows are left out of variable spend, so confirm each one.
- To keep something in "other" on purpose, add a rule with category `other`.

Rules apply to drafts and future closes. Closed months do not change.
