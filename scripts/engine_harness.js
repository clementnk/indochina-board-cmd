// Headless check of the browser game engine (docs/assets/js/01-templates.js … 04-charts.js) under Node.
// Called by scripts/verify_boardgame_sim.py; prints one JSON object with measurements to stdout.
// No DOM, no network, no browser: the engine is plain JavaScript and runs with an in-memory storage adapter.
'use strict';

const path = require('path');
const DOCS = path.resolve(__dirname, '..', 'docs', 'assets', 'js');
require(path.join(DOCS, '01-templates.js'));
require(path.join(DOCS, '02-factions.js'));
require(path.join(DOCS, '03-engine.js'));
require(path.join(DOCS, '04-charts.js'));

const { templates: TB, engine: E, charts } = globalThis.BC;
const out = {};
const t0 = Date.now();

// ------------------------------------------------------------------------------------------------ templates
out.bank = TB.bankStats();
out.win_pool = Object.fromEntries(TB.ERAS.map((e) => [e, TB.eligible(e, { tones: ['win'] }).length]));
out.placeholders_used = [...new Set(TB.TEMPLATES.flatMap((t) => [...TB.placeholdersIn(t.text)]))].sort();
out.render_leftovers = {};
for (const era of TB.ERAS) {
  const rng = new E.Rng(`render:${era}`);
  out.render_leftovers[era] = TB.eligible(era, { includeSwans: true })
    .filter((t) => /\[[A-Z_]+\]/.test(TB.render(t, { era, faction_a: 'A-side', faction_b: 'B-side', delta: 1.5 }, rng)))
    .map((t) => t.id);
}
out.sample_render = TB.render(TB.TEMPLATE_BY_ID.MC01,
  { era: 'I', faction_a: 'the Viet Minh', faction_b: 'the French Union', delta: 2.43 }, new E.Rng('s'));
out.article_fix = TB.render(TB.TEMPLATE_BY_ID.CO02,
  { era: 'I', faction_a: 'the Viet Minh', faction_b: 'the French Union', delta: 1 }, new E.Rng('a'));
out.swans_without_template = E.SWANS.filter((w) => !TB.SWAN_TEMPLATES[w.key]).map((w) => w.key);

// ------------------------------------------------------------------------------------------------ calendar & odds
out.calendar = { first: E.ymStr(0), last: E.ymStr(E.LAST_TURN), total: E.TOTAL_MONTHS,
  era2: E.turnOf(1955, 1), era3: E.turnOf(1976, 1) };
out.odds = { none: E.sectionOdds(40, []), one6: E.sectionOdds(40, [6]), two6: E.sectionOdds(40, [6, 6]),
  five6: E.sectionOdds(50, [6, 6, 6, 6, 6]) };

// ------------------------------------------------------------------------------------------------ game flow
{
  const g = new E.Game(E.memoryStorage());
  let v = g.newGame({ seed: 1945, side: 'north', dice: 5 });
  const flow = {};
  flow.start = { ym: v.clock.ym, turn: v.clock.turn, era: v.clock.era, dice: v.dice, sections: v.sections.map((s) => [s.key, s.base, s.boosted, s.weather]),
    briefing: v.feed.some((a) => a.kind === 'BRIEFING') };
  const top = v.dice.slice().sort((a, b) => b.value - a.value);
  const milBase = v.sections.find((s) => s.key === 'MILITARY').base + v.sections.find((s) => s.key === 'MILITARY').weather;
  v = g.assign(top[0].die_id, 'MILITARY');
  const mil1 = v.sections.find((s) => s.key === 'MILITARY').boosted;
  v = g.assign(top[1].die_id, 'MILITARY');
  const mil2 = v.sections.find((s) => s.key === 'MILITARY');
  v = g.assign(top[1].die_id, null);
  const milBack = v.sections.find((s) => s.key === 'MILITARY').boosted;
  let unknownRejected = false;
  try { g.assign('T999-D9', 'MILITARY'); } catch (e) { unknownRejected = e instanceof E.GameError; }
  let badSectionRejected = false;
  try { g.assign(top[2].die_id, 'NAVY'); } catch (e) { badSectionRejected = e instanceof E.GameError; }
  v = g.clear();
  flow.alloc = { top: [top[0].value, top[1].value], milBase, mil1, mil2: mil2.boosted, synergy: mil2.synergy, milBack,
    unknownRejected, badSectionRejected, clearedAll: v.dice.every((d) => d.section === null) };

  const oldIds = v.dice.map((d) => d.die_id);
  let r = g.endTurn();
  flow.zero = { ym: r.game.clock.ym, used: r.resolution.dice_used, unspent: r.resolution.reserve.unspent,
    newIds: r.game.dice.map((d) => d.die_id), oldIds, freshUnassigned: r.game.dice.every((d) => d.section === null),
    announcements: r.resolution.announcements, results: r.resolution.results.length,
    metricKeys: Object.keys(r.resolution.metrics) };
  const pool = r.game.dice;
  const alloc = { [pool[0].die_id]: 'MILITARY', [pool[1].die_id]: 'LOGISTICS', [pool[2].die_id]: 'MILITARY' };
  r = g.endTurn(alloc);
  const mil = r.resolution.results.find((x) => x.section === 'MILITARY');
  flow.alloc_turn = { ym: r.game.clock.ym, used: r.resolution.dice_used, milPips: mil.pips,
    expectedPips: pool[0].value + pool[2].value, milBase: mil.base, milOdds: mil.odds,
    announcements: r.resolution.announcements };
  flow.chart_points = g.charts().points.length;
  flow.fast_y = g.fastSim(12, 'advisor').game.clock.ym;
  flow.fast_q = g.fastSim(3, 'hold').game.clock.ym;
  out.flow = flow;
}

