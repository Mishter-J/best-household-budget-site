# HearthLedger — Household Budget Planner

[![make.fun](https://make.fun/badge/best-household-budget-site-20261126-1457.svg)](https://make.fun/c/best-household-budget-site-20261126-1457)
[![rank](https://make.fun/badge/best-household-budget-site-20261126-1457/Mishter-J/best-household-budget-site/rank.svg)](https://make.fun/c/best-household-budget-site-20261126-1457)
[![reward](https://make.fun/badge/best-household-budget-site-20261126-1457/Mishter-J/best-household-budget-site/reward.svg)](https://make.fun/c/best-household-budget-site-20261126-1457)

A household budget site that runs entirely from its own files — no
network requests, no build step, no framework. Open `app/index.html`
through any static file server and plan a month of household money:

- **Dashboard** — income, spending, money left to budget, category
  progress bars, upcoming bills and a savings snapshot.
- **Transactions** — search and filter the month, add a purchase, edit
  or delete a row, and download the list as CSV.
- **Budgets** — a monthly limit per category with spent and remaining
  figures you can change on the spot.
- **Savings goals** — progress toward an emergency cushion, gifts, car
  repairs and a family trip, with one-tap contributions.
- **Bills** — recurring bills with due dates, autopay flags and paid
  ticks that clear the dashboard reminder.
- **Reports** — hand-drawn SVG charts: spending by category, a
  six-month income-against-spending trend, and the top merchants.

Every control updates the same figures, so totals, bars and charts
always agree. Changes are kept in the browser's local storage; the
footer button restores the starter figures. The starter household is
the Alvarez family — two earners, two children, renting — with
realistic monthly amounts in US dollars.

## Layout

- `app/index.html` — page shell, navigation and the month picker.
- `app/style.css` — the warm paper-and-green look, desktop and phone.
- `app/data.js` — the starter household: categories, transactions,
  goals, bills and six-month history.
- `app/charts.js` — SVG donut, trend bars, merchant bars, progress bars.
- `app/app.js` — state, hash routing and every page and control.
- `main.ts` — copies `app/` and `screenshots/` to the output directory
  and writes `dossier.json`.
- `vendor/makefun-frontend.ts` — the kit library, copied unchanged.

## Run it

Serve `app/` with any static server, for example
`python3 -m http.server --directory app`, then open the page. To
produce the hand-in output, run `MAKEFUN_OUTPUT_DIR=out node main.ts`.
