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
  assets/js/02-factions.js    BC.factions: historical data only (FACTIONS, AGENDAS, FORKS, RIVAL_OPS,
                              IMPROVISED_OPS, ACTORS, PATRONS, REL_START, REL_ERA3, REL_EVENTS, HEROES, HERO_FATES)
  assets/js/03-engine.js      BC.engine: Rng (string-seeded sfc32), calendar, sections & odds, effects, dynamics,
                              status machine, SWANS (27), ANCHORS (19), command plan layer, radar, score,
                              resolveMonth, advisorAllocation, storage adapters, Game (the whole game service + saves)
  assets/js/04-charts.js      BC.charts: SVG line chart (+ dice-intervention strip), 11-axis radar, faction flags, esc()
  assets/js/05-cipher.js      BC.cipher: optional feed scrambling (default OFF)
  assets/js/06-app.js         UI controller: tabs (BOARD/BACKLOG/FACTIONS/LOG/STATS), map, tray + hero D20s, sections,
                              turn-start news popup, backlog, relations, heroes, event log, charts, new-game dialog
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

## Factions

* `FACTIONS` in `02-factions.js` holds 8 playable factions. North bloc: `viet_minh`, `nlf`, `pathet_lao`. South bloc:
  `french_union`, `state_of_vietnam`, `cao_dai`, `hoa_hao`, `royal_lao`.
* Each faction sits on one bloc (`state.side`), so the status machine and the rival are unchanged. It adds:
  * `names(era, year)`: its own name pool, used unless its bloc governs a unified state;
  * `start`: offsets to the opening metrics;
  * `edge`: per-section success multipliers (Eras I–II only);
  * `power`: added to player power (Eras I–II only; minors are negative);
  * an optional `handoff`: in Era II, from that month on command passes to another faction, and an EVENT
    announcement is written. An off-road fork can cancel it by setting `flags.no_handoff`.
* `state.faction` is the faction commanding now and `state.faction_origin` is the one chosen. Saves without these
  fields fall back to `DEFAULT_FACTION[side]`, so `SAVE_VERSION` was not bumped.
* Flags are inline SVG in `04-charts.js` (`flagSvg(key)`). `flagNow(s)` gives the bloc state's flag in Era III.

## Command plan (agendas, decision points, rival playbook)

* The data is declarative and lives in `02-factions.js`; the engine evaluates it in `03-engine.js` ("command plan
  layer"). State lives in `state.plan = {agenda, forks, ops, stance, improv_last, record}`. `ensurePlan` gives old
  saves an empty plan.
* `when` uses `{era, structure, status, us, flag, noFlag}`. Goals and tests are `[{stat, gte|lte}]` over control,
  the metrics, dev keys and `rival_strength`. Effects use the normal effect bundle, and forks may also use
  `unify: 'north'|'south'`.
* **Agendas** (`AGENDAS[faction]`): each faction's own dated objectives.
  * At the end of the month before `ym`, the faction in command gets NEW ORDERS.
  * The objective succeeds the first month-end its goal holds, or fails at its deadline, and the reward or
    penalty applies.
* **Forks** (`FORKS[faction]`): decision points, shown 12 months ahead.
  * In month `ym`, the off-road branch is taken only if the `test` is met and the player's stance is `off` (the
    default). `Game.setStance(key, 'off'|'hist')` lets the player follow history on purpose.
  * Off-road examples: Fontainebleau succeeds, the 1956 elections are held, France stays, the sects refuse
    integration, a neutral Laos, a neutral south.
* **Rival playbook** (`RIVAL_OPS`): the rival bloc's historical operations, with `bloc` = north, south or regional
  (Era III).
  * Intel arrives `warn` (3) months ahead.
  * In the op month: attack = 4d6 × rival strength/50 + 2 + 1.5 × power. Defense = 6 + 6 × player power + 1.2 ×
    the pips in the counter section, +3 if that section succeeded. The player wins on defense ≥ attack.
  * **Adaptation:** when `offPath(s)` is true (an off-road fork, or a structure or line that differs from history),
    the rival retargets the player's weakest section, adds +1 power, and improvises `IMPROVISED_OPS` (at most one
    every 18 months while at war).
* All plan narration for a month goes into one `INTEL` announcement placed after the status transitions, which
  keeps the 2–4 rule.
* The advisor commits dice to the counter section in an op month and leans toward the sections of open
  objectives.
* Era I ceasefire talks now end early at 3% a month before 1953-06 and 12% after (was 12% throughout), so the late
  war (Navarre, Dien Bien Phu, Geneva) usually happens.

## Relations

* `state.rel = {actors: {key: {score, hist, side, active}}, envoy: 'auto'|key, last}` holds the score (−100..100)
  of every other active faction (`ACTORS`) and patron (`PATRONS`: moscow, beijing, washington, paris) toward the
  player. `ensureRel` creates entries as actors appear (Beijing in 1949-10, the State of Vietnam in 1948-06) and
  marks them inactive as they leave. Factions are inactive in Era III; only patrons remain.