// ------------------------------------------------------------------------------------------------ full campaigns
out.campaigns = [];
for (const side of ['north', 'south']) {
  for (const strategy of ['advisor', 'hold']) {
    for (const seed of [777, 31, 2025]) {
      const g = new E.Game(E.memoryStorage());
      g.newGame({ seed, side });
      const started = Date.now();
      const eras = new Set();
      const transitions = [];
      while (!g.save.state.finished) {
        const res = g.fastSim(120, strategy);
        res.summary.forEach((x) => transitions.push(...x.transitions));
        g.save.turns.slice(-120).forEach((h) => eras.add(h.era));
      }
      const perTurn = {};
      const lastSeen = {};
      const repeats = [];
      const clumsy = [];
      for (const a of g.save.ann) {
        if (/\b(a|an|the|A|An|The) (the|a|an)\b/.test(a.text)) clumsy.push(a.text);
        if (a.turn < 0) continue;
        perTurn[a.turn] = (perTurn[a.turn] || 0) + 1;
        if (a.template_id) {
          if (a.template_id in lastSeen && a.turn - lastSeen[a.template_id] <= 12) repeats.push(`${a.template_id}@${a.turn}`);
          lastSeen[a.template_id] = a.turn;
        }
      }
      const counts = Object.values(perTurn);
      const v = g.view();
      const hist = g.history();
      const inRange = hist.every((h) => Object.values(h.metrics).every((x) => x >= 0 && x <= 100));
      let refused = false;
      try { g.endTurn(); } catch (e) { refused = e instanceof E.GameError; }
      // INTEL dispatches (orders, intel, incidents, hero news) are plain engine narration by design: not counted.
      const totalAnn = g.save.ann.filter((a) => a.turn >= 0 && a.kind !== 'INTEL').length;
      const templated = g.save.ann.filter((a) => a.turn >= 0 && a.kind !== 'INTEL' && a.template_id).length;
      out.campaigns.push({
        side, strategy, seed, ms: Date.now() - started, ym: v.clock.ym, finished: v.game.finished, final: v.game.final,
        structure: v.status.structure, eras: [...eras].sort(), months: counts.length,
        minAnn: Math.min(...counts), maxAnn: Math.max(...counts), repeats: repeats.slice(0, 5), clumsy: clumsy.slice(0, 2),
        templatedShare: templated / totalAnn, distinct: Object.keys(lastSeen).length, inRange,
        gdpStart: 6, gdpEnd: v.metrics.gdp_index, refused, saveBytes: JSON.stringify(g.save).length,
        outcome: transitions.filter((x) => /Partition|unified|victory|armistice|confederation/i.test(x)).map((x) => x.split(':')[0]),
      });
    }
  }
}

// ------------------------------------------------------------------------------------------------ factions
{
  const list = E.factionList();
  const runs = [];
  for (const f of list) {
    const g = new E.Game(E.memoryStorage());
    let v = g.newGame({ seed: 1954, faction: f.key });
    // FOLLOW HISTORY on every decision point: these runs check the historical path (handoffs included).
    for (const fk of E.FORKS[f.key] || []) v = g.setStance(fk.key, 'hist');
    const start = { side: v.game.side, player: v.factions.player, flag: v.faction.flag, key: v.faction.key,
      briefing: v.feed.filter((a) => a.kind === 'BRIEFING').map((a) => a.text) };
    const flagsSeen = new Set([v.faction.flag]);
    const keysSeen = [v.faction.key];
    let handoffText = null;
    const players = new Set([v.factions.player]);
    while (!g.save.state.finished) {
      const r = g.fastSim(12, 'advisor');
      v = r.game;
      flagsSeen.add(v.faction.flag);
      players.add(v.factions.player);
      if (keysSeen[keysSeen.length - 1] !== v.faction.key) keysSeen.push(v.faction.key);
    }
    handoffText = g.save.ann.find((a) => /command passes to/.test(a.text) && /1956/.test(a.text)) || null;
    runs.push({ key: f.key, bloc: f.bloc, tier: f.tier, handoff_to: f.handoff_to, start, keysSeen, flags: [...flagsSeen],
      finished: v.game.finished, ym: v.clock.ym, final: v.game.final, origin: v.faction.origin,
      handoffYm: handoffText ? handoffText.ym : null, players: [...players].slice(0, 6),
      svg: charts.flagSvg(f.flag), svgOk: /^<svg[^>]*viewBox="0 0 30 20"/.test(charts.flagSvg(f.flag)) });
  }
  let badRejected = false;
  try { new E.Game(E.memoryStorage()).newGame({ faction: 'nope' }); } catch (e) { badRejected = e instanceof E.GameError; }
  // A save written before factions existed (no faction field) still loads and plays as the bloc's default faction.
  const legacy = E.memoryStorage();
  const g0 = new E.Game(legacy);
  g0.newGame({ seed: 7, side: 'south' });
  delete g0.save.state.faction;
  delete g0.save.state.faction_origin;
  g0.persist();
  const g1 = new E.Game(legacy);
  let legacyOk = false;
  try { g1.endTurn(); legacyOk = g1.view().faction.key === 'french_union'; } catch (e) { legacyOk = false; }
  // Side-only newGame keeps working (defaults to the major faction of that bloc).
  const sideOnly = new E.Game(E.memoryStorage()).newGame({ seed: 3, side: 'south' }).faction.key;
  out.factions = { count: list.length, north: list.filter((f) => f.bloc === 'north').length,
    minors: list.filter((f) => f.tier === 'minor').length, flagKeys: charts.FLAG_KEYS, runs, badRejected, legacyOk, sideOnly };
}

