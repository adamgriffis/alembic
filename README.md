# Alembic

A daily flow puzzle at https://alembic.adamgriffis.me. A chemist's bench has flasks joined by tubes. Step 1: guess which flask fills first. Step 2: cork the tubes so the chemist's flask fills first, using as few corks as you can. Standalone site with Griffis login and the Daily Games Tracker. Not in the Curiosity Cabinet. The Griffis Daily Games app listing is not part of this repo.

Spec and mockup: the handoff repo's `alembic/spec.md` and `mockup.html`. Where they differ, the spec wins (see "Spec notes").

## Commands

- `npm run build` writes `dist/` (page with engine, practice boards and text inlined, the account bundle, `public/`). `npm run dev` serves it with the `/api` functions on port 5342 (`ALEMBIC_PORT`).
- `npm test` runs text, engine, data, server and art tests, then the build check and browser tests (about 40 seconds). Browser tests use `CHROMIUM_PATH` (default `/opt/pw-browsers/chromium`) and never trace. `SKIP_BROWSER=1 npm test` skips them. `npm run test:browser -- layout` runs one section (`header`, `layout`, `play`, `saves`, `idle`, `campaign`). `header` signs a made-up player in against a faked account project; `SHOTS=<folder>` saves its screenshots.
- `npm run test:slow` regenerates sample days and runs the random-player ramp check. It never writes into `data/` or `docs/`.
- `npm run generate -- --from 2026-12-17 --to 2027-12-31` builds days into `data/days.json` and `data/generation-log.json` (about 40 seconds for 380 days).
- `node scripts/write-docs.js --write-docs` rewrites `docs/tuning.md`. Scripts never write into `docs/` without that flag.
- `sh art/make-icons.sh` rebuilds the icons and share card from `art/source/` (ImageMagick, and Chromium for the favicons).

## How a day works

- `data/days.json` holds every built day (day 1 is 2026-12-17, to 2027-12-31). The page does not contain it. `GET /api/day?tz=<zone>` returns only today's board by the server clock in the player's time zone, with no solution, target data or chemist's corks. Only today is playable.
- `src/layout.js` is the pure board geometry. For the box the board must fit, it picks the square size, column pitch and row spacing, keeps labels at least 11 px on screen, and moves each cork spot along its own tube so spots stay apart. The page only draws what it returns.
- `src/engine.js` is the pure rules engine (exact fractions, `run`, `preview`, `score`). `src/gen.js` builds a day answer first (the chemist's corks, then decoys) and checks it with a brute-force solver. `src/text.js` holds all player text with every number and name templated. Engine, generator and days are separate and pure.
- Saves: key `alembic.save`, `SAVE_VERSION` in `src/page.html`. Bump it when rules, data or the saved shape change. An old save is discarded with a message. A finished day shows the result and share card at once on reload; there is no replay of scoring.
- localStorage keys all start `alembic.`.

## Settings (Vercel)

| Variable | Used by | Notes |
| --- | --- | --- |
| `VITE_ACCOUNT_SUPABASE_URL`, `VITE_ACCOUNT_SUPABASE_KEY` | Griffis login (build time) and `/api/dgt-result` | Public values. Without them the Sign in chip is hidden. |
| `DGT_KEY` | `/api/dgt-result` | The tracker's key. Never commit it. |
| `ALEMBIC_NOW` | `/api/day` | Pins the server clock for tests. Ignored when `VERCEL_ENV` is `production`. |

Signed in, results go to the player's `game_stats` row `alembic`, and today's result goes to the tracker through `/api/dgt-result` if sync is on.

## The header and Send feedback

- The header stays on one row at every tested size. Nothing in it shrinks except the player's name, which ends in dots. Phones show the player's picture without the name.
- The menu button holds **Send feedback**, and **Sign out** when signed in. Send feedback opens the shared form (`https://play.adamgriffis.me/feedback/v1.js`, app id `alembic`; griffis-daily-games `docs/feedback.md`) with the board's state. F8 and three fingers held still open it too. There is no corner button: on a phone it would sit on the panel.

## Spec notes (differences from the mockup)

- The mockup's day picker and review controls are gone. Player text uses the spec's word map directly (no regex mapping). Flask names are Greek letters, not the mockup's Balinese names.
- The tutorial practice has four flasks as the spec says; the mockup had two. Premise text is rephrased so it holds no typed numbers; the year is templated.
- Prompts: "Tap a flask to make your guess." and "Place a cork." replace the mockup's terrace wording.
- The generator caps boards at 6 columns by 7 rows and rejects a day from Tuesday with no decoy (`docs/tuning.md`). The mockup's `layoutRows` bug (rows with a divider and a terrace were squeezed) is fixed.
- The end card is a dialog. There is no tracker link in the header. A plaque shows the flask name only. Hints follow the weekday build, not "first time that week". A replay button follows the runs.
- Cork targets on phones are below the spec's 44 px, because the whole board must fit the screen. `src/layout.js` keeps every pair of cork spots at least 20 px apart at all the tested screen sizes (it aims for 23 px), and a tap picks the nearest spot. `tests/layout.test.js` checks this on every sixth day in `npm test` and on every day in `npm run test:slow`. Phones smaller than the tested sizes (for example 360x640 portrait) can still fall below 20 px.
- No human playtest has happened. Balance numbers come from a random bot only.

## Art

The raster art was painted with the Codex CLI (`codex exec` with an image request) and cut out with `art/cutout.py`: the night laboratory backgrounds, the walnut shelf and stone trough tiles, the glass carboy on its brass stand, the cork, the paper tag, the app icon (`art/source/icon.png`) and the share card picture (`art/source/share-bg.jpg`). Flasks, tubes, taps and labels are SVG drawn by the page. The raw generations are not kept in the repo (`art/codex/` is ignored).
