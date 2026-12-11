# AGENTS.md — INDOCHINA-2025 // BOARD_CMD — single source of truth

This file is the canonical brief for every coding agent working on this repo (Claude Code, Google Antigravity,
Codex, anything else). `CLAUDE.md` only imports it. If something here is wrong, fix it here. Player-facing docs
are in `README.md`.

## What this is

INDOCHINA-2025 // BOARD_CMD is a fast, **zero-AI, static, browser-only monthly strategy & geopolitics board game**
spanning **September 1945 to December 2025** (964 calendar months, one turn = one month). It is published with
**GitHub Pages from the `docs/` folder** (the same pattern as the ATC-WG-021226 / STRATCOM project). It has no
backend, no build step, no dependencies and makes no network calls. Saves live in `localStorage`.

History: it began as the WAR_ROOM simulation (FastAPI + SQLite + Ollama/gemma4). It then became a FastAPI board
game. Now it is a pure static site. All Python server code, the venv, Ollama/LLM code and launchers were deleted.

## Each month

1. A **dice pool** is rolled: default 5 d6, +1 die when logistics (trade in Era III) ≥ 75, −1 die when war
   exhaustion ≥ 85, always between 3 and 8 dice. Each die has a unique `die_id` (`T{turn:03d}-D{n}`) and a
   `value` from 1 to 6.
2. The player commits **any, all or zero** dice to `MILITARY`, `LOGISTICS`, `DIPLOMACY`, `COVERT`, `ECONOMY`.
   * Era III labels: Tech & Infrastructure, Trade & Supply Chains, Regional Diplomacy & Maritime Security,
     Domestic Stability & Counter-Intel, Industrial & GDP Growth.
3. **Odds** (`engine.sectionOdds`, the only formula):
   * base 35–50%, taken from the section's related metric;
   * +4% per pip;
   * synergy: +3% per extra die, +5% for any doubles, +4% when the top two dice sum to 11+;
   * capped at 95%.
4. **END TURN** (`Game.endTurn`) runs, in order:
   * resolve each section: criticals ×1.6, fumbles ×1.5, committed pips scale gains by 1 + 0.04·pips;
   * reserve relief for unspent dice;
   * theater dynamics: the rival rolls 4d6 against player power, plus overextension, attrition, drift and
     development growth/decay;
   * historical anchors;
   * the status machine;
   * the black-swan roll;
   * era hand-off;
   * radar and score;
   * 2–4 announcements;
   * then `YYYY-MM` advances by one month and a fresh pool is rolled.

## Quick start

```sh
# play locally: double-click docs/index.html (classic scripts work from file://)
# verify (no pytest / Playwright / servers; Python stdlib + Node.js):
cmd /c python scripts\verify_boardgame_sim.py <nul
```

## Repository map

```
AGENTS.md / CLAUDE.md / HANDOFF.md / README.md / .gitignore
docs/                         GitHub Pages root (Settings → Pages → main, /docs)
  .nojekyll                   serve files as-is
  index.html                  the page; loads assets/js/0N-*.js in order with ?v= cache-busting
  manifest.json               installable web app (relative start_url)
  assets/icon-180.png, icon-512.png
  assets/css/style.css        mobile-first styles (360px → desktop)
  assets/js/01-templates.js   BC.templates: 175 templates, era lexicon, pickTemplate (12-month no-repeat), render
  assets/js/02-engine.js      BC.engine: Rng (string-seeded sfc32), calendar, sections & odds, effects, dynamics,
                              status machine, SWANS (27), ANCHORS (19), radar, score, resolveMonth,
                              advisorAllocation, storage adapters, Game (the whole game service + saves)
  assets/js/03-charts.js      BC.charts: SVG line chart (+ dice-intervention strip), 11-axis radar, esc()
  assets/js/04-cipher.js      BC.cipher: optional feed scrambling (default OFF)
  assets/js/05-app.js         UI controller (tray, sections, END TURN, fast-sim, feed, dialog, charts)
scripts/verify_boardgame_sim.py   verifier (static checks + runs the harness; ends with os._exit(0))
scripts/engine_harness.js         loads the docs/ engine under Node and prints JSON measurements
data/                         local leftovers only (git-ignored)
```

## Timeline & eras