// ------------------------------------------------------------------------------------------------ command plan layer
{
  const P = {};
  // Agendas, forks and rival ops across every faction (advisor vs zero-dice play, 2 seeds).
  P.byFaction = [];
  for (const f of E.factionList()) {
    for (const strategy of ['advisor', 'hold']) {
      for (const seed of [8, 1975]) {
        const g = new E.Game(E.memoryStorage());
        g.newGame({ seed, faction: f.key });
        while (!g.save.state.finished) g.fastSim(120, strategy);
        const perTurn = {};
        for (const a of g.save.ann) if (a.turn >= 0) perTurn[a.turn] = (perTurn[a.turn] || 0) + 1;
        const counts = Object.values(perTurn);
        const pl = g.save.state.plan;
        P.byFaction.push({ key: f.key, strategy, seed, record: pl.record, issued: Object.keys(pl.agenda).length,
          intel: g.save.ann.filter((a) => a.kind === 'INTEL').length, minAnn: Math.min(...counts), maxAnn: Math.max(...counts),
          months: counts.length, finished: g.save.state.finished });
      }
    }
  }

  // Helper: play zero-dice months until just before a given month.
  const playTo = (g, y, m) => { while (g.save.state.turn < E.turnOf(y, m)) g.fastSim(1, 'hold'); };

  // Off-road: a strong French Union stays in Indochina in 1956 instead of handing over.
  const offRoad = (stance) => {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 12, faction: 'french_union' });
    playTo(g, 1956, 2);
    const s = g.save.state;
    if (stance) g.setStance('fu_stay', stance);
    const pv = g.view().plan.forks.find((f) => f.key === 'fu_stay');
    s.era = 'II'; s.north_share = 30; s.m.diplomacy = 80;
    playTo(g, 1956, 6);
    return { shown: Boolean(pv), fork: s.plan.forks.fu_stay, faction: s.faction, flag: g.view().faction.flag,
      text: g.save.ann.filter((a) => /OFF-ROAD|HISTORY HOLDS|command passes/.test(a.text)).map((a) => a.text.slice(0, 90)) };
  };
  P.frenchStay = offRoad(null);
  P.frenchHist = offRoad('hist');

  // Off-road: the 1956 elections are held and the north wins.
  {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 21, faction: 'viet_minh' });
    playTo(g, 1956, 6);
    const s = g.save.state;
    s.structure = 'partition'; s.line = 17; s.north_share = 60; s.m.diplomacy = 80;
    playTo(g, 1956, 8);
    P.elections = { fork: s.plan.forks.vm_elections, structure: s.structure };
  }

  // The rival adapts when off the historical path: it retargets the weakest section and attacks harder.
  {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 33, faction: 'viet_minh' });
    playTo(g, 1964, 9);
    const s = g.save.state;
    delete s.plan.ops.rolling_thunder;
    // Rolling Thunder must happen in this test (its date shifts per game; drift could otherwise skip it).
    for (let i = 0; i < 8 && !(s.plan.ops.rolling_thunder && s.plan.ops.rolling_thunder.status === 'warned'); i++) {
      s.structure = 'partition'; s.line = 13; s.flags.us_intervention = true; s.status = 'superpower_escalation';
      s.north_share = 55; // a live war along the line, not a collapsed side
      s.m.diplomacy = 5; // make DIPLOMACY the clear weakest front
      if (s.dyn) s.dyn.roll['op:rolling_thunder'] = true;
      g.fastSim(1, 'hold');
    }
    const st = s.plan.ops.rolling_thunder;
    P.adapt = st ? { adapted: st.adapted, counter: st.counter, power: st.power } : null;
  }

  // Committing dice to the counter section beats the same op with no dice (same seed, same month).
  {
    const run = (dice) => {
      const g = new E.Game(E.memoryStorage());
      g.newGame({ seed: 44, faction: 'viet_minh' });
      // Play well (the advisor keeps the forces up) until the month Operation Lea lands.
      const due = () => g.save.state.plan.ops.lea && g.save.state.plan.ops.lea.status === 'warned' && g.save.state.plan.ops.lea.turn === g.save.state.turn;
      while (!due() && g.save.state.turn < E.turnOf(1948, 6)) g.fastSim(1, 'advisor');
      const op = g.save.state.plan.ops.lea;
      const alloc = {};
      if (dice) for (const d of g.save.dice) alloc[d.die_id] = op ? op.counter : 'MILITARY';
      g.endTurn(alloc);
      return g.save.state.plan.ops.lea || null;
    };
    const none = run(false), all = run(true);
    P.contest = { warned: Boolean(none), noneDefense: none && none.defense, allDefense: all && all.defense,
      sameAttack: Boolean(none && all && none.attack === all.attack), allStatus: all && all.status };
  }

  // Stance API guards.
  {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 2, faction: 'nlf' });
    let bad = false, badStance = false;
    try { g.setStance('fu_stay', 'off'); } catch (e) { bad = e instanceof E.GameError; }
    try { g.setStance('nlf_no_regroup', 'maybe'); } catch (e) { badStance = e instanceof E.GameError; }
    P.stanceGuards = bad && badStance;
  }

  // Data integrity: every agenda/fork/op names real sections, stats and months inside the campaign.
  const stats = new Set(['control', 'north_share', 'logistics', 'diplomacy', 'economy', 'exhaustion', 'volatility', 'covert',
    'rival_strength', 'gdp', 'trade', 'maritime', 'stability', 'tech']);
  const inRange = (ym) => E.turnOf(ym[0], ym[1]) >= 0 && E.turnOf(ym[0], ym[1]) <= E.LAST_TURN;
  const bad = [];
  for (const [fk, list] of Object.entries(E.AGENDAS)) for (const a of list) {
    if (!E.FACTIONS[fk] || !inRange(a.ym) || !a.goal.every((c) => stats.has(c.stat))) bad.push(a.key);
  }
  for (const [fk, list] of Object.entries(E.FORKS)) for (const f of list) {
    if (!E.FACTIONS[fk] || !inRange(f.ym) || !f.test.every((c) => stats.has(c.stat))) bad.push(f.key);
  }
  for (const o of E.RIVAL_OPS) if (!inRange(o.ym) || !E.SECTIONS.includes(o.counter)) bad.push(o.key);
  P.data = { agendas: Object.values(E.AGENDAS).flat().length, forks: Object.values(E.FORKS).flat().length,
    ops: E.RIVAL_OPS.length, factionsWithAgenda: Object.keys(E.AGENDAS).length,
    factionsWithForks: Object.keys(E.FORKS).length, bad };
  out.plan = P;
}

