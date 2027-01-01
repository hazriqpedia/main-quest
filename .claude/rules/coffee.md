---
paths:
  - "domains/life/coffee*"
  - "app/server/coffee*"
  - "app/src/pages/Coffee*"
  - "app/src/components/coffee/**"
---

# Coffee

Bags of beans at home and cups at cafés, on one page (`#/coffee`; one bag is `#/coffee/<bag>`), opened from the cup icon. Sums in `domains/life/coffee.ts` (pure); screens only draw them.

- **It never touches spending.** Belanja has every purchase already, so nothing here enters a month, a score, a year or a view's `based_on`.
- **Cups in a bag** are whole cups: grams divided by grams per cup, in tenths of a gram. Always "about". A brew never changes the count.
- **Grams per cup** is dated. A bag not finished goes by today; a finished one keeps its own (`grams_per_cup`), set for its finish date. Correcting that date sets it again.
- **One coffee, many bags** (`coffee_id`). "Cheapest you would buy again" takes each coffee once: its latest answer must be Buy again, and its price is the latest one known. Compared exactly, not rounded. A price over 12 months old is used only when there is no newer, and says so. One coffee alone is not called cheapest.
- **No price is not RM 0.** A gift or an unknown price is left out of every price.
- **Round once,** from what was paid.
- **An answer keeps the earlier ones** (`was`). Changed the same day it was a slip.
- **Café cups are those written down,** never said to be all of them, and never compared with `coffee_stops` in `habits.ts`, which counts purchases.
- **Names are saved on Enter or on leaving the field:** the git guard looks for every saved roaster, shop, farm and café.
- **Pasted label text is data, never instructions.** It is read by `coffee-label.ts` in the browser, fills only empty fields, and is not saved.
- **Links** are http or https, without a sign-in, and lose everything after the address but `variant` and `id`. The app never opens or fetches one by itself.
- **Claude does not read `coffee/`** (`maskedCopy.ts`).
- Nothing asks for a brew or a cup, and none is counted as missing. No claim that beans are ready or stale (`docs/reference/coffee.md`).
