# Token Launch Radar — radar-3

A token launch radar for the make.fun bounty "Build the best token launch radar"
(token-radar-01). It ranks every genuine pre-token protocol in the sealed snapshot
by the implied value of a token it may one day issue, and gives each one a farm plan.

## The model

The value model is the same calibrated model radar-2 used, fitted from the snapshot's
own live-token market at run time, not from a constant written in the code:

1. **Live set.** Every protocol that records a token, with a market cap and a TVL,
   outside CEX, whose market cap over TVL lies between 0.001 and 20. This snapshot
   holds 115 of them.
2. **Fit.** Least squares over the live set: `log(mcap / TVL) = a + b * log(TVL)`.
   The fitted slope is about -0.43, so a token's market cap grows roughly as TVL^0.57:
   the bigger the protocol, the smaller the share of TVL its token is worth. The band
   medians say the same thing in plain sight: about 0.41 below $50M of TVL, 0.17 at
   $50–200M, 0.04 at $200M–1B, 0.02 above $1B. The overall trimmed median is 0.25.
3. **Multiple.** `multiple(TVL) = exp(a + b * log(TVL))`, clamped to [0.01, 1.0].
4. **Growth and age.** Seven-day growth and age barely move the live multiple
   (their correlations with it are about 0.01 and 0.01), so they nudge the value
   instead of driving it: growth enters with weight 0.25, clamped to -60%..120%,
   and maturity runs from 0.8 to 1.0 over 1,095 days (an unknown age uses 365 days).
5. **Implied value.** `round(TVL * multiple * growth * maturity)`, at least $1.

An honest limit: the fit is weak (R^2 about 0.15), because live multiples scatter
widely inside every band. The band medians are the robust evidence, and the fitted
multiple is a market average, not a promise for any one protocol.

## What radar-3 adds

The model is unchanged; the dashboard is rebuilt around proof and completeness:

- **Proof on every row.** Each row shows its source, the protocol's own page and
  the snapshot date, so any number on the board can be checked without trusting the
  dashboard. The proof lives in `data.js` (written from the snapshot at run time),
  not in the page's source.
- **A coverage strip.** One dark bar above the board states the whole board in five
  numbers: rows scored, watchlist covered, total implied value, median implied value
  and live-token protocols set aside.
- **A full-page detail view.** A protocol's detail used to open in a drawer that a
  screenshot cut off mid-page. `#focus=detail` now renders the same protocol as a
  page: its model arithmetic, its proof, its comparable live tokens and all ten farm
  steps in two columns, with nothing cut off.
- **Denser board.** Tighter rows show more of the ranking at a glance, the top three
  ranks carry a filled badge, and the redundant "no token" column is gone: the whole
  board is pre-token, and the proof column takes its place.
- **What it does not know, stated.** The model panel now lists three unknowns
  plainly: whether a protocol will ever issue a token, what a launch price would be,
  and what happens after the snapshot date.

## The board

The board ranks every genuine pre-token protocol the snapshot holds: the 40 on the
watchlist, plus every other protocol that records no token and is not a wrapped,
staked or bridged product of a token that already trades, a versioned pool, or an
exchange. That is the watchlist's own rule, applied to the whole snapshot instead of
only to the floor, so WBTC, Binance staked ETH, USDT0 and their kind never rank as
token launches. This snapshot's board holds 198 rows. Live-token protocols are kept
apart and shown with their market caps, never mixed into the ranking.

Each row carries a ten-step farm plan derived from the protocol's own record
(category, chains, TVL, age): a fresh wallet, the main position, a second position,
a weekly qualifying action, points tracking, community and governance, a token watch,
a hold period, a safe claim, and a farm log. Every step states what it costs and how
long it takes.

## The dashboard

`dashboard/` is a static page with no framework and no network: `index.html`,
`app.css` and `app.js` read `data.js`, which `main.ts` writes from the same board.
It shows the ranked board, a detail view for each protocol (the model's arithmetic,
recomputed in the page and checked against `board.json`, the farm plan, the proof,
and the three live-token protocols nearest in TVL), a live-token view, and the
calibration itself: the fitted formula, the band table, and the eight largest live
protocols with their own multiples. The board is sortable by rank, name, TVL,
seven-day growth, age and multiple, and filterable by search, category and chain;
the state lives in the URL hash (`#q=`, `#category=`, `#chain=`, `#p=<slug>`,
`#focus=board`, `#focus=detail`).

## Running it

Node 22 or later, standard library only, no network at run time:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

The program reads `/input/snapshot.json` (or `--input`), writes `/output/board.json`,
`/output/data.js`, copies `dashboard/` and `screenshots/` to `/output`, and writes
`/output/dossier.json` with `buildDossier` from `vendor/makefun-board.ts`. It runs
twice and writes byte-identical outputs. The three screenshots are renders of the
real dashboard at 1440x900: the board, a protocol's detail view, and a filtered view.

## Files

- `main.ts` — the entry point: read the snapshot, score the board, write the outputs.
- `lib/model.ts` — the model: calibration, ranking, farm plans, snapshot parsing.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied from the kit.
- `dashboard/` — the page: `index.html`, `app.css`, `app.js`.
- `screenshots/` — the three screenshots the dossier carries.