// ------------------------------------------------------------------------------------------------ relations
{
  const R = {};
  const playTo = (g, y, m, strategy = 'hold') => { while (g.save.state.turn < E.turnOf(y, m)) g.fastSim(1, strategy); };
  const diploAll = (g) => Object.fromEntries(g.save.dice.map((d) => [d.die_id, 'DIPLOMACY']));

  // Every faction opens with relations toward the other active factions and patrons, with a flag each.
  R.start = E.factionList().map((f) => {
    const v = new E.Game(E.memoryStorage()).newGame({ seed: 6, faction: f.key });
    return { key: f.key, rows: v.relations.rows.length, self: v.relations.rows.some((x) => x.key === f.key),
      flagsOk: v.relations.rows.every((x) => charts.FLAG_KEYS.includes(x.flag)), auto: v.relations.auto,
      target: v.relations.target };
  });

  // History moves relations: the Hoa Hao founder's death (1947-04) turns the sect against the Viet Minh.
  {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 7, faction: 'viet_minh' });
    playTo(g, 1947, 4);
    const before = g.save.state.rel.actors.hoa_hao.hist;
    g.fastSim(1, 'hold');
    R.event = { before, after: g.save.state.rel.actors.hoa_hao.hist,
      text: g.save.ann.some((a) => a.turn === E.turnOf(1947, 4) && /Hoa Hao founder/.test(a.text)) };
  }

  // A manual envoy target gains more than the same months without envoys (same seed, same dice values).
  {
    const run = (envoys) => {
      const g = new E.Game(E.memoryStorage());
      g.newGame({ seed: 10, faction: 'french_union' });
      if (envoys) g.setEnvoy('pathet_lao');
      for (let i = 0; i < 12; i++) g.endTurn(envoys ? diploAll(g) : {});
      return g.save.state.rel.actors.pathet_lao.score;
    };
    R.envoy = { without: run(false), with: run(true) };
  }

  // Defection: an ally pushed below -20 goes over to the enemy; won over: an enemy faction above +20 joins you.
  {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 11, faction: 'state_of_vietnam' });
    playTo(g, 1950, 1);
    const ca = g.save.state.rel.actors.cao_dai;
    ca.score = -40; ca.hist = -40;
    const strBefore = g.save.state.rival.strength;
    g.fastSim(1, 'hold');
    R.defect = { side: ca.side, text: g.save.ann.some((a) => /DEFECTION: The Cao Dai/.test(a.text)),
      view: g.view().relations.rows.find((x) => x.key === 'cao_dai').switched, rivalUp: g.save.state.rival.strength > strBefore - 1 };
    const g2 = new E.Game(E.memoryStorage());
    g2.newGame({ seed: 12, faction: 'viet_minh' });
    playTo(g2, 1950, 1);
    const hh = g2.save.state.rel.actors.hoa_hao;
    hh.score = 40; hh.hist = 40;
    g2.fastSim(1, 'hold');
    R.won = { side: hh.side, text: g2.save.ann.some((a) => /WON OVER: The Hoa Hao/.test(a.text)), offPath: g2.view().plan.off_path };
  }

  // Neglect follows history: with zero dice, scores stay close to their historical values.
  {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 13, faction: 'viet_minh' });
    playTo(g, 1960, 1);
    const gaps = Object.values(g.save.state.rel.actors).filter((e) => e.active).map((e) => Math.abs(e.score - e.hist));
    R.neglect = { maxGap: Math.max(...gaps) };
  }

  // Era III: only the patrons remain, re-based for the governing bloc.
  {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 14, faction: 'viet_minh' });
    playTo(g, 1977, 1, 'advisor');
    const rows = g.view().relations.rows;
    R.era3 = { era: g.save.state.era, kinds: [...new Set(rows.map((x) => x.kind))], keys: rows.map((x) => x.key).sort() };
  }

  // Guards and old saves.
  {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 15, faction: 'cao_dai' });
    let bad = false, self = false;
    try { g.setEnvoy('nobody'); } catch (e) { bad = e instanceof E.GameError; }
    try { g.setEnvoy('cao_dai'); } catch (e) { self = e instanceof E.GameError; }
    R.guards = bad && self && g.setEnvoy('auto').relations.auto;
    const store = E.memoryStorage();
    const g1 = new E.Game(store);
    g1.newGame({ seed: 16, faction: 'nlf' });
    g1.fastSim(3, 'advisor');
    delete g1.save.state.rel;
    delete g1.save.state.plan;
    g1.persist();
    const g2 = new E.Game(store);
    let ok = false;
    try { g2.fastSim(6, 'advisor'); ok = g2.view().relations.rows.length > 0; } catch (e) { ok = false; }
    R.legacy = ok;
  }
  out.relations = R;
}

