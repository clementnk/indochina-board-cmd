# INDOCHINA-2025 // BOARD_CMD

A fast, zero-AI monthly strategy and geopolitics board game covering **September 1945 to December 2025**
(964 monthly turns). It runs entirely in the browser: no server, no install, no account, no network calls.
Your campaign is saved in the browser's local storage.

**Play:** open the GitHub Pages link of this repo (`https://<user>.github.io/<repo>/`). You can also download the
repo and double-click `docs/index.html`. On a phone, use "Add to Home Screen" to get a full-screen app.

## How to play

1. At the start of each month you roll a **dice pool** (5 d6 by default).
2. Tap a die, then tap one of five sections to commit it: **MILITARY**, **LOGISTICS**, **DIPLOMACY**, **COVERT**
   or **ECONOMY**. Tapping a committed die returns it to the pool. You can spend any, all or none of your dice.
3. Each section has a base chance of 35–50%. Every committed die adds **+4% per pip**. Stacking dice adds
   synergy: +3% per extra die, +5% for doubles and +4% when the top two dice sum to 11 or more. The chance is
   capped at 95%. Dice you don't spend ease war exhaustion.
4. **END TURN → NEXT MONTH** resolves every section. It also:
   * moves the rival and the front line;
   * runs historical events and black swans;
   * picks alternate-history branches (early ceasefire, partition lines, escalation, neutral confederation,
     unification);
   * writes 2–4 dispatches;
   * rolls fresh dice.
5. In **1976** the war is over and the sections become Tech & Infrastructure, Trade & Supply Chains, Regional
   Diplomacy & Maritime Security, Domestic Stability, and GDP Growth. Your final score and grade are given in
   **December 2025**.

**[ 1Q / 1Y FAST-SIM ]** lets an advisor play 3 or 12 months for you. **[ NEW GAME ]** lets you pick a side, a
seed (the same seed with the same moves replays the same game) and how many dice to roll each month.

Keyboard: keys `1`–`5` commit your picked-up (or highest free) die to a section, `Ctrl+Enter` ends the turn and
`Esc` puts the die back down.

## Layout

| Path | What |
|---|---|
| `docs/index.html` | The page (GitHub Pages serves the `docs/` folder) |
| `docs/assets/js/01-templates.js` | 175 parameterized dispatch templates and the era lexicon |
| `docs/assets/js/02-engine.js` | Game engine: calendar, dice and odds, theater dynamics, status machine, black swans, anchors, radar, score, saves |
| `docs/assets/js/03-charts.js` | SVG campaign line chart and 11-axis Strategic Power Radar |
| `docs/assets/js/04-cipher.js` | Optional CIPHER scrambling of the dispatch feed |
| `docs/assets/js/05-app.js` | UI controller |
| `docs/assets/css/style.css` | Mobile-first styles (360 px phones up to desktop) |
| `docs/manifest.json`, `docs/assets/icon-*.png` | Installable web-app metadata |
| `scripts/verify_boardgame_sim.py` | Verification: repo, layout and Pages checks, plus a headless engine run |
| `scripts/engine_harness.js` | Runs the real engine under Node for the verifier |

The JS files are classic scripts that share one global (`window.BC`) and load in numeric order. There is no
build step and no dependencies.

## Publish on GitHub Pages

Push the repo, then go to **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, branch
`main`, folder **`/docs`**. The site appears at `https://<user>.github.io/<repo>/`. After changing JS or CSS,
bump the `?v=` query on the asset links in `docs/index.html` so phones don't keep stale files.

## Verify

```sh
python scripts/verify_boardgame_sim.py      # Python 3.11+ (stdlib only) and Node.js on PATH; read the RESULT line
```