* Turn 0 = 1945-09 and turn 963 = 2025-12 (`turnToYm`, `turnOf`, `ymStr`). Era II starts at turn 112
  (1955-01) and Era III at turn 364 (1976-01). After 2025-12 the game is `finished` and END TURN throws
  `GameError`.
* **Era I (1945–1954), French Union vs. Viet Minh:** August Revolution → war → ceasefire talks → settlement.
  * The settlement comes from talks, from a negotiated deal from mid-1953, from a military decision at a
    northern share ≥ 92 or ≤ 8, or is forced in July 1954.
  * Outcomes: total revolutionary victory, a French-associated state, or partition at the 13th, 16th, 17th or
    18th parallel.
* **Era II (1955–1975):**
  * The partition path runs cold peace → southern insurgency → superpower escalation → negotiated drawdown →
    final offensive.
  * Other outcomes: a neutral confederation, unification at a northern share ≥ 88 or ≤ 12, or the forced
    December 1975 settlement.
  * Unified worlds play resistance or insurgency variants instead.
* **Era III (1976–2025):** the sections switch to development. Statuses run reconstruction → market reform →
  global integration, with border-war interludes and referendum reunification in divided worlds. In a unified
  world the player runs the unified state, and control means sovereignty.

## Saves

* `localStorage['boardcmd.v1.game']` holds the active game: `{version, id, state, dice, turns[], ann[], last}`.
  It is about 0.9 MB after a full campaign.
* `boardcmd.v1.archive` holds summaries of the last 20 games; `boardcmd.v1.counter` holds the game id counter.
  `boardcmd.feed.cipher` holds the CIPHER preference.
* On a quota error the save trims old dispatches and retries once. If storage is blocked, the game keeps playing
  in memory and warns.
* All keys are prefixed because every `<user>.github.io` project shares one origin and one quota.
* Changing the save shape means bumping `SAVE_VERSION` in `02-engine.js`. Old saves are then ignored and a fresh
  game starts.

## Announcements

* Categories: `military_clash`, `convoy_interdiction`, `diplomatic_shift`, `covert_op`, `economic_shock`,
  `black_swan` (one template per swan), `postwar_development`.
* Placeholders: `[FACTION_A] [FACTION_B] [REGION] [ROUTE] [TARGET] [DELTA] [PARTNER]`.
* Tones:
  * `win`: A beats B. A is the player on a success and the rival on a failure.
  * `setback`: A is the player and suffers.
  * `event`: black swans.
* Every era has 58 `win` templates. That is more than 12 months × 4 slots, so the 12-month no-repeat rule can
  never run dry. Keep it that way when editing.
* `render` fixes doubled articles ("A the Viet Minh" → "A Viet Minh").

## Conventions & rules for agents

- **Windows terminal rules:** do not run `pytest`, do not run Playwright, and do not start background servers
  from an agent session. Verify with `cmd /c python scripts\verify_boardgame_sim.py <nul` and read its
  `RESULT` line.
- **Static only:**
  * no backend, no `fetch`/XHR/WebSocket, no CDN, no ES modules;
  * classic scripts sharing `window.BC`, loaded in numeric order;
  * relative asset paths only, because Pages serves the site under `/<repo>/`.
  * New JS files must follow the `0N-name.js` naming and be added to `index.html` in order.
- **Zero AI:** never add Ollama, model calls or chat features.
- **Determinism:** all game randomness goes through `rngFor(seed, turn, salt)`. Never use `Math.random` inside a
  resolution. The only use is picking a random seed for NEW GAME.
- After changing anything under `docs/assets/`, bump `?v=` in `docs/index.html` (the verifier compares script
  order, not the version number).
- **Frontend:**
  * text is always HTML-escaped with `esc`;
  * mobile-first with `@media (max-width: 430px)` and `(max-width: 360px)`;
  * no fixed width, min-width or grid track above 360px outside `min-width` queries;
  * tap targets ≥ 44px;
  * SVG charts drawn on demand, with no animation loops.
  * Chart palette (validated on `#0f1216`, dark): Control `#d95926`, Logistics `#3987e5`, Economy `#199e70`,
    Attrition `#9085e9`, dice interventions `#c98500`.
- English only in templates and UI.