// ------------------------------------------------------------------------------------------------ heroes & backlog
{
  const H = {};
  const playTo = (g, y, m) => { while (g.save.state.turn < E.turnOf(y, m)) g.fastSim(1, 'hold'); };
  // Opening heroes and their D20s.
  {
    const g = new E.Game(E.memoryStorage());
    const v = g.newGame({ seed: 21, faction: 'viet_minh' });
    H.start = { active: v.heroes.active.map((h) => h.key), dice: v.hero_dice.map((d) => [d.sides, d.value]),
      briefing: v.feed.some((a) => /HERO JOINS: Vo Nguyen Giap/.test(a.text)), d6: v.dice.length };
    // Committing a hero die raises the section's odds by floor(v/2) (+5 in the specialty).
    const hd = v.hero_dice[0];
    const base = v.sections.find((x) => x.key === 'MILITARY').boosted;
    const v2 = g.assign(hd.die_id, 'MILITARY');
    const sec = v2.sections.find((x) => x.key === 'MILITARY');
    const spec = v2.heroes.active.find((x) => x.key === hd.hero).spec === 'MILITARY' ? 5 : 0;
    H.bonus = { base, after: sec.boosted, expected: Math.min(95, base + (hd.value <= 1 ? 0 : Math.floor(hd.value / 2) + spec)),
      heroDiceShown: sec.hero_dice.length };
    g.assign(hd.die_id, null);
    // A natural 20 cannot fail: force the value and resolve the month.
    g.save.state.heroes.dice[0].value = 20;
    g.assign(g.save.state.heroes.dice[0].die_id, 'COVERT');
    const res = g.endTurn().resolution.results.find((x) => x.section === 'COVERT');
    H.sure = { success: res.success, sure: res.sure, heroes: res.heroes };
    let unknown = false;
    try { g.assign('T999-H-nobody', 'MILITARY'); } catch (e) { unknown = e instanceof E.GameError; }
    H.unknownRejected = unknown;
  }
  // Across campaigns: historical and generated heroes join, retire, and some are lost.
  {
    let joined = 0, lost = 0, retired = 0, generated = 0, historical = 0, maxActive = 0, women = 0, foreign = 0;
    const cultures = new Set(), roles = new Set();
    const fates = new Set();
    for (const f of E.factionList()) {
      const g = new E.Game(E.memoryStorage());
      g.newGame({ seed: 31, faction: f.key });
      while (!g.save.state.finished) {
        g.fastSim(24, 'advisor');
        maxActive = Math.max(maxActive, g.view().heroes.active.length);
      }
      const hv = g.view().heroes;
      for (const h of hv.active.concat(hv.gone)) {
        joined += 1;
        if (h.status === 'lost') { lost += 1; fates.add(h.fate); }
        if (h.status === 'retired') retired += 1;
        if (h.kind === 'rising') { generated += 1; roles.add(h.role); cultures.add(h.origin === 'foreign' ? h.nation : 'local'); }
        else historical += 1;
        if (h.gender === 'f') women += 1;
        if (h.origin === 'foreign') foreign += 1;
      }
    }
    H.campaigns = { joined, lost, retired, generated, historical, maxActive, women, foreign, fates: fates.size,
      cultures: cultures.size, roles: roles.size };
  }
  // Roster data: every hero has a known section, gender, origin, faction list and a window inside the campaign.
  H.roster = { count: E.HEROES.length, bad: E.HEROES.filter((h) => !E.SECTIONS.includes(h.spec) || !['f', 'm'].includes(h.gender)
    || !['local', 'foreign'].includes(h.origin) || !(h.for === 'any' || h.for.every((k) => E.FACTIONS[k]))
    || E.turnOf(h.active[0][0], h.active[0][1]) > E.turnOf(h.active[1][0], h.active[1][1])).map((h) => h.key),
    women: E.HEROES.filter((h) => h.gender === 'f').length, foreign: E.HEROES.filter((h) => h.origin === 'foreign').length };
  // Backlog: Operation Lea is listed with its counter section before it lands; items are sorted soonest first.
  {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 44, faction: 'viet_minh' });
    playTo(g, 1947, 8);
    const bl = g.view().backlog;
    const lea = bl.find((x) => x.kind === 'enemy_op' && x.title === 'Operation Lea');
    H.backlog = { n: bl.length, lea: lea ? { months: lea.months, section: lea.section, fail: lea.fail } : null,
      sorted: bl.every((x, i) => i === 0 || bl[i - 1].months <= x.months), kinds: [...new Set(bl.map((x) => x.kind))] };
  }
  // Dynamic history: drift stays low on the rails, rises when the world leaves history, and scripted items fade.
  {
    const rails = new E.Game(E.memoryStorage());
    rails.newGame({ seed: 61, faction: 'viet_minh' });
    playTo(rails, 1949, 1);
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 61, faction: 'viet_minh' });
    playTo(g, 1951, 1);
    const s = g.save.state;
    for (let i = 0; i < 36; i++) { s.structure = 'unified_south'; s.north_share = 10; g.fastSim(1, 'hold'); }
    const rosterA = new E.Game(E.memoryStorage()).newGame({ seed: 101, faction: 'nlf' });
    const rosterB = new E.Game(E.memoryStorage()).newGame({ seed: 202, faction: 'nlf' });
    let gens = [], orders = 0, incidents = 0, improvised = 0;
    for (const seed of [7, 8]) {
      const c = new E.Game(E.memoryStorage());
      c.newGame({ seed, faction: 'state_of_vietnam' });
      while (!c.save.state.finished) c.fastSim(120, 'advisor');
      const hv = c.view().heroes;
      gens = gens.concat(hv.active.concat(hv.gone).filter((h) => h.kind === 'rising'));
      orders += Object.values(c.save.state.plan.agenda).filter((a) => a.gen).length;
      incidents += c.save.ann.filter((a) => /RELATIONS: (A border|A trade|A scandal|.* sends a goodwill|A refugee|A secret)/.test(a.text)).length;
      improvised += Object.values(c.save.state.plan.ops).filter((o) => o.improvised).length;
    }
    const vietNames = gens.filter((h) => h.origin === 'local').every((h) => h.name.split(' ').length === 3);
    H.dynamic = { railsDrift: rails.save.state.drift, offDrift: g.save.state.drift,
      chances: [E.histChance({ drift: 0 }), E.histChance({ drift: 100 })],
      rosterDiffers: JSON.stringify(rosterA.heroes.active.map((h) => h.name)) !== JSON.stringify(rosterB.heroes.active.map((h) => h.name)),
      startHeroes: [rosterA.heroes.active.length, rosterB.heroes.active.length], generated: gens.length,
      genders: [...new Set(gens.map((h) => h.gender))].sort(), vietNames, orders, incidents, improvised,
      label: g.view().status.drift_label };
  }
  out.heroes = H;
}