* Statuses: ALLIED ≥ 50, FRIENDLY ≥ 15, NEUTRAL > −15, HOSTILE > −50, AT WAR ≤ −50.
* **`hist`:** where history alone would put the score. It starts at `REL_START[faction]`, is moved by the dated
  `REL_EVENTS`, and is re-based for patrons at Era III (`REL_ERA3[bloc]`). Every month the score drifts 3% toward
  `hist`.
* **What moves scores:**
  * DIPLOMACY dice send envoys to `envoyTarget(s)`: the player's pick (`Game.setEnvoy(key|'auto')`, and the
    DIPLOMACY card's selector), or `autoEnvoy`.
    * AUTO order: an ally at risk, then a patron slipping below history, then a winnable enemy minor, then the
      relation furthest below history.
    * A success gives (2 + 0.35 × pips), ×1.5 on a critical. A failure costs −1.5, or −3 on a fumble.
  * ECONOMY successes give +1 to allied minors.
* **Effects:**
  * Player power gets `REL_POWER` (0.08) × Σ weight × (score − hist)/100 in Eras I–II. In Era III the same sum
    feeds trade and diplomacy instead. Playing history straight therefore keeps the historical balance.
  * Allied minors (≥ 50) add +1 defense each in enemy-op contests.
  * Hostile defected minors (≤ −50) raid: volatility up, economy down.
  * Courting the enemy's major faction to ≥ 30 adds ceasefire or neutrality pressure.
* **Side switches (minor factions only):**
  * An ally at ≤ −20 defects (rival strength +12 × weight, control −5 × weight). It returns at ≥ 10.
  * An enemy at ≥ 20 is won over (the mirror effect). It goes back at ≤ −10.
  * Any switch makes `offPath` true, so the rival adapts.
* Relation narration joins the month's INTEL dispatch.

## Heroes & influencers

* Data: `HEROES` in `02-factions.js`. Each entry has:
  * `for`: faction keys, or `'any'`;
  * `active`: a `[from, to]` window;
  * `spec`: the specialty section;
  * `type`: field, covert, political or civil, which picks the fates in `HERO_FATES`;
  * `gender`, `origin` and `nation`.
* Historical figures are all deceased. Era III entries are unnamed archetypes, so no living person can be "killed".
  Keep it that way.
* State: `state.heroes = {roster: {key: {status: active|lost|retired, joined, left, fate}}, dice: [...]}`. At most
  `HERO_CAP` (3) are active.
  * `heroRosterMonth` retires heroes whose window closed and admits new ones at the end of each month (and at
    turn −1 for NEW GAME).
  * `rollHeroDice` gives each active hero a D20 (`T{turn}-H-{key}`) through `rngFor(seed, turn, 'hero:key')`.
* Hero dice live outside the d6 pool. `assign`, `clear`, `setAllocation` and the advisor accept them.
* **Odds:** `sectionOdds(base, values, heroBonusPct)` adds `heroBonus` = floor(v/2), +5 in the specialty, 0 on a
  natural 1. A natural 20 forces success.
* **Risk** (`heroRisk`): committed = 0.002 + 0.01 × intensity, +0.006 in MILITARY/COVERT, +0.15 on a natural 1,
  ×0.6 for civil heroes; in reserve = 0.001. A fumble in the hero's section adds +0.03. A successful enemy op hits a
  random hero 10% of the time.

## Backlog & news (UI)

* `view().backlog` (`backlogView`) is the to-do list the BACKLOG tab renders, sorted by `months`. Each item is
  `{kind, title, due, months, what, fail, ...}`. Kinds: `enemy_op`, `objective`, `decision` (carries
  `key`/`stance`/`goals` for the stance buttons), `relation`, `hero`, `era`. `effectText(eff)` turns an effect
  bundle into readable text.
* The turn-start news popup is UI-only (`06-app.js`). It renders `resolution.announcements` as cards and splits
  each INTEL dispatch on ` ▸ `, so keep that separator and the `KICKER: text` prefixes in plan narration.
* The map is `renderBoardMap(svg, data)` in `04-charts.js`.
  * It is original and stylized: Vietnam is 8 bands between the `MAP_W` and `MAP_C` polylines, and band i is
    held by the north when north_share ≥ (i + 0.5)/8 × 100 + 5.
  * Map colors: north `#d95926`, south `#3987e5`.
  * Do not copy any published game's art, card layout or marker names.
* Optional visual check: a headless Edge screenshot (`msedge --headless=new --screenshot`) of `docs/index.html`
  inside a 390 px iframe. This is neither Playwright nor a server. Headless windows cannot go below about 480 px,
  hence the iframe.

## Saves

* `localStorage['boardcmd.v1.game']` holds the active game: `{version, id, state, dice, turns[], ann[], last}`.
  It is about 0.9 MB after a full campaign.
* `boardcmd.v1.archive` holds summaries of the last 20 games; `boardcmd.v1.counter` holds the game id counter.
  `boardcmd.feed.cipher` holds the CIPHER preference.
* On a quota error the save trims old dispatches and retries once. If storage is blocked, the game keeps playing
  in memory and warns.
* All keys are prefixed because every `<user>.github.io` project shares one origin and one quota.
* Changing the save shape means bumping `SAVE_VERSION` in `03-engine.js`. Old saves are then ignored and a fresh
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
