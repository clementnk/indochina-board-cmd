"""Standalone verification for INDOCHINA-2025 // BOARD_CMD (no pytest, no Playwright, no servers).

Run from the repo root (any Python 3.11+, no packages needed; Node.js on PATH):
    cmd /c python scripts\\verify_boardgame_sim.py <nul

The game is a static GitHub Pages site (docs/). This script
  (a) checks the repo is lean: no Ollama / LLM / server / legacy files, only the static site + docs + this script;
  (b) runs the real browser engine headlessly under Node (scripts/engine_harness.js) and checks the game flow:
      1945-09 start with a fresh dice pool, committing dice raises odds, END TURN with 0 / committed dice advances
      to 1945-10 / 1945-11 with fresh dice and 2–4 non-repeating templated announcements, full 964-month campaigns
      through all three eras, determinism and localStorage persistence;
  (c) checks the template bank (>= 80 parameterized templates covering 1945–2025);
  (d) checks the mobile-first frontend (viewport, <=430px / <=360px breakpoints, no fixed widths > 360px outside
      min-width queries, >= 44px tap targets, SVG charts) and the GitHub Pages structure (relative paths, classic
      scripts that also work from file://, .nojekyll, manifest, icons, no CDN).

It always ends with os._exit(0): read the RESULT line, not the exit code.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import struct
import subprocess
import sys
import time
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
RESULTS: list[tuple[bool, str, str]] = []


def check(cond: bool, name: str, detail: str = "") -> bool:
    RESULTS.append((bool(cond), name, detail))
    print(f"[{'PASS' if cond else 'FAIL'}] {name}" + (f"  -- {detail}" if detail else ""), flush=True)
    return bool(cond)


def section(title: str) -> None:
    print(f"\n=== {title} ===", flush=True)


def tracked_files() -> list[Path]:
    """Files that would be published (everything except git-ignored local folders)."""
    skip = {".git", "data", ".venv", "__pycache__", ".tmp", ".claude", "example images"}
    return [p for p in ROOT.rglob("*") if p.is_file() and not (set(p.relative_to(ROOT).parts) & skip)]


# ================================================================================================ (a) lean repo
def verify_lean() -> None:
    section("(a) lean repo: static site only, no Ollama / LLM / server leftovers")
    rel = sorted(p.relative_to(ROOT).as_posix() for p in tracked_files())
    print("      files: " + ", ".join(rel))
    allowed = re.compile(r"^(AGENTS\.md|CLAUDE\.md|HANDOFF\.md|README\.md|\.gitignore|"
                         r"scripts/(verify_boardgame_sim\.py|engine_harness\.js|build_map\.py)|"
                         r"docs/(\.nojekyll|index\.html|manifest\.json|assets/(icon-(180|512)\.png|css/style\.css|"
                         r"js/0[1-9]-[a-z]+\.js)))$")
    extra = [r for r in rel if not allowed.match(r)]
    check(not extra, "only the static site, docs and the verifier are in the repo", ", ".join(extra) or "none")
    for gone in ("backend", "frontend", "requirements.txt", ".env.example", "start_board_cmd.ps1",
                 "Start_BoardCmd.bat", ".venv"):
        check(not (ROOT / gone).exists(), f"removed: {gone}")
    hits = []
    words = re.compile(r"ollama|gemma|\bllm\b|fastapi|uvicorn|sqlite|wardrobe|web[_ -]?search|/api/", re.IGNORECASE)
    for p in DOCS.rglob("*"):
        if p.is_file() and p.suffix in (".html", ".js", ".css", ".json"):
            m = words.search(p.read_text(encoding="utf-8"))
            if m:
                hits.append(f"{p.name}:{m.group(0)}")
    check(not hits, "zero Ollama / LLM / server / API references in docs/", ", ".join(hits) or "none")
    js = "\n".join(p.read_text(encoding="utf-8") for p in (DOCS / "assets" / "js").glob("*.js"))
    check(not re.search(r"\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon", js),
          "the game makes no network calls")
    ignore = (ROOT / ".gitignore").read_text(encoding="utf-8")
    check("data/" in ignore, ".gitignore keeps local runtime folders (data/) out of git")


# ================================================================================================ (b)+(c) engine
def run_harness() -> dict | None:
    node = shutil.which("node")
    if not check(node is not None, "Node.js available for the headless engine run", node or "missing"):
        return None
    proc = subprocess.run([node, str(ROOT / "scripts" / "engine_harness.js")], capture_output=True, text=True,
                          encoding="utf-8", timeout=600, stdin=subprocess.DEVNULL, cwd=str(ROOT))
    if not check(proc.returncode == 0, "engine harness ran", (proc.stderr or "").strip()[:400]):
        return None
    return json.loads(proc.stdout)


def verify_templates(h: dict) -> None:
    section("(c) template bank: >= 80 parameterized templates covering 1945–2025")
    b = h["bank"]
    check(b["total"] >= 80 and b["parameterized"] >= 80, "at least 80 parameterized templates",
          f"{b['parameterized']}/{b['total']}")
    check(b["unique_ids"], "template ids are unique")
    check(not b["unknown_placeholders"], "only known placeholders", ", ".join(b["unknown_placeholders"]) or "none")
    need = ["military_clash", "convoy_interdiction", "diplomatic_shift", "covert_op", "economic_shock", "black_swan",
            "postwar_development"]
    check(all(b["by_category"].get(c, 0) >= 1 for c in need), "all 7 categories present", json.dumps(b["by_category"]))
    check(all(b["by_era"][e] >= 40 for e in ("I", "II", "III")), "every era has >= 40 templates", json.dumps(b["by_era"]))
    check(b["era_spans"]["I"][0] == 1945 and b["era_spans"]["III"][1] == 2025, "era spans cover 1945–2025")
    check(all(h["win_pool"][e] > 48 for e in ("I", "II", "III")),
          "each era has > 48 'win' templates (12 months x 4 slots can never exhaust the pool)", json.dumps(h["win_pool"]))
    check({"FACTION_A", "FACTION_B", "REGION", "ROUTE", "TARGET", "DELTA"} <= set(h["placeholders_used"]),
          "[FACTION_A] [FACTION_B] [REGION] [ROUTE] [TARGET] [DELTA] all used", ", ".join(h["placeholders_used"]))
    s = h["sample_render"]
    check(s.startswith("The Viet Minh has seized key high ground in") and "by 2.4%" in s and "[" not in s,
          "rendering fills every placeholder", s)
    check(h["article_fix"].startswith("A Viet Minh cell"), "doubled articles are fixed when rendering", h["article_fix"])
    for era, left in h["render_leftovers"].items():
        check(not left, f"every Era {era} template renders cleanly", ", ".join(left) or "none")
    check(not h["swans_without_template"], "every black swan has a narration template",
          ", ".join(h["swans_without_template"]) or "none")


def verify_flow(h: dict) -> None:
    section("(b) monthly dice-allocation game flow (real browser engine under Node)")
    c = h["calendar"]
    check(c["first"] == "1945-09" and c["last"] == "2025-12", "calendar 1945-09 → 2025-12", f"{c['total']} months")
    check(c["era2"] == 112 and c["era3"] == 364, "era boundaries at 1955-01 and 1976-01")
    o = h["odds"]
    check(o["none"]["boosted"] == 40 and o["one6"]["boosted"] == 64, "+4% per pip")
    check(o["two6"]["boosted"] == 95 and o["two6"]["synergy"] == 12, "multi-die synergy (extra die, doubles, high pair)")
    check(o["five6"]["boosted"] == 95 and o["five6"]["capped"], "odds capped at 95%")

    f = h["flow"]
    st = f["start"]
    check(st["ym"] == "1945-09" and st["turn"] == 0 and st["era"] == "I", "new game initializes at 1945-09, Era I")
    dice = st["dice"]
    check(len(dice) == 5 and all(1 <= d["value"] <= 6 for d in dice), "fresh pool of 5 d6 (values 1..6)",
          str([d["value"] for d in dice]))
    check(len({d["die_id"] for d in dice}) == 5 and all(d["die_id"].startswith("T000-") for d in dice),
          "every die has a unique die_id", ", ".join(d["die_id"] for d in dice))
    check(all(d["section"] is None for d in dice), "fresh pool is unassigned")
    check([s[0] for s in st["sections"]] == ["MILITARY", "LOGISTICS", "DIPLOMACY", "COVERT", "ECONOMY"],
          "five sections in order")
    check(all(35 <= s[1] <= 50 and s[1] + s[3] == s[2] for s in st["sections"]), "base odds 35–50% before allocation (plus this month's weather)",
          str([s[1] for s in st["sections"]]))
    check(st["briefing"], "opening briefing in the feed")
    a = f["alloc"]
    check(a["mil1"] == min(95, a["milBase"] + 4 * a["top"][0]), "committing a die raises MILITARY by 4%/pip",
          f"{a['milBase']}% -> {a['mil1']}% (die {a['top'][0]})")
    check(a["mil2"] > a["mil1"], "stacking a second die raises it further",
          f"{a['mil1']}% -> {a['mil2']}% (synergy {a['synergy']})")
    check(a["milBack"] == a["mil1"], "returning a die restores the odds")
    check(a["unknownRejected"] and a["badSectionRejected"], "unknown die / section rejected")
    check(a["clearedAll"], "RETURN ALL clears every die")
    z = f["zero"]
    check(z["ym"] == "1945-10", "END TURN with 0 dice advances to 1945-10", z["ym"])
    check(z["used"] == 0 and z["unspent"] == 5, "0 dice spent, 5 held in reserve")
    check(z["freshUnassigned"] and not set(z["newIds"]) & set(z["oldIds"]) and z["newIds"][0].startswith("T001-"),
          "fresh dice rolled for 1945-10", ", ".join(z["newIds"]))
    anns = z["announcements"]
    check(2 <= len(anns) <= 4, "2–4 announcements", str(len(anns)))
    check(any(x.get("template_id") for x in anns), "announcements are templated",
          ", ".join(str(x.get("template_id")) for x in anns))
    check(z["results"] == 5, "every section resolved against its live probability")
    check({"territorial_control", "logistics_index", "diplomatic_clout", "economic_vitality", "war_exhaustion",
           "volatility"} <= set(z["metricKeys"]), "core theater metrics updated")
    for x in anns:
        print(f"      {x['kind']:<10} {x.get('template_id') or '-':<5} {x['text']}")
    t = f["alloc_turn"]
    check(t["ym"] == "1945-11" and t["used"] == 3, "END TURN with 3 committed dice advances to 1945-11")
    check(t["milPips"] == t["expectedPips"] and t["milOdds"] > t["milBase"], "MILITARY resolved with boosted odds",
          f"{t['milBase']}% -> {t['milOdds']}%")
    ids1 = {x["template_id"] for x in anns if x.get("template_id")}
    ids2 = {x["template_id"] for x in t["announcements"] if x.get("template_id")}
    check(not ids1 & ids2 and 2 <= len(t["announcements"]) <= 4, "no repeat month-over-month, 2–4 again",
          f"{sorted(ids1)} vs {sorted(ids2)}")
    check(f["chart_points"] == 3, "monthly chart series grows", str(f["chart_points"]))
    check(f["fast_y"] == "1946-11" and f["fast_q"] == "1947-02", "1Y and 1Q FAST-SIM", f"{f['fast_y']}, {f['fast_q']}")

    section("(b) full 964-month campaigns (both sides, advisor and zero-dice play, 3 seeds each)")
    for cp in h["campaigns"]:
        tag = f"[{cp['side']}/{cp['strategy']}/{cp['seed']}]"
        ok = (cp["finished"] and cp["ym"] == "2025-12" and cp["eras"] == ["I", "II", "III"] and cp["months"] == 964
              and cp["minAnn"] >= 2 and cp["maxAnn"] <= 4 and not cp["repeats"] and not cp["clumsy"]
              and cp["inRange"] and cp["refused"] and cp["templatedShare"] > 0.9 and cp["gdpEnd"] > cp["gdpStart"])
        detail = (f"{cp['ms']} ms, {cp['final']['grade']} {cp['final']['score']}, {cp['structure']}, ann "
                  f"{cp['minAnn']}–{cp['maxAnn']}, {cp['distinct']} templates, save {cp['saveBytes'] // 1024} KB")
        if not ok:
            detail += f" | repeats={cp['repeats']} clumsy={cp['clumsy']} eras={cp['eras']} months={cp['months']}"
        check(ok, f"{tag} 1945-09 → 2025-12, 2–4 announcements/month, no 12-month repeats, metrics in range", detail)
    adv = [c["final"]["score"] for c in h["campaigns"] if c["strategy"] == "advisor"]
    hold = [c["final"]["score"] for c in h["campaigns"] if c["strategy"] == "hold"]
    check(min(adv) > max(hold), "committing dice matters (advisor beats zero-dice play on every seed)",
          f"advisor {min(adv)}–{max(adv)} vs hold {min(hold)}–{max(hold)}")
    check(max(c["saveBytes"] for c in h["campaigns"]) < 2_500_000, "a finished save fits in localStorage (< 2.5 MB)")
    check(h["determinism"], "same seed + same moves replays identically")
    p = h["persistence"]
    check(p["restored"], "reloading the page restores the saved game from localStorage", p["ym"])
    check(p["corruptRecovered"], "a corrupt save falls back to a fresh game")
    check(p["survived"] and bool(p["warning"]), "blocked storage keeps the game playable and warns", str(p["warning"]))
    check(p["archived"] >= 1, "NEW GAME archives the previous game's summary")
    fx = h["factions"]
    section("(b2) playable historical factions with flags")
    check(fx["count"] >= 6 and fx["north"] >= 2 and fx["count"] - fx["north"] >= 2 and fx["minors"] >= 3,
          "factions on both blocs, including minor factions", f"{fx['count']} factions, {fx['minors']} minor")
    for run in fx["runs"]:
        tag = f"[{run['key']}]"
        ok = (run["finished"] and run["ym"] == "2025-12" and run["start"]["side"] == run["bloc"]
              and run["start"]["key"] == run["key"] and run["svgOk"] and run["start"]["flag"] in fx["flagKeys"]
              and all(f in fx["flagKeys"] for f in run["flags"]) and len(run["start"]["briefing"]) >= 2)
        if run["handoff_to"]:
            ok = ok and run["keysSeen"][:2] == [run["key"], run["handoff_to"]] and run["handoffYm"] is not None                 and run["origin"] == run["key"]
        detail = (f"{run['final']['grade']} {run['final']['score']}, flags {'→'.join(run['flags'])}, "
                  f"commands {'→'.join(run['keysSeen'])}, as '{run['start']['player']}'")
        check(ok, f"{tag} plays 1945-09 → 2025-12 with its own flag, names and history", detail)
    check(fx["badRejected"], "unknown faction rejected")
    check(fx["legacyOk"], "a pre-faction save still loads (defaults to the bloc's major faction)")
    check(fx["sideOnly"] == "french_union", "side-only NEW GAME still works", fx["sideOnly"])
    pl = h["plan"]
    section("(b3) command plan: faction agendas, off-road decision points, rival playbook")
    d = pl["data"]
    check(d["factionsWithAgenda"] == fx["count"] and d["factionsWithForks"] == fx["count"] and not d["bad"],
          "every faction has its own dated agenda and decision points; data is well-formed",
          f"{d['agendas']} objectives, {d['forks']} decision points, {d['ops']} rival ops; bad={d['bad']}")
    for run in pl["byFaction"]:
        rec = run["record"]
        ok = (run["finished"] and run["months"] == 964 and run["minAnn"] >= 2 and run["maxAnn"] <= 4
              and run["issued"] >= 2 and rec["met"] + rec["failed"] >= 2 and run["intel"] >= 3
              and rec["repelled"] + rec["lost"] >= 3)
        check(ok, f"[{run['key']}/{run['strategy']}/{run['seed']}] orders, intel and enemy ops over a full campaign",
              f"orders {rec['met']}✓ {rec['failed']}✗, forks {rec['off']} off-road {rec['hist']} historical, "
              f"ops {rec['repelled']} held {rec['lost']} lost, {run['intel']} intel dispatches, ann {run['minAnn']}–{run['maxAnn']}")
    held = lambda strat: sum(r["record"]["repelled"] for r in pl["byFaction"] if r["strategy"] == strat)
    lost = lambda strat: sum(r["record"]["lost"] for r in pl["byFaction"] if r["strategy"] == strat)
    adv_rate = held("advisor") / max(1, held("advisor") + lost("advisor"))
    hold_rate = held("hold") / max(1, held("hold") + lost("hold"))
    check(adv_rate > hold_rate + 0.3, "committing dice to the counter section repels enemy operations",
          f"advisor holds {adv_rate:.0%}, zero-dice holds {hold_rate:.0%}")
    c = pl["contest"]
    check(c["warned"] and c["sameAttack"] and c["allDefense"] > c["noneDefense"] and c["allStatus"] == "repelled",
          "intel arrives before Operation Lea; dice in the counter section raise the defense", json.dumps(c))
    fs, fh = pl["frenchStay"], pl["frenchHist"]
    check(fs["shown"] and fs["fork"] == "off" and fs["faction"] == "french_union" and fs["flag"] == "fra",
          "off-road: a strong French Union stays in 1956 instead of handing over", " | ".join(fs["text"]))
    check(fh["fork"] == "hist" and fh["faction"] == "state_of_vietnam",
          "stance FOLLOW HISTORY keeps history even when the off-road test is met", " | ".join(fh["text"]))
    check(pl["elections"]["fork"] == "off" and pl["elections"]["structure"] == "unified_north",
          "off-road: the 1956 elections are held and unify the country", json.dumps(pl["elections"]))
    a = pl["adapt"]
    check(a is not None and a["adapted"] and a["counter"] == "DIPLOMACY" and a["power"] == 5,
          "off the historical path the rival adapts: retargets your weakest section and hits harder", json.dumps(a))
    check(pl["stanceGuards"], "stance API rejects foreign decision points and bad values")
    rl = h["relations"]
    section("(b4) relations: allies, enemies, patrons, envoys, defections")
    bad = [x["key"] for x in rl["start"] if x["rows"] < 6 or x["self"] or not x["flagsOk"] or not x["auto"] or not x["target"]]
    check(not bad, "every faction opens with relations (other factions + patrons, each with a flag) and AUTO envoys",
          ", ".join(f"{x['key']}:{x['rows']}" for x in rl["start"]) + (f" bad={bad}" if bad else ""))
    ev = rl["event"]
    check(ev["text"] and ev["after"] < ev["before"], "history shifts relations (1947: the Hoa Hao turns on the Viet Minh)",
          json.dumps(ev))
    check(rl["envoy"]["with"] > rl["envoy"]["without"] + 10, "a chosen envoy target improves faster than without envoys",
          json.dumps(rl["envoy"]))
    d = rl["defect"]
    check(d["side"] == "rival" and d["text"] and d["view"], "an ally pushed below -20 defects to the enemy", json.dumps(d))
    w = rl["won"]
    check(w["side"] == "player" and w["text"] and w["offPath"], "an enemy faction above +20 is won over (and history is off-path)",
          json.dumps(w))
    check(rl["neglect"]["maxGap"] < 25, "with zero dice, relations follow history (give or take random incidents)",
          json.dumps(rl["neglect"]))
    e3 = rl["era3"]
    check(e3["era"] == "III" and e3["kinds"] == ["patron"], "in Era III only the foreign patrons remain", json.dumps(e3))
    check(rl["guards"], "envoy API rejects unknown targets and your own faction; AUTO restores")
    check(rl["legacy"], "a save without relations or plan still loads and plays")
    hz = h["heroes"]
    section("(b5) heroes & influencers (bonus D20) and the backlog")
    st = hz["start"]
    check(len(st["active"]) >= 1 and all(sd == 20 and 1 <= v <= 20 for sd, v in st["dice"]) and st["briefing"] and st["d6"] == 5,
          "heroes join on their dates and roll a D20 each (the d6 pool is unchanged)", json.dumps(st))
    b = hz["bonus"]
    check(b["after"] == b["expected"] and b["heroDiceShown"] == 1, "a committed hero D20 adds floor(v/2)% (+5% in its specialty)",
          json.dumps(b))
    check(hz["sure"]["success"] and hz["sure"]["sure"] and hz["sure"]["heroes"], "a natural 20 cannot fail", json.dumps(hz["sure"]))
    check(hz["unknownRejected"], "unknown hero dice are rejected")
    c = hz["campaigns"]
    check(c["lost"] > 0 and c["retired"] > 0 and c["generated"] > 0 and c["historical"] > 0 and c["maxActive"] <= 3
          and c["fates"] >= 3 and c["cultures"] >= 3 and c["roles"] >= 10
          and c["women"] > 0 and c["foreign"] > 0,
          "historical and generated heroes serve (many cultures and roles), at most 3; they can be lost or retire",
          json.dumps(c))
    r = hz["roster"]
    check(not r["bad"] and r["women"] >= 4 and r["foreign"] >= 8, "hero roster data is well-formed (male/female, local/foreign)",
          f"{r['count']} heroes, {r['women']} women, {r['foreign']} foreign; bad={r['bad']}")
    dy = hz["dynamic"]
    check(dy["railsDrift"] < 15 and dy["offDrift"] > 30, "history drift stays low on the rails and rises when the world leaves history",
          f"rails {dy['railsDrift']}, off-road {dy['offDrift']} ({dy['label']})")
    check(dy["chances"][0] == 1 and dy["chances"][1] <= 0.25, "scripted history fades as drift grows", json.dumps(dy["chances"]))
    check(dy["rosterDiffers"] and min(dy["startHeroes"]) >= 1, "every campaign opens with heroes, and rosters differ by seed",
          json.dumps(dy["startHeroes"]))
    check(dy["generated"] >= 10 and dy["genders"] == ["f", "m"] and dy["vietNames"],
          "generated heroes have random names (culture-correct), sexes and roles", f"{dy['generated']} generated")
    check(dy["orders"] > 0 and dy["incidents"] > 0, "generated orders and random diplomatic incidents occur",
          f"orders {dy['orders']}, incidents {dy['incidents']}, improvised ops {dy['improvised']}")
    bl = hz["backlog"]
    check(bl["lea"] is not None and bl["lea"]["months"] == 2 and bl["lea"]["section"] == "MILITARY" and bl["sorted"],
          "the backlog lists pending items soonest first (Operation Lea, 2 months out, counter MILITARY)", json.dumps(bl))
    wr = h["war"]
    section("(b6) war: provinces, forces, battles, orders, requests, support")
    for c in wr["campaigns"]:
        ok = (c["finished"] and c["maxGap"] < 1 and c["battles"] >= 10 and c["timed"] and c["withAllies"] > 0
              and set(c["results"]) <= {"won", "lost", "draw"})
        check(ok, f"[{c['faction']}/{c['strategy']}] battles over provinces in timed rounds; provinces always add up to the front",
              f"{c['battles']} battles ({c['record']['won']}W {c['record']['lost']}L {c['record']['drawn']}D), "
              f"{c['withAllies']} with allies, {c['opBattles']} enemy operations fought as battles, share gap {c['maxGap']}")
    adv = [c for c in wr["campaigns"] if c["strategy"] == "advisor"]
    hold = [c for c in wr["campaigns"] if c["strategy"] == "hold"]
    kinds = set(k for c in adv for k in c["results"])
    check(len(kinds) >= 2, "battles can go either way even for good play", ", ".join(sorted(kinds)))
    rate = lambda cs: sum(c["record"]["won"] for c in cs) / max(1, sum(c["record"]["fought"] for c in cs))
    check(rate(adv) > rate(hold) + 0.2, "good play (dice into MILITARY and the force gauges) wins more battles",
          f"advisor {rate(adv):.0%} vs zero-dice {rate(hold):.0%}")
    check(wr["forces"]["advisor"] > wr["forces"]["hold"] + 30, "dice refill MEN/ARMS/SUPPLY; upkeep and battles drain them",
          json.dumps(wr["forces"]))
    o = wr["order"]
    check(o["target"] and o["fought"] and o["bad"], "an ATTACK order picks a target and starts a battle there", json.dumps(o))
    q = wr["requests"]
    check(q["got"] and q.get("declineDelta") == -6, "allies send requests; declining costs relations", json.dumps(q))
    check(q["support"]["supplyDrop"] >= 1.4 and q["support"]["scoreUp"], "SUPPORT spends supply each month and keeps the ally friendly",
          json.dumps(q["support"]))
    wx = h["weather"]
    section("(b7) weather and heroes in battle")
    se = wx["seasons"]
    check(se["northWinterFog"] >= 0.3 and se["southWetRain"] >= 0.45 and se["southTyphoon"] == 0 and se["northJanTyphoon"] == 0,
          "weather follows the seasons (northern winter crachin, southern monsoon, no typhoons out of season)", json.dumps(se))
    check(wx["oddsConsistent"], "this month's weather shifts the section odds shown and used")
    check(wx["battleWeather"][1] > 0 and wx["battleWeather"][0] == wx["battleWeather"][1], "every battle is fought in that region's weather",
          f"{wx['battleWeather'][0]}/{wx['battleWeather'][1]} battles")
    pr = wx["pair"]
    check(pr is not None and pr["withHeroes"] > pr["without"] * 1.05, "heroes at the front make your side significantly stronger",
          json.dumps(pr))
    check(wx["keepSafeHeroes"] == 0, "KEEP SAFE keeps a hero out of every battle")
    hf = wx["heroFight"]
    check(hf["joins"] > 0 and hf["fallen"] > 0, "heroes go to the front and some are killed, wounded or captured", json.dumps(hf))
    u = h["ui"]
    check(u["esc"] == "&lt;b a=&quot;x&quot;&gt;&amp;&#39;", "HTML escaping helper", u["esc"])
    mp = h["map"]
    check(mp["viewBox"] and mp["size"] > 20000 and mp["parallel"] and mp["threat"],
          "hex theater map renders (real-geography hexes, 17th parallel, threat marker)", json.dumps({k: mp[k] for k in ("viewBox", "size")}))
    print(f"      harness elapsed {h['elapsed_ms']} ms")


# ================================================================================================ (d) frontend
def css_blocks_outside_min_width(css: str) -> list[tuple[str, str]]:
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.DOTALL)
    out: list[tuple[str, str]] = []
    stack: list[str] = []
    buf = ""
    for ch in css:
        if ch == "{":
            stack.append(buf.strip())
            buf = ""
        elif ch == "}":
            ctx = stack.pop() if stack else ""
            if not ctx.startswith("@") and not any(s.startswith("@media") and "min-width" in s for s in stack):
                out.append((ctx, buf))
            buf = ""
        else:
            buf += ch
    return out


def png_size(path: Path) -> tuple[int, int]:
    data = path.read_bytes()[:24]
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return (0, 0)
    return struct.unpack(">II", data[16:24])


def verify_frontend() -> None:
    section("(d) mobile-first frontend + GitHub Pages structure")
    html = (DOCS / "index.html").read_text(encoding="utf-8")
    css = (DOCS / "assets" / "css" / "style.css").read_text(encoding="utf-8")
    js_files = sorted((DOCS / "assets" / "js").glob("*.js"))
    js = "\n".join(p.read_text(encoding="utf-8") for p in js_files)

    check('<meta name="viewport" content="width=device-width, initial-scale=1.0">' in html, "viewport meta present")
    check(re.search(r"@media\s*\(max-width:\s*430px\)", css) is not None, "breakpoint @media (max-width: 430px)")
    check(re.search(r"@media\s*\(max-width:\s*360px\)", css) is not None, "breakpoint @media (max-width: 360px)")
    check(re.search(r"@media\s*\(min-width:\s*\d+px\)", css) is not None, "desktop min-width breakpoints")
    offenders = []
    for ctx, block in css_blocks_outside_min_width(css):
        for prop, val in re.findall(r"(?<![-\w])(width|min-width)\s*:\s*([^;]+)", block):
            if any(float(n) > 360 for n in re.findall(r"(\d+(?:\.\d+)?)px", val)):
                offenders.append(f"{ctx} {{{prop}: {val.strip()}}}")
        for m in re.findall(r"grid-template-columns:\s*([^;]+)", block):
            if re.search(r"(3[6-9]\d|[4-9]\d\d|\d{4,})px", m):
                offenders.append(f"{ctx} {{grid-template-columns: {m}}}")
    check(not offenders, "no fixed width / grid track > 360px outside min-width queries", "; ".join(offenders) or "none")
    check("overflow-x: hidden" in css and "minmax(0, 1fr)" in css, "overflow guard and shrinkable grid tracks")
    check(not [w for w in re.findall(r'style="[^"]*width:\s*(\d+)px', html) if int(w) > 360], "no wide inline widths")
    tap = re.search(r"--tap:\s*(\d+)px", css)
    check(tap is not None and int(tap.group(1)) >= 44, "tap-target token >= 44px", tap.group(0) if tap else "missing")
    die_min = re.findall(r"\.die\s*\{[^}]*min-height:\s*(\d+)px", css)
    check(bool(die_min) and all(int(x) >= 44 for x in die_min), "dice chips >= 44px tall", ",".join(die_min))
    check("min-height: 52px" in css and "position: sticky" in css and "END TURN → NEXT MONTH" in html,
          "prominent sticky END TURN → NEXT MONTH button")
    for label in ("NEW GAME", "1Q FAST-SIM", "1Y FAST-SIM", "stMonth", "stEra", "stTurn", "stControl", "stEconomy",
                  'id="tray"', 'id="sections"', 'id="lineChart"',
                  'role="tablist"', 'id="paneBoard"', 'id="paneBacklog"', 'id="paneRelations"', 'id="paneLog"', 'id="paneStats"',
                  'id="boardMap"', 'id="newsOverlay"', 'id="backlog"', 'id="heroes"', 'id="heroRoster"', 'id="forces"', 'id="orders"', 'id="loadOverlay"'):
        check(label in html, f"page has {label}")
    check("viewBox" in js and "<canvas" not in html, "SVG telemetry with viewBox")
    check("[OUTCOME" in js and "[EVENT]" in js and "[BLACK SWAN]" in js, "feed tags OUTCOME / EVENT / BLACK SWAN")
    check("esc(" in js, "dynamic text is HTML-escaped")

    # GitHub Pages structure (same pattern as ATC-WG-021226: a static docs/ folder)
    check((DOCS / ".nojekyll").exists(), "docs/.nojekyll present (Pages serves files as-is)")
    srcs = re.findall(r'<script[^>]*src="([^"]+)"', html)
    check([s.split("?")[0] for s in srcs] == [f"./assets/js/{p.name}" for p in js_files],
          "classic scripts loaded in numeric order", ", ".join(srcs))
    check('type="module"' not in html and not re.search(r"^\s*(import|export)\s", js, re.MULTILINE),
          "no ES modules (works on GitHub Pages sub-paths and from file://)")
    refs = re.findall(r'(?:href|src)="([^"#]+)"', html)
    absolute = [r for r in refs if r.startswith("/") or r.startswith("http")]
    check(not absolute, "all asset paths are relative (repo sub-path safe)", ", ".join(absolute) or "none")
    missing = [r for r in refs if not r.startswith("data:") and not (DOCS / r.split("?")[0]).exists()]
    check(not missing, "every referenced asset exists", ", ".join(missing) or "none")
    manifest = json.loads((DOCS / "manifest.json").read_text(encoding="utf-8"))
    check(manifest.get("start_url") == "./index.html" and manifest.get("display") == "standalone",
          "manifest.json (installable, relative start_url)")
    sizes = {i["src"]: i["sizes"] for i in manifest.get("icons", [])}
    ok_icons = all(png_size(DOCS / src.removeprefix("./")) == tuple(int(n) for n in sz.split("x"))
                   for src, sz in sizes.items())
    check(len(sizes) == 2 and ok_icons, "icons 180 and 512 px are real PNGs", json.dumps(sizes))
    # The SVG XML namespace (http://www.w3.org/2000/svg) is an identifier, not a request.
    cdn = re.findall(r"https?://(?!www\.w3\.org/)[\w.-]+", html + css + js)
    check(not cdn, "no CDN / external URLs", ", ".join(sorted(set(cdn))) or "none")
    node = shutil.which("node")
    if node:
        bad = []
        for p in js_files + [ROOT / "scripts" / "engine_harness.js"]:
            proc = subprocess.run([node, "--check", str(p)], capture_output=True, text=True, timeout=60,
                                  stdin=subprocess.DEVNULL)
            if proc.returncode != 0:
                bad.append(f"{p.name}: {proc.stderr.strip()[:200]}")
        check(not bad, "node --check passes on every script", "; ".join(bad) or "all ok")


# ================================================================================================ main
def main() -> None:
    started = time.time()
    for fn in (verify_lean, verify_frontend):
        try:
            fn()
        except Exception as exc:
            traceback.print_exc()
            check(False, f"{fn.__name__} raised", repr(exc))
    try:
        section("engine harness")
        h = run_harness()
        if h is not None:
            verify_templates(h)
            verify_flow(h)
    except Exception as exc:
        traceback.print_exc()
        check(False, "engine checks raised", repr(exc))
    passed = sum(1 for ok, _, _ in RESULTS if ok)
    failed = [name for ok, name, _ in RESULTS if not ok]
    print(f"\nelapsed {time.time() - started:.1f}s")
    if failed:
        print("FAILED: " + " | ".join(failed))
    print(f"RESULT: {passed}/{len(RESULTS)} checks passed" + (f" ({len(failed)} failed)" if failed else ""), flush=True)


if __name__ == "__main__":
    try:
        main()
    finally:
        sys.stdout.flush()
        os._exit(0)