// ------------------------------------------------------------------------------------------------ war: provinces & battles
{
  const W = {};
  const step = (g, strategy) => { g.fastSim(1, strategy); return g.save.last; };
  // Full campaigns: provinces stay in step with the share, battles happen with participants, timed logs and results.
  W.campaigns = [];
  for (const [faction, strategy] of [['viet_minh', 'advisor'], ['viet_minh', 'hold'], ['state_of_vietnam', 'advisor'], ['pathet_lao', 'advisor']]) {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 90, faction });
    let maxGap = 0, battles = 0, results = new Set(), timed = true, withAllies = 0, opBattles = 0, histHits = 0, histTotal = 0;
    while (!g.save.state.finished) {
      const res = step(g, strategy);
      const s = g.save.state;
      const share = 12.5 * s.war.f.reduce((a, b) => a + b, 0);
      if (s.era !== 'III') maxGap = Math.max(maxGap, Math.abs(share - s.north_share));
      for (const b of res.battles) {
        battles += 1;
        results.add(b.result);
        if (!b.log.every((l) => /^Day \d+ \d\d:\d\d$/.test(l.t))) timed = false;
        if (b.sides.me.allies.length || b.sides.them.allies.length) withAllies += 1;
        if (/^Operation |Siege|Offensive|Campaign/.test(b.title)) opBattles += 1;
      }
    }
    const v = g.view();
    W.campaigns.push({ faction, strategy, maxGap: Math.round(maxGap * 100) / 100, battles, results: [...results].sort(), timed, withAllies,
      opBattles, record: v.war.record, finished: v.game.finished, forces: v.war.forces });
  }
  // Forces: dice refill them, upkeep and battles drain them.
  {
    const a = new E.Game(E.memoryStorage()); a.newGame({ seed: 91, faction: 'viet_minh' });
    const h = new E.Game(E.memoryStorage()); h.newGame({ seed: 91, faction: 'viet_minh' });
    for (let i = 0; i < 24; i++) { a.fastSim(1, 'advisor'); h.fastSim(1, 'hold'); }
    const sum = (F) => F.men + F.arms + F.supply;
    W.forces = { advisor: Math.round(sum(a.save.state.war.forces)), hold: Math.round(sum(h.save.state.war.forces)) };
  }
  // Orders: an ATTACK order starts a battle in a province the player does not fully hold.
  {
    const g = new E.Game(E.memoryStorage()); g.newGame({ seed: 92, faction: 'french_union' });
    let v = g.setOrder('attack', null);
    const target = v.war.order.target;
    let bad = false;
    try { g.setOrder('charge', null); } catch (e) { bad = e instanceof E.GameError; }
    const res = g.endTurn(Object.fromEntries(g.save.dice.map((d) => [d.die_id, 'MILITARY']))).resolution;
    const assault = res.battles.find((b) => b.attacker === 'player');
    W.order = { target, fought: Boolean(assault), prov: assault ? assault.prov : null, bad };
  }
  // Requests and support: answering moves relations and supplies.
  {
    const g = new E.Game(E.memoryStorage()); g.newGame({ seed: 93, faction: 'viet_minh' });
    let got = null;
    for (let i = 0; i < 120 && !got; i++) { g.fastSim(1, 'hold'); got = g.save.state.war.requests.find((q) => q.status === 'open'); }
    const out = { got: Boolean(got) };
    if (got) {
      const e = g.save.state.rel.actors[got.actor];
      const before = e.score;
      g.answerRequest(got.id, false);
      out.declineDelta = Math.round(e.score - before);
    }
    const g2 = new E.Game(E.memoryStorage()); g2.newGame({ seed: 94, faction: 'viet_minh' });
    const ally = Object.entries(g2.save.state.rel.actors).find(([k, e]) => e.active && E.FACTIONS[k]);
    const supply0 = g2.save.state.war.forces.supply;
    g2.setSupport(ally[0], true);
    const score0 = ally[1].score;
    g2.endTurn({});
    out.support = { supplyDrop: Math.round((supply0 - g2.save.state.war.forces.supply) * 10) / 10, scoreUp: g2.save.state.rel.actors[ally[0]].score > score0 - 1 };
    W.requests = out;
  }
  out.war = W;
}

