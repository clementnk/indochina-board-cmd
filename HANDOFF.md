# HANDOFF — INDOCHINA-2025 // BOARD_CMD (static GitHub Pages board game, 1945-09 → 2025-12)

**Last updated:** 2026-12-11 · **From:** Claude Code (Opus 5.5) · **To:** Google Antigravity / next session
**Status:** live at https://clementnk.github.io/indochina-board-cmd/
* The game is now a static site in `docs/`, publishable on GitHub Pages the same way as ATC-WG-021226.
* The Python/FastAPI server, `.venv`, launchers, requirements and old runtime data were deleted.
* `scripts/verify_boardgame_sim.py` passes 113/113 checks.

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

Command: `cmd /c python scripts\verify_boardgame_sim.py <nul` → **RESULT: 113/113 checks passed** (about 1.5 s).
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
3. **Balance.** Tune `sectionEffect`, `theaterDynamics` and `rivalTarget` in `02-engine.js`. The harness's
   campaign table shows the effect of each change.

## 4. Quick commands

```sh
cmd /c python scripts\verify_boardgame_sim.py <nul     # verification
start docs\index.html                                  # play locally (no server needed)
```
