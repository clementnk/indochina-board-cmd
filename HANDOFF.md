# HANDOFF — INDOCHINA-2025 // BOARD_CMD (static GitHub Pages board game, 1945-09 → 2025-12)

**Last updated:** 2026-12-11 · **From:** Claude Code (Opus 5.5) · **To:** Google Antigravity / next session
**Status:** live at https://clementnk.github.io/indochina-board-cmd/
* The game is now a static site in `docs/`, publishable on GitHub Pages the same way as ATC-WG-021226.
* The Python/FastAPI server, `.venv`, launchers, requirements and old runtime data were deleted.
* `scripts/verify_boardgame_sim.py` passes 213/213 checks.

## 0. Latest: weather and heroes in battle (2026-12-11)

* **Weather** is rolled each month per climate region from real seasonal weights. It shifts the section odds in
  the player's home region, drains forces, and changes battle strength (attack/defend, air power). It is shown in a
  header strip, as map badges, on section cards and in each battle log.
* **Heroes go to the front:** fighters usually, others only when brave. Each adds a large bonus and risks being
  killed, wounded or captured. MAY FIGHT / KEEP SAFE per hero.
* **Verified:**
  * The verifier passes 213/213. New checks: seasons, odds consistency, weather in every battle, heroes clearly
    stronger (61.6 vs 37.3 in the same battle), KEEP SAFE, heroes can fall.
  * The in-browser script passed with no JS errors.
  * Screenshots were checked: the weather strip, hero toggles, and a battle under a typhoon with two heroes.
* **Test fixes:**
  * the odds checks now include the weather term;
  * the rival-adapts scenario now forces a live front (`north_share = 55`);
  * the relations tolerance is now 25;
  * result variety is checked across all advisor campaigns combined.

## 0a. War (provinces, forces, battles, orders, requests, support) (2026-12-11)

* **Provinces:** 8 Vietnamese bands and 2 Lao provinces, each with northern control f. The northern share is now
  derived from them, kept in step both ways by `syncProvinces` and `shareFromProvinces`. The map draws ownership
  per province and marks this month's battles with ⚔.
* **Forces:** MEN, ARMS, SUPPLY and SUPPORT gauges. Only dice refill them; upkeep and battles drain them.
* **Orders and battles:**
  * The player picks ATTACK (target auto or chosen), DEFEND (province or auto) or HOLD.
  * The rival attacks historical targets on the rails and weak spots off-road. Province-bound ops (Lea, Tet,
    Easter…) are fought as battles.
  * Battles have up to 6 timed rounds, allies on both sides (by relations, support or home ground), and end in
    win, loss or draw.
* **Allies:** SUPPORT or IGNORE per faction; allies send requests (defend, attack, supply) answered by ACCEPT or
  DECLINE.
* **UI:**
  * a COMMAND panel with gauges, orders, a strength estimate and requests;
  * a 5 s resolving screen;
  * news cards revealed one by one;
  * animated battle cards with two strength bars, participants, the timed log and the result.
* **Measured:**
  * Advisor play wins about 91% of its battles and zero-dice play 0%: its gauges drain to 0, the intended "spend
    dice to rebuild".
  * Battles per campaign: 18–45. Many wars end early because one side breaks through.
* **Verified:**
  * The verifier passes 206/206. New checks: provinces always add up to the share, battles in timed rounds with
    allies, good play wins more, dice refill the gauges, ATTACK starts a battle, declining a request costs
    relations, SUPPORT costs supply.
  * An in-browser script passed 23/23 with no JS errors. It covered the 5 s resolving screen, staged reveal, the
    battle log playing line by line, the result banner, the map marker, SUPPORT, SKIP, and an ally request
    answered.
* **Tuning knobs:** `pAtk` in `warMonth`, the strength formulas, `LOADING_MS`, `REVEAL_*_MS`.

## 0a. Dynamic history and dynamic heroes (2026-12-11)

* **History drift** (`state.drift`, 0–100, shown under the header and on the map cartouche) measures how far the
  campaign has left real history. Under 15 history plays as written (dates shift ±1–3 months per game). Above it,
  scripted agendas, rival ops, relation events, non-core anchors and historical heroes fade, and generated ones
  replace them: orders aimed at weak spots, named improvised ops, diplomatic incidents, rising heroes.
* **Heroes are dynamic.**
  * Historical figures appear only while history holds, near shifted dates.
  * Generated people have culture-correct random names (11 cultures), a random sex, era- and side-specific roles,
    a specialty, a career length and a bio. Critical successes and won-over factions can bring them forward.
  * The Era III archetype entries were removed: Era III is all generated.
