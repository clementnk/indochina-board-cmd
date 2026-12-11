// INDOCHINA-2025 // BOARD_CMD — 05-app.js
// UI controller: tabs (Board / Backlog / Factions / Log / Stats), theater map, dice tray with hero D20s, sections,
// END TURN, the turn-start news popup, fast-sim, backlog, relations, heroes, event log, telemetry, new-game dialog.
// Runs entirely in the browser against BC.engine.Game (saved to localStorage); no server, no network.
(function (root) {
  'use strict';
  const BC = root.BC;
  const { Game } = BC.engine;
  const { esc, renderLegend, renderLineChart, renderBoardMap, flagSvg } = BC.charts;

  const $ = (id) => document.getElementById(id);
  const SECTION_ORDER = BC.engine.SECTIONS;
  const SHORT = { MILITARY: 'MIL', LOGISTICS: 'LOG', DIPLOMACY: 'DIP', COVERT: 'COV', ECONOMY: 'ECO' };
  const SHORT_III = { MILITARY: 'TECH', LOGISTICS: 'TRADE', DIPLOMACY: 'DIPL', COVERT: 'STAB', ECONOMY: 'GDP' };
  const TABS = ['board', 'backlog', 'relations', 'log', 'stats'];
  const TAB_KEY = 'boardcmd.ui.tab';

  const S = {
    game: null,
    view: null,
    chart: null,
    selected: null,     // die_id currently picked up (d6 or hero d20)
    range: '24',
    dirty: new Set(),   // tabs whose content must be re-rendered when shown
    busy: false,
    feedLimit: 24,
    tab: 'board',
  };

  // ---------------------------------------------------------------------------------------------- utils
  let toastTimer = null;
  function toast(msg, err = false) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.toggle('err', err);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), err ? 4200 : 2600);
  }
  function setBusy(on) {
    S.busy = on;
    document.body.classList.toggle('busy', on);
  }
  const fmt = (v, d = 1) => Number(v ?? 0).toFixed(d);
  const signed = (v, d = 0) => `${v > 0 ? '+' : ''}${fmt(v, d)}`;
  /** Run a game action; errors become toasts instead of breaking the page. */
  function act(fn) {
    try {
      return fn();
    } catch (err) {
      toast(err && err.message ? err.message : String(err), true);
      return null;
    }
  }
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  const store = {
    get(k) { try { return root.localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { root.localStorage.setItem(k, v); } catch { /* per-viewer convenience only */ } },
  };
  const secLabel = (key) => (S.view && S.view.clock.era === 'III' ? SHORT_III : SHORT)[key] || key;
  function initials(name) {
    const words = String(name).replace(/\(.*?\)/g, '').replace(/^The\s+/i, '').trim().split(/\s+/);
    return ((words[0] || '?')[0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
  }

  // ---------------------------------------------------------------------------------------------- header
  function renderHeader() {
    const v = S.view;
    const c = v.clock;
    $('stMonth').textContent = c.ym;
    $('stEra').textContent = c.label;
    $('stEra').title = `${c.title} (${c.span})`;
    $('stTurn').textContent = `${c.turn_number} / ${c.total_months}`;
    $('stControl').textContent = `${fmt(v.metrics.territorial_control)}%`;
    $('stEconomy').textContent = `${fmt(v.metrics.economic_vitality)}%`;
    $('stScore').textContent = `${fmt(v.score.value)} ${v.score.grade}`;
    const st = v.status;
    const line = st.line ? ` · ${st.line}th parallel` : '';
    const fin = v.game.finished && v.game.final
      ? ` · <b>CAMPAIGN COMPLETE — score ${esc(fmt(v.game.final.score))} (${esc(v.game.final.grade)})</b>` : '';
    const fx = v.faction;
    const origin = fx.origin !== fx.key ? ` (from ${fx.origin_name})` : '';
    $('statusLine').innerHTML = `<b>${esc(st.label)}</b> · ${esc(st.structure_label)}${esc(line)}`
      + ` · You: ${esc(v.factions.player)} [${esc(fx.name)}${esc(origin)}] vs ${esc(v.factions.rival)}${fin}`;
    $('statusFlag').innerHTML = flagSvg(fx.flag, { cls: 'flag flag-hdr' });
    const d = st.drift || 0;
    $('driftFill').style.width = `${Math.min(100, d)}%`;
    $('driftFill').className = d < st.drift_rails ? 'rails' : d < 40 ? 'drifting' : d < 70 ? 'off' : 'gone';
    $('driftVal').textContent = `${fmt(d, 0)}% · ${st.drift_label}`;
    document.querySelector('.drift-rails').style.left = `${st.drift_rails}%`;
    renderWeather();
    const saved = v.game.persistent ? 'saved in this browser' : 'not saved (storage blocked)';
    $('footGame').textContent = `game #${v.game.id} · seed ${v.game.seed} · ${fx.origin_name} · ${v.game.dice_count}d6 · ${saved}`;
    document.title = `${c.ym} · ${c.label} — BOARD_CMD`;
    if (v.game.save_warning) toast(v.game.save_warning, true);
  }

  // ---------------------------------------------------------------------------------------------- weather
  const REGION_NAME = { north: 'North', central: 'Center', south: 'South' };
  function renderWeather() {
    const wx = S.view.weather;
    const home = wx.regions[wx.home];
    const fx = Object.entries(wx.sec).filter(([, v]) => v).map(([k, v]) => `${secLabel(k)} ${signed(v)}%`).join(' · ') || 'no effect on your sections';
    $('wx').innerHTML = Object.entries(wx.regions).map(([reg, w]) => `<span class="wx-reg${reg === wx.home ? ' home' : ''}" title="${esc(w.note)}">`
      + `<span class="wx-ico" aria-hidden="true">${esc(w.icon)}</span><span class="wx-txt"><b>${esc(REGION_NAME[reg])}</b> ${esc(w.label)}</span></span>`).join('')
      + `<span class="wx-fx" title="${esc(home.note)}">${esc(fx)}</span>`;
  }

  // ---------------------------------------------------------------------------------------------- map
  function mapData() {
    const v = S.view;
    const era = v.clock.era;
    const threat = v.plan.intel.find((op) => op.months === 0) || null;
    return {
      north_share: v.metrics.north_share, era, structure: v.status.structure, line: v.status.line,
      player_bloc: v.status.player_bloc, us: v.status.us_intervention, power: v.status.power,
      rival_strength: v.metrics.rival_strength, maritime: v.metrics.maritime_security, sovereignty: v.status.sovereignty,
      flags: { north: 'drv', south: era === 'I' ? 'fra' : 'sov' }, threat, ym: v.clock.ym, status: v.status.label,
      drift: v.status.drift, provinces: v.war.provinces, weather: v.weather.regions,
    };
  }
  function renderMap() {
    renderBoardMap($('boardMap'), mapData());
  }

  // ---------------------------------------------------------------------------------------------- dice & sections
  function dieButton(d, { mini = false, inSection = false } = {}) {
    const pressed = S.selected === d.die_id;
    const label = inSection
      ? `Die ${d.value} committed to ${d.section}. Tap to return it to the pool.`
      : `Die ${d.value}. Tap to pick up, then tap a section.`;
    return `<button type="button" class="die v${d.value}${mini ? ' mini' : ''}" data-die="${esc(d.die_id)}"`
      + ` data-in="${inSection ? '1' : '0'}" aria-pressed="${pressed}" aria-label="${esc(label)}" title="${esc(d.die_id)}">`
      + `<span class="pip-glyph" aria-hidden="true">🎲</span>${d.value}</button>`;
  }
  /** A hero's D20: gold chip with the hero's initials. */
  function heroDieButton(d, { inSection = false } = {}) {
    const pressed = S.selected === d.die_id;
    const tag = d.value === 20 ? ' crit' : d.value === 1 ? ' exposed' : '';
    const label = `${d.name}'s D20 shows ${d.value}${d.value === 20 ? ' (cannot fail)' : d.value === 1 ? ' (exposed: no bonus, high risk)' : ''}. `
      + (inSection ? 'Tap to return it.' : `Specialty ${d.spec}. Tap to pick up, then tap a section.`);
    return `<button type="button" class="die d20${tag}${inSection ? ' mini' : ''}" data-die="${esc(d.die_id)}" data-in="${inSection ? '1' : '0'}"`
      + ` aria-pressed="${pressed}" aria-label="${esc(label)}" title="${esc(label)}">`
      + `<span class="d20-who" aria-hidden="true">${esc(initials(d.name))}</span>${d.value}<span class="d20-tag" aria-hidden="true">d20</span></button>`;
  }
  const freeDice = () => S.view.dice.filter((d) => !d.section)
    .sort((a, b) => b.value - a.value || (a.die_id < b.die_id ? -1 : 1));
  const freeHeroDice = () => S.view.hero_dice.filter((d) => !d.section);

  function renderTray() {
    const v = S.view;
    const free = freeDice();
    const heroes = freeHeroDice();
    const tray = $('tray');
    if (v.game.finished) tray.innerHTML = '<span class="tray-empty">Campaign complete. Start a NEW GAME to roll again.</span>';
    else if (!free.length && !heroes.length) tray.innerHTML = '<span class="tray-empty">All dice committed. Tap a committed die to return it.</span>';
    else tray.innerHTML = free.map((d) => dieButton(d)).join('') + heroes.map((d) => heroDieButton(d)).join('');
    const total = v.dice.reduce((a, d) => a + d.value, 0);
    $('trayMeta').textContent = `${v.clock.ym} · ${v.dice.length}d6 · Σ${total}${v.hero_dice.length ? ` · ${v.hero_dice.length} hero d20` : ''}`;
    $('trayHint').textContent = S.selected
      ? 'Die picked up: tap a section to commit it (or tap the die again to put it down).'
      : 'Tap a die, then tap a section. Gold D20s are your heroes: they work in any section (best in their own, see below).';
  }

  function renderHeroStrip() {
    const hv = S.view.heroes;
    const bloc = S.view.status.player_bloc;
    if (!hv.active.length) {
      $('heroes').innerHTML = '<p class="hint">No heroes serve you right now. They join on their historical dates (up to 3 at a time).</p>';
      return;
    }
    $('heroes').innerHTML = hv.active.map((h) => {
      const die = h.die;
      const where = die && die.section ? `on ${secLabel(die.section)} (+${h.bonus}%)` : 'in reserve';
      return `<div class="hero-chip bloc-${esc(bloc)}" title="${esc(h.bio)}">`
        + `<span class="token" aria-hidden="true">${esc(initials(h.name))}<i class="tok-g">${h.gender === 'f' ? '♀' : '♂'}</i>${h.origin === 'foreign' ? '<i class="tok-o">🌐</i>' : ''}</span>`
        + `<span class="hero-txt"><b>${esc(h.name)} <i class="kind kind-${esc(h.kind)}">${h.kind === 'rising' ? 'RISING FIGURE' : 'HISTORICAL'}</i></b>`
        + `<span>${esc(h.role)}${h.origin === 'foreign' ? ` · from ${esc(h.nation)}` : ''}</span>`
        + `<span class="hero-use">${heroUse(h)}</span>`
        + `<span class="hero-st">d20 ${die ? die.value : '—'} · ${esc(where)} · risk ${fmt(h.risk)}%/mo</span>`
        + `<span class="hero-fight">${h.fits_battle ? 'Fighter: usually goes to the front' : `Not a fighter: joins battles only when brave (courage ${Math.round(100 * (h.brave || 0))}%)`}</span>`
        + heroBattleToggle(h) + '</span></div>';
    }).join('');
  }

  function heroBattleToggle(h) {
    return `<span class="hero-bt" role="group" aria-label="${esc(h.name)} in battle">`
      + `<button type="button" class="btn btn-small hb-btn" data-hero="${esc(h.key)}" data-on="1" aria-pressed="${!h.keep_safe}">⚔ MAY FIGHT</button>`
      + `<button type="button" class="btn btn-small hb-btn" data-hero="${esc(h.key)}" data-on="0" aria-pressed="${h.keep_safe}">🛡 KEEP SAFE</button></span>`;
  }
  function heroBattleToggled(key, on) {
    const v = act(() => S.game.setHeroBattle(key, on));
    if (v) applyView(v, { full: false });
  }
  /** How a hero's die works this month, in one line: any section, the specialty bonus, the special rolls. */
  function heroUse(h) {
    const v = h.die ? h.die.value : null;
    const sec = S.view.sections.find((x) => x.key === h.spec);
    const spec = `<b>${esc(sec ? sec.label : h.spec)}</b>`;
    if (v === null) return `Die usable in <b>any section</b>; best in ${spec} (+5%).`;
    if (v === 1) return `Rolled a 1: no bonus anywhere and a high risk if committed. Keep in reserve.`;
    const any = Math.floor(v / 2);
    const sure = v === 20 ? ' A 20: the section it joins <b>cannot fail</b>.' : '';
    return `Die usable in <b>any section</b>: +${any}% anywhere, <b>+${any + 5}%</b> in ${spec}.${sure}`;
  }

  /** Badges on a section: an enemy operation to counter (this month or soon), and open objectives it serves. */
  function sectionBadges(key) {
    const plan = S.view.plan;
    const out = [];
    let threat = false;
    for (const op of plan.intel) {
      if (op.counter !== key) continue;
      if (op.months === 0) {
        threat = true;
        out.push(`<span class="chip chip-threat">⚠ ${esc(op.name)}: THIS MONTH</span>`);
      } else out.push(`<span class="chip chip-intel">${esc(op.name)} in ${op.months} mo</span>`);
    }
    for (const ob of plan.objectives) {
      if (ob.goals.some((g) => g.section === key && !g.met)) out.push(`<span class="chip chip-orders">★ ${esc(ob.title)}</span>`);
    }
    return { html: out.join(''), threat };
  }

  /** Envoy target picker shown inside the DIPLOMACY card: AUTO (default) or one faction / patron. */
  function envoyPicker() {
    const rel = S.view.relations;
    if (!rel.rows.length) return '';
    const autoName = rel.auto && rel.target_name ? ` (now: ${rel.target_name})` : '';
    const opts = [`<option value="auto"${rel.auto ? ' selected' : ''}>AUTO${esc(autoName)}</option>`]
      .concat(rel.rows.map((x) => `<option value="${esc(x.key)}"${!rel.auto && rel.envoy === x.key ? ' selected' : ''}>`
        + `${esc(x.name)} · ${esc(x.status)} ${signed(x.score)}</option>`));
    return '<label class="sec-envoy"><span>Envoys →</span>'
      + `<select class="input envoy-sel" aria-label="Envoy target for DIPLOMACY dice">${opts.join('')}</select></label>`;
  }

  function renderSections() {
    const v = S.view;
    $('sections').innerHTML = v.sections.map((sec) => {
      const mine = sec.dice.slice().sort((a, b) => b.value - a.value);
      const heroes = sec.hero_dice.map((d) => ({ ...d, ...(v.hero_dice.find((h) => h.die_id === d.die_id) || {}) }));
      const up = sec.boosted > sec.base;
      const extras = [];
      if (sec.synergy) extras.push(`+${sec.synergy}% synergy`);
      if (sec.hero_bonus) extras.push(`+${sec.hero_bonus}% hero`);
      if (sec.weather) extras.push(`${S.view.weather.regions[S.view.weather.home].icon} ${signed(sec.weather)}% weather`);
      if (sec.capped) extras.push('capped');
      const syn = extras.length ? `<span class="sec-syn">${extras.join(' · ')}</span>` : '';
      const sure = sec.sure ? '<span class="chip chip-sure">HERO 20: CANNOT FAIL</span>' : '';
      const aria = `${sec.label}: ${sec.title}. Base ${sec.base}%, now ${sec.boosted}%. `
        + (S.selected ? 'Commit picked-up die here.' : 'Commit your highest free die here.');
      const badges = sectionBadges(sec.key);
      return `<div class="sec${mine.length || heroes.length ? ' has-dice' : ''}${S.selected ? ' armed' : ''}${badges.threat ? ' threat' : ''}" data-sec="${esc(sec.key)}">`
        + `<button type="button" class="sec-hit" data-sec="${esc(sec.key)}" aria-label="${esc(aria)}">`
        + `<span class="sec-icon" aria-hidden="true">${esc(sec.icon)}</span>`
        + `<span><span class="sec-name">${esc(sec.label)}</span><span class="sec-sub">${esc(sec.title)}</span></span>`
        + `<span class="sec-odds">Base ${sec.base}% →<b class="${up ? 'up' : ''}">${sec.boosted}%</b></span>`
        + '</button>'
        + `<div class="sec-bar" aria-hidden="true"><i class="boost" style="width:${sec.boosted}%"></i><i style="width:${sec.base}%"></i></div>`
        + (badges.html || sure ? `<div class="sec-badges">${badges.html}${sure}</div>` : '')
        + (sec.key === 'DIPLOMACY' ? envoyPicker() : '')
        + `<div class="sec-dice">${mine.map((d) => dieButton(d, { mini: true, inSection: true })).join('')}`
        + `${heroes.map((d) => heroDieButton(d, { inSection: true })).join('')}${syn}</div>`
        + '</div>';
    }).join('');
    $('sections').setAttribute('aria-label', v.clock.era === 'III' ? 'Development sectors' : 'Theater sections');
  }

  function renderEndbar() {
    const v = S.view;
    const used = v.dice.filter((d) => d.section);
    const pips = used.reduce((a, d) => a + d.value, 0);
    const reserve = v.dice.length - used.length;
    const relief = (reserve * v.odds_rules.reserve.exhaustion).toFixed(2);
    const heroes = v.hero_dice.filter((d) => d.section).length;
    $('endbarInfo').textContent = v.game.finished
      ? 'Campaign complete (2025-12 resolved).'
      : `${used.length} dice committed (${pips} pips)${heroes ? ` + ${heroes} hero` : ''} · ${reserve} in reserve (−${relief} exhaustion)`;
    $('btnEnd').disabled = v.game.finished;
    $('btnEnd').textContent = v.game.finished ? '[ CAMPAIGN COMPLETE ]' : '[ END TURN → NEXT MONTH ]';
    for (const id of ['btnSimQ', 'btnSimY', 'btnAutoPlace', 'btnClear']) $(id).disabled = v.game.finished;
  }

  function renderBoard() {
    renderTray();
    renderHeroStrip();
    renderSections();
    renderCommand();
    renderEndbar();
    renderBacklogBadge();
  }

  // ---------------------------------------------------------------------------------------------- command (war)
  const GAUGES = [['men', 'MEN', 'MILITARY'], ['arms', 'ARMS', 'ECONOMY'], ['supply', 'SUPPLY', 'LOGISTICS'], ['support', 'SUPPORT', 'DIPLOMACY']];
  function renderCommand() {
    const w = S.view.war;
    const F = w.forces;
    $('forces').innerHTML = GAUGES.map(([k, label, sec]) => {
      const v = F[k];
      const cls = v < 20 ? 'crit' : v < 40 ? 'low' : '';
      return `<div class="gauge ${cls}" title="${esc(label)} is refilled by dice on ${esc(sec)}; battles and upkeep drain it">`
        + `<span class="g-name">${esc(label)}</span><span class="g-bar"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span>`
        + `<span class="g-val">${fmt(v, 0)}</span><span class="g-src">+ ${esc(secLabel(sec))} dice</span></div>`;
    }).join('');
    const o = w.order;
    const list = o.mode === 'attack' ? w.targets.attack : o.mode === 'defend' ? w.targets.defend : [];
    const label = (k) => (w.provinces.find((p) => p.key === k) || { label: k }).label;
    const opts = (o.mode === 'defend' ? [`<option value=""${!o.target ? ' selected' : ''}>Auto: most threatened (${esc(label(w.threatened))})</option>`] : [])
      .concat(list.map((k) => `<option value="${esc(k)}"${o.target === k ? ' selected' : ''}>${esc(label(k))}</option>`));
    const est = w.estimate;
    const ratioCls = est.ratio >= 1.2 ? 'up' : est.ratio < 0.9 ? 'down' : '';
    const seg = ['attack', 'defend', 'hold'].map((m) => `<button type="button" class="btn btn-small order-btn" data-order="${m}" aria-pressed="${o.mode === m}">`
      + `${m === 'attack' ? '⚔ ATTACK' : m === 'defend' ? '🛡 DEFEND' : '⏸ HOLD'}</button>`).join('');
    $('orders').innerHTML = `<div class="order-seg" role="group" aria-label="This month's order">${seg}</div>`
      + (o.mode !== 'hold' ? `<label class="order-target"><span>${o.mode === 'attack' ? 'Attack' : 'Defend'}</span>`
        + `<select class="input order-sel" aria-label="Target province">${opts.join('') || '<option value="">No valid target</option>'}</select></label>` : '')
      + `<p class="order-est">Your strength ~<b>${fmt(est.me, 0)}</b> vs enemy ~<b>${fmt(est.them, 0)}</b> `
      + `<span class="ratio ${ratioCls}">×${fmt(est.ratio, 2)}</span> · MILITARY % multiplies it; MEN, ARMS and SUPPLY feed it.</p>`;
    const rec = w.record;
    $('cmdMeta').textContent = `battles ${rec.fought} · ${rec.won}W ${rec.lost}L ${rec.drawn}D`;
    $('requests').innerHTML = w.requests.length
      ? `<h3 class="plan-head">ALLY REQUESTS</h3>${w.requests.map(requestRow).join('')}` : '';
  }
  function requestRow(q) {
    const head = `${flagSvg(q.flag, { cls: 'flag flag-rel', label: false })}<span class="rq-text">${esc(q.text)}`
      + `<span class="rq-due">${q.status === 'accepted' ? 'ACCEPTED: you fight beside them when the month ends' : `answer by ${esc(q.due_ym)}`}</span></span>`;
    const btns = q.status === 'open'
      ? `<div class="rq-btns"><button type="button" class="btn btn-small rq-btn" data-req="${esc(q.id)}" data-accept="1">ACCEPT${q.type === 'supply' ? ' (−12 SUPPLY)' : ''}</button>`
        + `<button type="button" class="btn btn-small rq-btn" data-req="${esc(q.id)}" data-accept="0">DECLINE</button></div>` : '';
    return `<div class="rq-row">${head}${btns}</div>`;
  }
  function orderChanged(mode, target) {
    const v = act(() => S.game.setOrder(mode, target || null));
    if (v) applyView(v, { full: false });
  }
  function requestAnswered(id, accept) {
    const v = act(() => S.game.answerRequest(id, accept));
    if (v) { applyView(v, { full: false }); toast(accept ? 'Request accepted.' : 'Request declined (relations −6).'); }
  }
  function supportToggled(actor, on) {
    const v = act(() => S.game.setSupport(actor, on));
    if (v) applyView(v, { full: false });
  }

  // ---------------------------------------------------------------------------------------------- backlog
  const BACKLOG_ICON = { enemy_op: '⚔', objective: '★', decision: '⑂', relation: '🤝', hero: '👤', era: '⌛', request: '✉' };
  const BACKLOG_KIND = { enemy_op: 'ENEMY OPERATION', objective: 'ORDERS', decision: 'DECISION POINT', relation: 'RELATIONS',
    hero: 'HERO', era: 'TIMELINE', request: 'ALLY REQUEST' };
  function goalRow(g) {
    return `<li class="goal${g.met ? ' met' : ''}"><span>${esc(g.label)} ${esc(g.op)} ${esc(g.target)}</span>`
      + `<span class="goal-now">now ${fmt(g.now)}${g.met ? ' ✓' : ''}</span></li>`;
  }
  function renderBacklogBadge() {
    const urgent = S.view.backlog.filter((x) => x.months <= 1 && x.kind !== 'era').length;
    const badge = $('backlogBadge');
    badge.hidden = !urgent;
    badge.textContent = String(urgent);
  }
  function renderBacklog() {
    const items = S.view.backlog;
    const rec = S.view.plan.record;
    $('backlogMeta').textContent = `${items.length} open · orders ${rec.met}✓ ${rec.failed}✗ · ops ${rec.repelled} held ${rec.lost} lost · ${rec.off} off-road`
      + (S.view.plan.off_path ? ' · OFF THE HISTORICAL PATH' : '');
    if (!items.length) {
      $('backlog').innerHTML = '<p class="hint">Nothing pending. Intel arrives about 3 months before an enemy operation.</p>';
      return;
    }
    $('backlog').innerHTML = items.map((x) => {
      const when = x.months === 0 ? 'THIS MONTH' : `${x.months} MO · ${x.due}`;
      const goals = x.goals ? `<ul class="goals">${x.goals.map(goalRow).join('')}</ul>` : '';
      const stance = x.kind === 'decision'
        ? '<div class="stance" role="group" aria-label="How to play this decision point">'
          + `<button type="button" class="btn btn-small stance-btn" data-fork="${esc(x.key)}" data-stance="off" aria-pressed="${x.stance === 'off'}">GO OFF-ROAD: ${esc(x.off)}</button>`
          + `<button type="button" class="btn btn-small stance-btn" data-fork="${esc(x.key)}" data-stance="hist" aria-pressed="${x.stance === 'hist'}">FOLLOW HISTORY: ${esc(x.hist)}</button></div>`
        : '';
      const reqBtns = x.kind === 'request' && !x.accepted
        ? `<div class="rq-btns"><button type="button" class="btn btn-small rq-btn" data-req="${esc(x.id)}" data-accept="1">ACCEPT${x.type === 'supply' ? ' (−12 SUPPLY)' : ''}</button>`
          + `<button type="button" class="btn btn-small rq-btn" data-req="${esc(x.id)}" data-accept="0">DECLINE</button></div>` : '';
      const tags = [x.adapted ? '<span class="chip chip-adapt">ADAPTED</span>' : '',
        x.kind === 'decision' && x.able ? '<span class="chip chip-ok">REQUIREMENTS MET</span>' : ''].join('');
      return `<article class="bl-item kind-${esc(x.kind)}${x.months === 0 ? ' due-now' : x.months <= 2 ? ' due-soon' : ''}">`
        + `<div class="bl-top"><span class="bl-kind"><span aria-hidden="true">${BACKLOG_ICON[x.kind] || '•'}</span> ${esc(BACKLOG_KIND[x.kind] || x.kind)}</span>`
        + `<span class="bl-when">${esc(when)}</span></div>`
        + `<h3 class="bl-title">${esc(x.title)} ${tags}</h3>`
        + `<p class="bl-what">${esc(x.what)}</p>${goals}`
        + (x.fail ? `<p class="bl-fail">${esc(x.fail)}</p>` : '')
        + `${stance}${reqBtns}</article>`;
    }).join('');
  }
  function stanceTapped(fork, stance) {
    const v = act(() => S.game.setStance(fork, stance));
    if (v) applyView(v, { full: false });
  }

  // ---------------------------------------------------------------------------------------------- relations & heroes
  function relBar(score) {
    const v = Math.max(-100, Math.min(100, score));
    const left = v >= 0 ? 50 : 50 + v / 2;
    return `<span class="rel-bar" aria-hidden="true"><i class="${v >= 0 ? 'pos' : 'neg'}" style="left:${left}%;width:${Math.abs(v) / 2}%"></i></span>`;
  }
  function renderRelations() {
    const rel = S.view.relations;
    const last = rel.last ? ` · last envoys ${signed(rel.last.delta, 1)}` : '';
    $('relMeta').textContent = rel.target_name ? `envoys → ${rel.auto ? 'AUTO: ' : ''}${rel.target_name}${last}` : '—';
    if (!rel.rows.length) {
      $('rel').innerHTML = '<p class="hint">No other factions or patrons are active right now.</p>';
      return;
    }
    const tag = (x) => [
      x.envoy ? '<span class="chip chip-orders">ENVOYS</span>' : '',
      x.switched ? `<span class="chip chip-adapt">${x.natural === 'player' ? 'DEFECTED' : 'WON OVER'}</span>` : '',
      x.at_risk ? '<span class="chip chip-threat">AT RISK</span>' : '',
      x.winnable ? '<span class="chip chip-intel">WINNABLE</span>' : '',
    ].join('');
    const row = (x) => `<div class="rel-row side-${esc(x.side)}">`
      + `${flagSvg(x.flag, { cls: 'flag flag-rel', label: false })}`
      + `<span class="rel-name">${esc(x.name)}<span class="rel-kind">${x.kind === 'patron' ? 'patron' : x.minor ? 'minor faction' : 'major faction'}</span></span>`
      + `<span class="rel-status st-${esc(x.status.replace(' ', '-').toLowerCase())}">${esc(x.status)}</span>`
      + `${relBar(x.score)}<span class="rel-score">${signed(x.score)}</span>`
      + `<span class="rel-tags">${tag(x)}</span>`
      + (x.kind === 'faction' ? `<span class="rel-support" role="group" aria-label="Your stance toward ${esc(x.name)}">`
        + `<button type="button" class="btn btn-small sup-btn" data-actor="${esc(x.key)}" data-on="1" aria-pressed="${Boolean(S.view.war.support[x.key])}">SUPPORT</button>`
        + `<button type="button" class="btn btn-small sup-btn" data-actor="${esc(x.key)}" data-on="0" aria-pressed="${!S.view.war.support[x.key]}">IGNORE</button></span>` : '')
      + '</div>';
    const mine = rel.rows.filter((x) => x.side === 'player');
    const theirs = rel.rows.filter((x) => x.side !== 'player');
    const group = (t, list) => (list.length ? `<h3 class="plan-head">${t}</h3>${list.map(row).join('')}` : '');
    $('rel').innerHTML = group('YOUR SIDE', mine) + group('ENEMY SIDE', theirs)
      + '<p class="plan-recent">DIPLOMACY dice send envoys (pick the target in the DIPLOMACY card). Successful ECONOMY dice pay allied militias. '
      + 'SUPPORT a faction to send it supplies every month (1.5 SUPPLY): relations rise and it fights harder beside you. '
      + 'Factions AT WAR with you join the enemy in battles. A minor faction below −20 defects; an enemy one above +20 joins you.</p>';
  }
  function envoyChanged(target) {
    const v = act(() => S.game.setEnvoy(target));
    if (v) applyView(v, { full: false });
  }
  function renderHeroRoster() {
    const hv = S.view.heroes;
    $('heroMeta').textContent = `${hv.active.length} / ${hv.cap} serving · ${hv.gone.filter((h) => h.status === 'lost').length} lost`;
    const card = (h) => `<div class="hero-card st-${esc(h.status)}">`
      + `<span class="token big" aria-hidden="true">${esc(initials(h.name))}<i class="tok-g">${h.gender === 'f' ? '♀' : '♂'}</i>${h.origin === 'foreign' ? '<i class="tok-o">🌐</i>' : ''}</span>`
      + `<div class="hero-body"><b>${esc(h.name)} <i class="kind kind-${esc(h.kind)}">${h.kind === 'rising' ? 'RISING FIGURE' : 'HISTORICAL'}</i></b>`
      + `<span class="hero-role">${esc(h.role)}${h.origin === 'foreign' ? ` · from ${esc(h.nation)}` : ''}</span>`
      + `<span class="hero-meta">Best section ${esc(h.spec)} · ${h.status === 'active' ? `serving since ${esc(h.joined)}, until ${esc(h.until)} · risk ${fmt(h.risk)}%/mo` : h.status === 'lost' ? `LOST ${esc(h.left)}: ${esc(h.fate)}` : `left ${esc(h.left)}`}</span>`
      + `<span class="hero-bio">${esc(h.bio)}</span>`
      + (h.status === 'active' ? `<span class="hero-fight">${h.fits_battle ? 'Fighter' : 'Non-fighter'} · courage ${Math.round(100 * (h.brave || 0))}%</span>${heroBattleToggle(h)}` : '')
      + '</div></div>';
    $('heroRoster').innerHTML = (hv.active.length ? `<h3 class="plan-head">SERVING</h3>${hv.active.map(card).join('')}` : '<p class="hint">No heroes serving right now.</p>')
      + (hv.gone.length ? `<h3 class="plan-head">GONE</h3>${hv.gone.slice().reverse().map(card).join('')}` : '')
      + '<div class="hero-help"><b>How hero dice work</b><ul>'
      + '<li>Each serving hero rolls a gold <b>D20</b> every month. Tap it, then tap <b>any section</b> to commit it, like a normal die.</li>'
      + '<li>It adds <b>+1% per 2 points</b> to that section, plus <b>+5%</b> in the hero\'s best section (MILITARY, LOGISTICS, DIPLOMACY, COVERT or ECONOMY).</li>'
      + '<li>A <b>20</b> means the section cannot fail. A <b>1</b> gives nothing and exposes the hero.</li>'
      + '<li>Committed heroes can be killed, captured or fall from grace (about 1.5% a month in wartime MILITARY/COVERT, far more on a 1). Heroes left in reserve are almost safe.</li>'
      + '<li><b>Heroes in battle.</b> When a battle is fought, fighters (MILITARY/COVERT specialists, field and covert people) usually go to the front; '
      + 'others only if they are brave. Each hero at the front makes your side much stronger (+18% for a fighter, +8% otherwise), '
      + 'but may be killed, wounded or captured, more likely in a defeat or a long fight. Set a hero to KEEP SAFE to keep them out of combat.</li>'
      + '<li>Up to 3 serve at once. <b>Who serves is dynamic.</b> Historical figures appear around their real dates only while your war stays close to history; '
      + 'the further it drifts (see HISTORY DRIFT at the top), the rarer they get. Otherwise new people rise: a random name, sex, role, specialty and career, '
      + 'local or foreign. A brilliant (critical) success or a faction you win over can bring someone forward.</li></ul></div>';
  }

  // ---------------------------------------------------------------------------------------------- log
  function renderResults() {
    const res = S.view.last_resolution;
    const el = $('results');
    if (!res) {
      el.innerHTML = '<div class="res empty">No month resolved yet. Commit dice and END TURN.</div>';
      return;
    }
    el.innerHTML = resultsStrip(res);
  }
  function resultsStrip(res) {
    const names = res.era === 'III' ? SHORT_III : SHORT;
    return res.results.map((x) => {
      const tag = x.critical ? 'CRIT' : x.fumble ? 'FUMBLE' : x.success ? 'OK' : 'FAIL';
      const title = `${x.section}: odds ${x.odds}% (base ${x.base}%, ${x.pips} pips${x.hero ? `, +${x.hero}% hero` : ''}), roll ${x.roll} → ${tag}`;
      return `<div class="res ${x.success ? 'ok' : 'ko'}" title="${esc(title)}">`
        + `<b>${esc(names[x.section] || x.section)}</b><span class="mark" aria-hidden="true">${x.success ? '✓' : '✗'}</span>`
        + `<span>${x.odds}%</span><span class="sr-only">${esc(title)}</span></div>`;
    }).join('');
  }
  function tagFor(item) {
    if (item.kind === 'OUTCOME') {
      const ok = item.success !== false;
      return `<span class="tag outcome ${ok ? 'ok' : 'ko'}">[OUTCOME ${ok ? '✓' : '✗'}]</span>`;
    }
    if (item.kind === 'BLACK SWAN') return '<span class="tag swan">[BLACK SWAN]</span>';
    if (item.kind === 'BRIEFING') return '<span class="tag brief">[BRIEFING]</span>';
    if (item.kind === 'INTEL') return '<span class="tag intel">[INTEL]</span>';
    return '<span class="tag event">[EVENT]</span>';
  }
  function renderFeed() {
    const items = S.game.feed(S.feedLimit);
    const groups = [];
    for (const it of items) {
      const g = groups[groups.length - 1];
      if (g && g.turn === it.turn) g.items.push(it);
      else groups.push({ turn: it.turn, ym: it.ym, items: [it] });
    }
    $('feed').innerHTML = groups.map((g, gi) => {
      const head = g.turn < 0 ? `BRIEFING · ${g.ym}` : `${g.ym} · RESOLVED${gi === 0 ? ' · LATEST' : ''}`;
      return `<article class="month${gi === 0 ? ' latest' : ''}"><h3 class="month-head">${esc(head)}</h3>${
        g.items.map((it) => `<p class="ann">${tagFor(it)}<span class="ann-text">${esc(it.text)}</span></p>`).join('')
      }</article>`;
    }).join('') || '<p class="hint">No dispatches yet.</p>';
    $('btnMore').disabled = items.length < S.feedLimit;
  }

  // ---------------------------------------------------------------------------------------------- stats
  function renderMetrics() {
    const m = S.view.metrics;
    const era3 = S.view.clock.era === 'III';
    const row = (name, val, warn = false) => `<div class="metric${warn ? ' warn' : ''}"><span class="name">${esc(name)}</span>`
      + `<span class="val">${fmt(val)}</span><span class="bar"><i style="width:${Math.max(0, Math.min(100, val))}%"></i></span></div>`;
    const war = [
      row('Territorial control', m.territorial_control), row('Logistics index', m.logistics_index),
      row('Diplomatic clout', m.diplomatic_clout), row('Economic vitality', m.economic_vitality),
      row('War exhaustion', m.war_exhaustion, m.war_exhaustion >= 60), row('Volatility', m.volatility, m.volatility >= 60),
      row('Intel edge', m.intel_edge), row('Rival strength', m.rival_strength),
    ];
    const dev = [
      row('GDP index', m.gdp_index), row('Trade & supply chains', m.trade_supply_chains),
      row('Maritime security', m.maritime_security), row('Domestic stability', m.domestic_stability),
      row('Tech & infrastructure', m.tech_infrastructure), row('Conflict intensity', m.intensity, m.intensity >= 60),
    ];
    const sepA = `<div class="metric-sep">${era3 ? 'DEVELOPMENT (ERA III FOCUS)' : 'THEATER'}</div>`;
    const sepB = `<div class="metric-sep">${era3 ? 'THEATER' : 'DEVELOPMENT'}</div>`;
    $('metrics').innerHTML = era3 ? sepA + dev.join('') + sepB + war.join('') : sepA + war.join('') + sepB + dev.join('');
    const p = S.view.pressure;
    $('metricsMeta').textContent = `ceasefire ${fmt(p.ceasefire, 2)} · neutrality ${fmt(p.neutrality, 2)} · drawdown ${fmt(p.drawdown, 2)}`;
  }
  function drawCharts() {
    if (!S.view || S.tab !== 'stats') return;
    S.chart = S.chart || S.game.charts();
    renderLegend($('chartLegend'), S.chart.series);
    renderLineChart($('lineChart'), $('chartTip'), S.chart, { range: S.range });
  }

  // ---------------------------------------------------------------------------------------------- tabs
  function showTab(name, { focus = false } = {}) {
    if (!TABS.includes(name)) name = 'board';
    S.tab = name;
    for (const t of TABS) {
      const pane = $(`pane${t[0].toUpperCase()}${t.slice(1)}`);
      const btn = $(`tab${t[0].toUpperCase()}${t.slice(1)}`);
      pane.hidden = t !== name;
      btn.setAttribute('aria-selected', String(t === name));
      btn.tabIndex = t === name ? 0 : -1;
      if (t === name && focus) btn.focus();
    }
    store.set(TAB_KEY, name);
    renderTabContent(name);
  }
  /** Hidden tabs are rendered only when shown (and only if something changed since). */
  function renderTabContent(name) {
    if (!S.view || !S.dirty.has(name)) return;
    S.dirty.delete(name);
    if (name === 'board') renderMap();
    else if (name === 'backlog') renderBacklog();
    else if (name === 'relations') { renderRelations(); renderHeroRoster(); }
    else if (name === 'log') { renderResults(); renderFeed(); }
    else if (name === 'stats') { renderMetrics(); drawCharts(); }
  }

  // ---------------------------------------------------------------------------------------------- turn-start news
  const KICK_CLASS = [
    [/^ENEMY OP SUCCEEDS|^OBJECTIVE FAILED|^DEFECTION|^HERO LOST|^REQUEST IGNORED/, 'bad'],
    [/^REQUEST|^SUPPORT|^ORDERS/, 'rel'],
    [/^ENEMY OP REPELLED|^OBJECTIVE MET|^WON OVER/, 'good'],
    [/^HERO/, 'hero'],
    [/^OFF-ROAD|^HISTORY HOLDS/, 'fork'],
    [/^INTEL|^NEW ORDERS/, 'intel'],
    [/^RELATIONS/, 'rel'],
  ];
  /** One dispatch → one or more news cards ({kicker, text, cls}). INTEL dispatches carry several notes. */
  function cardsFor(a) {
    if (a.kind === 'INTEL') {
      // battles get their own animated cards; drop their one-line summaries here
      return a.text.split(' ▸ ').filter((piece) => !/^BATTLE:/.test(piece)).map((piece) => {
        const m = piece.match(/^([A-Z][A-Z -]+):\s*(.*)$/);
        const kicker = m ? m[1] : 'INTEL';
        const cls = (KICK_CLASS.find(([re]) => re.test(kicker)) || [null, 'intel'])[1];
        return { kicker, text: m ? m[2] : piece, cls };
      });
    }
    if (a.kind === 'OUTCOME') {
      return [{ kicker: `${a.section ? secLabel(a.section) : 'FRONT'} · ${a.success === false ? 'SETBACK' : 'SUCCESS'}`, text: a.text,
        cls: a.success === false ? 'bad' : 'good' }];
    }
    if (a.kind === 'BLACK SWAN') return [{ kicker: 'BLACK SWAN', text: a.text, cls: 'swan' }];
    if (a.kind === 'BRIEFING') {
      const m = a.text.match(/^(HERO JOINS):\s*(.*)$/);
      return [{ kicker: m ? m[1] : 'BRIEFING', text: m ? m[2] : a.text, cls: m ? 'hero' : 'brief' }];
    }
    const cat = a.category === 'status' ? 'STATUS CHANGE' : a.category === 'anchor' ? 'HISTORY' : a.category === 'final' ? 'CAMPAIGN END' : 'REPORT';
    return [{ kicker: cat, text: a.text, cls: a.category === 'status' ? 'status' : 'history' }];
  }
  function newsCard(c) {
    if (c.battle) return battleCard(c.battle);
    return `<article class="ncard ncard-${esc(c.cls)}"><span class="ncard-kick">${esc(c.kicker)}</span><p class="ncard-text">${esc(c.text)}</p></article>`;
  }
  /** A battle card: both sides with their allies, two strength bars, a timed log that plays out, and the result. */
  function battleCard(b) {
    const allies = (list) => (list.length ? `<span class="bt-allies">with ${list.map((x) => esc(x.name)).join(', ')}</span>` : '');
    const verb = b.attacker === 'player' ? 'You attack' : 'The enemy attacks';
    return `<article class="ncard ncard-battle" data-battle="1">`
      + `<span class="ncard-kick">BATTLE · ${esc(b.label)}</span><h4 class="bt-title">${esc(b.title)}</h4>`
      + `<p class="bt-sub">${esc(verb)} · ${b.rounds} rounds · ${esc(b.weather.icon)} ${esc(b.weather.label)}</p>`
      + (b.heroes.length ? `<p class="bt-heroes">${b.heroes.map((h) => `<span class="bt-hero${h.fate ? ' fallen' : ''}">⭐ ${esc(h.name)}${h.fate ? ` · ${esc(h.fate.toUpperCase())}` : ''}</span>`).join('')}</p>` : '')
      + `<div class="bt-sides"><div class="bt-side me">${flagSvg(b.sides.me.flag, { cls: 'flag', label: false })}<b>${esc(b.sides.me.name)}</b>${allies(b.sides.me.allies)}</div>`
      + `<div class="bt-side them"><b>${esc(b.sides.them.name)}</b>${allies(b.sides.them.allies)}</div></div>`
      + '<div class="bt-bars"><div class="bt-bar me"><i style="width:100%"></i><span>100%</span></div>'
      + '<div class="bt-bar them"><i style="width:100%"></i><span>100%</span></div></div>'
      + `<ol class="bt-log">${b.log.map((l) => `<li class="${l.hero ? 'lg-hero' : l.weather ? 'lg-wx' : ''}" data-me="${l.me}" data-them="${l.them}"><time>${esc(l.t)}</time> ${esc(l.text)}</li>`).join('')}</ol>`
      + `<div class="bt-result res-${esc(b.result)}">${b.result === 'won' ? 'VICTORY' : b.result === 'lost' ? 'DEFEAT' : 'STALEMATE'}</div>`
      + '</article>';
  }
  // Staged reveal: cards appear one by one; a battle plays its log line by line. SKIP shows everything at once.
  const REVEAL_CARD_MS = 750;
  const REVEAL_LOG_MS = 520;
  let revealTimer = null;
  function setBattleStep(card, i) {
    const items = card.querySelectorAll('.bt-log li');
    const li = items[i];
    li.classList.add('shown');
    const me = Number(li.dataset.me), them = Number(li.dataset.them);
    const bars = card.querySelectorAll('.bt-bar');
    bars[0].querySelector('i').style.width = `${me}%`;
    bars[0].querySelector('span').textContent = `${me}%`;
    bars[1].querySelector('i').style.width = `${them}%`;
    bars[1].querySelector('span').textContent = `${them}%`;
    if (i === items.length - 1) card.querySelector('.bt-result').classList.add('shown');
  }
  function revealAll() {
    clearTimeout(revealTimer);
    for (const c of $('newsBody').querySelectorAll('.ncard, .news-due')) {
      c.classList.add('shown');
      if (c.dataset.battle) { const n = c.querySelectorAll('.bt-log li').length; for (let i = 0; i < n; i++) setBattleStep(c, i); }
    }
    finishReveal();
  }
  function finishReveal() {
    S.revealing = false;
    $('btnNewsClose').textContent = '[ TO THE BOARD ]';
  }
  function startReveal() {
    const items = Array.from($('newsBody').querySelectorAll('.ncard, .news-due'));
    if (!items.length || matchMedia('(prefers-reduced-motion: reduce)').matches) { revealAll(); return; }
    S.revealing = true;
    $('btnNewsClose').textContent = '[ SKIP ▸▸ ]';
    let idx = 0;
    const next = () => {
      if (idx >= items.length) { finishReveal(); return; }
      const el = items[idx++];
      el.classList.add('shown');
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      if (el.dataset.battle) {
        const n = el.querySelectorAll('.bt-log li').length;
        let i = 0;
        const step = () => {
          if (i >= n) { revealTimer = setTimeout(next, REVEAL_CARD_MS); return; }
          setBattleStep(el, i++);
          revealTimer = setTimeout(step, REVEAL_LOG_MS);
        };
        revealTimer = setTimeout(step, 350);
      } else revealTimer = setTimeout(next, REVEAL_CARD_MS);
    };
    revealTimer = setTimeout(next, 250);
  }
  // The month resolves instantly, but the result is shown after a 5 s "resolving" pause to slow the pace down.
  const LOADING_MS = 5000;
  const LOADING_LINES = ['Couriers ride through the night…', 'Staff officers pin the new front on the map…',
    'Radio operators decode the night traffic…', 'Columns move out before dawn…', 'Field hospitals count the wounded…',
    'Envoys wait in foreign anterooms…', 'Quartermasters tally rice, fuel and ammunition…'];
  function showLoading(ym, then) {
    setBusy(true);
    $('loadTitle').textContent = `Resolving ${ym}…`;
    $('loadOverlay').hidden = false;
    const fill = $('loadFill');
    fill.style.transition = 'none';
    fill.style.width = '0%';
    void fill.offsetWidth;
    fill.style.transition = `width ${LOADING_MS}ms linear`;
    fill.style.width = '100%';
    let k = 0;
    $('loadLine').textContent = LOADING_LINES[0];
    const lines = setInterval(() => { k = (k + 1) % LOADING_LINES.length; $('loadLine').textContent = LOADING_LINES[k]; }, 1100);
    setTimeout(() => {
      clearInterval(lines);
      $('loadOverlay').hidden = true;
      setBusy(false);
      then();
    }, LOADING_MS);
  }
  function dueNow() {
    return S.view.backlog.filter((x) => x.months === 0 && x.kind !== 'era');
  }
  function openNews({ kicker, title, intro = '', cards = [], res = null }) {
    const due = dueNow();
    const dueHtml = due.length
      ? `<div class="news-due"><b>THIS MONTH</b><ul>${due.map((x) => `<li>${esc(BACKLOG_ICON[x.kind] || '•')} ${esc(x.title)}: ${esc(x.what)}</li>`).join('')}</ul></div>`
      : '';
    $('newsKicker').textContent = kicker;
    $('newsTitle').textContent = title;
    const battles = res && res.battles ? res.battles.map((b) => ({ battle: b })) : [];
    $('newsBody').innerHTML = (intro ? `<p class="news-intro">${esc(intro)}</p>` : '')
      + (res ? `<div class="results news-results">${resultsStrip(res)}</div>` : '')
      + `<div class="ncards">${battles.concat(cards).map(newsCard).join('')}</div>` + dueHtml;
    $('newsOverlay').hidden = false;
    $('btnNewsClose').focus();
    startReveal();
  }
  function closeNews() {
    if ($('newsOverlay').hidden) return;
    if (S.revealing) { revealAll(); return; }
    $('newsOverlay').hidden = true;
    if (S.tab === 'board') $('btnEnd').focus({ preventScroll: true });
  }
  function newsForResolution(res, extraIntro = '') {
    const wins = res.results.filter((x) => x.success).length;
    const cards = res.announcements.flatMap(cardsFor);
    openNews({
      kicker: `${res.ym} RESOLVED · ${S.view.clock.ym} BEGINS`,
      title: `News for ${S.view.clock.ym}`,
      intro: `${extraIntro}${wins}/5 sections succeeded · control ${fmt(res.control_before)}% → ${fmt(res.control_after)}% · history drift ${fmt(S.view.status.drift, 0)}% (${S.view.status.drift_label}).`,
      cards, res,
    });
  }

  // ---------------------------------------------------------------------------------------------- apply view
  function applyView(view, { flash = false, full = true } = {}) {
    S.view = view;
    const ids = view.dice.concat(view.hero_dice).filter((d) => !d.section).map((d) => d.die_id);
    if (S.selected && !ids.includes(S.selected)) S.selected = null;
    renderHeader();
    renderBoard();
    // Small edits (die taps) only touch the board and the backlog/relations; a new month touches everything.
    ['backlog', 'relations'].forEach((t) => S.dirty.add(t));
    if (full) {
      S.chart = null;
      S.feedLimit = 24;
      ['board', 'log', 'stats'].forEach((t) => S.dirty.add(t));
    }
    renderTabContent(S.tab);
    if (flash && S.tab === 'log') {
      const el = $('feed');
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
    }
  }

  // ---------------------------------------------------------------------------------------------- actions
  function commit(dieId, section) {
    if (!S.view || S.view.game.finished) return;
    S.selected = null;
    const v = act(() => S.game.assign(dieId, section));
    if (v) applyView(v, { full: false });
  }
  function sectionTapped(sec) {
    if (!S.view || S.view.game.finished) return;
    let dieId = S.selected;
    if (!dieId) {
      const free = freeDice();
      if (!free.length) {
        toast('No free dice. Tap a committed die to return it.');
        return;
      }
      dieId = free[0].die_id;
    }
    commit(dieId, sec);
  }
  function dieTapped(dieId, inSection) {
    if (inSection) {
      commit(dieId, null);
      return;
    }
    S.selected = S.selected === dieId ? null : dieId;
    renderTray();
    renderSections();
    if (S.selected) document.querySelector(`#tray .die[data-die="${CSS.escape(S.selected)}"]`)?.focus();
  }
  function advisorPlace() {
    if (!S.view || S.view.game.finished) return;
    S.selected = null;
    const v = act(() => {
      S.game.setAllocation(S.game.advisor());
      S.game.persist();
      return S.game.view();
    });
    if (v) applyView(v, { full: false });
  }
  function returnAll() {
    if (!S.view || S.view.game.finished) return;
    S.selected = null;
    const v = act(() => S.game.clear());
    if (v) applyView(v, { full: false });
  }
  function endTurn() {
    if (S.busy || !S.view || S.view.game.finished) return;
    const ym = S.view.clock.ym;
    const r = act(() => S.game.endTurn());
    if (!r) return;
    showLoading(ym, () => {
      applyView(r.game, { flash: true });
      newsForResolution(r.resolution);
    });
  }
  async function fastSim(months) {
    if (S.busy || !S.view || S.view.game.finished) return;
    setBusy(true);
    await nextFrame();
    try {
      const r = act(() => S.game.fastSim(months, 'advisor'));
      if (!r) return;
      await new Promise((resolve) => { setBusy(false); showLoading(`${months} months`, resolve); });
      applyView(r.game, { flash: true });
      const first = r.summary[0];
      const last = r.summary[r.summary.length - 1];
      const swans = r.summary.filter((x) => x.swan).map((x) => x.swan);
      const transitions = r.summary.flatMap((x) => x.transitions.map((t) => ({ kicker: `STATUS · ${x.ym}`, text: t, cls: 'status' })));
      const lastRes = r.game.last_resolution;
      const intro = `FAST-SIM ${r.months} months (${first ? first.ym : ''} → ${last ? last.ym : ''}), the advisor placed your dice. `
        + (swans.length ? `Black swans: ${swans.join(', ')}. ` : '') + 'Last month: ';
      const cards = transitions.concat(lastRes ? lastRes.announcements.flatMap(cardsFor) : []);
      if (lastRes) {
        const wins = lastRes.results.filter((x) => x.success).length;
        openNews({ kicker: `FAST-SIM · ${S.view.clock.ym} BEGINS`, title: `News for ${S.view.clock.ym}`,
          intro: `${intro}${wins}/5 sections succeeded · control ${fmt(lastRes.control_after)}%. Full history in the LOG tab.`, cards, res: lastRes });
      }
    } finally {
      setBusy(false);
    }
  }
  function loadOlder() {
    S.feedLimit += 60;
    renderFeed();
  }

  // ---------------------------------------------------------------------------------------------- 3D press feedback
  // :active alone is too brief on phones: keep a `pressing` class for at least 140 ms so every tap shows the button
  // travelling down and springing back.
  function bindPress() {
    const SEL = 'button, .die, .sec-hit, .radio';
    const release = (el) => {
      const left = Math.max(0, 140 - (Date.now() - (el._pressAt || 0)));
      setTimeout(() => el.classList.remove('pressing'), left);
    };
    document.addEventListener('pointerdown', (ev) => {
      const el = ev.target.closest && ev.target.closest(SEL);
      if (!el || el.disabled) return;
      el._pressAt = Date.now();
      el.classList.add('pressing');
      const up = () => { release(el); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); };
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    }, { passive: true });
  }

  // ---------------------------------------------------------------------------------------------- new game dialog
  function renderFactionPicker() {
    const list = BC.engine.factionList();
    const card = (f) => {
      const hand = f.handoff_to ? ` · hands over to ${BC.engine.FACTIONS[f.handoff_to].name}` : '';
      return `<label class="radio fac"><input type="radio" name="faction" value="${esc(f.key)}">`
        + `${flagSvg(f.flag, { cls: 'flag flag-pick', label: false })}`
        + `<span class="fac-text"><span class="fac-name">${esc(f.name)}</span>`
        + `<span class="fac-meta"><b class="tier-${esc(f.tier)}">${esc(f.tier.toUpperCase())}</b> · ${esc(f.difficulty)} · ${esc(f.years)}${esc(hand)}</span>`
        + `<span class="fac-blurb">${esc(f.blurb)}</span></span></label>`;
    };
    $('facNorth').innerHTML = list.filter((f) => f.bloc === 'north').map(card).join('');
    $('facSouth').innerHTML = list.filter((f) => f.bloc === 'south').map(card).join('');
  }
  function openNew() {
    $('newOverlay').hidden = false;
    const fac = S.view ? S.view.game.faction : 'viet_minh';
    for (const radio of $('newForm').querySelectorAll('input[name="faction"]')) radio.checked = radio.value === fac;
    if (!$('newForm').querySelector('input[name="faction"]:checked')) $('newForm').querySelector('input[name="faction"]').checked = true;
    $('newForm').querySelector('select[name="dice"]').value = String(S.view ? S.view.game.dice_count : 5);
    $('newForm').querySelector('input[name="faction"]:checked')?.focus();
  }
  function closeNew() {
    $('newOverlay').hidden = true;
    $('btnNew').focus();
  }
  function submitNew(ev) {
    ev.preventDefault();
    const fd = new FormData($('newForm'));
    const seed = String(fd.get('seed') || '').trim();
    const opts = { faction: fd.get('faction') || 'viet_minh', dice: Number(fd.get('dice') || 5), seed: seed ? Number(seed) : null };
    const v = act(() => S.game.newGame(opts));
    if (!v) return;
    S.selected = null;
    applyView(v);
    closeNew();
    showTab('board');
    const brief = v.feed.filter((a) => a.kind === 'BRIEFING').slice().reverse();
    openNews({ kicker: `NEW CAMPAIGN · SEED ${v.game.seed}`, title: `${v.faction.name} · ${v.clock.ym}`,
      intro: 'Read your briefing, then take command.', cards: brief.flatMap(cardsFor) });
  }

  // ---------------------------------------------------------------------------------------------- wiring
  function bind() {
    $('tabs').addEventListener('click', (ev) => {
      const b = ev.target.closest('.tab');
      if (b) showTab(b.dataset.tab);
    });
    $('tabs').addEventListener('keydown', (ev) => {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      const i = TABS.indexOf(S.tab);
      showTab(TABS[(i + (ev.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length], { focus: true });
      ev.preventDefault();
    });
    $('tray').addEventListener('click', (ev) => {
      const b = ev.target.closest('.die');
      if (b) dieTapped(b.dataset.die, false);
    });
    $('sections').addEventListener('change', (ev) => {
      if (ev.target.classList.contains('envoy-sel')) envoyChanged(ev.target.value);
    });
    $('sections').addEventListener('click', (ev) => {
      const die = ev.target.closest('.die');
      if (die) {
        dieTapped(die.dataset.die, die.dataset.in === '1');
        return;
      }
      const hit = ev.target.closest('.sec-hit');
      if (hit) sectionTapped(hit.dataset.sec);
    });
    $('backlog').addEventListener('click', (ev) => {
      const b = ev.target.closest('.stance-btn');
      if (b) stanceTapped(b.dataset.fork, b.dataset.stance);
      const q = ev.target.closest('.rq-btn');
      if (q) requestAnswered(q.dataset.req, q.dataset.accept === '1');
    });
    $('orders').addEventListener('click', (ev) => {
      const b = ev.target.closest('.order-btn');
      if (b) orderChanged(b.dataset.order, null);
    });
    $('orders').addEventListener('change', (ev) => {
      if (ev.target.classList.contains('order-sel')) orderChanged(S.view.war.order.mode, ev.target.value);
    });
    $('requests').addEventListener('click', (ev) => {
      const q = ev.target.closest('.rq-btn');
      if (q) requestAnswered(q.dataset.req, q.dataset.accept === '1');
    });
    for (const id of ['heroes', 'heroRoster']) {
      $(id).addEventListener('click', (ev) => {
        const b = ev.target.closest('.hb-btn');
        if (b) heroBattleToggled(b.dataset.hero, b.dataset.on === '1');
      });
    }
    $('rel').addEventListener('click', (ev) => {
      const b = ev.target.closest('.sup-btn');
      if (b) supportToggled(b.dataset.actor, b.dataset.on === '1');
    });
    $('btnMapSize').addEventListener('click', () => {
      const big = !$('mapWrap').classList.contains('big');
      $('mapWrap').classList.toggle('big', big);
      $('btnMapSize').setAttribute('aria-pressed', String(big));
      $('btnMapSize').textContent = big ? '[ SHRINK ]' : '[ ENLARGE ]';
    });
    $('btnEnd').addEventListener('click', endTurn);
    $('btnSimQ').addEventListener('click', () => fastSim(3));
    $('btnSimY').addEventListener('click', () => fastSim(12));
    $('btnAutoPlace').addEventListener('click', advisorPlace);
    $('btnClear').addEventListener('click', returnAll);
    $('btnMore').addEventListener('click', loadOlder);
    $('btnNew').addEventListener('click', openNew);
    $('btnNewCancel').addEventListener('click', closeNew);
    $('newForm').addEventListener('submit', submitNew);
    $('newOverlay').addEventListener('click', (ev) => { if (ev.target === $('newOverlay')) closeNew(); });
    $('btnNewsClose').addEventListener('click', closeNews);
    $('newsOverlay').addEventListener('click', (ev) => { if (ev.target === $('newsOverlay')) closeNews(); });
    for (const b of $('rangeSeg').querySelectorAll('.seg-btn')) {
      b.addEventListener('click', () => {
        S.range = b.dataset.range;
        for (const o of $('rangeSeg').querySelectorAll('.seg-btn')) o.setAttribute('aria-pressed', String(o === b));
        drawCharts();
      });
    }
    document.addEventListener('keydown', (ev) => {
      if (!$('newsOverlay').hidden) {
        if (ev.key === 'Escape' || ev.key === 'Enter') { closeNews(); ev.preventDefault(); }
        return;
      }
      if (!$('newOverlay').hidden) {
        if (ev.key === 'Escape') closeNew();
        return;
      }
      if (ev.target.closest && ev.target.closest('input, select, textarea')) return;
      if (/^[1-5]$/.test(ev.key) && S.view && S.tab === 'board') {
        sectionTapped(SECTION_ORDER[Number(ev.key) - 1]);
        ev.preventDefault();
      } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
        endTurn();
        ev.preventDefault();
      } else if (ev.key === 'Escape' && S.selected) {
        S.selected = null;
        renderTray();
        renderSections();
      }
    });
    let pending = false;
    const onResize = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        drawCharts();
      });
    };
    if ('ResizeObserver' in root) {
      const ro = new ResizeObserver(onResize);
      ro.observe($('chartWrap'));
    } else {
      root.addEventListener('resize', onResize);
    }
  }

  function boot() {
    renderFactionPicker();
    bind();
    bindPress();
    // Small edits are saved a moment later; make sure they land if the page is closed or hidden.
    const flush = () => { if (S.game) S.game.flush(); };
    root.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
    try {
      S.game = new Game();
      S.tab = TABS.includes(store.get(TAB_KEY)) ? store.get(TAB_KEY) : 'board';
      applyView(S.game.view());
      showTab(S.tab);
      // A brand-new campaign opens with its briefing as the first news.
      if (!S.view.last_resolution && !S.view.game.finished) {
        const brief = S.view.feed.filter((a) => a.kind === 'BRIEFING').slice().reverse();
        openNews({ kicker: 'BRIEFING', title: `${S.view.faction.name} · ${S.view.clock.ym}`,
          intro: 'Read your briefing, then take command. Tap NEW GAME to pick another faction.', cards: brief.flatMap(cardsFor) });
      }
    } catch (err) {
      $('statusLine').textContent = `Could not start the game: ${err && err.message ? err.message : err}`;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
