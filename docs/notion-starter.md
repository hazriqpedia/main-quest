# Life Hub

Fill this in Notion, never in the repository copy. Delete rows you do not need. Do not add account or ID numbers.

## Profile

### About

Background for analysis. All optional.

| Field     | Value |
| --------- | ----- |
| Birthday  |       |
| Height cm |       |
| Employer  |       |
| Role      |       |
| Joined    |       |

### Income

Add a row each time salary or other income arrives. Never overwrite old rows. Net is what reached your bank and is used in the totals. Gross is optional. Date looks like `2026-12-25`.

| Date | Net RM | Gross RM | Note   |
| ---- | ------ | -------- | ------ |
|      |        |          | salary |

### Body

Add a row when you weigh yourself. Never overwrite old rows.

| Date | Weight kg | Note |
| ---- | --------- | ---- |
|      |           |      |

## Commitments

Kind is `bill`, `installment`, `subscription` or `annual`. Due month (1 to 12) is for `annual` only.

| Name        | ID          | Kind         | Amount RM | Due month | Active |
| ----------- | ----------- | ------------ | --------- | --------- | ------ |
| Rent        | rent        | bill         |           |           | yes    |
| Electricity | electricity | bill         |           |           | yes    |
| Water       | water       | bill         |           |           | yes    |
| Internet    | internet    | bill         |           |           | yes    |
| Phone       | phone       | bill         |           |           | yes    |
| Car loan    | car-loan    | installment  |           |           | yes    |
| Streaming   | streaming   | subscription |           |           | yes    |
| Road tax    | road-tax    | annual       |           |           | yes    |

## Monthly log

Copy the block below for each month and put the month in its heading. Tick what you paid. Write an amount after the ID only if it differed.

### YYYY-MM

- [ ] rent
- [ ] electricity
- [ ] water
- [ ] internet
- [ ] phone
- [ ] car-loan
- [ ] streaming
- [ ] road-tax

Notes:

## Savings

One row per transfer. Month looks like `2026-12`.

| Month | Name           | Amount RM | Goal ID        |
| ----- | -------------- | --------- | -------------- |
|       | Emergency fund |           | emergency-fund |

## Goals

Update Current before each close. Domain is `money`, `health` or `career`. Use `RM` as the unit for money. Deadline looks like `2027-12-31`.

| Name             | ID               | Domain | Unit | Target | Current | Deadline | Monthly contribution |
| ---------------- | ---------------- | ------ | ---- | ------ | ------- | -------- | -------------------- |
| Emergency fund   | emergency-fund   | money  | RM   |        |         |          |                      |
| Running distance | running-distance | health | km   |        |         |          |                      |

## Events

Claude keeps the dates up to date and asks before changing anything. You add costs, and any plans Claude cannot know about. Date looks like `2027-03-10`. Annual renewals belong in Commitments, not here.

| Name          | ID            | Date | Estimated cost RM | Saved RM | Yearly | Notes |
| ------------- | ------------- | ---- | ----------------- | -------- | ------ | ----- |
| Raya          | raya          |      |                   |          | yes    |       |
| Year-end trip | year-end-trip |      |                   |          | no     |       |

## Review log

Claude adds a row here after each close, once you approve it.

| Month | Summary | Spend RM | Savings RM | Left over RM | Warnings | Closed on |
| ----- | ------- | -------- | ---------- | ------------ | -------- | --------- |
|       |         |          |            |              |          |           |