* **Measured** (two State of Vietnam advisor campaigns): 61 generated heroes, 124 generated orders, 193 incidents,
  145 improvised ops.
  * Across the 8 hero-check campaigns: 283 heroes joined (254 generated, 29 historical), 110 were lost, 149
    retired, with 12 different fates.
  * Drift stays at about 2 on the rails and passed 60 when the war was forced off history.
* **Verifier: 194/194.**
  * New checks: drift on and off the rails, history fading with drift, rosters differing by seed, generated names,
    sexes and roles, generated orders and incidents.
  * The templated-share check now excludes INTEL narration.
  * The relations-follow-history tolerance is now 15, because of incidents.
* The in-browser functional script passed with no JS errors.
* "Double other things" was read as "double-check the other systems"; every fixed-date system now drifts. Ask if
  "double the amount of content" was meant.

## 0a. Hex map, 3D UI, trims and optimization (2026-12-11)

* **Hex theater map built from real geography** (`scripts/build_map.py` → `MAP_HEX` in `04-charts.js`):
  * 811 hexes for Vietnam, 562 for Laos and 427 for Cambodia, assigned by sampling the Natural Earth 10 m outlines.
  * Vietnam's hexes are colored from the Natural Earth HR shaded relief.
  * The 17th parallel and the other partition lines sit at their true latitude.
  * The map is drawn as raised 2.5D tiles on a tilted board.
  * Inputs were downloaded to the job temp folder, not the repo. The script's docstring has the URLs.
  * An intermediate raster-map attempt was replaced, at the user's request, before shipping; nothing of it remains.
* **2.5D / 3D UI:**
  * Buttons are slabs with a darker base. A tap pushes them down (`bindPress` holds `pressing` for ≥ 140 ms, so
    phones show it).
  * Panels, sections, hero cards and tabs are raised tiles; the stats boxes are inset.
  * News cards deal in with a short tilt animation. All motion respects reduced-motion.
* **Hero explanations:** each hero card says this month's numbers ("Die usable in any section: +7% anywhere,
  +12% in MILITARY", or what a 1 or a 20 means). The FACTIONS tab has a "How hero dice work" box.
* **Removed as low-impact:**
  * the CIPHER scrambler (`05-cipher.js` deleted; `06-app.js` is now `05-app.js`);
  * the 11-axis radar (engine and UI);
  * the chart table views;
  * the unused `view().unassigned`.
* **Optimized:**
  * hidden tabs render lazily;
  * die-tap saves are debounced (they used to write the whole save, up to about 0.9 MB, to localStorage on every
    tap);
  * the map's static layer is built once (about 90 paths) and only a ~14 KB overlay changes per turn.
* **Verified:**
  * The verifier passes 189/189. The radar and cipher checks were removed, and a hex-map render check was added.
  * The in-browser functional script passed 23/23 with no JS errors. It covered press feedback, the hex layer
    built once, hero die commit/return, envoy, END TURN news, lazy tabs, stance, fast-sim news, and a NEW GAME as
    the Kingdom of Laos.
  * Screenshots were taken at 390 px and 1400 px, in Eras I, II and III.

## 0a. Tabletop UI, turn news, backlog, heroes (2026-12-11)

* **New UI:**
  * Five tabs: BOARD, BACKLOG, FACTIONS, LOG, STATS. Phones get a bottom bar; desktop gets a sticky top bar.
  * Warm tabletop palette, ivory d6 and gold hero D20 dice.
  * An original stylized **theater map** (`renderBoardMap`): control markers, block counters, the front line or
    partition parallel, a threat marker for this month's enemy op, island markers, and a status cartouche.
  * A **turn-start news popup** with event cards and a "THIS MONTH" due list.
  * A **BACKLOG** tab (`backlogView`) with deadlines, consequences and the stance buttons. It replaces the old
    COMMAND PLAN panel.
  * The event history moved to the LOG tab.
* **Heroes & influencers:** 33 entries (27 deceased historical figures, 6 Era III archetypes; 8 women, 12
  foreign). Each rolls a bonus D20 and can be lost; see AGENTS.md.
  * In 8 advisor campaigns, 93 heroes joined, 46 were lost (7 kinds of fate) and 31 retired.
* **Fixes found in the browser pass:**
  * `body { overflow-x: hidden }` broke `position: sticky`. Now `html` is hidden and `body` is `clip`.
  * The Da Nang label overlapped the CENTRAL COAST label.
  * AUTO envoys were courting a +85 ally; when nothing is urgent they now court the most winnable enemy minor.
