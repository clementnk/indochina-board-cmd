// INDOCHINA-2025 // BOARD_CMD — 03-engine.js
// Monthly dice-allocation strategy board game engine (1945-09 → 2025-12), 100% client-side.
//
// One turn = one month. At the start of every month the player's dice pool is rolled (default 5 d6, each die with a
// unique die_id and a value 1..6). The player commits any, all or none of the dice to five theater sections. Each
// committed die adds 4% per pip to that section's positive-outcome probability, plus multi-die synergy, capped at
// 95%. END TURN resolves every section, runs the theater dynamics (rival pressure, attrition, drift, status machine,
// historical anchors, black swans), updates the chart series, writes 2–4 templated
// announcements, advances the calendar by one month and rolls a fresh pool.
//
// Determinism: every draw goes through rngFor(seed, turn, salt) (string-seeded sfc32). Same seed + same
// allocations = same game. The Game class persists to localStorage (or any {get,set,remove} adapter).
(function (root) {
  'use strict';
  const BC = root.BC = root.BC || {};
  const TB = BC.templates;

  // ============================================================================================ seeded RNG
  function hashSeed(str) {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0; i < str.length; i++) {
      const k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
  }

  class Rng {
    constructor(seedString) {
      [this.a, this.b, this.c, this.d] = hashSeed(String(seedString));
      for (let i = 0; i < 12; i++) this.next();
    }
    next() {
      this.a >>>= 0; this.b >>>= 0; this.c >>>= 0; this.d >>>= 0;
      let t = (this.a + this.b) | 0;
      this.a = this.b ^ (this.b >>> 9);
      this.b = (this.c + (this.c << 3)) | 0;
      this.c = (this.c << 21) | (this.c >>> 11);
      this.d = (this.d + 1) | 0;
      t = (t + this.d) | 0;
      this.c = (this.c + t) | 0;
      return (t >>> 0) / 4294967296;
    }
    random() { return this.next(); }
    randrange(n) { return Math.floor(this.next() * n); }
    randint(lo, hi) { return lo + Math.floor(this.next() * (hi - lo + 1)); }
    uniform(lo, hi) { return lo + (hi - lo) * this.next(); }
  }

  const rngFor = (seed, turn, salt) => new Rng(`${seed}:${turn}:${salt}`);

  // ============================================================================================ calendar
  const START_YEAR = 1945, START_MONTH = 9, END_YEAR = 2025, END_MONTH = 12;
  const TOTAL_MONTHS = (END_YEAR - START_YEAR) * 12 + (END_MONTH - START_MONTH) + 1; // 964 calendar months
  const LAST_TURN = TOTAL_MONTHS - 1;
  const NO_REPEAT_MONTHS = TB.NO_REPEAT_MONTHS;

  function turnToYm(turn) {
    const total = START_YEAR * 12 + (START_MONTH - 1) + Number(turn);
    return [Math.floor(total / 12), (total % 12) + 1];
  }
  function ymStr(turn) {
    const [y, m] = turnToYm(turn);
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
  }
  const turnOf = (year, month) => (year * 12 + month - 1) - (START_YEAR * 12 + START_MONTH - 1);
  const eraOfYear = (year) => (year <= 1954 ? 'I' : year <= 1975 ? 'II' : 'III');
  const ymGte = (y, m, y2, m2) => y > y2 || (y === y2 && m >= m2);

  const ERA_INFO = {
    I: { label: 'ERA I', title: 'First Indochina War', span: '1945–1954' },
    II: { label: 'ERA II', title: 'Cold War Escalation', span: '1955–1975' },
    III: { label: 'ERA III', title: 'Reconstruction & Modern Geopolitics', span: '1976–2025' },
  };

  // ============================================================================================ sections & odds
  const SECTIONS = ['MILITARY', 'LOGISTICS', 'DIPLOMACY', 'COVERT', 'ECONOMY'];
  const SECTION_INFO = {
    war: {
      MILITARY: { label: 'MILITARY', title: 'Frontline Operations / Defense Posture', icon: '⚔' },
      LOGISTICS: { label: 'LOGISTICS', title: 'Convoys, Trails & Supply Lines', icon: '⛟' },
      DIPLOMACY: { label: 'DIPLOMACY', title: 'Treaties, Foreign Aid & Blocs', icon: '✉' },
      COVERT: { label: 'COVERT', title: 'SIGINT, Sabotage & Counter-Intel', icon: '◉' },
      ECONOMY: { label: 'ECONOMY', title: 'Industry, Agrarian Output & Stability', icon: '⚙' },
    },
    III: {
      MILITARY: { label: 'TECH & INFRA', title: 'Tech & Infrastructure / Defense Industry', icon: '⚡' },
      LOGISTICS: { label: 'TRADE', title: 'Trade & Supply Chains', icon: '⚓' },
      DIPLOMACY: { label: 'DIPLOMACY', title: 'Regional Diplomacy & Maritime Security', icon: '✉' },
      COVERT: { label: 'STABILITY', title: 'Domestic Stability & Counter-Intel', icon: '◉' },
      ECONOMY: { label: 'GDP GROWTH', title: 'Industrial & GDP Growth', icon: '⚙' },
    },
  };

  const BASE_MIN = 35, BASE_MAX = 50, PIP_BONUS = 4, ODDS_CAP = 95;
  const SYNERGY_PER_EXTRA_DIE = 3, DOUBLES_BONUS = 5, HIGH_PAIR_BONUS = 4; // high pair: top two dice sum to 11+
  const RESERVE_EXHAUSTION_RELIEF = 0.35, RESERVE_VOLATILITY_RELIEF = 0.15;
  const MIN_DICE = 3, MAX_DICE = 8, DEFAULT_DICE = 5, MAX_FAST_SIM_MONTHS = 120;
  const ODDS_RULES = {
    base_range: [BASE_MIN, BASE_MAX], per_pip: PIP_BONUS, cap: ODDS_CAP,
    synergy_per_extra_die: SYNERGY_PER_EXTRA_DIE, doubles: DOUBLES_BONUS, high_pair: HIGH_PAIR_BONUS,
    reserve: { exhaustion: RESERVE_EXHAUSTION_RELIEF, volatility: RESERVE_VOLATILITY_RELIEF },
    hero: { per_two_points: 1, specialty: 5, natural_20: 'cannot fail', natural_1: 'no bonus, hero exposed' },
  };

  /** Positive-outcome probability for a section given its base % and the pip values of the dice committed. */
  function sectionOdds(base, values, heroBonusPct = 0, weatherPct = 0) {
    const vals = values.map(Number).sort((a, b) => b - a);
    const pips = vals.reduce((a, b) => a + b, 0);
    let synergy = 0;
    if (vals.length >= 2) {
      synergy += SYNERGY_PER_EXTRA_DIE * (vals.length - 1);
      if (new Set(vals).size < vals.length) synergy += DOUBLES_BONUS;
      if (vals[0] + vals[1] >= 11) synergy += HIGH_PAIR_BONUS;
    }
    const raw = base + PIP_BONUS * pips + synergy + heroBonusPct + weatherPct;
    return { base, boosted: Math.max(5, Math.min(ODDS_CAP, raw)), raw, pips, dice: vals.length, synergy, hero: heroBonusPct,
      weather: weatherPct, capped: raw > ODDS_CAP };
  }

  // ============================================================================================ labels
  const STATUS_LABELS = {
    august_revolution: 'August Revolution & Allied occupation',
    first_indochina_war: 'First Indochina War',
    ceasefire_talks: 'Ceasefire talks',
    armistice_interlude: 'Armistice interlude',
    cold_peace: 'Cold peace between two zones',
    southern_insurgency: 'Southern insurgency',
    superpower_escalation: 'Superpower escalation',
    negotiated_drawdown: 'Negotiated drawdown',
    final_offensive: 'Final offensive',
    neutral_peace: 'Neutral confederation',
    consolidation: 'Northern consolidation',
    southern_resistance: 'Southern resistance war',
    northern_insurgency: 'Northern insurgency',
    revolutionary_resurgence: 'Revolutionary resurgence',
    insurgency_contained: 'Insurgency contained',
    reconstruction: 'Post-war reconstruction',
    market_reform: 'Market reform',
    global_integration: 'Global integration',
    border_war: 'Border war interlude',
    divided_cold_peace: 'Divided cold peace',
  };
  const STRUCTURE_LABELS = {
    colonial: 'Contested colony (French Union vs. Viet Minh)',
    partition: 'Partitioned into two states',
    unified_north: 'Unified under the northern/revolutionary state',
    unified_south: 'Unified under the southern/Western-aligned state',
    confederation: 'Neutral confederation of two zones',
  };
  const STATUS_INTENSITY = {
    august_revolution: 0.35, first_indochina_war: 0.75, ceasefire_talks: 0.40, armistice_interlude: 0.08,
    cold_peace: 0.14, southern_insurgency: 0.50, superpower_escalation: 0.90, negotiated_drawdown: 0.55,
    final_offensive: 0.85, neutral_peace: 0.06, consolidation: 0.15, southern_resistance: 0.45,
    northern_insurgency: 0.50, revolutionary_resurgence: 0.70, insurgency_contained: 0.18,
    reconstruction: 0.08, market_reform: 0.05, global_integration: 0.03, border_war: 0.55,
    divided_cold_peace: 0.12,
  };
  const WAR_STATUSES = new Set(['first_indochina_war', 'southern_insurgency', 'superpower_escalation',
    'negotiated_drawdown', 'final_offensive', 'southern_resistance', 'northern_insurgency',
    'revolutionary_resurgence', 'border_war']);
  const LINE_SHARE = { 13: 68, 16: 56, 17: 50, 18: 42 };
  const DEV_KEYS = ['gdp', 'trade', 'maritime', 'stability', 'tech'];

  const PARTNERS = {
    I: { north: ['Beijing', 'Moscow', 'New Delhi'], south: ['Washington', 'London', 'Paris'] },
    II: { north: ['Moscow', 'Beijing', 'Stockholm', 'New Delhi'], south: ['Washington', 'Canberra', 'Seoul', 'Paris'] },
  };

  // ============================================================================================ playable factions
  // Faction data, agendas, decision points and the rival playbook live in 02-factions.js (BC.factions).
  const { FACTIONS, DEFAULT_FACTION, AGENDAS, FORKS, RIVAL_OPS, IMPROVISED_OPS, ACTORS, PATRONS, REL_START, REL_ERA3,
    REL_EVENTS, HEROES, HERO_FATES, DRIFT_RAILS, HIST_SHARE, CORE_ANCHORS, NAMES, CULTURES, ROLES, SPEC_PHRASE, HERO_EXITS,
    ORDER_TEMPLATES, ORDER_PLACES, OP_NAMES, REL_INCIDENTS, PROVINCES, HIST_TARGETS, BATTLE_TEXT, REQUESTS, OP_PROVINCE,
    WEATHER, CLIMATE, PROVINCE_CLIMATE, HERO_BATTLE_TEXT } = BC.factions;
  const factionKey = (s) => (s.faction && FACTIONS[s.faction] ? s.faction : DEFAULT_FACTION[s.side] || 'viet_minh');
  const factionOf = (s) => FACTIONS[factionKey(s)];
  /** Flag of the force the player commands now: the faction's flag, or the governing state's flag in Era III. */
  function flagNow(s) {
    if (s.era === 'III') return playerBloc(s) === 'north' ? 'drv' : 'sov';
    return factionOf(s).flag;
  }
  function factionList() {
    return Object.entries(FACTIONS).map(([key, f]) => ({ key, bloc: f.bloc, tier: f.tier, flag: f.flag, name: f.name,
      years: f.years, difficulty: f.difficulty, blurb: f.blurb, handoff_to: f.handoff ? f.handoff.to : null }));
  }

  // ============================================================================================ helpers
  const clamp = (v, lo = 0, hi = 100) => (v < lo ? lo : v > hi ? hi : v);
  const r = (v, nd = 2) => { const f = 10 ** nd; return Math.round(Number(v) * f) / f; };
  const other = (side) => (side === 'north' ? 'south' : 'north');
  const pick = (arr, rng) => arr[rng.randrange(arr.length)];

  /** Soft-bounded change on a 0..100 metric: gains shrink near 100, losses shrink near 0. */
  function bump(value, delta) {
    let d = delta;
    if (d > 0) d *= Math.min(1, Math.max(0.1, (100 - value) / 60));
    else if (d < 0) d *= Math.min(1, Math.max(0.1, value / 40));
    return clamp(value + d);
  }
  function gravity(year, peak, span = 4) {
    if (peak === null || peak === undefined) return 1;
    return 0.25 + 1.75 * Math.exp(-(((year - peak) / span) ** 2));
  }

  // ============================================================================================ state helpers
  const isUnified = (s) => s.structure === 'unified_north' || s.structure === 'unified_south';

  /** Player's control %: territorial share in the war eras, sovereign control of the unified state in Era III. */
  function control(s) {
    if (s.era === 'III' && isUnified(s)) return s.sovereignty;
    return s.side === 'north' ? s.north_share : 100 - s.north_share;
  }
  function playerBloc(s) {
    if (s.era === 'III' && isUnified(s)) return s.structure === 'unified_north' ? 'north' : 'south';
    return s.side;
  }
  const controlOfBloc = (s, bloc) => (bloc === 'north' ? s.north_share : 100 - s.north_share);

  function factions(s, year) {
    const { era, structure, side } = s;
    const us = Boolean(s.flags.us_intervention);
    let north, south;
    if (era === 'I') {
      north = ['the Viet Minh', "the People's Army", 'the Viet Minh command'];
      south = ['the French Union', 'the French High Command', 'the Expeditionary Force'];
      if (year >= 1949) south.push('the State of Vietnam');
    } else if (era === 'II') {
      if (structure === 'unified_north') {
        north = ['the unified DRV', 'Hanoi', "the People's Army"];
        south = ['the southern resistance', 'the exile government'];
      } else if (structure === 'unified_south') {
        north = ['the revolutionary underground', 'the northern insurgency', 'the Viet Minh remnant'];
        south = ['the State of Vietnam', 'Saigon', 'the National Army'];
      } else if (structure === 'confederation') {
        north = ['the northern zone', 'Hanoi'];
        south = ['the southern zone', 'Saigon'];
      } else {
        north = ['the DRV', "the People's Army", 'Hanoi'];
        if (year >= 1960) north.push('the NLF');
        south = ['the RVN', 'the ARVN', 'Saigon'];
      }
      if (us) south.push('the US-led coalition');
    } else {
      const rivals = ['Beijing', 'a rival export hub', 'the competing regional bloc'];
      if (structure === 'unified_north') {
        const mine = ['Vietnam', 'Hanoi', 'the Socialist Republic'];
        return { player: mine, rival: rivals, north: mine, south: rivals };
      }
      if (structure === 'unified_south') {
        const mine = ['Vietnam', 'Saigon', 'the Republic of Vietnam'];
        return { player: mine, rival: rivals, north: rivals, south: mine };
      }
      north = ['the Northern Republic', 'Hanoi'];
      south = ['the Southern Republic', 'Saigon'];
      if (side === 'north') return { player: north, rival: [...south, 'Beijing'], north, south };
      return { player: south, rival: [...north, 'Beijing'], north, south };
    }
    // The chosen faction speaks with its own names while it fights (not once its bloc governs a unified state).
    if (structure !== `unified_${side}`) {
      const own = factionOf(s).names(era, year);
      if (own) {
        if (side === 'north') north = own;
        else south = own;
      }
    }
    return side === 'north'
      ? { player: north, rival: south, north, south }
      : { player: south, rival: north, north, south };
  }

  /** Era- and state-dependent base probability, always inside 35–50%. */
  function sectionBase(s, section) {
    const { m, dev } = s;
    const ref = s.era === 'III'
      ? { MILITARY: dev.tech, LOGISTICS: dev.trade, DIPLOMACY: m.diplomacy, COVERT: dev.stability, ECONOMY: m.economy }[section]
      : { MILITARY: m.logistics, LOGISTICS: m.economy, DIPLOMACY: m.diplomacy, COVERT: 100 - m.volatility,
        ECONOMY: 100 - m.exhaustion }[section];
    return Math.round(BASE_MIN + (BASE_MAX - BASE_MIN) * clamp(ref) / 100);
  }

  function sectionView(s) {
    const info = SECTION_INFO[s.era === 'III' ? 'III' : 'war'];
    return SECTIONS.map((k) => ({ key: k, ...info[k], base: sectionBase(s, k) }));
  }

  function poolSize(s) {
    let n = s.dice_count || DEFAULT_DICE;
    const supply = s.era === 'III' ? s.dev.trade : s.m.logistics;
    if (supply >= 75) n += 1;
    if (s.m.exhaustion >= 85) n -= 1;
    return Math.max(MIN_DICE, Math.min(MAX_DICE, n));
  }

  function rollPool(s, turn) {
    const rng = rngFor(s.seed, turn, 'dice');
    const n = poolSize(s);
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({ die_id: `T${String(turn).padStart(3, '0')}-D${i + 1}`, value: rng.randint(1, 6), section: null });
    }
    return out;
  }

  function initialState(seed, side, diceCount, faction = null) {
    const north = side !== 'south';
    const fk = faction && FACTIONS[faction] && FACTIONS[faction].bloc === (north ? 'north' : 'south')
      ? faction : DEFAULT_FACTION[north ? 'north' : 'south'];
    const s = {
      seed: Number(seed),
      side: north ? 'north' : 'south',
      faction: fk,
      faction_origin: fk,
      dice_count: diceCount,
      turn: 0,
      finished: false,
      era: 'I',
      status: 'august_revolution',
      status_since: 0,
      structure: 'colonial',
      line: null,
      north_share: 46,
      sovereignty: 50,
      intensity: STATUS_INTENSITY.august_revolution,
      m: north
        ? { logistics: 38, diplomacy: 30, economy: 34, exhaustion: 10, volatility: 48, covert: 42 }
        : { logistics: 56, diplomacy: 50, economy: 48, exhaustion: 12, volatility: 50, covert: 34 },
      dev: { gdp: 6, trade: 5, maritime: 8, stability: 38, tech: 3 },
      rival: north
        ? { strength: 55, logistics: 58, diplomacy: 52, economy: 50 }
        : { strength: 52, logistics: 40, diplomacy: 32, economy: 36 },
      pressure: { ceasefire: 0, neutrality: 0, drawdown: 0 },
      flags: {
        us_intervention: false, reform: false, normalized: false, asean: false, wto: false, isolated: false,
        settlement: null, era2_outcome: null, escalation_months: 0, border_war_until: null,
        status_before_border_war: null,
      },
      plan: newPlan(),
      rel: null,
      heroes: { roster: {}, dice: [] },
      drift: 0,
      dyn: null,
      war: null,
      swan_last: {},
      swans_fired: [],
      anchors_fired: [],
      history_marks: [],
      score_sum: 0,
      score_n: 0,
      last_rival_dice: [],
    };
    for (const [k, d] of Object.entries(FACTIONS[fk].start)) s.m[k] = clamp(s.m[k] + d);
    return s;
  }

  // ============================================================================================ effects
  function applyPlayer(s, deltas) {
    for (const [k, d] of Object.entries(deltas)) {
      if (!d) continue;
      if (k in s.m) s.m[k] = bump(s.m[k], d);
      else if (k in s.dev) s.dev[k] = bump(s.dev[k], d);
    }
  }
  function applyRival(s, deltas) {
    const rv = s.rival;
    for (const [k, d] of Object.entries(deltas)) {
      if (!d) continue;
      if (k in rv) {
        rv[k] = bump(rv[k], d);
        if (k === 'logistics') rv.strength = bump(rv.strength, 0.3 * d);
      } else if (k === 'exhaustion') rv.strength = bump(rv.strength, -0.5 * d);
      else if (k === 'volatility') rv.strength = bump(rv.strength, -0.3 * d);
      else if (k === 'stability') rv.strength = bump(rv.strength, 0.3 * d);
      else if (['gdp', 'trade', 'tech', 'maritime'].includes(k)) rv.economy = bump(rv.economy, 0.4 * d);
    }
  }
  /** Shift control in the player's favor by d points (negative = against the player). */
  function shiftControl(s, d) {
    if (s.era === 'III' && isUnified(s)) {
      s.sovereignty = clamp(s.sovereignty + d, 5, 100);
      return;
    }
    s.north_share = clamp(s.north_share + (s.side === 'north' ? d : -d), 1, 99);
  }
  function setStatus(s, status) {
    if (s.status !== status) {
      s.status = status;
      s.status_since = s.turn;
    }
    s.intensity = STATUS_INTENSITY[status] ?? 0.2;
  }
  /** Keys: control, share (north share), sovereignty, player, rival, north, south, both, pressure, flags, status. */
  function applyEffects(s, eff) {
    if (!eff) return;
    if (eff.control) shiftControl(s, eff.control);
    if (eff.share) {
      if (s.era === 'III' && isUnified(s)) {
        const d = eff.share * (s.structure === 'unified_north' ? 1 : -1);
        s.sovereignty = clamp(s.sovereignty + 0.5 * d, 5, 100);
      } else {
        s.north_share = clamp(s.north_share + eff.share, 1, 99);
      }
    }
    if (eff.sovereignty) s.sovereignty = clamp(s.sovereignty + eff.sovereignty, 5, 100);
    if (eff.player) applyPlayer(s, eff.player);
    if (eff.rival) applyRival(s, eff.rival);
    if (eff.both) { applyPlayer(s, eff.both); applyRival(s, eff.both); }
    const mine = playerBloc(s);
    for (const bloc of ['north', 'south']) {
      if (eff[bloc]) (bloc === mine ? applyPlayer : applyRival)(s, eff[bloc]);
    }
    for (const [k, d] of Object.entries(eff.pressure || {})) {
      s.pressure[k] = Math.max(0, Math.min(2, (s.pressure[k] || 0) + d));
    }
    for (const [k, v] of Object.entries(eff.flags || {})) s.flags[k] = v;
    if (eff.status) setStatus(s, eff.status);
  }

  // ============================================================================================ section resolution
  /** Returns [effect bundle, headline magnitude] for one resolved section. */
  function sectionEffect(s, section, success, critical, fumble, mult, rng) {
    const inten = s.intensity;
    const u = rng.uniform(0.8, 1.2);
    const crit = critical ? 1.6 : 1;
    const fum = fumble ? 1.5 : 1;
    let d;
    if (s.era !== 'III') {
      if (section === 'MILITARY') {
        if (success) {
          d = (0.45 + 1.05 * inten) * mult * u * crit;
          return [{ control: d, player: { exhaustion: 0.35 * inten }, rival: { strength: -0.5 * mult } }, d];
        }
        d = (0.5 + 1.1 * inten) * u * fum;
        return [{ control: -d, player: { exhaustion: 0.8 * inten + 0.2 } }, d];
      }
      if (section === 'LOGISTICS') {
        if (success) {
          d = 2.4 * mult * u * crit;
          return [{ player: { logistics: d }, rival: { logistics: -0.6 * mult } }, d];
        }
        d = 1.8 * u * fum;
        return [{ player: { logistics: -d } }, d];
      }
      if (section === 'DIPLOMACY') {
        if (success) {
          d = 2.2 * mult * u * crit;
          const pressure = {};
          if (s.era === 'I' && (s.status === 'first_indochina_war' || s.status === 'ceasefire_talks')) {
            pressure.ceasefire = 0.025 * mult;
          }
          if (s.era === 'II' && s.structure === 'partition') {
            pressure.neutrality = 0.012 * mult;
            if (s.status === 'superpower_escalation') pressure.drawdown = 0.02 * mult;
          }
          return [{ player: { diplomacy: d, exhaustion: -0.8 }, pressure }, d];
        }
        d = 1.5 * u * fum;
        return [{ player: { diplomacy: -d, volatility: 0.8 } }, d];
      }
      if (section === 'COVERT') {
        if (success) {
          d = 1.6 * mult * u * crit;
          return [{ player: { volatility: -d, covert: 1.2 * d }, rival: { strength: -0.6 * mult },
            control: 0.15 * mult * u }, d];
        }
        d = 2.0 * u * fum;
        return [{ player: { volatility: d, diplomacy: -0.6, covert: -1 } }, d];
      }
      if (success) {
        d = 2.3 * mult * u * crit;
        return [{ player: { economy: d, exhaustion: -0.5, gdp: 0.2 * mult, stability: 0.3 } }, d];
      }
      d = 1.6 * u * fum;
      return [{ player: { economy: -d } }, d];
    }
    // ---------------------------------------------------------------- Era III
    if (section === 'MILITARY') {
      if (success) { d = 1.6 * mult * u * crit; return [{ player: { tech: d, maritime: 0.6 * mult }, control: 0.3 * mult }, d]; }
      d = 0.9 * u * fum; return [{ player: { tech: -d } }, d];
    }
    if (section === 'LOGISTICS') {
      if (success) { d = 1.8 * mult * u * crit; return [{ player: { trade: d, logistics: 1.2 * mult } }, d]; }
      d = 1.1 * u * fum; return [{ player: { trade: -d, logistics: -0.6 } }, d];
    }
    if (section === 'DIPLOMACY') {
      if (success) { d = 1.7 * mult * u * crit; return [{ player: { diplomacy: d, maritime: 1.0 * mult }, control: 0.2 * mult }, d]; }
      d = 1.0 * u * fum; return [{ player: { diplomacy: -d, maritime: -0.5 } }, d];
    }
    if (section === 'COVERT') {
      if (success) { d = 1.6 * mult * u * crit; return [{ player: { stability: d, volatility: -1.2 * mult, covert: d } }, d]; }
      d = 1.2 * u * fum; return [{ player: { stability: -d, volatility: 1.4 } }, d];
    }
    if (success) { d = 1.7 * mult * u * crit; return [{ player: { gdp: d, economy: 1.2 * mult } }, d]; }
    d = 1.0 * u * fum; return [{ player: { gdp: -d, economy: -0.8 } }, d];
  }

  // ============================================================================================ theater dynamics
  function playerPower(s, year) {
    const m = s.m;
    let p = (m.logistics * 0.35 + m.economy * 0.2 + m.diplomacy * 0.15 + (100 - m.exhaustion) * 0.2
      + (100 - m.volatility) * 0.1) / 50;
    if (s.side === 'south' && s.flags.us_intervention) p += 0.25;
    if (s.side === 'north' && year >= 1950 && s.era !== 'III') p += 0.10;
    if (s.side === 'south' && s.era === 'I' && year >= 1950) p += 0.10;
    if (s.era !== 'III') p += factionOf(s).power + REL_POWER * relDev(s);
    return p;
  }

  function rivalTarget(s, year) {
    if (s.era === 'III') return 50 + (s.status === 'border_war' ? 8 : 0);
    const vsNorthPlayer = { // rival = southern / Western bloc
      august_revolution: 50, first_indochina_war: 55 + (year >= 1950 ? 10 : 0), ceasefire_talks: 50,
      armistice_interlude: 40, cold_peace: 45, southern_insurgency: 50, superpower_escalation: 80,
      negotiated_drawdown: 60, final_offensive: 50, neutral_peace: 35, consolidation: 25,
      southern_resistance: 40, northern_insurgency: 65, revolutionary_resurgence: 55, insurgency_contained: 70,
    };
    const vsSouthPlayer = { // rival = northern / revolutionary bloc
      august_revolution: 55, first_indochina_war: 60 + (year >= 1950 ? 8 : 0), ceasefire_talks: 55,
      armistice_interlude: 45, cold_peace: 45, southern_insurgency: 60, superpower_escalation: 70,
      negotiated_drawdown: 70, final_offensive: 78, neutral_peace: 35, consolidation: 70,
      southern_resistance: 60, northern_insurgency: 45, revolutionary_resurgence: 60, insurgency_contained: 30,
    };
    const table = s.side === 'north' ? vsNorthPlayer : vsSouthPlayer;
    return table[s.status] ?? 50;
  }

  function theaterDynamics(s, year, rng) {
    const inten = s.intensity;
    const { m, dev, rival: rv, flags } = s;
    const rivalDice = [0, 0, 0, 0].map(() => rng.randint(1, 6));
    s.last_rival_dice = rivalDice;
    const rp = (rv.strength / 50) * (rivalDice.reduce((a, b) => a + b, 0) / 14);
    const pp = playerPower(s, year);
    let drift;
    if (s.era === 'III' && isUnified(s)) {
      drift = s.status === 'border_war'
        ? 1.4 * inten * (pp - rp) * 2
        : (92 + dev.maritime * 0.05 - s.sovereignty) * 0.03;
      s.sovereignty = clamp(s.sovereignty + drift, 5, 100);
    } else {
      // Overextension: holding far more than half the country gets harder the further the front advances.
      const overreach = (control(s) - 50) * 0.03;
      drift = inten * (2 * (pp - rp) - overreach);
      shiftControl(s, drift);
    }
    m.exhaustion = clamp(m.exhaustion + inten * 0.9 - 0.45);
    rv.strength = clamp(rv.strength + (rivalTarget(s, year) - rv.strength) * 0.05);
    rv.logistics = clamp(rv.logistics + (rv.strength - rv.logistics) * 0.03);
    rv.economy = clamp(rv.economy + (50 - rv.economy) * 0.02);
    rv.diplomacy = clamp(rv.diplomacy + (50 - rv.diplomacy) * 0.02);

    const econTarget = 58 - 35 * inten + (flags.reform ? 12 : 0) + (s.era === 'III' ? 8 : 0);
    m.economy = clamp(m.economy + (econTarget - m.economy) * 0.04);
    const logTarget = 45 - 8 * inten + (s.era === 'III' ? 8 : 0);
    m.logistics = clamp(m.logistics + (logTarget - m.logistics) * 0.03);
    const dipTarget = 35 + (flags.normalized ? 10 : 0) + (flags.asean ? 8 : 0) - (flags.isolated ? 12 : 0);
    m.diplomacy = clamp(m.diplomacy + (dipTarget - m.diplomacy) * 0.02);
    const volTarget = 25 + 35 * inten + m.exhaustion * 0.2;
    m.volatility = clamp(m.volatility + (volTarget - m.volatility) * 0.05);
    m.covert = clamp(m.covert + (40 - m.covert) * 0.01);

    const growth = 0.02 + (s.era === 'III' ? 0.06 : 0) + (flags.reform ? 0.05 : 0)
      + (s.status === 'global_integration' ? 0.04 : 0) - 0.05 * inten;
    for (const k of DEV_KEYS) {
      const v = dev[k];
      let g = growth * (1 - v / 110);
      if (k === 'stability') g += (60 - m.volatility) * 0.002;
      dev[k] = clamp(v + g - 0.0025 * v);
    }

    const pr = s.pressure;
    if (s.era === 'I' && (s.status === 'first_indochina_war' || s.status === 'ceasefire_talks')) {
      pr.ceasefire = Math.min(2, pr.ceasefire + Math.max(0, m.exhaustion - 52) / 900 + (year >= 1953 ? 0.004 : 0));
    }
    if (s.status === 'superpower_escalation') {
      flags.escalation_months = (flags.escalation_months || 0) + 1;
      pr.drawdown = Math.min(2, pr.drawdown + Math.max(0, m.exhaustion - 45) / 800 + 0.004);
    }
    pr.neutrality = Math.max(0, pr.neutrality - 0.002);
    return { drift, rival_dice: rivalDice, rival_power: r(rp, 3), player_power: r(pp, 3) };
  }

  // ============================================================================================ status machine
  function settleEraOne(s, reason) {
    const sh = s.north_share;
    let outcome;
    if (sh >= 85) {
      s.structure = 'unified_north';
      s.north_share = Math.max(sh, 90);
      outcome = 'Total revolutionary victory: the Viet Minh holds the whole country';
    } else if (sh <= 15) {
      s.structure = 'unified_south';
      s.north_share = Math.min(sh, 10);
      outcome = 'French-associated State of Vietnam retained over the whole country';
    } else {
      const line = sh >= 70 ? 13 : sh >= 58 ? 16 : sh >= 42 ? 17 : 18;
      s.structure = 'partition';
      s.line = line;
      s.north_share = (sh + LINE_SHARE[line]) / 2;
      outcome = `Partition at the ${line}th parallel${line === 18 ? ' (Korean-style armistice line)' : ''}`;
    }
    s.flags.settlement = outcome;
    s.pressure.ceasefire = 0;
    setStatus(s, 'armistice_interlude');
    s.history_marks.push({ turn: s.turn, label: 'Settlement', kind: 'settlement' });
    return `${reason}: ${outcome}. The guns fall silent across the theater.`;
  }

  function unify(s, bloc, reason) {
    let what;
    if (bloc === 'north') {
      s.structure = 'unified_north';
      s.north_share = Math.max(s.north_share, 92);
      what = 'the northern/revolutionary state';
    } else {
      s.structure = 'unified_south';
      s.north_share = Math.min(s.north_share, 8);
      what = 'the southern/Western-aligned state';
    }
    s.line = null;
    s.flags.us_intervention = false;
    s.flags.era2_outcome = `Unified under ${what}`;
    s.pressure.drawdown = 0;
    s.pressure.neutrality = 0;
    s.history_marks.push({ turn: s.turn, label: 'Unification', kind: 'settlement' });
    if (s.era === 'II') setStatus(s, bloc === 'north' ? 'consolidation' : 'insurgency_contained');
    return `${reason}: the country is unified under ${what}.`;
  }

  function reunificationReferendum(s) {
    const winner = s.north_share >= 50 ? 'north' : 'south';
    s.structure = winner === 'north' ? 'unified_north' : 'unified_south';
    s.sovereignty = 84;
    s.line = null;
    setStatus(s, s.flags.reform || winner === 'south' ? 'market_reform' : 'reconstruction');
    s.flags.reform = Boolean(s.flags.reform) || winner === 'south';
    s.history_marks.push({ turn: s.turn, label: 'Referendum', kind: 'settlement' });
    const who = winner === 'north' ? 'the northern' : 'the southern';
    return `Reunification referendum: voters choose unification under ${who} constitution; command passes to the unified state.`;
  }

  function updateStatus(s, year, month, rng) {
    const out = [];
    const st = s.status;
    const pr = s.pressure, flags = s.flags;
    const monthsIn = s.turn - s.status_since;
    const t = s.turn;
    let sh = s.north_share;

    if (s.era === 'I' && s.structure === 'colonial') {
      if (st === 'august_revolution') {
        const warAt = flags.war_delay ? [1947, 12] : [1946, 12];
        const early = !flags.war_delay && ymGte(year, month, 1946, 6) && rng.random() < 0.05;
        if (ymGte(year, month, warAt[0], warAt[1]) || early) {
          setStatus(s, 'first_indochina_war');
          out.push('War breaks out: open fighting between the French Union and the Viet Minh spreads from Hanoi to the countryside. Status: First Indochina War.');
        }
      } else if (st === 'first_indochina_war') {
        s.intensity = Math.min(0.88, 0.70 + 0.02 * Math.max(0, year - 1947));
        if (year >= 1950 && (sh >= 92 || sh <= 8)) {
          out.push(settleEraOne(s, 'Military decision'));
        } else if (year >= 1950 && pr.ceasefire >= 1) {
          setStatus(s, 'ceasefire_talks');
          out.push('Ceasefire talks open: exhausted belligerents agree to negotiate while fighting continues at a lower tempo.');
        } else if (ymGte(year, month, 1953, 6) && pr.ceasefire >= 0.7 && rng.random() < 0.15) {
          out.push(settleEraOne(s, 'Negotiated settlement'));
        }
      } else if (st === 'ceasefire_talks') {
        if (rng.random() < (ymGte(year, month, 1953, 6) ? 0.12 : 0.03)) {
          out.push(settleEraOne(s, 'Early ceasefire'));
        } else if (monthsIn >= 12 && s.m.exhaustion < 40) {
          pr.ceasefire = 0.5;
          setStatus(s, 'first_indochina_war');
          out.push('Talks collapse: both sides return to full-scale war.');
        }
      }
      if (s.structure === 'colonial' && ymGte(year, month, 1954, 7)) {
        out.push(settleEraOne(s, 'Geneva-style conference (forced settlement, July 1954)'));
      }
      return out;
    }

    if (s.era === 'II') {
      const structure = s.structure;
      if (structure === 'partition') {
        if (sh >= 88) out.push(unify(s, 'north', 'Final victory of the northern state'));
        else if (sh <= 12) out.push(unify(s, 'south', 'Southern victory'));
        else if (pr.neutrality >= 1) {
          s.structure = 'confederation';
          flags.us_intervention = false;
          setStatus(s, 'neutral_peace');
          s.history_marks.push({ turn: t, label: 'Neutral confederation', kind: 'settlement' });
          out.push('Neutral confederation: under great-power guarantees both zones demobilize into a neutral confederation.');
        } else if (st === 'cold_peace') {
          const p = 0.01 + 0.03 * gravity(year, 1959, 3);
          const pp = p + (flags.early_insurgency ? 0.06 : 0);
          if (year >= (flags.early_insurgency ? 1955 : 1957) && rng.random() < pp) {
            setStatus(s, 'southern_insurgency');
            out.push('Southern insurgency: armed cells rise in the southern countryside; the cold peace is over.');
          }
        } else if (st === 'southern_insurgency') {
          const collapse = controlOfBloc(s, 'south') < 40;
          const p = (collapse ? 0.08 : 0) + 0.02 * gravity(year, 1965, 3);
          if (year >= 1962 && rng.random() < p) {
            flags.us_intervention = true;
            setStatus(s, 'superpower_escalation');
            s.history_marks.push({ turn: t, label: 'Escalation', kind: 'escalation' });
            out.push('Superpower escalation: Western combat divisions and bomber wings deploy to prevent a southern collapse.');
          }
        } else if (st === 'superpower_escalation') {
          if ((flags.escalation_months || 0) >= 36 && pr.drawdown >= 1) {
            setStatus(s, 'negotiated_drawdown');
            pr.drawdown = 0;
            out.push('Negotiated drawdown: war-weary capitals begin withdrawing combat troops while talks continue.');
          }
        } else if (st === 'negotiated_drawdown') {
          if (flags.us_intervention && monthsIn >= 18) {
            flags.us_intervention = false;
            out.push('Last Western combat units depart; the southern state must now stand alone.');
          }
          if (monthsIn >= 12 && sh > 55 && rng.random() < 0.06) {
            setStatus(s, 'final_offensive');
            out.push('Final offensive: northern armored columns cross the line in a general offensive.');
          }
        } else if (st === 'final_offensive') {
          if (monthsIn >= 8 && sh < 80) {
            setStatus(s, 'negotiated_drawdown');
            out.push('The final offensive stalls; the front hardens into a new armistice line.');
          }
        }
      } else if (structure === 'unified_north') {
        if (sh <= 12) out.push(unify(s, 'south', 'Counter-revolution succeeds'));
        else if (st === 'consolidation' && sh < 75) {
          setStatus(s, 'southern_resistance');
          out.push('Southern resistance: armed opposition to the unified northern state spreads in the Mekong Delta.');
        } else if (st === 'southern_resistance' && sh > 85) {
          setStatus(s, 'consolidation');
          out.push('Resistance broken: the unified state consolidates control of the south.');
        }
      } else if (structure === 'unified_south') {
        if (sh >= 70) out.push(unify(s, 'north', 'Revolutionary victory'));
        else if ((st === 'northern_insurgency' || st === 'insurgency_contained') && sh > 45) {
          setStatus(s, 'revolutionary_resurgence');
          out.push('Revolutionary resurgence: the northern insurgency now fields regular divisions.');
        } else if (st === 'northern_insurgency' && sh < 10) {
          setStatus(s, 'insurgency_contained');
          out.push('Insurgency contained: the northern underground is reduced to scattered cells.');
        } else if (st === 'insurgency_contained' && sh > 22) {
          setStatus(s, 'northern_insurgency');
          out.push('The northern insurgency revives in the mountains of the Viet Bac.');
        } else if (st === 'revolutionary_resurgence' && sh < 35) {
          setStatus(s, 'northern_insurgency');
          out.push('The resurgence falters and falls back to guerrilla war.');
        }
      }
      if (year === 1975 && month === 12 && (s.structure === 'partition' || s.structure === 'confederation')) {
        sh = s.north_share;
        if (sh >= 62) out.push(unify(s, 'north', 'End-of-era settlement (December 1975)'));
        else if (sh <= 38) out.push(unify(s, 'south', 'End-of-era settlement (December 1975)'));
        else {
          flags.era2_outcome = 'Permanent armistice between two states';
          out.push('End-of-era settlement (December 1975): a permanent armistice freezes two states along the line.');
        }
      }
      return out;
    }

    // Era III
    if (st === 'border_war') {
      const until = flags.border_war_until;
      if (until !== null && t >= until) {
        setStatus(s, flags.status_before_border_war || 'reconstruction');
        flags.border_war_until = null;
        out.push('Border war ends: an uneasy ceasefire holds along the frontier.');
      }
      return out;
    }
    if (st === 'reconstruction' && flags.reform) {
      setStatus(s, 'market_reform');
      out.push('Market reform: price controls lift and private enterprise is legalized.');
    } else if (st === 'market_reform') {
      if ((flags.normalized && flags.asean) || flags.wto || (year >= 2000 && rng.random() < 0.02)) {
        setStatus(s, 'global_integration');
        out.push('Global integration: the economy plugs into regional and global supply chains.');
      }
    } else if (st === 'divided_cold_peace') {
      if (year >= 1990 && s.m.diplomacy >= 75 && rng.random() < 0.01) out.push(reunificationReferendum(s));
    }
    return out;
  }

  function enterEra(s, era) {
    s.era = era;
    const flags = s.flags;
    if (era === 'II') {
      if (s.structure === 'colonial') settleEraOne(s, 'Forced settlement');
      if (s.structure === 'partition') setStatus(s, 'cold_peace');
      else if (s.structure === 'unified_north') setStatus(s, 'consolidation');
      else setStatus(s, 'northern_insurgency');
      return `ERA II begins (1955–1975): Cold War Escalation. Structure: ${STRUCTURE_LABELS[s.structure]}. Status: ${STATUS_LABELS[s.status]}.`;
    }
    flags.us_intervention = false;
    let note;
    if (isUnified(s)) {
      const mine = s.structure === 'unified_north' ? 'north' : 'south';
      s.sovereignty = clamp(78 + 0.15 * controlOfBloc(s, mine), 5, 100);
      if (mine === 'south') flags.reform = true;
      setStatus(s, flags.reform ? 'market_reform' : 'reconstruction');
      note = s.side !== mine
        ? ' Your former adversary now governs the whole country; command passes to its reconstruction council.'
        : ' Command passes to the reconstruction council of the unified state.';
    } else {
      if (s.structure === 'confederation') s.structure = 'partition';
      if (s.side === 'south') flags.reform = true;
      setStatus(s, 'divided_cold_peace');
      note = ' Two states face each other across a fortified line.';
    }
    s.m.exhaustion = Math.max(0, s.m.exhaustion - 10);
    relEnterEraThree(s);
    return 'ERA III begins (1976–2025): Reconstruction & Modern Geopolitics. The five sections now drive Industrial '
      + '& GDP Growth, Trade & Supply Chains, Regional Diplomacy & Maritime Security, Domestic Stability and Tech '
      + `& Infrastructure.${note}`;
  }

  // ============================================================================================ black swans
  const always = () => true;
  const war = (s) => WAR_STATUSES.has(s.status);
  const partitionWar = (s) => s.structure === 'partition' && WAR_STATUSES.has(s.status);
  function swan(key, name, eras, window, peak, weight, repeatable, when, effect, roles = null, cooldown = 24) {
    return { key, name, eras: eras.split(','), window, peak, weight, repeatable, when, effect, roles, cooldown };
  }

  function dbpEffect(s, rng) {
    const northLog = s.side === 'north' ? s.m.logistics : s.rival.logistics;
    if (rng.random() < 0.45 + (northLog - 50) / 200) {
      return { share: 8, south: { strength: -10, exhaustion: 4 }, pressure: { ceasefire: 0.5 }, note: 'the valley camp falls' };
    }
    return { share: -5, north: { exhaustion: 6, logistics: -4 }, note: 'the valley camp holds' };
  }
  function borderWarEffect(s, rng) {
    if (s.status !== 'border_war') s.flags.status_before_border_war = s.status;
    s.flags.border_war_until = s.turn + rng.randint(2, 5);
    return { sovereignty: -4, player: { exhaustion: 6, economy: -4, volatility: 3 }, status: 'border_war' };
  }
  function gulfEffect(s) {
    s.history_marks.push({ turn: s.turn, label: 'Escalation', kind: 'escalation' });
    return { flags: { us_intervention: true }, status: 'superpower_escalation', south: { strength: 15 } };
  }
  function earlyReformEffect(s) {
    if (playerBloc(s) === 'north') {
      const eff = { player: { economy: 6, gdp: 3 }, flags: { reform: true } };
      if (s.era === 'III' && s.status === 'reconstruction') eff.status = 'market_reform';
      return eff;
    }
    return { rival: { economy: 6 } };
  }

  const SWANS = [
    swan('monsoon_collapse', 'Monsoon Logistics Collapse', 'I,II', [1945, 1975], null, 1.0, true, war,
      () => ({ both: { logistics: -4 }, player: { exhaustion: 1.5 } })),
    swan('geneva_backchannel', 'Geneva Backchannel Breakthrough', 'I', [1951, 1954], 1953, 1.2, false,
      (s) => s.structure === 'colonial', () => ({ pressure: { ceasefire: 0.45 }, player: { exhaustion: -3 } })),
    swan('paris_channel', 'Paris Secret Channel', 'II', [1966, 1975], 1970, 1.2, false,
      (s) => s.status === 'superpower_escalation' || s.status === 'negotiated_drawdown',
      () => ({ pressure: { drawdown: 0.5 }, player: { exhaustion: -4 } })),
    swan('sino_soviet_split', 'Superpower Sino-Soviet Split Shock', 'II', [1960, 1975], 1969, 1.0, false, always,
      () => ({ north: { diplomacy: -5, logistics: -3 }, player: { volatility: 4 } })),
    swan('early_doi_moi', 'Early Market Reform', 'II,III', [1970, 1990], 1985, 0.9, false,
      (s) => s.structure !== 'unified_south' && !(playerBloc(s) === 'north' && s.flags.reform), earlyReformEffect),
    swan('scs_standoff', 'South China Sea Maritime Standoff', 'III', [1988, 2025], 2014, 1.0, true, always,
      () => ({ sovereignty: -2, player: { maritime: -4, diplomacy: 2, volatility: 3 } }), ['player', 'Chinese coast guard']),
    swan('semiconductor_boom', 'Semiconductor & Supply-Chain Boom', 'III', [2010, 2025], 2022, 1.3, false, always,
      () => ({ player: { tech: 6, gdp: 4, trade: 3 } })),
    swan('dbp_gamble', 'Dien Bien Phu Gamble', 'I', [1952, 1954], 1954, 1.6, false,
      (s) => s.structure === 'colonial' && s.status === 'first_indochina_war', dbpEffect),
    swan('gulf_of_tonkin', 'Gulf of Tonkin Incident', 'II', [1962, 1967], 1964, 1.8, false,
      (s) => s.structure === 'partition' && (s.status === 'southern_insurgency' || s.status === 'cold_peace')
        && !s.flags.us_intervention, gulfEffect, ['north', 'Washington']),
    swan('general_offensive', 'General Offensive Shock', 'II', [1965, 1972], 1968, 1.6, false,
      (s) => ['superpower_escalation', 'southern_insurgency', 'negotiated_drawdown'].includes(s.status),
      () => ({ share: 3, north: { exhaustion: 6 }, pressure: { drawdown: 0.4 }, player: { volatility: 6 } })),
    swan('palace_coup', 'Saigon Palace Coup', 'II', [1956, 1975], 1963, 1.1, false,
      (s) => s.structure === 'partition',
      () => ({ south: { diplomacy: -4, volatility: 6 }, share: 2 }), ['north', 'Saigon']),
    swan('northern_border_war', 'Northern Border War', 'III', [1977, 1990], 1979, 1.6, false, always,
      borderWarEffect, ['player', 'Beijing']),
    swan('cambodian_intervention', 'Cambodian Intervention', 'III', [1977, 1980], 1978, 1.2, false,
      (s) => playerBloc(s) === 'north',
      () => ({ player: { diplomacy: -8, economy: -3, exhaustion: 5, volatility: 3 }, flags: { isolated: true } }),
      ['player', 'the Khmer Rouge']),
    swan('normalization', 'Normalization with Washington', 'III', [1990, 2000], 1995, 1.4, false,
      (s) => !s.flags.normalized,
      () => ({ player: { diplomacy: 6, trade: 5 }, flags: { normalized: true, isolated: false } }), ['player', 'Beijing']),
    swan('asean_accession', 'ASEAN Accession', 'III', [1992, 2000], 1995, 1.4, false, (s) => !s.flags.asean,
      () => ({ player: { diplomacy: 5, maritime: 3 }, flags: { asean: true, isolated: false } })),
    swan('wto_accession', 'WTO Accession', 'III', [2000, 2012], 2007, 1.4, false, (s) => !s.flags.wto,
      () => ({ player: { trade: 7, gdp: 4 }, flags: { wto: true } })),
    swan('typhoon', 'Typhoon Catastrophe', 'I,II,III', [1945, 2025], null, 0.8, true, always,
      () => ({ player: { economy: -4, logistics: -3, stability: -2, exhaustion: 1 } })),
    swan('neutrality_accord', 'Early Regional Neutrality Accord', 'I,II', [1950, 1966], 1962, 0.9, false,
      (s) => s.structure === 'colonial' || s.structure === 'partition',
      (s) => ({ pressure: { neutrality: s.era === 'II' ? 0.6 : 0, ceasefire: s.era === 'I' ? 0.4 : 0 },
        player: { exhaustion: -3 } })),
    swan('shifted_intervention', 'Shifted Superpower Intervention', 'I,II', [1952, 1966], 1954, 1.0, false, war,
      () => ({ south: { strength: 12 }, north: { exhaustion: 4 }, player: { volatility: 5 }, share: -4 })),
    swan('land_reform_excess', 'Land Reform Excesses', 'I,II', [1953, 1958], 1956, 1.0, false,
      (s) => s.structure !== 'unified_south', () => ({ north: { economy: -5, diplomacy: -2, volatility: 3 } })),
    swan('offshore_oil', 'Offshore Oil Discovery', 'III', [1980, 1995], 1986, 1.1, false, always,
      () => ({ player: { economy: 5, gdp: 3, maritime: -2 } }), ['player', 'Beijing']),
    swan('cyber_campaign', 'State Cyber-Espionage Campaign', 'III', [2005, 2025], 2017, 1.0, true, always,
      () => ({ player: { stability: -3, tech: -2, volatility: 3 } }), ['player', 'Beijing'], 36),
    swan('reunification_referendum', 'Peaceful Reunification Referendum', 'III', [1980, 2025], null, 0.6, false,
      (s) => s.structure === 'partition', (s) => ({ _text: reunificationReferendum(s) }), ['north', 'south']),
    swan('home_front_revolt', 'Home-Front Revolt', 'I,II', [1947, 1975], 1968, 1.0, true, war,
      (s) => ({ south: { strength: -6 }, pressure: { ceasefire: s.era === 'I' ? 0.3 : 0, drawdown: s.era === 'II' ? 0.3 : 0 } }),
      null, 36),
    swan('trail_interdiction', 'Trail Interdiction Campaign', 'II', [1965, 1972], 1971, 1.2, false, partitionWar,
      () => ({ north: { logistics: -8 }, share: -2 })),
    swan('global_contagion', 'Global Financial Contagion', 'III', [1997, 2012], 2008, 1.0, true, always,
      () => ({ player: { gdp: -3, economy: -4, trade: -3 } }), null, 60),
    swan('pandemic', 'Pandemic Lockdown', 'III', [2019, 2022], 2020, 2.0, false, always,
      () => ({ player: { economy: -5, trade: -4, stability: -2 } })),
  ];
  const SWAN_BY_KEY = Object.fromEntries(SWANS.map((w) => [w.key, w]));

  function rollBlackSwan(s, year, rng) {
    const vol = s.m.volatility / 100;
    const chance = 0.02 + 0.06 * vol + (WAR_STATUSES.has(s.status) ? 0.01 : 0);
    if (rng.random() >= chance) return null;
    const pool = [];
    for (const w of SWANS) {
      if (!w.eras.includes(s.era)) continue;
      if (year < w.window[0] || year > w.window[1]) continue;
      if (!w.repeatable && s.swans_fired.includes(w.key)) continue;
      const last = s.swan_last[w.key];
      if (last !== undefined && s.turn - last < Math.max(w.cooldown, NO_REPEAT_MONTHS + 1)) continue;
      if (!w.when(s, year)) continue;
      pool.push([w, w.weight * gravity(year, w.peak)]);
    }
    if (!pool.length) return null;
    let p = rng.random() * (pool.reduce((a, [, wt]) => a + wt, 0) + 0.8);
    for (const [w, wt] of pool) {
      p -= wt;
      if (p <= 0) return w;
    }
    return null;
  }

  // ============================================================================================ anchors
  function anchor(key, ym, text, effect, when = always) {
    return { key, ym, text, effect, when };
  }
  const ANCHORS = [
    anchor('independence', [1945, 9],
      'Independence proclaimed in Ba Dinh Square: the Viet Minh declares the Democratic Republic of Vietnam.',
      { north: { diplomacy: 2 } }),
    anchor('allied_occupation', [1945, 10],
      'Allied occupation: British-Indian troops land at Saigon and rearm French units, while Chinese Nationalist armies occupy the north above the 16th parallel.',
      { share: -3, south: { logistics: 3 } }),
    anchor('ho_sainteny', [1946, 3],
      "March 6 Accords: France recognizes a 'free state' inside the French Union and French troops return to Tonkin.",
      { pressure: { ceasefire: 0.05 } }, (s) => s.status === 'august_revolution'),
    anchor('haiphong', [1946, 11],
      'Haiphong bombardment: French cruisers shell the port after a customs dispute; thousands die.',
      { player: { volatility: 5 }, share: -1.5 }, (s) => s.structure === 'colonial'),
    anchor('prc_founded', [1949, 10],
      "The People's Republic of China is proclaimed in Beijing; a friendly border now lies behind the Viet Bac.",
      { north: { logistics: 5, diplomacy: 3 } }),
    anchor('recognition', [1950, 1],
      'Beijing and Moscow recognize the DRV; Washington and London recognize the State of Vietnam.',
      { north: { diplomacy: 4 }, south: { diplomacy: 3 } }, (s) => s.era === 'I'),
    anchor('korean_war', [1950, 6],
      'War breaks out in Korea; American aid to the French war effort accelerates.',
      { south: { logistics: 4, strength: 3 } }),
    anchor('stalin_death', [1953, 3],
      'Stalin dies; Moscow signals interest in negotiated settlements across Asia.',
      { pressure: { ceasefire: 0.15 } }),
    anchor('korean_armistice', [1953, 7],
      'Armistice signed at Panmunjom; Chinese supplies and advisers can now flow south.',
      { pressure: { ceasefire: 0.1 }, north: { logistics: 4 } }),
    anchor('geneva_convenes', [1954, 4],
      'The Geneva Conference convenes on Korea and Indochina.',
      { pressure: { ceasefire: 0.3 } }, (s) => s.structure === 'colonial'),
    anchor('elections_unheld', [1956, 7],
      'The nationwide elections promised in the settlement pass unheld; the line hardens into a border.',
      { player: { volatility: 3 } }, (s) => s.structure === 'partition'),
    anchor('nlf_founded', [1960, 12],
      'The National Liberation Front is founded in the southern countryside.',
      { north: { covert: 4 }, share: 1.5 }, (s) => s.structure === 'partition'),
    anchor('paris_accords', [1973, 1],
      'Peace accords signed in Paris: Western combat forces agree to withdraw within sixty days.',
      () => ({ flags: { us_intervention: false }, status: 'negotiated_drawdown', player: { exhaustion: -3 } }),
      (s) => (s.status === 'superpower_escalation' || s.status === 'negotiated_drawdown') && s.flags.us_intervention),
    anchor('doi_moi', [1986, 12],
      'Sixth Party Congress: the Doi Moi renovation program opens the socialist economy to markets.',
      (s) => {
        if (playerBloc(s) === 'north') {
          const eff = { player: { economy: 5, gdp: 2 }, flags: { reform: true } };
          if (s.status === 'reconstruction') eff.status = 'market_reform';
          return eff;
        }
        return { rival: { economy: 5 } };
      },
      (s) => (s.structure === 'unified_north' || s.structure === 'partition') && !(playerBloc(s) === 'north' && s.flags.reform)),
    anchor('soviet_collapse', [1991, 12],
      'The Soviet Union dissolves; aid, credits and subsidized oil vanish overnight.',
      (s) => (playerBloc(s) === 'north'
        ? { player: { economy: -6, diplomacy: -4, logistics: -3 } }
        : { rival: { strength: -8 }, player: { diplomacy: 2 } })),
    anchor('asian_crisis', [1997, 7],
      'The Asian financial crisis spreads from Bangkok; regional investment freezes.',
      { player: { economy: -3, trade: -2 } }),
    anchor('bta', [2001, 12],
      'A bilateral trade agreement with Washington enters into force; garment and furniture exports surge.',
      { player: { trade: 3, gdp: 1.5 } }, (s) => Boolean(s.flags.normalized)),
    anchor('rig_crisis', [2014, 5],
      'Oil-rig crisis: a drilling platform escorted by coast guard ships anchors inside the claimed EEZ.',
      { player: { maritime: -2, diplomacy: 2 } }),
    anchor('supply_shift', [2019, 7],
      'Trade-war tariffs push global manufacturers to relocate assembly lines into the region.',
      { player: { trade: 3, tech: 1.5 } }),
  ];

  // ============================================================================================ score, metrics
  function compositeScore(s) {
    const { m, dev } = s;
    const c = control(s);
    if (s.era === 'III') return 0.25 * c + 0.75 * (DEV_KEYS.reduce((a, k) => a + dev[k], 0) / DEV_KEYS.length);
    return 0.45 * c + 0.2 * m.economy + 0.15 * m.logistics + 0.1 * m.diplomacy + 0.1 * (100 - m.exhaustion);
  }
  const grade = (v) => (v >= 70 ? 'S' : v >= 60 ? 'A' : v >= 50 ? 'B' : v >= 40 ? 'C' : 'D');

  function metricsView(s) {
    const { m, dev } = s;
    return {
      territorial_control: r(control(s), 1),
      north_share: r(s.north_share, 1),
      logistics_index: r(m.logistics, 1),
      diplomatic_clout: r(m.diplomacy, 1),
      economic_vitality: r(m.economy, 1),
      war_exhaustion: r(m.exhaustion, 1),
      volatility: r(m.volatility, 1),
      intel_edge: r(m.covert, 1),
      gdp_index: r(dev.gdp, 1),
      trade_supply_chains: r(dev.trade, 1),
      maritime_security: r(dev.maritime, 1),
      domestic_stability: r(dev.stability, 1),
      tech_infrastructure: r(dev.tech, 1),
      rival_strength: r(s.rival.strength, 1),
      intensity: r(s.intensity * 100, 1),
    };
  }

  // ============================================================================================ relations
  // Other factions and foreign patrons hold a score toward the player (-100..100). Data: 02-factions.js.
  // DIPLOMACY dice send envoys to one target (the player's pick, or AUTO), ECONOMY pays allied militias, history
  // shifts scores on its dates, and scores drift back toward where history alone would put them (`hist`).
  const REL_DRIFT = 0.03;
  const REL_POWER = 0.08;
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const relStatus = (v) => (v >= 50 ? 'ALLIED' : v >= 15 ? 'FRIENDLY' : v > -15 ? 'NEUTRAL' : v > -50 ? 'HOSTILE' : 'AT WAR');
  function actorInfo(k) {
    if (ACTORS[k]) {
      const f = FACTIONS[k];
      return { kind: 'faction', flag: f.flag, bloc: f.bloc, minor: f.tier === 'minor', ...ACTORS[k] };
    }
    return { kind: 'patron', minor: false, ...PATRONS[k] };
  }
  const ACTOR_KEYS = [...Object.keys(ACTORS), ...Object.keys(PATRONS)];
  function actorActive(s, k, year, month) {
    if (k === factionKey(s) || (ACTORS[k] && s.era === 'III')) return false;
    const [from, to] = actorInfo(k).active;
    return ymGte(year, month, from[0], from[1]) && !ymGte(year, month, to[0], to[1] + 1);
  }
  const naturalSide = (s, k) => (actorInfo(k).bloc === playerBloc(s) ? 'player' : 'rival');
  function relStart(s, k) {
    const row = REL_START[factionKey(s)] || {};
    if (row[k] !== undefined) return row[k];
    return naturalSide(s, k) === 'player' ? 40 : -50;
  }

  /** Creates/refreshes the relations table for the month being played (old saves get one on first use). */
  function ensureRel(s, year, month) {
    if (!s.rel) s.rel = { actors: {}, envoy: 'auto', last: null };
    for (const k of ACTOR_KEYS) {
      const on = actorActive(s, k, year, month);
      let e = s.rel.actors[k];
      if (on && !e) {
        const v = relStart(s, k);
        e = s.rel.actors[k] = { score: v, hist: v, side: naturalSide(s, k), active: true };
      }
      if (e) e.active = on;
    }
    return s.rel;
  }
  const relActive = (s) => Object.entries(s.rel ? s.rel.actors : {}).filter(([, e]) => e.active);

  /** Weighted gap between the actual relations and the historical ones (positive = better than history). */
  function relDev(s) {
    let x = 0;
    for (const [k, e] of relActive(s)) x += actorInfo(k).weight * (e.score - e.hist) / 100;
    return x;
  }
  /** Allied minor factions fight beside you when an enemy operation lands. */
  const relDefense = (s) => 1.0 * relActive(s).filter(([k, e]) => actorInfo(k).minor && e.side === 'player' && e.score >= 50).length;

  /** Who the envoys go to: the player's pick if still active, else the AUTO choice. */
  function envoyTarget(s) {
    const rel = s.rel;
    if (!rel) return null;
    if (rel.envoy !== 'auto' && rel.actors[rel.envoy] && rel.actors[rel.envoy].active) return rel.envoy;
    return autoEnvoy(s);
  }
  function autoEnvoy(s) {
    const act = relActive(s).map(([k, e]) => ({ k, e, a: actorInfo(k), nat: naturalSide(s, k) }));
    const best = (list, score) => (list.length ? list.reduce((a, b) => (score(b) > score(a) ? b : a)).k : null);
    return best(act.filter((x) => x.a.minor && x.nat === 'player' && x.e.score < 25), (x) => -x.e.score) // ally at risk
      || best(act.filter((x) => x.a.kind === 'patron' && x.nat === 'player' && x.e.score < x.e.hist - 5), (x) => x.e.hist - x.e.score) // aid slipping
      || best(act.filter((x) => x.a.minor && x.nat === 'rival' && x.e.score > -35), (x) => x.e.score) // enemy faction to win over
      || best(act.filter((x) => x.a.minor && x.nat === 'rival' && x.e.side === 'rival'), (x) => x.e.score) // long-term courting
      || best(act, (x) => x.a.weight * (x.e.hist - x.e.score)); // otherwise: the relation furthest below history
  }
  const relEventApplies = (s, ev) => (ev.to === 'any' ? true
    : typeof ev.to === 'string' ? ev.to === `bloc:${playerBloc(s)}` : ev.to.includes(factionKey(s)));

  /** One month of relations, run right after the sections resolve. Returns narration for the INTEL dispatch. */
  function relMonth(s, year, month, alloc, results, rng) {
    const rel = ensureRel(s, year, month);
    const out = [];
    const nameOf = (k) => actorInfo(k).name;
    const bump = (e, d) => { e.score = clamp(e.score + d, -100, 100); };
    // 1) history
    REL_EVENTS.forEach((ev, i) => {
      if (ev.ym[0] !== year || ev.ym[1] !== month) return;
      const e = rel.actors[ev.actor];
      if (!e || !e.active || !relEventApplies(s, ev) || !histRoll(s, `rel:${i}`, 0.6)) return;
      e.hist = clamp(e.hist + ev.delta, -100, 100);
      bump(e, ev.delta);
      out.push(`RELATIONS: ${ev.text} (${nameOf(ev.actor)} ${ev.delta > 0 ? '+' : ''}${ev.delta})`);
    });
    // unscripted incidents, more frequent as history drifts
    const live = relActive(s);
    if (live.length && rng.random() < 0.03 + 0.08 * driftOf(s) / 100) {
      const [k, e] = pick(live, rng);
      const [text, lo, hi] = pick(REL_INCIDENTS, rng);
      const d = rng.randint(lo, hi);
      bump(e, d);
      out.push(`RELATIONS: ${text.replace('{Actor}', cap(nameOf(k))).replace('{actor}', nameOf(k))} (${nameOf(k)} ${d > 0 ? '+' : ''}${d})`);
    }
    // 2) envoys (DIPLOMACY dice) and payments (ECONOMY dice)
    const res = (sec) => results.find((x) => x.section === sec);
    const dip = res('DIPLOMACY');
    const target = envoyTarget(s);
    rel.last = null;
    if (target && dip && dip.pips > 0) {
      const d = dip.success ? (2 + 0.35 * dip.pips) * (dip.critical ? 1.5 : 1) : (dip.fumble ? -3 : -1.5);
      bump(rel.actors[target], d);
      rel.last = { target, delta: r(d, 1), ym: ymStr(s.turn) };
    }
    const eco = res('ECONOMY');
    if (eco && eco.success && eco.pips > 0) {
      for (const [k, e] of relActive(s)) if (actorInfo(k).minor && e.side === 'player') bump(e, 1);
    }
    // 3) drift back toward history, side switches, raids, talks
    for (const [k, e] of relActive(s)) {
      e.score = clamp(e.score + (e.hist - e.score) * REL_DRIFT * (1 - 0.6 * driftOf(s) / 100), -100, 100);
      const a = actorInfo(k);
      if (!a.minor) continue;
      const nat = naturalSide(s, k);
      if (nat === 'player' && e.side === 'player' && e.score <= -20) {
        e.side = 'rival';
        applyEffects(s, { rival: { strength: 12 * a.weight }, control: -5 * a.weight });
        s.history_marks.push({ turn: s.turn, label: `${cap(a.name)} defects`, kind: 'black_swan' });
        out.push(`DEFECTION: ${cap(a.name)} goes over to the enemy.`);
      } else if (nat === 'player' && e.side === 'rival' && e.score >= 10) {
        e.side = 'player';
        out.push(`RELATIONS: ${cap(a.name)} returns to your side.`);
      } else if (nat === 'rival' && e.side === 'rival' && e.score >= 20) {
        e.side = 'player';
        applyEffects(s, { rival: { strength: -12 * a.weight }, control: 5 * a.weight });
        s.history_marks.push({ turn: s.turn, label: `${cap(a.name)} won over`, kind: 'black_swan' });
        out.push(`WON OVER: ${cap(a.name)} changes sides and joins you.`);
        ensureDyn(s).trig.won = k;
      } else if (nat === 'rival' && e.side === 'player' && e.score <= -10) {
        e.side = 'rival';
        out.push(`RELATIONS: ${cap(a.name)} goes back to the enemy.`);
      }
      if (e.side === 'rival' && e.score <= -50 && s.era !== 'III') {
        applyPlayer(s, { volatility: 1.2 * a.weight, economy: -0.8 * a.weight });
      }
    }
    for (const [k, e] of relActive(s)) {
      const a = actorInfo(k);
      if (a.kind !== 'faction' || a.minor || naturalSide(s, k) !== 'rival' || e.score < 30) continue;
      // Courting the enemy's main force opens a channel for talks.
      if (s.era === 'I' && s.structure === 'colonial') s.pressure.ceasefire = Math.min(2, s.pressure.ceasefire + 0.01);
      if (s.era === 'II' && s.structure === 'partition') s.pressure.neutrality = Math.min(2, s.pressure.neutrality + 0.006);
    }
    if (s.era === 'III') {
      const x = Math.max(-1, Math.min(1, relDev(s)));
      if (x) applyPlayer(s, { trade: 0.6 * x, diplomacy: 0.4 * x });
    }
    return out;
  }

  /** Era III: patrons' historical baselines re-based by the governing bloc; the player's gains or losses carry over. */
  function relEnterEraThree(s) {
    if (!s.rel) return;
    const base = REL_ERA3[playerBloc(s)];
    for (const [k, e] of Object.entries(s.rel.actors)) {
      if (base[k] === undefined) continue;
      const shift = base[k] - e.hist;
      e.hist = base[k];
      e.score = clamp(e.score + shift, -100, 100);
      e.side = naturalSide(s, k);
    }
  }

  function relView(s) {
    const rel = s.rel || { actors: {}, envoy: 'auto', last: null };
    const target = envoyTarget(s);
    const rows = relActive(s).map(([k, e]) => {
      const a = actorInfo(k);
      const nat = naturalSide(s, k);
      return { key: k, name: a.name, flag: a.flag, kind: a.kind, minor: a.minor, score: r(e.score, 1), hist: r(e.hist, 1),
        status: relStatus(e.score), side: e.side, natural: nat, envoy: k === target,
        switched: a.minor && e.side !== nat, at_risk: a.minor && nat === 'player' && e.side === 'player' && e.score < 0,
        winnable: a.minor && nat === 'rival' && e.side === 'rival' && e.score > -15 };
    });
    const order = { player: 0, rival: 1 };
    rows.sort((a, b) => order[a.side] - order[b.side] || b.score - a.score);
    return { rows, envoy: rel.envoy, target, target_name: target ? actorInfo(target).name : null,
      auto: rel.envoy === 'auto' || !(rel.actors[rel.envoy] && rel.actors[rel.envoy].active), last: rel.last,
      dev: r(relDev(s), 2) };
  }

  // ============================================================================================ history drift
  // A 0-100 measure of how far this campaign has left real history. Under DRIFT_RAILS history plays as written;
  // above it, scripted items (agendas, rival ops, relation events, anchors, historical heroes) happen less often and
  // generated ones (orders, improvised ops, incidents, rising heroes) take their place.
  function ensureDyn(s) {
    if (!s.dyn) s.dyn = { jit: {}, roll: {}, trig: { crit: null, won: null }, histLost: 0, genCount: 0 };
    if (s.drift === undefined) s.drift = 0;
    return s.dyn;
  }
  const driftOf = (s) => s.drift || 0;
  /** Chance that a scripted historical item still happens at the current drift (1 on the rails). */
  function histChance(s, k = 0.8) {
    const d = driftOf(s);
    return d < DRIFT_RAILS ? 1 : Math.max(0.1, 1 - (k * (d - DRIFT_RAILS)) / (100 - DRIFT_RAILS));
  }
  /** Per-game date shift for a scripted item, fixed the first time it is asked for. */
  function jitter(s, key, lo, hi) {
    const dyn = ensureDyn(s);
    if (dyn.jit[key] === undefined) dyn.jit[key] = rngFor(s.seed, 0, `jit:${key}`).randint(lo, hi);
    return dyn.jit[key];
  }
  /** Whether a scripted item happens, decided once (when it first comes due) from the drift at that moment. */
  function histRoll(s, key, k) {
    const dyn = ensureDyn(s);
    if (dyn.roll[key] === undefined) dyn.roll[key] = rngFor(s.seed, s.turn, `hist:${key}`).random() < histChance(s, k);
    return dyn.roll[key];
  }
  function histShare(year) {
    let v = HIST_SHARE[0][1];
    for (const [y, sh] of HIST_SHARE) if (year >= y) v = sh;
    return v;
  }
  /** End of month: move the drift meter toward what the world looks like now versus real history. */
  function updateDrift(s, year, month) {
    const dyn = ensureDyn(s);
    const p = ensurePlan(s);
    const histStructure = ymGte(year, month, 1975, 4) ? 'unified_north' : ymGte(year, month, 1954, 7) ? 'partition' : 'colonial';
    let target = 0;
    if (s.structure !== histStructure && !(histStructure === 'colonial' && s.era === 'I' && s.structure === 'partition')) target += 35;
    if (s.structure === 'partition' && s.line && s.line !== 17) target += 15;
    target += 12 * Object.values(p.forks).filter((v) => v === 'off').length;
    target += 8 * relActive(s).filter(([k, e]) => actorInfo(k).minor && e.side !== naturalSide(s, k)).length;
    target += 3 * dyn.histLost;
    if (s.era !== 'III') target += Math.max(0, Math.abs(s.north_share - histShare(year)) - 8) * 0.8;
    else target += Math.min(30, relActive(s).reduce((acc, [k, e]) => acc + actorInfo(k).weight * Math.abs(e.score - e.hist), 0) / 4);
    s.drift = r(clamp(driftOf(s) * 0.92 + clamp(target) * 0.08), 2);
  }
  function driftLabel(d) {
    return d < DRIFT_RAILS ? 'on the rails of history' : d < 40 ? 'drifting from history' : d < 70 ? 'off the historical path' : 'a different world';
  }

  // ============================================================================================ heroes & influencers
  // Up to HERO_CAP heroes serve at once. Each month each rolls a D20 (state.heroes.dice) that can be committed to any
  // section: +1% per 2 points, +5% in the hero's best section; 20 = the section cannot fail; 1 = no bonus and the hero
  // is exposed. Who serves is dynamic: historical figures (HEROES) arrive around their real dates only while history
  // holds (their chance falls with the drift); otherwise generated people rise: a random name from the right culture,
  // a random sex, an era-appropriate role and specialty, a career length, and a bio. Critical successes and factions
  // won over can bring new people forward. Committed heroes can be lost; all of them eventually leave.
  const HERO_CAP = 3;
  const HERO_BY_KEY = Object.fromEntries(HEROES.map((h) => [h.key, h]));
  function ensureHeroes(s) {
    if (!s.heroes) s.heroes = { roster: {}, dice: [] };
    return s.heroes;
  }
  /** A hero's data: historical (HEROES) or generated (stored with the roster entry). */
  function heroInfo(s, k) {
    const st = ensureHeroes(s).roster[k];
    return (st && st.gen) || HERO_BY_KEY[k] || null;
  }
  const heroActiveKeys = (s) => Object.entries(ensureHeroes(s).roster).filter(([, h]) => h.status === 'active').map(([k]) => k);
  const heroFor = (s, h) => h.for === 'any' || h.for.includes(factionKey(s));
  /** Historical window shifted per game: arrives up to 6 months early or a year late, leaves +/- 18 months. */
  function heroWindow(s, h) {
    const from = turnOf(h.active[0][0], h.active[0][1]) + jitter(s, `hs:${h.key}`, -6, 12);
    const to = turnOf(h.active[1][0], h.active[1][1]) + jitter(s, `he:${h.key}`, -18, 18);
    return [from, Math.max(from + 6, to)];
  }
  /** Odds bonus a hero die gives a section (0 for a natural 1). */
  function heroBonus(s, heroKey, value, section) {
    if (!value || value <= 1) return 0;
    const h = heroInfo(s, heroKey);
    return Math.floor(value / 2) + (h && h.spec === section ? 5 : 0);
  }
  /** Monthly loss chance for a hero: higher when committed, in war, in MILITARY/COVERT and on a natural 1. */
  function heroRisk(s, heroKey, die) {
    if (!die || !die.section) return 0.001;
    let p = 0.002 + 0.01 * s.intensity;
    if (die.section === 'MILITARY' || die.section === 'COVERT') p += 0.006;
    if (die.value === 1) p += 0.15;
    const h = heroInfo(s, heroKey);
    if (h && h.type === 'civil') p *= 0.6;
    return Math.min(0.6, p);
  }
  function rollHeroDice(s, turn) {
    const hs = ensureHeroes(s);
    hs.dice = heroActiveKeys(s).map((k) => ({ die_id: `T${String(turn).padStart(3, '0')}-H-${k}`, hero: k, sides: 20,
      value: rngFor(s.seed, turn, `hero:${k}`).randint(1, 20), section: null }));
    return hs.dice;
  }
  function loseHero(s, k, rng, why) {
    const h = heroInfo(s, k);
    const st = ensureHeroes(s).roster[k];
    const fate = why || pick(HERO_FATES[h.type] || HERO_FATES.civil, rng);
    st.status = 'lost';
    st.fate = fate;
    st.left = s.turn;
    if (!st.gen) ensureDyn(s).histLost += 1;
    s.history_marks.push({ turn: s.turn, label: `${h.name} lost`, kind: 'black_swan' });
    return `HERO LOST: ${h.name} (${h.role}) ${fate}.`;
  }
  /** During month t, after the sections: risk checks for heroes. Returns narration. */
  function heroRiskMonth(s, results, opsLost, rng) {
    const hs = ensureHeroes(s);
    const out = [];
    for (const k of heroActiveKeys(s)) {
      const die = hs.dice.find((d) => d.hero === k);
      let p = heroRisk(s, k, die);
      const res = die && die.section ? results.find((x) => x.section === die.section) : null;
      if (res && res.fumble) p += 0.03;
      if (rng.random() < p) out.push(loseHero(s, k, rng));
    }
    if (opsLost > 0) {
      const exposed = heroActiveKeys(s);
      if (exposed.length && rng.random() < 0.1) out.push(loseHero(s, pick(exposed, rng), rng));
    }
    return out;
  }
  function makeName(culture, gender, rng) {
    const N = NAMES[culture] || NAMES.viet;
    const given = pick(N.given[gender], rng);
    let fam = pick(N.family, rng);
    if (N.femaleSuffix && gender === 'f') fam += N.femaleSuffix;
    if (N.mid) return `${fam} ${pick(N.mid[gender], rng)} ${given}`;
    return N.order === 'family-first' ? `${fam} ${given}` : `${given} ${fam}`;
  }
  /** A new, generated hero for the player's side. `hint` = { crit: section, won: actor key }. */
  function generateHero(s, next, rng, hint = {}) {
    const dyn = ensureDyn(s);
    const era = s.era === 'III' ? 'III' : 'war';
    const localCulture = CULTURES.local[factionKey(s)] || 'viet';
    let culture = localCulture;
    if (hint.won && CULTURES.actor[hint.won]) culture = CULTURES.actor[hint.won];
    else if (rng.random() < (s.era === 'III' ? 0.25 : 0.3)) culture = pick(CULTURES.foreign[`${playerBloc(s)}:${s.era}`] || ['french'], rng);
    const foreign = culture !== localCulture && !(culture === 'viet' && localCulture === 'viet');
    const gender = rng.random() < 0.42 ? 'f' : 'm';
    const spec = hint.crit || (rng.random() < 0.5 ? weakestSection(s) : pick(SECTIONS, rng));
    const [role, type] = pick(ROLES[era][spec][foreign ? 'foreign' : 'local'], rng);
    const N = NAMES[culture] || NAMES.viet;
    const name = makeName(culture, gender, rng);
    const art = /^[AEIOU]/.test(N.adj) ? 'An' : 'A';
    const why = hint.won ? `, who came over when ${actorInfo(hint.won).name} changed sides`
      : hint.crit ? `, noticed after a brilliant ${spec.toLowerCase()} success` : '';
    const bio = `${art} ${N.adj} ${role.toLowerCase()} known for ${SPEC_PHRASE[era][spec]}${why}.`;
    const key = `g${next}-${dyn.genCount++}`;
    const gen = { key, name, role, gender, origin: foreign ? 'foreign' : 'local', nation: foreign ? (N.nation || 'abroad') : null,
      spec, type, bio, generated: true };
    ensureHeroes(s).roster[key] = { status: 'active', joined: next, until: Math.min(LAST_TURN, next + rng.randint(30, 180)), gen };
    return key;
  }
  function joinText(h) {
    const who = h.origin === 'foreign' ? ` from ${h.nation}` : '';
    return `HERO JOINS: ${h.name}${who}, ${h.role}${h.generated ? ' (a rising figure)' : ''}. Best section: ${h.spec}. ${h.bio}`;
  }
  /** End of month t (t = -1 for NEW GAME): heroes whose time is up leave; new ones may join. Returns narration. */
  function heroRosterMonth(s, t, rng) {
    const hs = ensureHeroes(s);
    const dyn = ensureDyn(s);
    const out = [];
    const next = t + 1;
    if (next > LAST_TURN) return out;
    for (const k of heroActiveKeys(s)) {
      const st = hs.roster[k];
      const h = heroInfo(s, k);
      if (st.until === undefined) st.until = h.generated ? next + 60 : heroWindow(s, h)[1];
      if (next > st.until) {
        st.status = 'retired';
        st.left = next;
        const exit = h.generated ? pick(HERO_EXITS[h.type] || HERO_EXITS.civil, rng) : 'leaves the stage as history moves on';
        out.push(`HERO LEAVES: ${h.name} (${h.role}) ${exit}.`);
      }
    }
    const attempts = t < 0 ? 2 : 1;
    for (let a = 0; a < attempts && heroActiveKeys(s).length < HERO_CAP; a++) {
      let joined = null;
      const pool = HEROES.filter((h) => !hs.roster[h.key] && heroFor(s, h)).filter((h) => {
        const [from, to] = heroWindow(s, h);
        return next >= from && next <= to;
      });
      // shuffle deterministically so the same figure is not always first
      for (let i = pool.length - 1; i > 0; i--) { const j = rng.randrange(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      for (const h of pool) {
        if (rng.random() < (t < 0 ? 0.6 : 0.3) * histChance(s, 0.9)) {
          hs.roster[h.key] = { status: 'active', joined: next, until: heroWindow(s, h)[1] };
          joined = h;
          break;
        }
      }
      if (!joined) {
        const trig = dyn.trig;
        const chance = t < 0 ? 0.5 : (s.era === 'III' ? 0.08 : 0.03) + 0.12 * driftOf(s) / 100
          + (trig.crit ? 0.12 : 0) + (trig.won ? 0.35 : 0);
        if (rng.random() < chance) joined = heroInfo(s, generateHero(s, next, rng, trig.won ? { won: trig.won } : trig.crit ? { crit: trig.crit } : {}));
      }
      if (joined) out.push(joinText(joined));
    }
    if (t < 0 && !heroActiveKeys(s).length) out.push(joinText(heroInfo(s, generateHero(s, next, rng))));
    dyn.trig = { crit: null, won: null };
    return out;
  }
  function heroView(s) {
    const hs = ensureHeroes(s);
    const row = (k, st) => {
      const h = heroInfo(s, k);
      const die = hs.dice.find((d) => d.hero === k) || null;
      const until = st.until !== undefined ? st.until : (h.generated ? st.joined + 60 : heroWindow(s, h)[1]);
      return { key: k, name: h.name, role: h.role, gender: h.gender, origin: h.origin, nation: h.nation, spec: h.spec,
        type: h.type, bio: h.bio, kind: h.generated ? 'rising' : 'historical', status: st.status, fate: st.fate || null,
        joined: ymStr(st.joined), left: st.left !== undefined ? ymStr(st.left) : null, until: ymStr(Math.min(LAST_TURN, until)),
        until_turn: until, die, risk: st.status === 'active' ? r(heroRisk(s, k, die) * 100, 1) : null,
        keep_safe: Boolean(st.keepSafe), fits_battle: heroFits(h), brave: st.status === 'active' ? heroBrave(s, k) : null,
        bonus: die && die.section ? heroBonus(s, k, die.value, die.section) : null };
    };
    const all = Object.entries(hs.roster).map(([k, st]) => row(k, st));
    return { cap: HERO_CAP, active: all.filter((x) => x.status === 'active'), gone: all.filter((x) => x.status !== 'active') };
  }

  // ============================================================================================ generated orders & ops
  /** A generated order aimed at the player's weakest area: goal = current + 6..12 within 4..8 months. */
  function generateOrder(s, next, rng) {
    const stats = s.era === 'III' ? ['gdp', 'trade', 'maritime', 'stability', 'tech'] : ['control', 'logistics', 'diplomacy', 'covert', 'economy'];
    const weakest = stats.reduce((a, b) => (statOf(s, b) < statOf(s, a) ? b : a));
    const stat = rng.random() < 0.65 ? weakest : pick(stats, rng);
    const [title0, brief] = pick(ORDER_TEMPLATES[stat], rng);
    const title = title0.replace(/\{(zone|city|patron)\}/g, (m, k) => pick(ORDER_PLACES[k], rng));
    const cur = statOf(s, stat);
    const target = Math.min(95, Math.round(cur + rng.randint(6, 12)));
    const months = rng.randint(4, 8);
    const gain = stat === 'control' ? { control: 3 } : { player: { [stat]: 5 } };
    const loss = stat === 'control' ? { control: -2, player: { volatility: 2 } } : { player: { [stat]: -3, volatility: 2 } };
    return { key: `gen-o-${next}`, title, brief, months, goal: [{ stat, gte: target }],
      reward: { text: `${title}: done. The new plan worked.`, effect: gain },
      penalty: { text: `${title}: missed. The plan falls apart.`, effect: loss }, generated: true };
  }
  function opName(s, rng) {
    const parts = OP_NAMES[rivalBloc(s)] || OP_NAMES.south;
    const n = `${pick(parts.first, rng)} ${pick(parts.second, rng)}`;
    return rivalBloc(s) === 'south' ? `Operation ${n}` : n;
  }

  // ============================================================================================ backlog
  const EFFECT_LABELS = { control: 'Control', share: 'Northern share', sovereignty: 'Sovereignty' };
  /** Short human text for an effect bundle, e.g. "Control −3 · Logistics −7". */
  function effectText(eff) {
    if (!eff) return '';
    const parts = [];
    const fmtD = (d) => `${d > 0 ? '+' : '−'}${Math.abs(Math.round(d * 10) / 10)}`;
    for (const k of ['control', 'share', 'sovereignty']) if (eff[k]) parts.push(`${EFFECT_LABELS[k]} ${fmtD(eff[k])}`);
    for (const [k, d] of Object.entries(eff.player || {})) parts.push(`${STAT_LABELS[k] || k} ${fmtD(d)}`);
    for (const [k, d] of Object.entries(eff.rival || {})) parts.push(`Enemy ${STAT_LABELS[k] || k} ${fmtD(d)}`);
    for (const [k, d] of Object.entries(eff.pressure || {})) parts.push(`${k} pressure ${fmtD(d)}`);
    if (eff.unify) parts.push(`unification under the ${eff.unify}`);
    return parts.join(' · ');
  }

  /** Everything still running that needs attention before its deadline, soonest first. */
  function backlogView(s) {
    const t = s.turn;
    const [year] = turnToYm(t);
    const items = [];
    const add = (kind, title, dueTurn, what, fail, extra = {}) => items.push({ kind, title, due: ymStr(dueTurn),
      months: Math.max(0, dueTurn - t), what, fail, ...extra });
    const p = ensurePlan(s);
    for (const [key, st] of Object.entries(p.ops)) {
      if (st.status !== 'warned') continue;
      const o = st.improvised ? st : RIVAL_OPS.find((x) => x.key === key);
      if (!o) continue;
      add('enemy_op', o.name, st.turn, `Commit dice to ${sectionLabel(s, st.counter)} in ${ymStr(st.turn)}.`,
        `If it succeeds: ${effectText(o.win)}.`, { section: st.counter, adapted: Boolean(st.adapted) });
    }
    for (const [key, st] of Object.entries(p.agenda)) {
      if (st.status !== 'open') continue;
      const a = agendaDef(st, key);
      if (!a) continue;
      const goals = goalView(s, a.goal);
      add('objective', a.title, st.due, `Reach ${goals.map((g) => `${g.label} ${g.op} ${g.target} (now ${g.now})`).join(' and ')}.`,
        `If missed: ${a.penalty.text} ${effectText(a.penalty.effect)}`.trim(), { goals });
    }
    for (const f of FORKS[factionKey(s)] || []) {
      const ft = turnOf(f.ym[0], f.ym[1]);
      if (p.forks[f.key] || ft < t || ft - t > 12 || !matchWhen(s, f.when)) continue;
      const tests = goalView(s, f.test);
      const stance = p.stance[f.key] === 'hist' ? 'hist' : 'off';
      add('decision', f.title, ft, stance === 'off'
        ? `To go off-road (${f.off.title}): ${tests.map((g) => `${g.label} ${g.op} ${g.target} (now ${g.now})`).join(' and ')}.`
        : `Your stance is FOLLOW HISTORY: ${f.hist.title}.`,
      stance === 'off' ? `Otherwise history holds: ${f.hist.title}.` : 'Switch the stance in the Backlog to go off-road.',
      { key: f.key, stance, able: goalMet(s, f.test), off: f.off.title, hist: f.hist.title, goals: tests });
    }
    for (const row of relView(s).rows) {
      if (row.at_risk) {
        add('relation', `${cap(row.name)} may defect`, t + Math.max(1, Math.ceil((row.score + 20) / 3)),
          `Send envoys (DIPLOMACY) to ${row.name}. Now ${row.score}; defects at −20.`, 'If it defects, the enemy gains strength and you lose control.', { actor: row.key });
      } else if (row.winnable) {
        add('relation', `${cap(row.name)} could be won over`, t + 12,
          `Keep sending envoys to ${row.name}. Now ${row.score}; joins you at +20.`, 'Neglected, it drifts back toward the enemy.', { actor: row.key });
      }
    }
    for (const hv of heroView(s).active) {
      const end = hv.until_turn;
      if (end - t <= 12) add('hero', `${hv.name} leaves soon`, end + 1, `Make use of ${hv.name} (${hv.spec}) while they serve.`, 'Their time in history ends.', { hero: hv.key });
      if (hv.die && hv.die.value === 1) add('hero', `${hv.name} is exposed`, t, 'A natural 1 this month: keep this hero uncommitted to avoid a much higher loss risk.', 'Committed, they may be lost for good.', { hero: hv.key });
    }
    for (const q of ensureWar(s).requests) {
      if (q.status === 'open') {
        add('request', `${cap(actorInfo(q.actor).name)} asks for help`, q.due, q.text,
          'Ignored, they fight alone and relations fall (−10). Declining costs −6.', { id: q.id, type: q.type, actor: q.actor });
      } else if (q.status === 'accepted') {
        add('request', `You promised to help ${actorInfo(q.actor).name}`, s.turn, `Your forces join them at ${PROV_BY_KEY[q.prov].label} this month.`,
          'The battle is fought when you end the turn.', { id: q.id, type: q.type, actor: q.actor, accepted: true });
      }
    }
    if (s.structure === 'colonial' && s.era === 'I') add('era', 'Forced settlement', turnOf(1954, 7), 'Gain ground before the great powers impose a settlement.', 'The current front decides the settlement.');
    if (s.era === 'I') add('era', 'Era II begins', turnOf(1955, 1), 'The settlement sets the structure for twenty years.', '');
    if (s.era === 'II' && year >= 1974) add('era', 'Era III begins', turnOf(1976, 1), 'The war ends; the sections turn to development.', 'Whatever holds in 1975 decides the post-war world.');
    items.sort((a, b) => a.months - b.months);
    return items;
  }

  // ============================================================================================ weather
  // Rolled at the start of each month for the north, central and south climate regions (CLIMATE), so the player sees
  // it before committing dice. It shifts section odds in the player's home region, drains forces, and changes battle
  // strength (attack/defend, and the side with air power).
  function ensureWeather(s) {
    const t = s.turn;
    if (s.weather && s.weather.turn === t) return s.weather;
    const month = turnToYm(t)[1];
    const w = { turn: t };
    for (const reg of Object.keys(CLIMATE)) {
      const row = CLIMATE[reg].find(([ms]) => ms.includes(month))[1];
      const rng = rngFor(s.seed, t, `weather:${reg}`);
      let p = rng.random() * Object.values(row).reduce((a, b) => a + b, 0);
      w[reg] = Object.keys(row)[0];
      for (const [k, wt] of Object.entries(row)) { p -= wt; if (p <= 0) { w[reg] = k; break; } }
    }
    s.weather = w;
    return w;
  }
  const homeRegion = (s) => (playerBloc(s) === 'north' ? 'north' : 'south');
  function weatherPct(s, sec) {
    const w = ensureWeather(s);
    return (WEATHER[w[homeRegion(s)]].sec || {})[sec] || 0;
  }
  /** Which side has air power over the battlefield (weather can ground it). */
  function airSide(s) {
    const year = turnToYm(s.turn)[0];
    if (s.era === 'II' && s.flags.us_intervention) return 'south';
    if (s.era === 'I' && year >= 1950) return 'south';
    return null;
  }
  function weatherView(s) {
    const w = ensureWeather(s);
    const regions = Object.fromEntries(Object.keys(CLIMATE).map((reg) => [reg, { type: w[reg], ...WEATHER[w[reg]] }]));
    return { regions, home: homeRegion(s), sec: Object.fromEntries(SECTIONS.map((k) => [k, weatherPct(s, k)])) };
  }

  // ------------------------------------------------------------------ heroes in battle
  /** A hero's courage (0-1), fixed per game: field and covert people are braver on average. */
  function heroBrave(s, k) {
    const st = ensureHeroes(s).roster[k];
    if (st.brave === undefined) {
      const h = heroInfo(s, k);
      const base = rngFor(s.seed, 0, `brave:${k}`).random();
      st.brave = r(h.type === 'field' || h.type === 'covert' ? 0.45 + 0.55 * base : base * 0.8, 2);
    }
    return st.brave;
  }
  const heroFits = (h) => h.spec === 'MILITARY' || h.spec === 'COVERT' || h.type === 'field' || h.type === 'covert';
  /** Heroes who go to the front: fighters usually, others only if brave; never those marked KEEP SAFE. Max 2. */
  function heroBattleJoin(s, rng) {
    const out = [];
    for (const k of heroActiveKeys(s)) {
      if (out.length >= 2) break;
      const st = ensureHeroes(s).roster[k];
      if (st.keepSafe) continue;
      const h = heroInfo(s, k);
      const fit = heroFits(h);
      const brave = heroBrave(s, k);
      if (rng.random() < (fit ? 0.45 + 0.4 * brave : 0.04 + 0.22 * brave)) {
        out.push({ key: k, name: h.name, role: h.role, fit, bonus: fit ? 0.18 : 0.08, fate: null });
      }
    }
    return out;
  }
  /** After a battle: each hero who fought may be killed, wounded or captured (worse in a defeat or a long fight). */
  function heroesAfterBattle(s, b, rng) {
    const notes = [];
    const last = b.log[b.log.length - 1];
    for (const h of b.heroes || []) {
      let p = 0.06 + (b.result === 'lost' ? 0.1 : 0) + (b.rounds >= 5 ? 0.04 : 0) + 0.1 * b.myLoss;
      p *= h.fit ? 0.85 : 1.3;
      if (rng.random() >= p) continue;
      const x = rng.random();
      const kind = x < 0.55 ? 'killed' : x < 0.8 ? 'wounded' : 'captured';
      const fate = kind === 'killed' ? `is killed in the fighting for ${b.label}`
        : kind === 'wounded' ? 'is badly wounded and leaves the war' : `is captured at ${b.label}`;
      h.fate = kind;
      notes.push(loseHero(s, h.key, rng, fate));
      b.log.push({ t: last.t, text: pick(HERO_BATTLE_TEXT[kind], rng).replace('{H}', h.name).replace('{P}', b.label), me: last.me, them: last.them, hero: true });
    }
    return notes;
  }

  // ============================================================================================ war: provinces, forces, battles
  // Provinces: Vietnam's 8 bands carry a northern-control fraction f (0..1); the northern share is 12.5 x their sum, so
  // the old share-driven engine keeps working: when something moves the share, syncProvinces pushes the change onto
  // the front; when a battle moves a province, the share follows. Laos has two provinces of its own.
  // Forces (0-100): MEN (MILITARY), SUPPLY (LOGISTICS), ARMS (ECONOMY), SUPPORT (DIPLOMACY). They feed battle strength;
  // upkeep and battles drain them, so dice have to go back into those sections.
  // Each month: the rival may attack (historical targets while history holds, weak spots off-road), the player's order
  // (ATTACK / DEFEND / HOLD) may start a battle, enemy operations aimed at a province become battles, allies send
  // requests, supported factions get supplies. Battles are fought in timed rounds with allies on both sides.
  const PROV_BY_KEY = Object.fromEntries(PROVINCES.map((p) => [p.key, p]));
  const VN_PROV = PROVINCES.filter((p) => !p.laos).map((p) => p.key);
  function fillProvinces(share) {
    let rem = share / 12.5;
    return VN_PROV.map(() => { const v = Math.max(0, Math.min(1, rem)); rem -= v; return r(v, 4); });
  }
  function initialForces(s) {
    const north = playerBloc(s) === 'north';
    return { men: north ? 55 : 45, arms: north ? 28 : 55, supply: r(s.m.logistics, 1), support: r(s.m.diplomacy, 1) };
  }
  function ensureWar(s) {
    if (!s.war) {
      s.war = { f: fillProvinces(s.north_share), laos_upper: 0.55, laos_lower: 0.3, structure: s.structure,
        order: { mode: 'defend', target: null }, requests: [], reqSeq: 0, support: {}, forces: initialForces(s),
        record: { fought: 0, won: 0, lost: 0, drawn: 0 }, month: [] };
    }
    return s.war;
  }
  const provF = (s, k) => { const w = ensureWar(s); const i = VN_PROV.indexOf(k); return i >= 0 ? w.f[i] : w[k]; };
  function setProvF(s, k, v) {
    const w = ensureWar(s);
    const i = VN_PROV.indexOf(k);
    const val = r(clamp(v, 0, 1), 4);
    if (i >= 0) w.f[i] = val; else w[k] = val;
  }
  const provShare = (s) => 12.5 * ensureWar(s).f.reduce((a, b) => a + b, 0);
  const ownerOfF = (f) => (f >= 0.65 ? 'north' : f <= 0.35 ? 'south' : 'contested');
  /** Push any share change made elsewhere onto the front provinces (a new structure redraws the map cleanly). */
  function syncProvinces(s) {
    const w = ensureWar(s);
    if (w.structure !== s.structure) {
      w.f = fillProvinces(s.north_share);
      w.structure = s.structure;
      if (s.structure === 'unified_north') { w.laos_upper = Math.max(w.laos_upper, 0.7); w.laos_lower = Math.max(w.laos_lower, 0.6); }
      return;
    }
    let d = (s.north_share - provShare(s)) / 12.5;
    for (let it = 0; it < 24 && Math.abs(d) > 1e-6; it++) {
      let best = -1;
      if (d > 0) { for (let i = 0; i < w.f.length; i++) if (w.f[i] < 1 && (best < 0 || w.f[i] > w.f[best])) best = i; }
      else { for (let i = w.f.length - 1; i >= 0; i--) if (w.f[i] > 0 && (best < 0 || w.f[i] < w.f[best])) best = i; }
      if (best < 0) break;
      const step = d > 0 ? Math.min(d, 1 - w.f[best]) : Math.max(d, -w.f[best]);
      w.f[best] = r(w.f[best] + step, 4);
      d -= step;
    }
  }
  const shareFromProvinces = (s) => { s.north_share = clamp(r(provShare(s), 2), 1, 99); };
  const mineF = (s, f) => (playerBloc(s) === 'north' ? f : 1 - f); // the player's control of a province
  function provOwner(s, k) {
    const o = ownerOfF(provF(s, k));
    return o === 'contested' ? 'contested' : o === playerBloc(s) ? 'player' : 'rival';
  }
  const unifiedNow = (s) => s.structure === 'unified_north' || s.structure === 'unified_south';

  /** Provinces the player can attack (not fully theirs, next to something they hold) and should defend. */
  function warTargets(s) {
    const keys = PROVINCES.map((p) => p.key);
    const held = (k) => mineF(s, provF(s, k)) >= 0.35;
    const attack = keys.filter((k) => mineF(s, provF(s, k)) < 0.99 && (held(k) || PROV_BY_KEY[k].adj.some(held)));
    const defend = keys.filter((k) => held(k) && (provOwner(s, k) !== 'player' || PROV_BY_KEY[k].adj.some((a) => provOwner(s, a) !== 'player')));
    return { attack, defend: defend.length ? defend : keys.filter(held) };
  }
  /** The most winnable province to attack: the one the player already half-holds, else the first reachable. */
  function bestAttack(s) {
    const a = warTargets(s).attack;
    return a.length ? a.reduce((x, y) => (mineF(s, provF(s, y)) > mineF(s, provF(s, x)) ? y : x)) : null;
  }
  function threatened(s) {
    const d = warTargets(s).defend;
    return d.length ? d.reduce((a, b) => (mineF(s, provF(s, b)) < mineF(s, provF(s, a)) ? b : a)) : VN_PROV[0];
  }

  // ------------------------------------------------------------------ forces
  function forcesMonth(s, results) {
    const F = ensureWar(s).forces;
    const res = (k) => results.find((x) => x.section === k);
    // Only committed dice refill a gauge (diminishing as it fills); a fumble costs a little.
    const gain = (x, cur, a, b) => (x && x.success && x.pips > 0 ? (a + b * x.pips) * (x.critical ? 1.5 : 1) * Math.max(0.15, 1 - cur / 130)
      : x && x.fumble ? -1.5 : 0);
    const war = s.era !== 'III' ? s.intensity : s.intensity * 0.5;
    F.men = r(clamp(F.men + gain(res('MILITARY'), F.men, 2.5, 0.5) - 0.5 - 0.9 * war), 1);
    F.supply = r(clamp(F.supply + gain(res('LOGISTICS'), F.supply, 3, 0.55) - 0.7 - 1.3 * war), 1);
    F.arms = r(clamp(F.arms + gain(res('ECONOMY'), F.arms, 2.5, 0.5) - 0.4 - 0.8 * war + (s.side === 'south' && s.flags.us_intervention ? 0.8 : 0)), 1);
    F.support = r(clamp(F.support + gain(res('DIPLOMACY'), F.support, 2.5, 0.5) + (s.m.diplomacy - F.support) * 0.03), 1);
    const wd = WEATHER[ensureWeather(s)[homeRegion(s)]].drain || {};
    if (wd.supply) F.supply = r(clamp(F.supply - wd.supply), 1);
    if (wd.arms) F.arms = r(clamp(F.arms - wd.arms), 1);
  }
  function supportMonth(s) {
    const w = ensureWar(s);
    const out = [];
    for (const [k, on] of Object.entries(w.support)) {
      const e = s.rel && s.rel.actors[k];
      if (!on || !e || !e.active) continue;
      if (w.forces.supply >= 2) {
        w.forces.supply = r(w.forces.supply - 1.5, 1);
        e.score = clamp(e.score + 1.2, -100, 100);
      } else out.push(`SUPPORT: you can no longer afford to supply ${actorInfo(k).name}.`);
    }
    return out;
  }

  // ------------------------------------------------------------------ strength
  function milOdds(results) { const m = results.find((x) => x.section === 'MILITARY'); return m ? m.odds : 40; }
  /** The player's battle strength: forces x (0.6 + MILITARY odds) x posture, plus intel and outside help. */
  function playerStrength(s, mil, posture, extraPips = 0) {
    const F = ensureWar(s).forces;
    const base = (32 * (0.35 * F.men + 0.35 * F.arms + 0.3 * F.supply)) / 50;
    let v = base * (0.6 + mil / 100) * posture * (1 + s.m.covert / 400) + 1.2 * extraPips + 6 * F.support / 50;
    if (s.era !== 'III') v += 20 * factionOf(s).power;
    if (s.side === 'south' && s.flags.us_intervention) v += 12;
    return Math.max(4, v);
  }
  function rivalStrength(s, rng, power = 0) {
    let v = (40 * s.rival.strength / 50) * (1 + 0.5 * s.intensity) * (0.85 + 0.3 * rng.random()) + 4 * power;
    if (s.side === 'north' && s.flags.us_intervention) v += 12;
    return Math.max(4, v);
  }
  /** Factions that join a battle in province `prov` on each side (allies by relations, support, or home ground). */
  function battleParticipants(s, prov, rng) {
    const w = ensureWar(s);
    const mine = [], theirs = [];
    for (const [k, e] of relActive(s)) {
      const a = actorInfo(k);
      if (a.kind !== 'faction') continue;
      const home = (PROV_BY_KEY[prov].home || []).includes(k);
      if (e.side === 'player' && (e.score >= 50 || w.support[k] || home) && (home || rng.random() < 0.5)) {
        mine.push({ key: k, name: a.name, flag: a.flag, str: r(12 * a.weight * (0.5 + e.score / 200) * (w.support[k] ? 1.5 : 1), 1) });
      } else if ((e.side === 'rival' && e.score <= -50) && (home || rng.random() < 0.35)) {
        theirs.push({ key: k, name: a.name, flag: a.flag, str: r(10 * a.weight, 1) });
      }
    }
    if (s.flags.us_intervention && s.era === 'II') {
      const us = { key: 'washington', name: 'US forces', flag: 'usa', str: 0 };
      (s.side === 'south' ? mine : theirs).push(us);
    }
    return { mine: mine.slice(0, 3), theirs: theirs.slice(0, 2) };
  }

  // ------------------------------------------------------------------ battle
  /** Fight a battle in timed rounds. spec: {prov, attacker: 'player'|'rival', mineStr, theirStr, mine[], theirs[], title?} */
  function fightBattle(s, spec, rng) {
    const names = factions(s, turnToYm(s.turn)[0]);
    const me = names.player[0];
    const them = names.rival[0];
    const P = PROV_BY_KEY[spec.prov].label;
    const A = spec.attacker === 'player' ? me : them;
    const D = spec.attacker === 'player' ? them : me;
    // weather over the battlefield: attackers and air power suffer in rain and typhoons, fog favours the attacker
    const wtype = ensureWeather(s)[PROVINCE_CLIMATE[spec.prov]];
    const wx = WEATHER[wtype];
    const playerAttacks = spec.attacker === 'player';
    let myMul = playerAttacks ? wx.battle.attack : wx.battle.defend;
    let thMul = playerAttacks ? wx.battle.defend : wx.battle.attack;
    const air = airSide(s);
    if (air && air === playerBloc(s)) myMul *= wx.battle.air;
    else if (air) thMul *= wx.battle.air;
    // heroes who go to the front add a large bonus
    const heroes = spec.heroes || heroBattleJoin(s, rng);
    const heroMul = 1 + heroes.reduce((a, h) => a + h.bonus, 0);
    const mine0 = (spec.mineStr + spec.mine.reduce((a, x) => a + x.str, 0)) * myMul * heroMul;
    const their0 = (spec.theirStr + spec.theirs.reduce((a, x) => a + x.str, 0)) * thMul;
    const fill = (t, extra = {}) => cap(t.replace(/\{A\}/g, A).replace(/\{D\}/g, D).replace(/\{P\}/g, P)
      .replace(/\{X\}/g, extra.X || '').replace(/\{W\}/g, extra.W || '').replace(/\{L\}/g, extra.L || ''));
    let my = mine0, th = their0, day = 1, hour = rng.randint(4, 6);
    const stamp = () => `Day ${day} ${String(hour).padStart(2, '0')}:${rng.random() < 0.5 ? '00' : '30'}`;
    const pct = (v, v0) => Math.max(0, Math.round((100 * v) / v0));
    const log = [{ t: stamp(), text: fill(pick(BATTLE_TEXT.open, rng)), me: 100, them: 100 }];
    log.push({ t: stamp(), text: `${wx.icon} ${wx.note}`, me: 100, them: 100, weather: true });
    for (const h of heroes) {
      hour += 1;
      log.push({ t: stamp(), text: pick(HERO_BATTLE_TEXT.join, rng).replace('{H}', h.name).replace('{P}', P), me: 100, them: 100, hero: true });
    }
    const joiners = spec.mine.concat(spec.theirs).filter((x) => x.str > 0 || x.key === 'washington');
    if (joiners.length) {
      hour += 2;
      log.push({ t: stamp(), text: fill(pick(BATTLE_TEXT.ally, rng), { X: joiners[0].name }), me: 100, them: 100 });
    }
    let rounds = 0;
    while (rounds < 6) {
      rounds += 1;
      const toThem = my * rng.uniform(0.1, 0.2) * (rng.randint(1, 6) / 3.5);
      const toMe = th * rng.uniform(0.1, 0.2) * (rng.randint(1, 6) / 3.5);
      my -= toMe;
      th -= toThem;
      hour += rng.randint(3, 9);
      while (hour >= 24) { hour -= 24; day += 1; }
      const attackerAhead = spec.attacker === 'player' ? toThem >= toMe : toMe > toThem;
      log.push({ t: stamp(), text: fill(pick(attackerAhead ? BATTLE_TEXT.pressA : BATTLE_TEXT.pressD, rng)), me: pct(my, mine0), them: pct(th, their0) });
      if (my <= 0.3 * mine0 || th <= 0.3 * their0) break;
    }
    const meLeft = my / mine0, themLeft = th / their0;
    let result;
    if (meLeft <= 0.3 && themLeft > 0.3) result = 'lost';
    else if (themLeft <= 0.3 && meLeft > 0.3) result = 'won';
    else result = meLeft / Math.max(0.01, themLeft) > 1.25 ? 'won' : themLeft / Math.max(0.01, meLeft) > 1.25 ? 'lost' : 'draw';
    hour += rng.randint(2, 6);
    while (hour >= 24) { hour -= 24; day += 1; }
    const W = result === 'won' ? me : them, L = result === 'won' ? them : me;
    log.push({ t: stamp(), text: fill(pick(result === 'draw' ? BATTLE_TEXT.draw : BATTLE_TEXT.win, rng), { W, L }), me: pct(my, mine0), them: pct(th, their0) });
    return { prov: spec.prov, label: P, title: spec.title || `Battle of ${P}`, attacker: spec.attacker, result, rounds,
      weather: { type: wtype, label: wx.label, icon: wx.icon }, heroes,
      sides: { me: { name: cap(me), flag: flagNow(s), str: r(mine0, 1), allies: spec.mine }, them: { name: cap(them), str: r(their0, 1), allies: spec.theirs } },
      myLoss: r(1 - Math.max(0, meLeft), 3), theirLoss: r(1 - Math.max(0, themLeft), 3), log };
  }
  /** Apply a battle's outcome: the province changes hands, forces drain, the rival bleeds, allies remember. */
  function applyBattle(s, b, rng) {
    const w = ensureWar(s);
    const pb = playerBloc(s);
    const attackerBloc = b.attacker === 'player' ? pb : other(pb);
    const toward = (bloc, amt) => setProvF(s, b.prov, provF(s, b.prov) + (bloc === 'north' ? amt : -amt));
    const attackerWon = (b.result === 'won') === (b.attacker === 'player');
    if (s.era === 'III' && unifiedNow(s)) shiftControl(s, b.result === 'won' ? 2 : b.result === 'lost' ? -3 : -0.5);
    else if (b.result === 'draw') toward(b.myLoss < b.theirLoss ? pb : other(pb), 0.08);
    else if (attackerWon) toward(attackerBloc, rng.uniform(0.45, 0.75));
    else toward(attackerBloc === 'north' ? 'south' : 'north', 0.15);
    if (!PROV_BY_KEY[b.prov].laos && !(s.era === 'III' && unifiedNow(s))) shareFromProvinces(s);
    const F = w.forces;
    F.men = r(clamp(F.men - 30 * b.myLoss), 1);
    F.arms = r(clamp(F.arms - 2 * b.rounds), 1);
    F.supply = r(clamp(F.supply - 2.2 * b.rounds), 1);
    s.rival.strength = clamp(s.rival.strength - 10 * b.theirLoss);
    applyPlayer(s, { exhaustion: 2 * b.myLoss });
    for (const a of b.sides.me.allies) {
      const e = s.rel && s.rel.actors[a.key];
      if (e) e.score = clamp(e.score + (b.result === 'won' ? 3 : b.result === 'lost' ? -2 : 1), -100, 100);
    }
    const heroNotes = heroesAfterBattle(s, b, rng);
    w.record.fought += 1;
    w.record[b.result === 'won' ? 'won' : b.result === 'lost' ? 'lost' : 'drawn'] += 1;
    s.history_marks.push({ turn: s.turn, label: b.title, kind: 'escalation' });
    w.month.push(b);
    const verb = b.result === 'won' ? 'VICTORY' : b.result === 'lost' ? 'DEFEAT' : 'STALEMATE';
    const fought = b.heroes.length ? `; heroes at the front: ${b.heroes.map((h) => h.name).join(', ')}` : '';
    const line = `BATTLE: ${b.title}, ${verb} (${b.rounds} rounds, ${b.weather.label.toLowerCase()}; your losses ${Math.round(100 * b.myLoss)}%, theirs ${Math.round(100 * b.theirLoss)}%${fought}).`;
    return [line, ...heroNotes].join(' ▸ ');
  }

  // ------------------------------------------------------------------ the month's fighting
  function rivalAttackTarget(s, rng) {
    const pb = playerBloc(s);
    const rb = other(pb);
    const keys = PROVINCES.map((p) => p.key).filter((k) => s.era !== 'II' || true);
    const theirs = (k) => mineF(s, provF(s, k)) <= 0.65;
    const cands = keys.filter((k) => mineF(s, provF(s, k)) > 0.01 && (theirs(k) || PROV_BY_KEY[k].adj.some(theirs)));
    if (!cands.length) return null;
    if (driftOf(s) < DRIFT_RAILS) {
      const year = turnToYm(s.turn)[0];
      const period = HIST_TARGETS.find((x) => year >= x.from && year <= x.to);
      const hist = period ? (period[rb] || []).filter((k) => cands.includes(k)) : [];
      if (hist.length && rng.random() < 0.8) return pick(hist, rng);
    }
    // off-road: the weakest place the enemy can reach, with some surprise
    const sorted = cands.slice().sort((a, b) => mineF(s, provF(s, a)) - mineF(s, provF(s, b)));
    return rng.random() < 0.65 ? sorted[0] : pick(cands, rng);
  }
  /** Defending posture where the rival strikes: an order to DEFEND that province helps; an ATTACK elsewhere leaves gaps. */
  function defencePosture(s, prov) {
    const o = ensureWar(s).order;
    if (o.mode === 'defend') return o.target === prov || (!o.target && prov === threatened(s)) ? 1.35 : 1.12;
    if (o.mode === 'attack') return 0.95;
    return 1.15;
  }
  function warMonth(s, t, results, rng) {
    const w = ensureWar(s);
    const out = [];
    const mil = milOdds(results);
    const atWar = s.era !== 'III' ? WAR_STATUSES.has(s.status) || s.status === 'august_revolution' : s.status === 'border_war';
    // 1) the rival attacks (historical targets on the rails, weak spots off-road)
    const pAtk = atWar ? (0.12 + 0.28 * s.intensity) * (0.7 + 0.6 * driftOf(s) / 100) * (s.rival.strength / 50) : 0.01;
    const already = new Set(w.month.map((b) => b.prov));
    if (rng.random() < pAtk) {
      const prov = s.era === 'III' && unifiedNow(s) ? 'viet_bac' : rivalAttackTarget(s, rng);
      if (prov && !already.has(prov)) {
        const parts = battleParticipants(s, prov, rng);
        out.push(applyBattle(s, fightBattle(s, { prov, attacker: 'rival', mineStr: playerStrength(s, mil, defencePosture(s, prov)),
          theirStr: rivalStrength(s, rng), mine: parts.mine, theirs: parts.theirs }, rng), rng));
        already.add(prov);
      }
    }
    // 2) the player's order
    const o = w.order;
    if (o.mode === 'attack' && s.era !== 'III') {
      const tgt = o.target && warTargets(s).attack.includes(o.target) ? o.target : bestAttack(s);
      if (!tgt) out.push('ORDERS: no valid attack target this month; your forces stood on the defensive.');
      else if (w.forces.men < 15 || w.forces.supply < 10) out.push('ORDERS: too few men or supplies to attack; rebuild MEN (MILITARY) and SUPPLY (LOGISTICS).');
      else if (!already.has(tgt)) {
        // an attack is paid for up front; the enemy fights harder in its heartland
        w.forces.supply = r(clamp(w.forces.supply - 6), 1);
        w.forces.arms = r(clamp(w.forces.arms - 4), 1);
        const heartland = mineF(s, provF(s, tgt)) < 0.1 ? 1.3 : 1.1;
        const parts = battleParticipants(s, tgt, rng);
        out.push(applyBattle(s, fightBattle(s, { prov: tgt, attacker: 'player', mineStr: playerStrength(s, mil, 1),
          theirStr: rivalStrength(s, rng) * heartland, mine: parts.mine, theirs: parts.theirs, title: `Assault on ${PROV_BY_KEY[tgt].label}` }, rng), rng));
        already.add(tgt);
      }
    }
    // 3) accepted requests from allies: fight beside them now
    for (const q of w.requests) {
      if (q.status !== 'accepted' || q.type === 'supply' || already.has(q.prov)) continue;
      const e = s.rel && s.rel.actors[q.actor];
      const ally = { key: q.actor, name: actorInfo(q.actor).name, flag: actorInfo(q.actor).flag, str: r(16 * actorInfo(q.actor).weight + 6, 1) };
      const attacker = q.type === 'attack' ? 'player' : 'rival';
      const b = fightBattle(s, { prov: q.prov, attacker, mineStr: playerStrength(s, mil, attacker === 'player' ? 0.8 : 1.1) * 0.6,
        theirStr: rivalStrength(s, rng) * 0.8, mine: [ally], theirs: [], title: `${q.type === 'attack' ? 'Joint attack' : 'Relief'} at ${PROV_BY_KEY[q.prov].label}` }, rng);
      out.push(applyBattle(s, b, rng));
      q.status = 'done';
      if (e) e.score = clamp(e.score + (b.result === 'won' ? 8 : b.result === 'draw' ? 3 : -3), -100, 100);
      already.add(q.prov);
    }
    return out;
  }
  /** Allies ask for help; unanswered requests expire with a cost. */
  function requestsMonth(s, t, rng) {
    const w = ensureWar(s);
    const out = [];
    for (const q of w.requests) {
      if (q.status === 'open' && t >= q.due) {
        q.status = 'expired';
        const e = s.rel && s.rel.actors[q.actor];
        if (e) e.score = clamp(e.score - 10, -100, 100);
        out.push(`REQUEST IGNORED: ${cap(actorInfo(q.actor).name)} fought alone and will remember it (relations −10).`);
      }
    }
    w.requests = w.requests.filter((q) => q.status === 'open' || q.status === 'accepted' || t - q.made < 24);
    const open = w.requests.filter((q) => q.status === 'open').length;
    if (open >= 2 || s.era === 'III') return out;
    const allies = relActive(s).filter(([k, e]) => actorInfo(k).kind === 'faction' && e.side === 'player' && e.score >= 15
      && !w.requests.some((q) => q.actor === k && (q.status === 'open' || q.status === 'accepted')));
    if (!allies.length || rng.random() >= 0.05 + 0.06 * driftOf(s) / 100) return out;
    const [k] = pick(allies, rng);
    const homes = PROVINCES.filter((p) => (p.home || []).includes(k)).map((p) => p.key);
    const tg = warTargets(s);
    let type = pick(['defend', 'attack', 'supply'], rng);
    let prov = null;
    if (type === 'defend') prov = homes.find((h) => mineF(s, provF(s, h)) > 0.05) || tg.defend[0];
    if (type === 'attack') prov = tg.attack.find((a) => homes.includes(a) || homes.some((h) => PROV_BY_KEY[h].adj.includes(a))) || tg.attack[0];
    if ((type !== 'supply' && !prov)) type = 'supply';
    const names = factions(s, turnToYm(t)[0]);
    const text = pick(REQUESTS[type], rng).replace('{F}', cap(actorInfo(k).name)).replace('{P}', prov ? PROV_BY_KEY[prov].label : '')
      .replace('{E}', names.rival[0]);
    const q = { id: `q${++w.reqSeq}`, actor: k, type, prov, text, made: t, due: t + 1 + rng.randint(1, 2), status: 'open' };
    w.requests.push(q);
    out.push(`REQUEST: ${text} Answer by ${ymStr(q.due)} (Backlog).`);
    return out;
  }
  /** Province and forces view for the UI. */
  function warView(s, milNow) {
    const w = ensureWar(s);
    const tg = warTargets(s);
    const est = { me: r(playerStrength(s, milNow, 1), 1), them: r(40 * s.rival.strength / 50 * (1 + 0.5 * s.intensity) + (s.side === 'north' && s.flags.us_intervention ? 12 : 0), 1) };
    est.ratio = r(est.me / Math.max(1, est.them), 2);
    return {
      forces: { ...w.forces },
      provinces: PROVINCES.map((p) => ({ key: p.key, label: p.label, f: provF(s, p.key), owner: provOwner(s, p.key),
        laos: Boolean(p.laos), battle: w.month.some((b) => b.prov === p.key) })),
      order: { ...w.order }, targets: tg, threatened: threatened(s), estimate: est,
      requests: w.requests.filter((q) => q.status === 'open' || q.status === 'accepted')
        .map((q) => ({ ...q, actor_name: actorInfo(q.actor).name, flag: actorInfo(q.actor).flag, due_ym: ymStr(q.due), months: q.due - s.turn,
          prov_label: q.prov ? PROV_BY_KEY[q.prov].label : null })),
      support: { ...w.support }, record: { ...w.record },
    };
  }
  /** FAST-SIM / ADVISOR: pick an order and answer requests. */
  function advisorWar(s, mil) {
    const w = ensureWar(s);
    const tg = warTargets(s);
    const F = w.forces;
    const ratio = playerStrength(s, mil, 1) / Math.max(1, (40 * s.rival.strength) / 50 * (1 + 0.5 * s.intensity) * 1.2);
    if (s.era !== 'III' && ratio >= 1.15 && F.men >= 30 && F.supply >= 25 && tg.attack.length) {
      w.order = { mode: 'attack', target: bestAttack(s) };
    } else w.order = { mode: 'defend', target: threatened(s) };
    for (const q of w.requests) {
      if (q.status !== 'open') continue;
      if (q.type === 'supply' ? F.supply >= 30 : F.men >= 30 && F.supply >= 20) answerRequest(s, q.id, true);
      else answerRequest(s, q.id, false);
    }
  }
  function answerRequest(s, id, accept) {
    const w = ensureWar(s);
    const q = w.requests.find((x) => x.id === id && x.status === 'open');
    if (!q) return null;
    const e = s.rel && s.rel.actors[q.actor];
    if (!accept) {
      q.status = 'declined';
      if (e) e.score = clamp(e.score - 6, -100, 100);
      return q;
    }
    if (q.type === 'supply') {
      if (w.forces.supply < 12) return 'short';
      w.forces.supply = r(w.forces.supply - 12, 1);
      if (e) e.score = clamp(e.score + 10, -100, 100);
      q.status = 'done';
    } else q.status = 'accepted';
    return q;
  }

  // ============================================================================================ command plan layer
  // Faction agendas, faction decision points (forks) and the rival's historical playbook. Data: 02-factions.js.
  const STAT_LABELS = {
    control: 'Control', north_share: 'Northern share', logistics: 'Logistics', diplomacy: 'Diplomacy',
    economy: 'Economy', exhaustion: 'Exhaustion', volatility: 'Volatility', covert: 'Intel edge',
    rival_strength: 'Rival strength', gdp: 'GDP', trade: 'Trade', maritime: 'Maritime', stability: 'Stability',
    tech: 'Tech',
  };
  /** Which section moves a goal stat (used by the advisor and shown in the plan panel). */
  const STAT_SECTION = {
    control: 'MILITARY', rival_strength: 'MILITARY', logistics: 'LOGISTICS', diplomacy: 'DIPLOMACY', covert: 'COVERT',
    volatility: 'COVERT', economy: 'ECONOMY', exhaustion: 'ECONOMY', gdp: 'ECONOMY', trade: 'LOGISTICS',
    maritime: 'DIPLOMACY', stability: 'COVERT', tech: 'MILITARY',
  };
  const IMPROVISE_EVERY = 18;

  function newPlan() {
    return { agenda: {}, forks: {}, ops: {}, stance: {}, improv_last: -IMPROVISE_EVERY,
      record: { met: 0, failed: 0, off: 0, hist: 0, repelled: 0, lost: 0 } };
  }
  /** Saves from before the plan layer get an empty plan (no SAVE_VERSION bump needed). */
  function ensurePlan(s) {
    if (!s.plan) s.plan = newPlan();
    if (!s.plan.stance) s.plan.stance = {};
    return s.plan;
  }

  function statOf(s, key) {
    if (key === 'control') return control(s);
    if (key === 'north_share') return s.north_share;
    if (key === 'rival_strength') return s.rival.strength;
    if (key in s.m) return s.m[key];
    if (key in s.dev) return s.dev[key];
    return 0;
  }
  function matchWhen(s, w) {
    if (!w) return true;
    if (w.era && !w.era.includes(s.era)) return false;
    if (w.structure && !w.structure.includes(s.structure)) return false;
    if (w.status && !w.status.includes(s.status)) return false;
    if (w.us !== undefined && Boolean(s.flags.us_intervention) !== w.us) return false;
    if (w.flag && !s.flags[w.flag]) return false;
    if (w.noFlag && s.flags[w.noFlag]) return false;
    return true;
  }
  const condMet = (s, c) => (c.gte !== undefined ? statOf(s, c.stat) >= c.gte : statOf(s, c.stat) <= c.lte);
  const goalMet = (s, goal) => goal.every((c) => condMet(s, c));
  const goalView = (s, goal) => goal.map((c) => ({ stat: c.stat, label: STAT_LABELS[c.stat] || c.stat,
    op: c.gte !== undefined ? '≥' : '≤', target: c.gte !== undefined ? c.gte : c.lte, now: r(statOf(s, c.stat), 1),
    met: condMet(s, c), section: STAT_SECTION[c.stat] || null }));
  const goalText = (goal) => goal.map((c) => `${STAT_LABELS[c.stat] || c.stat} ${c.gte !== undefined ? '≥' : '≤'} ${c.gte !== undefined ? c.gte : c.lte}`).join(' and ');
  const sectionLabel = (s, sec) => SECTION_INFO[s.era === 'III' ? 'III' : 'war'][sec].label;

  /** Applies a plan effect bundle; handles the fork-only `unify` key. Returns extra narration, if any. */
  function applyPlanEffect(s, eff) {
    if (!eff) return null;
    const { unify: bloc, ...rest } = eff;
    applyEffects(s, rest);
    if (bloc && s.structure !== `unified_${bloc}`) return unify(s, bloc, 'Off-road history');
    return null;
  }

  /** The world has left the historical path: an off-road fork was taken, or the structure differs from history. */
  function offPath(s, year) {
    const p = ensurePlan(s);
    if (Object.values(p.forks).includes('off') || driftOf(s) >= 40) return true;
    if (relActive(s).some(([k, e]) => actorInfo(k).minor && e.side !== naturalSide(s, k))) return true;
    if (s.structure === 'confederation' || s.structure === 'unified_south') return true;
    if (s.structure === 'unified_north' && year < 1975) return true;
    if (s.line && s.line !== 17) return true;
    if (s.era === 'III' && s.structure !== 'unified_north') return true;
    return false;
  }
  const rivalBloc = (s) => (s.era === 'III' ? 'regional' : other(playerBloc(s)));

  /** How badly each section needs dice (the advisor's heuristic; also the rival's view of your weak spot). */
  function sectionNeed(s) {
    const { m, dev } = s;
    return s.era === 'III'
      ? { MILITARY: 100 - dev.tech, LOGISTICS: 100 - dev.trade, DIPLOMACY: 100 - (m.diplomacy + dev.maritime) / 2,
        COVERT: 100 - dev.stability, ECONOMY: 100 - dev.gdp }
      : { MILITARY: (100 - control(s)) * (0.6 + s.intensity), LOGISTICS: 100 - m.logistics,
        DIPLOMACY: 100 - m.diplomacy, COVERT: m.volatility, ECONOMY: 100 - m.economy };
  }
  function weakestSection(s) {
    const need = sectionNeed(s);
    let best = SECTIONS[0];
    for (const k of SECTIONS) if (need[k] > need[best]) best = k;
    return best;
  }

  // ------------------------------------------------------------------ 1) agenda
  const agendaDef = (st, key) => st.gen || (AGENDAS[st.faction] || []).find((x) => x.key === key);
  /** End of month t: resolve open objectives, then issue the ones that start next month. Returns narration. */
  function updateAgenda(s, t) {
    const p = ensurePlan(s);
    const out = [];
    for (const [key, st] of Object.entries(p.agenda)) {
      if (st.status !== 'open') continue;
      const a = agendaDef(st, key);
      if (!a) { st.status = 'failed'; continue; }
      if (goalMet(s, a.goal)) {
        st.status = 'met';
        p.record.met += 1;
        applyPlanEffect(s, a.reward.effect);
        out.push(`OBJECTIVE MET: ${a.title}. ${a.reward.text}`);
      } else if (t >= st.due) {
        st.status = 'failed';
        p.record.failed += 1;
        applyPlanEffect(s, a.penalty.effect);
        out.push(`OBJECTIVE FAILED: ${a.title}. ${a.penalty.text}`);
      }
    }
    const next = t + 1;
    if (next > LAST_TURN) return out;
    const fk = factionKey(s);
    for (const a of AGENDAS[fk] || []) {
      if (p.agenda[a.key] || turnOf(a.ym[0], a.ym[1]) + jitter(s, `ag:${a.key}`, -2, 3) !== next || !matchWhen(s, a.when)) continue;
      if (!histRoll(s, `ag:${a.key}`, 0.8)) { p.agenda[a.key] = { status: 'skipped', faction: fk }; continue; }
      const due = next + a.months - 1;
      p.agenda[a.key] = { status: 'open', faction: fk, opened: next, due };
      out.push(`NEW ORDERS: ${a.title}. ${a.brief} Goal: ${goalText(a.goal)} by ${ymStr(due)}.`);
    }
    // Generated orders: more often as history drifts (and the only kind after 1976).
    const open = Object.values(p.agenda).some((x) => x.status === 'open');
    const rng = rngFor(s.seed, t, 'gen-order');
    if (!open && rng.random() < (s.era === 'III' ? 0.05 : 0.015) + 0.10 * driftOf(s) / 100) {
      const g = generateOrder(s, next, rng);
      const due = next + g.months - 1;
      p.agenda[g.key] = { status: 'open', faction: fk, opened: next, due, gen: g };
      out.push(`NEW ORDERS: ${g.title}. ${g.brief} Goal: ${goalText(g.goal)} by ${ymStr(due)}.`);
    }
    return out;
  }

  // ------------------------------------------------------------------ 2) forks
  function runForks(s, year, month) {
    const p = ensurePlan(s);
    const out = [];
    for (const f of FORKS[factionKey(s)] || []) {
      if (p.forks[f.key] || f.ym[0] !== year || f.ym[1] !== month || !matchWhen(s, f.when)) continue;
      const able = goalMet(s, f.test);
      const off = able && p.stance[f.key] !== 'hist';
      const branch = off ? f.off : f.hist;
      p.forks[f.key] = off ? 'off' : 'hist';
      p.record[off ? 'off' : 'hist'] += 1;
      const extra = applyPlanEffect(s, branch.effect);
      if (off) s.history_marks.push({ turn: s.turn, label: branch.title, kind: 'black_swan' });
      const chose = able && !off ? ' (by your choice)' : '';
      const text = branch.text ? `${off ? 'OFF-ROAD' : `HISTORY HOLDS${chose}`}: ${branch.text}` : null;
      if (text) out.push(extra ? `${text} ${extra}` : text);
      else if (extra) out.push(extra);
    }
    return out;
  }

  // ------------------------------------------------------------------ 3) rival playbook
  /** End of month t: issue intel on rival ops due within their warning window, and improvise when off-path. */
  function planRivalOps(s, t, rng) {
    const p = ensurePlan(s);
    const out = [];
    if (t + 1 > LAST_TURN) return out;
    const [year] = turnToYm(t);
    const adapted = offPath(s, year) || driftOf(s) >= 30;
    const bloc = rivalBloc(s);
    for (const o of RIVAL_OPS) {
      const ot = turnOf(o.ym[0], o.ym[1]) + jitter(s, `op:${o.key}`, -1, 2);
      if (p.ops[o.key] || ot <= t || ot - t > o.warn || o.bloc !== bloc || !matchWhen(s, o.when)) continue;
      if (!histRoll(s, `op:${o.key}`, 0.7)) { p.ops[o.key] = { status: 'skipped', turn: ot }; continue; }
      const counter = adapted ? weakestSection(s) : o.counter;
      p.ops[o.key] = { status: 'warned', turn: ot, counter, adapted, power: o.power + (adapted ? 1 : 0) };
      const adaptNote = adapted && counter !== o.counter
        ? ` History has changed, so the enemy has rewritten the plan to hit your weakest front: ${sectionLabel(s, counter)}.` : '';
      out.push(`INTEL: ${o.name} expected ${ymStr(ot)}. ${o.plan} Counter with ${sectionLabel(s, counter)} dice that month.${adaptNote}`);
    }
    // Improvised operations once the war has left the historical path (Eras I–II, at war).
    const pending = Object.values(p.ops).some((x) => x.status === 'warned');
    const every = Math.max(6, Math.round(IMPROVISE_EVERY - 12 * driftOf(s) / 100));
    const canImprovise = s.era !== 'III' ? WAR_STATUSES.has(s.status) : driftOf(s) >= 45;
    if ((adapted || driftOf(s) >= 30) && canImprovise && !pending && t - p.improv_last >= every) {
      const tpl0 = pick(IMPROVISED_OPS.filter((x) => s.era !== 'III' || x.era3), rng);
      const tpl = { ...tpl0, name: `${tpl0.name}: ${opName(s, rng)}` };
      const ot = t + 3;
      if (ot <= LAST_TURN) {
        const counter = weakestSection(s);
        p.ops[`imp_${ot}`] = { status: 'warned', turn: ot, counter, adapted: true, power: 3, improvised: true,
          name: tpl.name, plan: tpl.plan, win: tpl.win, lose: tpl.lose };
        p.improv_last = t;
        out.push(`INTEL: ${tpl.name} expected ${ymStr(ot)}. ${tpl.plan} Counter with ${sectionLabel(s, counter)} dice that month.`);
      }
    }
    return out;
  }

  const opData = (key, st) => (st.improvised ? st : RIVAL_OPS.find((o) => o.key === key));

  /** During month t: the rival executes the ops planned for this month. Returns narration. */
  function runRivalOps(s, year, alloc, results, rng) {
    const p = ensurePlan(s);
    const out = [];
    for (const [key, st] of Object.entries(p.ops)) {
      if (st.status !== 'warned' || st.turn !== s.turn) continue;
      const o = opData(key, st);
      if (!o) { st.status = 'cancelled'; continue; }
      if (!st.improvised && (o.bloc !== rivalBloc(s) || !matchWhen(s, o.when))) {
        st.status = 'cancelled';
        out.push(`INTEL: ${o.name} is called off; the situation it was planned for no longer exists.`);
        continue;
      }
      const pips = (alloc[st.counter] || []).reduce((a, b) => a + b, 0);
      const secOk = results.some((x) => x.section === st.counter && x.success);
      const allies = relDefense(s);
      let attack, defense, held;
      let prov = !st.improvised ? OP_PROVINCE[key] : null;
      if (prov && mineF(s, provF(s, prov)) < 0.02) prov = rivalAttackTarget(s, rng);
      if (prov && !(s.era === 'III' && unifiedNow(s) && prov !== 'viet_bac') && !ensureWar(s).month.some((b) => b.prov === prov)) {
        // fought as a battle in that province: dice in the counter section and a section success still count
        const parts = battleParticipants(s, prov, rng);
        const b = fightBattle(s, { prov, attacker: 'rival', title: o.name,
          mineStr: playerStrength(s, milOdds(results), defencePosture(s, prov), pips) + (secOk ? 3 : 0) + allies,
          theirStr: rivalStrength(s, rng, st.power), mine: parts.mine, theirs: parts.theirs }, rng);
        out.push(applyBattle(s, b, rng));
        held = b.result !== 'lost';
        attack = r(b.sides.them.str, 1);
        defense = r(b.sides.me.str, 1);
      } else {
        const rd = [0, 0, 0, 0].map(() => rng.randint(1, 6));
        attack = rd.reduce((a, b) => a + b, 0) * (s.rival.strength / 50) + 2 + 1.5 * st.power;
        defense = 6 + 6 * playerPower(s, year) + 1.2 * pips + (secOk ? 3 : 0) + allies;
        held = defense >= attack;
      }
      st.status = held ? 'repelled' : 'lost';
      st.attack = r(attack, 1);
      st.defense = r(defense, 1);
      p.record[held ? 'repelled' : 'lost'] += 1;
      applyPlanEffect(s, held ? o.lose : o.win);
      s.history_marks.push({ turn: s.turn, label: o.name, kind: 'escalation' });
      const how = `${sectionLabel(s, st.counter)} ${pips} pips${secOk ? ' + section success' : ''}${allies ? ' + allies' : ''}; defense ${st.defense} vs attack ${st.attack}`;
      out.push(held ? `ENEMY OP REPELLED: ${o.name} is beaten off (${how}).` : `ENEMY OP SUCCEEDS: ${o.name} hits home (${how}).`);
    }
    return out;
  }

  /** The plan panel: open objectives, upcoming decision points, rival intel and the running record. */
  function planView(s) {
    const p = ensurePlan(s);
    const t = s.turn;
    const objectives = [];
    for (const [key, st] of Object.entries(p.agenda)) {
      if (st.status !== 'open') continue;
      const a = agendaDef(st, key);
      if (!a) continue;
      objectives.push({ key, title: a.title, brief: a.brief, due: ymStr(st.due), months_left: st.due - t + 1,
        goals: goalView(s, a.goal), reward: a.reward.text, penalty: a.penalty.text });
    }
    const forks = [];
    for (const f of FORKS[factionKey(s)] || []) {
      const ft = turnOf(f.ym[0], f.ym[1]);
      if (p.forks[f.key] || ft < t || ft - t > 12 || !matchWhen(s, f.when)) continue;
      forks.push({ key: f.key, title: f.title, ym: ymStr(ft), months: ft - t, tests: goalView(s, f.test),
        able: goalMet(s, f.test), stance: p.stance[f.key] === 'hist' ? 'hist' : 'off',
        off: f.off.title, off_text: f.off.text, hist: f.hist.title, hist_text: f.hist.text });
    }
    const intel = [];
    for (const [key, st] of Object.entries(p.ops)) {
      if (st.status !== 'warned') continue;
      const o = opData(key, st);
      if (!o) continue;
      intel.push({ key, name: o.name, plan: o.plan, ym: ymStr(st.turn), months: st.turn - t, counter: st.counter,
        counter_label: sectionLabel(s, st.counter), adapted: Boolean(st.adapted), improvised: Boolean(st.improvised),
        power: st.power });
    }
    intel.sort((a, b) => a.months - b.months);
    const recent = Object.entries(p.ops).filter(([, st]) => st.status === 'repelled' || st.status === 'lost')
      .sort((a, b) => b[1].turn - a[1].turn).slice(0, 3)
      .map(([key, st]) => {
        const o = opData(key, st);
        return { name: o ? o.name : key, ym: ymStr(st.turn), held: st.status === 'repelled' };
      });
    const [year] = turnToYm(t);
    return { objectives, forks, intel, recent, record: { ...p.record }, off_path: offPath(s, year) };
  }

  // ============================================================================================ monthly resolution
  const partnerFor = (s, bloc, rng) => (PARTNERS[s.era] ? pick(PARTNERS[s.era][bloc], rng) : null);
  const roleName = (role, names, rng) => (names[role] ? pick(names[role], rng) : role);

  /** Resolve the current month in place and advance the calendar. Returns the resolution record. */
  function resolveMonth(s, dice, recentIds) {
    if (s.finished) throw new Error('The campaign is over (2025-12 resolved).');
    const t = s.turn, seed = s.seed;
    const [year, month] = turnToYm(t);
    const eraAtStart = s.era;
    const names = factions(s, year);
    const ctlBefore = control(s);

    const alloc = Object.fromEntries(SECTIONS.map((k) => [k, []]));
    for (const d of dice) if (d.section && alloc[d.section]) alloc[d.section].push(Number(d.value));
    const heroDice = ensureHeroes(s).dice.filter((d) => d.section && SECTIONS.includes(d.section));
    const heroPct = Object.fromEntries(SECTIONS.map((k) => [k, 0]));
    const heroSure = new Set();
    const heroNames = Object.fromEntries(SECTIONS.map((k) => [k, []]));
    for (const d of heroDice) {
      heroPct[d.section] += heroBonus(s, d.hero, d.value, d.section);
      if (d.value === 20) heroSure.add(d.section);
      heroNames[d.section].push(heroInfo(s, d.hero) ? heroInfo(s, d.hero).name : d.hero);
    }
    ensureWeather(s);
    const odds = Object.fromEntries(SECTIONS.map((k) => [k, sectionOdds(sectionBase(s, k), alloc[k], heroPct[k], weatherPct(s, k))]));

    // 1) sections
    const results = [];
    for (const sec of SECTIONS) {
      const rr = rngFor(seed, t, `sec:${sec}`);
      const roll = rr.random() * 100;
      const p = odds[sec].boosted;
      const success = roll < p || heroSure.has(sec);
      const critical = success && roll < p * 0.12;
      if (critical && odds[sec].pips > 0) ensureDyn(s).trig.crit = sec;
      const fumble = !success && roll > 100 - (100 - p) * 0.15;
      const pips = odds[sec].pips;
      const edge = s.era !== 'III' ? (factionOf(s).edge[sec] || 1) : 1;
      const [eff, delta] = sectionEffect(s, sec, success, critical, fumble, (1 + 0.04 * pips) * edge, rr);
      applyEffects(s, eff);
      results.push({ section: sec, dice: alloc[sec], pips, base: odds[sec].base, odds: p, synergy: odds[sec].synergy,
        roll: r(roll, 1), success, critical, fumble, delta: r(delta, 2), hero: odds[sec].hero, heroes: heroNames[sec],
        weather: odds[sec].weather,
        sure: heroSure.has(sec) });
    }

    // 2) reserve dice
    const used = SECTIONS.reduce((a, k) => a + alloc[k].length, 0);
    const unspent = Math.max(0, dice.length - used);
    if (unspent) applyPlayer(s, { exhaustion: -RESERVE_EXHAUSTION_RELIEF * unspent, volatility: -RESERVE_VOLATILITY_RELIEF * unspent });

    // 2b) the rival's planned operation for this month (a battle if aimed at a province, else a dice contest)
    ensurePlan(s);
    ensureWar(s).month = [];
    syncProvinces(s);
    const planNotes = relMonth(s, year, month, alloc, results, rngFor(seed, t, 'rel-incident'));
    const lostBefore = ensurePlan(s).record.lost;
    planNotes.push(...runRivalOps(s, year, alloc, results, rngFor(seed, t, 'op')));
    planNotes.push(...heroRiskMonth(s, results, ensurePlan(s).record.lost - lostBefore, rngFor(seed, t, 'hero-risk')));

    // 2c) forces: sections refill MEN / SUPPLY / ARMS / SUPPORT, upkeep drains them; supported factions get supplies
    forcesMonth(s, results);
    planNotes.push(...supportMonth(s));

    // 3) theater dynamics
    const dyn = theaterDynamics(s, year, rngFor(seed, t, 'rival'));

    // 3a) the month's fighting: rival attacks, the player's order, battles beside allies who asked for help
    syncProvinces(s);
    planNotes.push(...warMonth(s, t, results, rngFor(seed, t, 'war')));

    // 3b) the faction's decision points: meet the test to go off-road, miss it and history repeats
    const forkEvents = runForks(s, year, month);

    // 4) historical anchors
    const anchorEvents = [];
    for (const a of ANCHORS) {
      if (a.ym[0] !== year || a.ym[1] !== month) continue;
      if (s.anchors_fired.includes(a.key) || !a.when(s)) continue;
      if (!CORE_ANCHORS.includes(a.key) && !histRoll(s, `an:${a.key}`, 0.6)) { s.anchors_fired.push(a.key); continue; }
      applyEffects(s, typeof a.effect === 'function' ? a.effect(s) : a.effect);
      s.anchors_fired.push(a.key);
      anchorEvents.push(a.text);
    }
    anchorEvents.unshift(...forkEvents);

    // 4b) historical command handoff of the player's faction (e.g. French Union -> State of Vietnam, 1956)
    const fx = factionOf(s);
    if (fx.handoff && s.era === 'II' && !s.flags.no_handoff && ymGte(year, month, fx.handoff.ym[0], fx.handoff.ym[1])) {
      s.faction = fx.handoff.to;
      s.history_marks.push({ turn: t, label: 'Command handoff', kind: 'settlement' });
      anchorEvents.push(fx.handoff.text);
    }

    // 5) status machine
    const transitions = updateStatus(s, year, month, rngFor(seed, t, 'status'));

    // 5b) agenda (resolve open objectives, issue the next ones) and rival intel for the coming months
    syncProvinces(s);
    updateDrift(s, year, month);
    planNotes.push(...requestsMonth(s, t, rngFor(seed, t, 'requests')));
    planNotes.push(...updateAgenda(s, t), ...planRivalOps(s, t, rngFor(seed, t, 'op-plan')),
      ...heroRosterMonth(s, t, rngFor(seed, t, 'hero-roster')));

    // 6) black swan
    let swanRec = null;
    if (transitions.length + anchorEvents.length <= 1) {
      const w = rollBlackSwan(s, year, rngFor(seed, t, 'swan'));
      if (w) {
        const eff = w.effect(s, rngFor(seed, t, 'swan-effect')) || {};
        const extra = eff._text || null;
        const note = eff.note || null;
        delete eff._text;
        delete eff.note;
        applyEffects(s, eff);
        s.swan_last[w.key] = t;
        if (!s.swans_fired.includes(w.key)) s.swans_fired.push(w.key);
        s.history_marks.push({ turn: t, label: w.name, kind: 'black_swan' });
        swanRec = { key: w.key, name: w.name, note, extra };
      }
    }

    // 7) era boundary
    const nextTurn = t + 1;
    if (nextTurn <= LAST_TURN) {
      const ny = turnToYm(nextTurn)[0];
      if (eraOfYear(ny) !== s.era) {
        transitions.push(enterEra(s, eraOfYear(ny)));
        s.history_marks.push({ turn: nextTurn, label: ERA_INFO[s.era].label, kind: 'era' });
      }
    }

    // 8) score
    s.score_sum += compositeScore(s);
    s.score_n += 1;

    // 9) announcements (2–4), never repeating a template used in the last 12 months
    const annRng = rngFor(seed, t, 'announce');
    const recent = new Set(recentIds);
    let fixed = transitions.map((text) => ({ kind: 'EVENT', category: 'status', template_id: null, section: null, text }));
    if (swanRec) {
      const tpl = TB.swanTemplate(swanRec.key, recent);
      const roles = SWAN_BY_KEY[swanRec.key].roles || (eraAtStart === 'III' ? ['player', 'rival'] : ['north', 'south']);
      const aName = roleName(roles[0], names, annRng);
      const bName = roleName(roles[1], names, annRng);
      let text, tid = null;
      if (tpl) {
        text = TB.render(tpl, { era: eraAtStart, faction_a: aName, faction_b: bName, delta: 0,
          partner: partnerFor(s, 'north', annRng) }, annRng);
        recent.add(tpl.id);
        tid = tpl.id;
      } else {
        text = `${swanRec.name}.`;
      }
      if (swanRec.note) text += ` Outcome: ${swanRec.note}.`;
      if (swanRec.extra) text += ` ${swanRec.extra}`;
      fixed.push({ kind: 'BLACK SWAN', category: 'black_swan', template_id: tid, section: null, text, swan: swanRec.key });
    }
    fixed = fixed.concat(anchorEvents.map((text) => ({ kind: 'EVENT', category: 'anchor', template_id: null, section: null, text })));
    if (planNotes.length) {
      // All plan-layer notes of the month share one INTEL dispatch, placed right after the status transitions.
      const intel = { kind: 'INTEL', category: 'plan', template_id: null, section: null, text: planNotes.join(' ▸ ') };
      fixed.splice(Math.min(transitions.length, 2), 0, intel);
    }
    const overflow = fixed.slice(3).map((f) => f.text);
    fixed = fixed.slice(0, 3);

    const target = annRng.randint(2, 4);
    const slots = Math.max(1, target - fixed.length);
    const candidates = results.map((x) => ({
      kind: 'OUTCOME', section: x.section, success: x.success, delta: x.delta,
      priority: [x.pips ? 1 : 0, x.critical || x.fumble ? 1 : 0, x.pips, Math.abs(x.delta)],
    }));
    if (Math.abs(dyn.drift) >= 1 && !(eraAtStart === 'III' && isUnified(s) && s.status !== 'border_war')) {
      candidates.push({ kind: 'EVENT', section: 'MILITARY', success: dyn.drift > 0, delta: Math.abs(dyn.drift),
        priority: [0, 1, 0, Math.abs(dyn.drift)], rival_move: true });
    }
    candidates.sort((a, b) => {
      for (let i = 0; i < 4; i++) if (a.priority[i] !== b.priority[i]) return b.priority[i] - a.priority[i];
      return 0;
    });

    const outcomes = [];
    for (const c of candidates) {
      if (outcomes.length >= slots) break;
      let cats = TB.SECTION_CATEGORIES[eraAtStart][c.section];
      if (c.rival_move) cats = ['military_clash', ...cats.filter((x) => x !== 'military_clash')];
      let toneOrder;
      if (c.success) toneOrder = [['win', 'player']];
      else if (annRng.random() < 0.5) toneOrder = [['setback', 'player'], ['win', 'rival']];
      else toneOrder = [['win', 'rival'], ['setback', 'player']];
      let tpl = null, actor = 'player';
      for (const [tone, who] of toneOrder) {
        tpl = TB.pickTemplate(annRng, eraAtStart, cats, [tone], recent);
        if (tpl) { actor = who; break; }
      }
      if (!tpl) continue;
      let aName, bName, aBloc;
      if (actor === 'player') {
        aName = pick(names.player, annRng); bName = pick(names.rival, annRng);
        aBloc = eraAtStart !== 'III' ? playerBloc(s) : 'north';
      } else {
        aName = pick(names.rival, annRng); bName = pick(names.player, annRng);
        aBloc = other(s.side);
      }
      const text = TB.render(tpl, { era: eraAtStart, faction_a: aName, faction_b: bName, delta: c.delta,
        partner: partnerFor(s, aBloc, annRng) }, annRng);
      recent.add(tpl.id);
      outcomes.push({ kind: c.kind, category: tpl.category, template_id: tpl.id, section: c.section, text, success: c.success });
    }
    const announcements = fixed.concat(outcomes);
    // Safety net (unreachable with >= 58 win templates per era, kept so the 2–4 rule can never break).
    const reports = [
      `Front report ${ymStr(t)}: ${results.filter((x) => x.success).length} of 5 sections resolved favorably; control stands at ${control(s).toFixed(1)}%.`,
      `Staff summary ${ymStr(t)}: ${STATUS_LABELS[s.status] || s.status}; war exhaustion ${s.m.exhaustion.toFixed(1)}%, economy ${s.m.economy.toFixed(1)}%.`,
    ];
    while (announcements.length < 2) {
      announcements.push({ kind: 'EVENT', category: 'report', template_id: null, section: null, text: reports.shift() });
    }

    // 10) advance the calendar
    s.turn = nextTurn;
    if (nextTurn > LAST_TURN) {
      s.finished = true;
      s.turn = LAST_TURN;
      const fin = s.score_sum / Math.max(1, s.score_n);
      s.final = { score: r(fin, 1), grade: grade(fin) };
      const line = `Campaign complete (2025-12). Final command score ${fin.toFixed(1)} — grade ${grade(fin)}.`;
      if (announcements.length < 4) announcements.push({ kind: 'EVENT', category: 'final', template_id: null, section: null, text: line });
      else overflow.push(line);
    }

    return {
      turn: t, ym: ymStr(t), era: eraAtStart, era_after: s.era, status_after: s.status, results,
      reserve: { unspent, exhaustion_relief: r(RESERVE_EXHAUSTION_RELIEF * unspent, 2) },
      dynamics: { drift: r(dyn.drift, 2), rival_dice: dyn.rival_dice, rival_power: dyn.rival_power, player_power: dyn.player_power },
      control_before: r(ctlBefore, 1), control_after: r(control(s), 1), black_swan: swanRec, transitions,
      anchors: anchorEvents, overflow, announcements, dice_used: used, pips: results.reduce((a, x) => a + x.pips, 0),
      battles: ensureWar(s).month.slice(),
      metrics: metricsView(s),
    };
  }

  /** FAST-SIM / ADVISOR PLACE: put the highest dice where the weakest section metric is (greedy, deterministic). */
  function advisorAllocation(s, dice) {
    const need = sectionNeed(s);
    // Forces: refill whatever battles and upkeep drained.
    const F = ensureWar(s).forces;
    need.MILITARY += Math.max(0, 50 - F.men) * 0.8;
    need.LOGISTICS += Math.max(0, 50 - F.supply) * 0.8;
    need.ECONOMY += Math.max(0, 50 - F.arms) * 0.8;
    need.DIPLOMACY += Math.max(0, 40 - F.support) * 0.5;
    // Envoys: when an ally is close to defecting, DIPLOMACY gets priority.
    if (relActive(s).some(([k, e]) => actorInfo(k).minor && naturalSide(s, k) === 'player' && e.score < 10)) need.DIPLOMACY += 15;
    // The advisor reads the plan: defend against this month's enemy operation, then chase open objectives.
    const p = ensurePlan(s);
    for (const st of Object.values(p.ops)) if (st.status === 'warned' && st.turn === s.turn) need[st.counter] += 35;
    for (const [key, st] of Object.entries(p.agenda)) {
      if (st.status !== 'open') continue;
      const a = agendaDef(st, key);
      for (const g of a ? goalView(s, a.goal) : []) if (!g.met && g.section) need[g.section] += 25;
    }
    const out = {};
    // Heroes: skip a natural 1 (exposed); otherwise use the specialty when it is needed, else the neediest section.
    for (const d of ensureHeroes(s).dice) {
      if (d.value <= 1) { out[d.die_id] = null; continue; }
      const spec = heroInfo(s, d.hero) ? heroInfo(s, d.hero).spec : null;
      let best = SECTIONS[0];
      for (const k of SECTIONS) if (need[k] > need[best]) best = k;
      out[d.die_id] = spec && need[spec] >= need[best] * 0.6 ? spec : best;
    }
    const sorted = dice.slice().sort((a, b) => b.value - a.value || (a.die_id < b.die_id ? -1 : 1));
    for (const d of sorted) {
      let best = SECTIONS[0];
      for (const k of SECTIONS) if (need[k] > need[best]) best = k;
      out[d.die_id] = best;
      need[best] -= d.value * 6;
    }
    return out;
  }

  // ============================================================================================ persistence
  const SAVE_VERSION = 1;
  const KEY_GAME = 'boardcmd.v1.game';
  const KEY_ARCHIVE = 'boardcmd.v1.archive';
  const KEY_COUNTER = 'boardcmd.v1.counter';

  /** localStorage when available (private mode / blocked storage falls back to memory for the session). */
  function browserStorage() {
    const mem = new Map();
    let ls = null;
    try {
      ls = root.localStorage;
      const probe = '__boardcmd_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
    } catch {
      ls = null;
    }
    return {
      persistent: Boolean(ls),
      get(k) { try { return ls ? ls.getItem(k) : (mem.has(k) ? mem.get(k) : null); } catch { return mem.get(k) ?? null; } },
      set(k, v) { if (ls) ls.setItem(k, v); else mem.set(k, v); },
      remove(k) { try { if (ls) ls.removeItem(k); } catch { /* ignore */ } mem.delete(k); },
    };
  }

  function memoryStorage() {
    const mem = new Map();
    return {
      persistent: false,
      get: (k) => (mem.has(k) ? mem.get(k) : null),
      set: (k, v) => { mem.set(k, String(v)); },
      remove: (k) => { mem.delete(k); },
    };
  }

  class GameError extends Error {}

  /** The whole game service: same operations the old HTTP API exposed, now in the browser. */
  class Game {
    constructor(storage = browserStorage(), options = {}) {
      this.storage = storage;
      this.defaults = { seed: 1945, side: 'north', dice: DEFAULT_DICE, ...options };
      this.save = null;
      this.saveWarning = null;
      const raw = storage.get(KEY_GAME);
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.version === SAVE_VERSION && parsed.state) this.save = parsed;
        } catch { /* corrupt save: start fresh */ }
      }
      if (!this.save) this.newGame({ seed: this.defaults.seed, side: this.defaults.side, dice: this.defaults.dice });
    }

    // ------------------------------------------------------------------ persistence
    persist() {
      if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = null; }
      const json = JSON.stringify(this.save);
      try {
        this.storage.set(KEY_GAME, json);
        this.saveWarning = null;
      } catch {
        // Quota: keep the newest 1500 announcements and retry once.
        this.save.ann = this.save.ann.slice(-1500);
        try {
          this.storage.set(KEY_GAME, JSON.stringify(this.save));
          this.saveWarning = 'Storage almost full: the oldest dispatches were trimmed.';
        } catch {
          this.saveWarning = 'This browser refused to save; progress lasts only while the tab is open.';
        }
      }
    }

    /** Save shortly after a burst of small edits (die taps) instead of on every tap; flush() saves now. */
    persistSoon() {
      if (this._saveTimer) clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => { this._saveTimer = null; this.persist(); }, 400);
    }

    flush() {
      if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = null; this.persist(); }
    }

    archive() {
      try { return JSON.parse(this.storage.get(KEY_ARCHIVE) || '[]'); } catch { return []; }
    }

    archiveCurrent() {
      if (!this.save || this.save.turns.length === 0) return;
      const s = this.save.state;
      const score = s.score_n ? s.score_sum / s.score_n : compositeScore(s);
      const list = this.archive().filter((g) => g.id !== this.save.id);
      list.unshift({ id: this.save.id, seed: s.seed, side: s.side, faction: s.faction_origin || factionKey(s),
        ym: ymStr(s.turn), finished: s.finished,
        score: r(score, 1), grade: grade(score), structure: s.structure, saved_at: new Date().toISOString() });
      try { this.storage.set(KEY_ARCHIVE, JSON.stringify(list.slice(0, 20))); } catch { /* ignore */ }
    }

    // ------------------------------------------------------------------ games
    newGame({ seed = null, side = null, dice = null, faction = null } = {}) {
      if (this.save) this.archiveCurrent();
      const sd = seed === null || seed === undefined || seed === ''
        ? 1 + Math.floor(Math.random() * 2000000000) : Number(seed);
      if (!Number.isInteger(sd) || sd < 1 || sd > 2000000000) throw new GameError('Seed must be a whole number from 1 to 2000000000.');
      if (faction !== null && faction !== undefined && faction !== '' && !FACTIONS[faction]) {
        throw new GameError(`unknown faction ${faction}`);
      }
      const fk = faction ? faction : null;
      const sideV = fk ? FACTIONS[fk].bloc : (side || this.defaults.side || 'north').toLowerCase();
      if (sideV !== 'north' && sideV !== 'south') throw new GameError("side must be 'north' or 'south'");
      const n = Number(dice ?? this.defaults.dice);
      if (!(n >= MIN_DICE && n <= MAX_DICE)) throw new GameError(`dice must be between ${MIN_DICE} and ${MAX_DICE}`);
      const state = initialState(sd, sideV, n, fk);
      state.opening = metricsView(state);
      let counter = Number(this.storage.get(KEY_COUNTER) || 0) + 1;
      try { this.storage.set(KEY_COUNTER, String(counter)); } catch { counter = Date.now(); }
      const names = factions(state, START_YEAR);
      this.save = {
        version: SAVE_VERSION, id: counter, created: new Date().toISOString(), state,
        dice: rollPool(state, 0), turns: [], ann: [], last: null, nextAnn: 1,
      };
      const heroNews = heroRosterMonth(state, -1, rngFor(state.seed, 0, 'hero-start'));
      rollHeroDice(state, 0);
      const fx = FACTIONS[state.faction];
      const brief = [
        `New campaign (seed ${sd}). You command ${names.player[0]} (${fx.name}, ${fx.tier} faction, ${fx.difficulty.toLowerCase()}) against ${names.rival[0]}. Month 1945-09, ERA I: First Indochina War.`,
        `${fx.blurb}${fx.handoff ? ` Historical handoff: ${ymStr(turnOf(fx.handoff.ym[0], fx.handoff.ym[1]))} to ${FACTIONS[fx.handoff.to].name}.` : ''}`,
        'Each month: tap a die, then tap a section to commit it (tap a committed die to return it). Spend any, all or zero dice, then END TURN. Unspent dice ease exhaustion.',
        ...heroNews,
      ];
      brief.forEach((text, i) => this.save.ann.push({ id: this.save.nextAnn++, turn: -1, ym: ymStr(0), ord: i,
        kind: 'BRIEFING', category: 'briefing', template_id: null, section: null, success: null, text }));
      this.persist();
      return this.view();
    }

    games() {
      return this.archive();
    }

    // ------------------------------------------------------------------ dice
    pool() {
      return this.save.dice.map((d) => ({ ...d }));
    }

    assign(dieId, section) {
      if (this.save.state.finished) throw new GameError('The campaign is over; start a NEW GAME.');
      let sec = section;
      if (sec !== null && sec !== undefined) {
        sec = String(sec).toUpperCase();
        if (!SECTIONS.includes(sec)) throw new GameError(`unknown section ${sec}`);
      } else sec = null;
      const die = this.save.dice.find((d) => d.die_id === dieId)
        || ensureHeroes(this.save.state).dice.find((d) => d.die_id === dieId);
      if (!die) throw new GameError(`die ${dieId} is not in this month's pool`);
      die.section = sec;
      this.persistSoon();
      return this.view();
    }

    clear() {
      for (const d of this.save.dice) d.section = null;
      for (const d of ensureHeroes(this.save.state).dice) d.section = null;
      this.persistSoon();
      return this.view();
    }

    setAllocation(allocation) {
      const heroDice = ensureHeroes(this.save.state).dice;
      const ids = new Set(this.save.dice.concat(heroDice).map((d) => d.die_id));
      const unknown = Object.keys(allocation).filter((k) => !ids.has(k));
      if (unknown.length) throw new GameError(`dice not in this month's pool: ${unknown.sort().join(', ')}`);
      for (const d of this.save.dice.concat(heroDice)) {
        let sec = allocation[d.die_id];
        if (sec !== null && sec !== undefined) {
          sec = String(sec).toUpperCase();
          if (!SECTIONS.includes(sec)) throw new GameError(`unknown section ${sec}`);
        } else sec = null;
        d.section = sec;
      }
    }

    // ------------------------------------------------------------------ turns
    recentTemplateIds(turn) {
      const out = new Set();
      for (let i = this.save.ann.length - 1; i >= 0; i--) {
        const a = this.save.ann[i];
        if (a.turn < turn - NO_REPEAT_MONTHS) break;
        if (a.turn < turn && a.template_id) out.add(a.template_id);
      }
      return out;
    }

    resolveOne(allocation) {
      const sv = this.save;
      const s = sv.state;
      if (allocation) this.setAllocation(allocation);
      const res = resolveMonth(s, sv.dice, this.recentTemplateIds(s.turn));
      const mm = res.metrics;
      sv.turns.push({ t: res.turn, ym: res.ym, era: res.era, st: s.status, du: res.dice_used, p: res.pips,
        c: mm.territorial_control, l: mm.logistics_index, e: mm.economic_vitality, a: mm.war_exhaustion });
      res.announcements.forEach((a, i) => sv.ann.push({ id: sv.nextAnn++, turn: res.turn, ym: res.ym, ord: i, kind: a.kind,
        category: a.category || null, template_id: a.template_id || null, section: a.section || null,
        success: a.success === undefined || a.success === null ? null : Boolean(a.success), text: a.text }));
      sv.last = res;
      if (!s.finished) {
        sv.dice = rollPool(s, s.turn);
        rollHeroDice(s, s.turn);
      }
      return res;
    }

    endTurn(allocation = null) {
      if (this.save.state.finished) throw new GameError('The campaign is over (2025-12 resolved); start a NEW GAME.');
      const res = this.resolveOne(allocation);
      if (this.save.state.finished) this.archiveCurrent();
      this.persist();
      return { resolution: res, game: this.view() };
    }

    /** Resolve `months` turns: month 1 keeps dice already placed; later months use the advisor or commit nothing. */
    fastSim(months, strategy = 'advisor') {
      if (strategy !== 'advisor' && strategy !== 'hold') throw new GameError("strategy must be 'advisor' or 'hold'");
      const n = Math.max(1, Math.min(MAX_FAST_SIM_MONTHS, Math.floor(Number(months) || 1)));
      const summary = [];
      for (let i = 0; i < n; i++) {
        const s = this.save.state;
        if (s.finished) break;
        let allocation;
        if (i === 0 && this.save.dice.some((d) => d.section)) allocation = null;
        else if (strategy === 'advisor') allocation = advisorAllocation(s, this.save.dice);
        else allocation = {};
        if (strategy === 'advisor') {
          const milDice = this.save.dice.filter((d) => (allocation ? allocation[d.die_id] : d.section) === 'MILITARY').map((d) => d.value);
          advisorWar(s, sectionOdds(sectionBase(s, 'MILITARY'), milDice, 0, weatherPct(s, 'MILITARY')).boosted);
        }
        const res = this.resolveOne(allocation);
        summary.push({ ym: res.ym, wins: res.results.filter((x) => x.success).length, control: res.control_after,
          swan: res.black_swan ? res.black_swan.name : null, transitions: res.transitions });
      }
      if (this.save.state.finished) this.archiveCurrent();
      this.persist();
      return { months: summary.length, strategy, summary, game: this.view() };
    }

    advisor() {
      return advisorAllocation(this.save.state, this.save.dice);
    }

    /** Let a hero go to the front in battles (true) or KEEP SAFE (false). */
    setHeroBattle(key, allowed) {
      const st = ensureHeroes(this.save.state).roster[key];
      if (!st || st.status !== 'active') throw new GameError(`no serving hero ${key}`);
      st.keepSafe = !allowed;
      this.persistSoon();
      return this.view();
    }

    /** This month's military order: 'attack' a province, 'defend' one (or the most threatened), or 'hold'. */
    setOrder(mode, target = null) {
      const s = this.save.state;
      if (!['attack', 'defend', 'hold'].includes(mode)) throw new GameError("order must be 'attack', 'defend' or 'hold'");
      const tg = warTargets(s);
      if (target && mode !== 'hold' && !tg[mode].includes(target)) throw new GameError(`cannot ${mode} ${target} now`);
      ensureWar(s).order = { mode, target: mode === 'hold' ? null : target || (mode === 'attack' ? bestAttack(s) : null) };
      this.persistSoon();
      return this.view();
    }

    /** Accept or decline an ally's request (supply requests are paid at once from SUPPLY). */
    answerRequest(id, accept) {
      const res = answerRequest(this.save.state, id, Boolean(accept));
      if (res === null) throw new GameError('no such open request');
      if (res === 'short') throw new GameError('not enough SUPPLY (12 needed)');
      this.persistSoon();
      return this.view();
    }

    /** SUPPORT a faction (1.5 SUPPLY a month; relations improve; they fight harder beside you) or IGNORE it. */
    setSupport(actor, on) {
      const s = this.save.state;
      const [year, month] = turnToYm(s.turn);
      ensureRel(s, year, month);
      const e = s.rel.actors[actor];
      if (!e || !e.active || actorInfo(actor).kind !== 'faction') throw new GameError(`cannot support ${actor}`);
      ensureWar(s).support[actor] = Boolean(on);
      this.persistSoon();
      return this.view();
    }

    /** Point the envoys (DIPLOMACY dice) at one faction or patron, or 'auto'. */
    setEnvoy(target) {
      const s = this.save.state;
      const [year, month] = turnToYm(s.turn);
      ensureRel(s, year, month);
      if (target !== 'auto' && !(s.rel.actors[target] && s.rel.actors[target].active)) {
        throw new GameError(`no active faction or patron ${target}`);
      }
      s.rel.envoy = target;
      this.persistSoon();
      return this.view();
    }

    /** Choose how an upcoming decision point is played: 'off' = go off-road if able, 'hist' = follow history. */
    setStance(forkKey, stance) {
      const s = this.save.state;
      const forks = FORKS[factionKey(s)] || [];
      if (!forks.some((f) => f.key === forkKey)) throw new GameError(`no decision point ${forkKey} for this faction`);
      if (stance !== 'off' && stance !== 'hist') throw new GameError("stance must be 'off' or 'hist'");
      ensurePlan(s).stance[forkKey] = stance;
      this.persistSoon();
      return this.view();
    }

    // ------------------------------------------------------------------ views
    feed(limit = 40) {
      const out = [];
      const ann = this.save.ann;
      // newest month first, in-month order preserved
      let i = ann.length - 1;
      while (i >= 0 && out.length < limit) {
        const turn = ann[i].turn;
        let j = i;
        while (j >= 0 && ann[j].turn === turn) j--;
        for (let k = j + 1; k <= i && out.length < limit; k++) out.push({ ...ann[k] });
        i = j;
      }
      return out;
    }

    history() {
      return this.save.turns.map((h) => ({ turn: h.t, ym: h.ym, era: h.era, status: h.st, dice_used: h.du, pips: h.p,
        metrics: { territorial_control: h.c, logistics_index: h.l, economic_vitality: h.e, war_exhaustion: h.a } }));
    }

    charts() {
      const s = this.save.state;
      const o = s.opening || metricsView(initialState(s.seed, s.side, s.dice_count, s.faction_origin));
      const points = [{ i: 0, ym: 'start', label: `${ymStr(0)} (start)`, control: o.territorial_control,
        logistics: o.logistics_index, economy: o.economic_vitality, attrition: o.war_exhaustion, pips: 0, dice_used: 0, era: 'I' }];
      for (const h of this.save.turns) {
        points.push({ i: h.t + 1, ym: h.ym, label: h.ym, control: h.c, logistics: h.l, economy: h.e, attrition: h.a,
          pips: h.p, dice_used: h.du, era: h.era });
      }
      return {
        points, total_months: TOTAL_MONTHS,
        eras: [{ era: 'I', from: 0, to: turnOf(1955, 1) }, { era: 'II', from: turnOf(1955, 1), to: turnOf(1976, 1) },
          { era: 'III', from: turnOf(1976, 1), to: TOTAL_MONTHS }],
        marks: (s.history_marks || []).slice(-80),
        series: [
          { key: 'control', label: 'Control', color: '#d95926' },
          { key: 'logistics', label: 'Logistics', color: '#3987e5' },
          { key: 'economy', label: 'Economy', color: '#199e70' },
          { key: 'attrition', label: 'Attrition', color: '#9085e9' },
        ],
      };
    }

    view() {
      const sv = this.save;
      const s = sv.state;
      const pool = this.pool();
      const [year, month] = turnToYm(s.turn);
      ensureRel(s, year, month);
      syncProvinces(s);
      const sections = sectionView(s).map((sec) => {
        const mine = pool.filter((d) => d.section === sec.key);
        const heroes = ensureHeroes(s).dice.filter((d) => d.section === sec.key);
        const hb = heroes.reduce((a, d) => a + heroBonus(s, d.hero, d.value, sec.key), 0);
        const o = sectionOdds(sec.base, mine.map((d) => d.value), hb, weatherPct(s, sec.key));
        return { ...sec, boosted: o.boosted, pips: o.pips, synergy: o.synergy, capped: o.capped, dice: mine, weather: o.weather,
          hero_dice: heroes.map((d) => ({ ...d })), hero_bonus: hb, sure: heroes.some((d) => d.value === 20) };
      });
      const names = factions(s, year);
      const score = s.score_n ? s.score_sum / s.score_n : compositeScore(s);
      return {
        game: { id: sv.id, seed: s.seed, side: s.side, faction: s.faction_origin || factionKey(s), dice_count: s.dice_count, finished: s.finished,
          final: s.final || null, persistent: Boolean(this.storage.persistent), save_warning: this.saveWarning },
        clock: { turn: s.turn, turn_number: s.turn + 1, ym: ymStr(s.turn), year, month, total_months: TOTAL_MONTHS,
          resolved: sv.turns.length, era: s.era, ...ERA_INFO[s.era] },
        status: { key: s.status, label: STATUS_LABELS[s.status] || s.status, structure: s.structure,
          structure_label: STRUCTURE_LABELS[s.structure] || s.structure, line: s.line,
          settlement: s.flags.settlement, era2_outcome: s.flags.era2_outcome,
          us_intervention: Boolean(s.flags.us_intervention), intensity: r(s.intensity * 100, 1),
          player_bloc: playerBloc(s), power: r(playerPower(s, year), 2), sovereignty: r(s.sovereignty, 1),
          drift: r(driftOf(s), 1), drift_label: driftLabel(driftOf(s)), drift_rails: DRIFT_RAILS },
        factions: { player: names.player[0], rival: names.rival[0] },
        faction: { key: factionKey(s), origin: s.faction_origin || factionKey(s), name: factionOf(s).name,
          tier: factionOf(s).tier, difficulty: factionOf(s).difficulty, bloc: factionOf(s).bloc, flag: flagNow(s),
          origin_name: FACTIONS[s.faction_origin || factionKey(s)].name },
        metrics: metricsView(s),
        score: { value: r(score, 1), grade: grade(score) },
        pressure: Object.fromEntries(Object.entries(s.pressure).map(([k, v]) => [k, r(v, 3)])),
        dice: pool,
        sections,
        odds_rules: ODDS_RULES,
        last_resolution: sv.last,
        feed: this.feed(12),
        plan: planView(s),
        relations: relView(s),
        heroes: heroView(s),
        weather: weatherView(s),
        war: warView(s, (sections.find((x) => x.key === 'MILITARY') || { boosted: 40 }).boosted),
        hero_dice: ensureHeroes(s).dice.map((d) => ({ ...d, name: heroInfo(s, d.hero) ? heroInfo(s, d.hero).name : d.hero,
          spec: heroInfo(s, d.hero) ? heroInfo(s, d.hero).spec : null })),
        backlog: backlogView(s),
      };
    }
  }

  BC.engine = {
    Rng, rngFor, START_YEAR, START_MONTH, END_YEAR, END_MONTH, TOTAL_MONTHS, LAST_TURN, NO_REPEAT_MONTHS,
    turnToYm, ymStr, turnOf, eraOfYear, ERA_INFO, SECTIONS, SECTION_INFO, ODDS_RULES, MIN_DICE, MAX_DICE,
    DEFAULT_DICE, MAX_FAST_SIM_MONTHS, sectionOdds, STATUS_LABELS, STRUCTURE_LABELS, SWANS, ANCHORS,
    FACTIONS, DEFAULT_FACTION, AGENDAS, FORKS, RIVAL_OPS, ACTORS, PATRONS, REL_EVENTS, HEROES, NAMES, heroBonus, effectText,
    histChance, driftLabel, PROVINCES, WEATHER,
    relView, planView, factionList, flagNow, initialState, rollPool, sectionBase, control, factions, resolveMonth, advisorAllocation,
    metricsView, grade, browserStorage, memoryStorage, Game, GameError,
  };
})(typeof window !== 'undefined' ? window : globalThis);