// ------------------------------------------------------------------------------------------------ weather & heroes in battle
{
  const X = {};
  // Seasons: 3 campaigns' worth of months per region.
  const tally = { northWinterFog: 0, northWinter: 0, southWetRain: 0, southWet: 0, southTyphoon: 0, northJanTyphoon: 0 };
  let oddsConsistent = true, battlesWithWeather = 0, battles = 0;
  for (const seed of [71, 72, 73]) {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed, faction: 'viet_minh' });
    for (let i = 0; i < 300; i++) {
      const v = g.view();
      const m = v.clock.month;
      const w = v.weather.regions;
      if ([12, 1, 2, 3].includes(m)) { tally.northWinter += 1; if (w.north.type === 'fog') tally.northWinterFog += 1; }
      if (m >= 5 && m <= 10) { tally.southWet += 1; if (w.south.type === 'rain') tally.southWetRain += 1; }
      if (w.south.type === 'typhoon') tally.southTyphoon += 1;
      if (m === 1 && w.north.type === 'typhoon') tally.northJanTyphoon += 1;
      for (const sec of v.sections) if (sec.weather !== v.weather.sec[sec.key]) oddsConsistent = false;
      g.fastSim(1, 'advisor');
      for (const b of g.save.last.battles) {
        battles += 1;
        if (b.weather && b.log.some((l) => l.weather)) battlesWithWeather += 1;
      }
    }
  }
  X.seasons = { northWinterFog: r2(tally.northWinterFog / tally.northWinter), southWetRain: r2(tally.southWetRain / tally.southWet),
    southTyphoon: tally.southTyphoon, northJanTyphoon: tally.northJanTyphoon };
  X.oddsConsistent = oddsConsistent;
  X.battleWeather = [battlesWithWeather, battles];
  // Heroes in battle: same seed, same moves, heroes allowed vs KEEP SAFE.
  const runA = new E.Game(E.memoryStorage()); runA.newGame({ seed: 75, faction: 'viet_minh' });
  const runB = new E.Game(E.memoryStorage()); runB.newGame({ seed: 75, faction: 'viet_minh' });
  let pair = null, bHeroes = 0;
  for (let i = 0; i < 120 && !pair; i++) {
    for (const k of Object.keys(runB.save.state.heroes.roster)) if (runB.save.state.heroes.roster[k].status === 'active') runB.setHeroBattle(k, false);
    runA.fastSim(1, 'advisor');
    runB.fastSim(1, 'advisor');
    bHeroes += runB.save.last.battles.reduce((a, b) => a + b.heroes.length, 0);
    const a = runA.save.last.battles.find((b) => b.heroes.length);
    if (a) {
      const b = runB.save.last.battles.find((x) => x.prov === a.prov && x.attacker === a.attacker);
      if (b) pair = { withHeroes: a.sides.me.str, without: b.sides.me.str, heroes: a.heroes.map((h) => h.name) };
    }
  }
  X.pair = pair;
  X.keepSafeHeroes = bHeroes;
  // Across campaigns heroes fight, and some fall.
  let joins = 0, fallen = 0;
  for (const seed of [76, 77, 78]) {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed, faction: 'state_of_vietnam' });
    while (!g.save.state.finished) {
      g.fastSim(1, 'advisor');
      for (const b of g.save.last.battles) { joins += b.heroes.length; fallen += b.heroes.filter((h) => h.fate).length; }
    }
  }
  X.heroFight = { joins, fallen };
  out.weather = X;
}
function r2(v) { return Math.round(v * 100) / 100; }