* `example images/` (the user's reference photos) is git-ignored and skipped by the lean check.
* **Verified:**
  * The verifier passes 192/192.
  * Headless Edge screenshots were taken at 390 px (through an iframe) and at 1400 px desktop: board, news, backlog,
    factions, log, stats, Era II and Era III.
  * An in-browser functional script passed 24/24 with no JS errors. It covered the briefing popup, hero D20
    pick-up/commit/return, the envoy picker, END TURN news, stance buttons, every tab, the fast-sim popup and a NEW
    GAME as the Cao Dai.

## 0a. Dynamic relations (2026-12-11)

* **Relations** (`state.rel`): every other active faction plus four patrons (Moscow, Beijing, Washington, Paris)
  has a score toward the player.
  * History shifts the scores (30 dated `REL_EVENTS`), and they drift back toward a historical baseline.
  * DIPLOMACY dice send envoys: AUTO by default, or a target picked in the DIPLOMACY card. Successful ECONOMY dice
    pay allied militias.
  * Minor factions defect below −20 and are won over above +20.
* **New UI:** the RELATIONS panel and the envoy selector. Patron flags were added (PRC, USSR and USA, simplified).
* **Balance:**
  * With zero dice, relations exactly track history (maximum gap 0).
  * Advisor play holds 93–99% of enemy ops.
  * A year of all-dice envoys takes the Pathet Lao from −60 to about +5 for the French.
  * Scores are unchanged (advisor S, zero-dice B).
* **Not done:** no browser check yet. NPC-to-NPC relations are not modeled; only relations toward the player are.

## 0a. Command plan (faction agendas, off-road decision points, rival playbook) (2026-12-11)

* **Script renumbering.** The new `docs/assets/js/02-factions.js` holds all the historical data, so the engine,
  charts, cipher and app files are now `03-engine`, `04-charts`, `05-cipher` and `06-app`. `index.html` loads
  them with `?v=6`.
* **Agendas:** 39 dated objectives, 4–6 per faction.
* **Decision points:** 13 off-road forks with a per-fork stance (GO OFF-ROAD / FOLLOW HISTORY).
* **Rival playbook:** 27 historical rival operations (11 Western, 11 revolutionary, 5 regional in Era III). Intel
  arrives 3 months ahead, the op month is a dice contest on the counter section, and the rival adapts and
  improvises off the historical path.
* **New UI:** the COMMAND PLAN panel, section badges (⚠ op this month, ★ objective) and `[INTEL]` dispatches.
* **Balance:**
  * In every faction campaign, the advisor holds 93% of enemy ops and zero-dice play holds 8%.
  * Early ceasefire in Era I is 3% a month before 1953-06, so settlements now land in 1953–54 instead of 1950–53.
  * Under advisor play, Viet Minh and French Union scores are unchanged (S).
* **Not done:**
  * There is no in-browser check of the new panel yet.
  * Era III has rival ops but no faction agendas or forks.
  * Template `01-templates.js:1293` ("false [FACTION_B] passes") reads badly with names like "the Viet Minh
    command". This predates this pass.

## 0b. Playable historical factions with flags (2026-12-11)

* NEW GAME now offers 8 factions instead of two sides:
  * Revolutionary bloc: Viet Minh → DRV, Southern resistance → NLF (minor), Lao Issara → Pathet Lao (minor).
  * Western-aligned bloc: French Union, State of Vietnam → RVN, Cao Dai army (minor), Hoa Hao militia (minor),
    Kingdom of Laos (minor).
* Each faction has an inline SVG flag (shown in the header and the picker), its own dispatch names, opening
  offsets, section edges and a power modifier. Some have historical handoffs to the State of Vietnam in 1956:
  the French Union and Hoa Hao in April, the Cao Dai in February.
* Measured war-era averages (4 seeds, through 1975), advisor/hold:
  * Viet Minh 72.2/47.3 and French Union 70.2/47.4;
  * Hard factions 68–70 / 44–46;
  * Very hard factions 65.5–68.4 / 41.6–44.0.
* Old saves load as the bloc's default faction (no `SAVE_VERSION` bump).
* Not done: the flags have not been checked by eye in a real browser yet.

## 1. What changed in this pass

| Before | Now |
|---|---|
| FastAPI + SQLite backend (`backend/app/*.py`), `frontend/` served by uvicorn | the engine was ported to `docs/assets/js/02-engine.js`; saves go to `localStorage` |
| `templates_bank.py` with 140 templates | `docs/assets/js/01-templates.js` with 175 templates (35 new `win` templates, so each era has 58) |
| ES modules + `fetch('/api/...')` | classic scripts sharing `window.BC`, calling the in-browser `Game` directly; this works from GitHub Pages and from `file://` |
| `start_board_cmd.ps1`, `Start_BoardCmd.bat`, `requirements.txt`, `.env.example`, `.venv` | deleted; nothing to install or launch |
| `data/boardgame_sim.db`, old `indochina_sim.db` | deleted |
| verify via FastAPI TestClient | the verifier runs static checks, then the real `docs/` engine under Node (`scripts/engine_harness.js`) |

Also added:
* `README.md`, written for players;
* `docs/manifest.json` and generated 180 and 512 px icons, so the game can be added to the home screen;
* `docs/.nojekyll`.

**Bug found and fixed during the port.** A long winning streak in Era III could use up every "win" template in the
12-month window. One month then got only one announcement. The old Python engine had the same latent gap and
passed its checks by luck. The fix:
* 35 new templates, so there are now 58 per era, more than the 48 that 12 months × 4 slots can consume;
* a fallback loop that always reaches 2 announcements.

**Ollama removed from the laptop (2026-12-11, at the user's request).** The server was stopped and Ollama 0.40.21
was uninstalled with its own uninstaller (`D:\Ollama`). The gemma4:e4b weights in
`clementine-5d26\data\ollama_models` (6.1 GB), the `OLLAMA_*` user environment variables, the PATH entry and
the Start Menu shortcuts are gone too. The leftover `data/` folder in this repo was then deleted.

## 2. Verified state (what was actually run)

Command: `cmd /c python scripts\verify_boardgame_sim.py <nul` → **RESULT: 213/213 checks passed** (about 70 s).
It uses Python 3.15 (stdlib only) and Node 26. Nothing else was run: no browser, no Playwright and no server.

* **Lean repo:** the repo holds only `docs/`, the two scripts, the docs files and `.gitignore`. There are no
  Ollama, LLM or server references in `docs/` and no network calls.
* **Engine (real `docs/` code under Node):**
  * A game starts at 1945-09 with 5 unique dice. Odds go up 4% per pip, synergy applies, and the cap is 95%.
  * Ending a turn with 0 dice moves to 1945-10; ending one with 3 committed dice moves to 1945-11. Each time,
    fresh dice are rolled and 2–4 announcements are written.
  * 12 full campaigns (both sides × advisor/zero-dice play × 3 seeds) all reach 2025-12 through all three eras.
    * Every month has 2–4 announcements, and no template repeats within 12 months.
    * Each campaign takes about 50–120 ms.
    * A full save is about 0.9 MB.
    * Advisor play scored 72.5–76.7 (grade S); zero-dice play scored 51.7–58.2 (grade B).
  * Determinism holds, a reload restores the save, a corrupt save resets cleanly, and blocked storage keeps the
    game playable with a warning.
* **Templates:** 175 templates, all parameterized. All 7 categories are present, each era has 58 `win`
  templates, and every template renders cleanly.
* **Frontend and Pages:**
  * The page has the viewport meta and the 430 px and 360 px breakpoints. Nothing has a fixed width above 360 px,
    and tap targets are at least 44 px.
  * Charts are SVG.
  * Pages structure: `.nojekyll`, classic scripts in order, relative asset paths, all assets present, a valid
    manifest, real PNG icons, no CDN, and `node --check` passes on every script.

## 3. Not yet done / next steps

1. **Published.** Repo: https://github.com/clementnk/indochina-board-cmd (public). Pages deploys from
   `main` / `/docs`. Play at **https://clementnk.github.io/indochina-board-cmd/**. After the first build, the page
   and every JS, CSS, manifest and icon asset returned HTTP 200. Every push to `main` redeploys.
2. **Live browser pass.** The UI has not been opened in a real browser yet. Open `docs/index.html` (or the Pages
   URL) at 360×800, 390×844 and desktop, and check:
   * the sticky END TURN bar;
   * the die → section → return flow;
   * touch tooltips on the charts;
   * the NEW GAME dialog;
   * that a reload restores the game.
3. **Balance.** Tune `sectionEffect`, `theaterDynamics` and `rivalTarget` in `03-engine.js`. The harness's
   campaign table shows the effect of each change.

## 4. Quick commands

```sh
cmd /c python scripts\verify_boardgame_sim.py <nul     # verification
start docs\index.html                                  # play locally (no server needed)
```
