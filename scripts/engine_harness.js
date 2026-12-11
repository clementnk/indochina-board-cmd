// Headless check of the browser game engine (docs/assets/js/01-templates.js + 02-engine.js) under Node.
// Called by scripts/verify_boardgame_sim.py; prints one JSON object with measurements to stdout.
// No DOM, no network, no browser: the engine is plain JavaScript and runs with an in-memory storage adapter.
'use strict';

const path = require('path');
const DOCS = path.resolve(__dirname, '..', 'docs', 'assets', 'js');
require(path.join(DOCS, '01-templates.js'));
require(path.join(DOCS, '02-engine.js'));
require(path.join(DOCS, '03-charts.js'));
require(path.join(DOCS, '04-cipher.js'));

const { templates: TB, engine: E, charts, cipher } = globalThis.BC;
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
  flow.start = { ym: v.clock.ym, turn: v.clock.turn, era: v.clock.era, dice: v.dice, sections: v.sections.map((s) => [s.key, s.base, s.boosted]),
    briefing: v.feed.some((a) => a.kind === 'BRIEFING') };
  const top = v.dice.slice().sort((a, b) => b.value - a.value);
  const milBase = v.sections.find((s) => s.key === 'MILITARY').base;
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
    metricKeys: Object.keys(r.resolution.metrics), radar: [r.resolution.radar.player.length, r.resolution.radar.rival.length] };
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
      const totalAnn = g.save.ann.filter((a) => a.turn >= 0).length;
      const templated = g.save.ann.filter((a) => a.turn >= 0 && a.template_id).length;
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
  cipherLen: [...cipher.generateCipherNoise('Tiến công 🎲 now\nline two', 'x')].length === [...'Tiến công 🎲 now\nline two'].length,
  cipherSpaces: cipher.generateCipherNoise('a bc  d\ne', 'x').replace(/\S/g, '.') === '. ..  .\n.',
  cipherDeterministic: cipher.generateCipherNoise('hello world', 'k') === cipher.generateCipherNoise('hello world', 'k'),
};

out.elapsed_ms = Date.now() - t0;
process.stdout.write(JSON.stringify(out));