// ------------------------------------------------------------------------------------------------ determinism
{
  const runs = [0, 1].map(() => {
    const g = new E.Game(E.memoryStorage());
    g.newGame({ seed: 4242, side: 'south', dice: 6 });
    g.fastSim(60, 'advisor');
    const v = g.view();
    return JSON.stringify([v.clock.ym, v.metrics, g.feed(30).map((a) => a.text)]);
  });
  out.determinism = runs[0] === runs[1];
}

// ------------------------------------------------------------------------------------------------ persistence
{
  const store = E.memoryStorage();
  const g1 = new E.Game(store);
  g1.newGame({ seed: 99, side: 'south' });
  g1.assign(g1.view().dice[0].die_id, 'DIPLOMACY');
  g1.fastSim(7, 'advisor');
  const v1 = g1.view();
  const g2 = new E.Game(store);
  const v2 = g2.view();
  const restored = JSON.stringify([v1.clock, v1.metrics, v1.dice, v1.feed]) === JSON.stringify([v2.clock, v2.metrics, v2.dice, v2.feed]);
  const corrupt = E.memoryStorage();
  corrupt.set('boardcmd.v1.game', '{not json');
  const g3 = new E.Game(corrupt);
  const failing = { persistent: true, get: () => null, set: () => { throw new Error('QuotaExceededError'); }, remove: () => {} };
  let survived = false, warning = null;
  try {
    const g4 = new E.Game(failing);
    g4.endTurn();
    survived = g4.view().clock.ym === '1945-10';
    warning = g4.view().game.save_warning;
  } catch (e) { survived = false; }
  g1.newGame({ seed: 5 });
  out.persistence = { restored, ym: v2.clock.ym, corruptRecovered: g3.view().clock.ym === '1945-09', survived, warning,
    archived: g1.games().length };
}

// ------------------------------------------------------------------------------------------------ UI helpers
out.ui = {
  esc: charts.esc('<b a="x">&\''),
};

{
  // Hex map: Vietnam's hexes cover all 8 bands north to south; the renderer builds without a DOM.
  const fake = { attrs: {}, innerHTML: '', setAttribute(k, v) { this.attrs[k] = v; } };
  charts.renderBoardMap(fake, { north_share: 50, era: 'II', structure: 'partition', line: 17, player_bloc: 'north', us: true,
    power: 1, rival_strength: 50, flags: { north: 'drv', south: 'sov' }, maritime: 50, sovereignty: 50, threat: { name: 'Op' },
    ym: '1965-03', status: 'Superpower escalation' });
  out.map = { viewBox: fake.attrs.viewBox, size: fake.innerHTML.length, parallel: /17TH PARALLEL/.test(fake.innerHTML),
    threat: /Op</.test(fake.innerHTML) };
}

out.elapsed_ms = Date.now() - t0;
process.stdout.write(JSON.stringify(out));
