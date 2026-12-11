// INDOCHINA-2025 // BOARD_CMD — 05-app.js
// UI controller: dice tray & section allocator, END TURN, fast-sim, dispatch feed, telemetry, new-game dialog.
// Runs entirely in the browser against BC.engine.Game (saved to localStorage); no server, no network.
(function (root) {
  'use strict';
  const BC = root.BC;
  const { Game } = BC.engine;
  const { esc, renderLegend, renderLineChart, renderRadar } = BC.charts;
  const { applyCipher, loadCipherPref, saveCipherPref } = BC.cipher;

  const $ = (id) => document.getElementById(id);
  const SECTION_ORDER = BC.engine.SECTIONS;
  const SHORT = { MILITARY: 'MIL', LOGISTICS: 'LOG', DIPLOMACY: 'DIP', COVERT: 'COV', ECONOMY: 'ECO' };
  const SHORT_III = { MILITARY: 'TECH', LOGISTICS: 'TRADE', DIPLOMACY: 'DIPL', COVERT: 'STAB', ECONOMY: 'GDP' };

  const S = {
    game: null,
    view: null,
    chart: null,
    selected: null,     // die_id currently picked up
    range: '24',
    cipher: loadCipherPref(),
    busy: false,
    feedLimit: 24,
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

  /** Run a game action; errors become toasts instead of breaking the page. */
  function act(fn) {
    try {
      return fn();
    } catch (err) {
      toast(err && err.message ? err.message : String(err), true);
      return null;
    }
  }

  // Let the browser paint the busy state before a long synchronous fast-sim.
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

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
    $('statusLine').innerHTML = `<b>${esc(st.label)}</b> · ${esc(st.structure_label)}${esc(line)}`
      + ` · You: ${esc(v.factions.player)} vs ${esc(v.factions.rival)}${fin}`;
    const saved = v.game.persistent ? 'saved in this browser' : 'not saved (storage blocked)';
    $('footGame').textContent = `game #${v.game.id} · seed ${v.game.seed} · ${v.game.side} · ${v.game.dice_count}d6 · ${saved}`;
    document.title = `${c.ym} · ${c.label} — BOARD_CMD`;
    if (v.game.save_warning) toast(v.game.save_warning, true);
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

  const freeDice = () => S.view.dice.filter((d) => !d.section)
    .sort((a, b) => b.value - a.value || (a.die_id < b.die_id ? -1 : 1));

  function renderTray() {
    const v = S.view;
    const free = freeDice();
    const tray = $('tray');
    if (v.game.finished) tray.innerHTML = '<span class="tray-empty">Campaign complete. Start a NEW GAME to roll again.</span>';
    else if (!free.length) tray.innerHTML = '<span class="tray-empty">All dice committed. Tap a committed die to return it.</span>';
    else tray.innerHTML = free.map((d) => dieButton(d)).join('');
    const total = v.dice.reduce((a, d) => a + d.value, 0);
    $('trayMeta').textContent = `${v.clock.ym} · ${v.dice.length}d6 · Σ${total}`;
    $('trayHint').textContent = S.selected
      ? 'Die picked up: tap a section to commit it (or tap the die again to put it down).'
      : 'Tap a die, then tap a section. Tap a committed die to return it. Zero dice is a valid move.';
  }

  function renderSections() {
    const v = S.view;
    $('sections').innerHTML = v.sections.map((sec) => {
      const mine = sec.dice.slice().sort((a, b) => b.value - a.value);
      const up = sec.boosted > sec.base;
      const syn = sec.synergy ? `<span class="sec-syn">+${sec.synergy}% synergy${sec.capped ? ' · capped' : ''}</span>` : '';
      const aria = `${sec.label}: ${sec.title}. Base ${sec.base}%, now ${sec.boosted}%. `
        + (S.selected ? 'Commit picked-up die here.' : 'Commit your highest free die here.');
      return `<div class="sec${mine.length ? ' has-dice' : ''}${S.selected ? ' armed' : ''}" data-sec="${esc(sec.key)}">`
        + `<button type="button" class="sec-hit" data-sec="${esc(sec.key)}" aria-label="${esc(aria)}">`
        + `<span class="sec-icon" aria-hidden="true">${esc(sec.icon)}</span>`
        + `<span><span class="sec-name">${esc(sec.label)}</span><span class="sec-sub">${esc(sec.title)}</span></span>`
        + `<span class="sec-odds">Base ${sec.base}% →<b class="${up ? 'up' : ''}">${sec.boosted}%</b></span>`
        + '</button>'
        + `<div class="sec-bar" aria-hidden="true"><i class="boost" style="width:${sec.boosted}%"></i><i style="width:${sec.base}%"></i></div>`
        + `<div class="sec-dice">${mine.map((d) => dieButton(d, { mini: true, inSection: true })).join('')}${syn}</div>`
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
    $('endbarInfo').textContent = v.game.finished
      ? 'Campaign complete (2025-12 resolved).'
      : `${used.length} dice committed (${pips} pips) · ${reserve} in reserve (−${relief} exhaustion)`;
    $('btnEnd').disabled = v.game.finished;
    $('btnEnd').textContent = v.game.finished ? '[ CAMPAIGN COMPLETE ]' : '[ END TURN → NEXT MONTH ]';
    for (const id of ['btnSimQ', 'btnSimY', 'btnAutoPlace', 'btnClear']) $(id).disabled = v.game.finished;
  }

  function renderBoard() {
    renderTray();
    renderSections();
    renderEndbar();
  }

  // ---------------------------------------------------------------------------------------------- results & feed
  function renderResults() {
    const res = S.view.last_resolution;
    const el = $('results');
    if (!res) {
      el.innerHTML = '<div class="res empty">No month resolved yet. Commit dice and END TURN.</div>';
      return;
    }
    const names = res.era === 'III' ? SHORT_III : SHORT;
    el.innerHTML = res.results.map((x) => {
      const tag = x.critical ? 'CRIT' : x.fumble ? 'FUMBLE' : x.success ? 'OK' : 'FAIL';
      const title = `${x.section}: odds ${x.odds}% (base ${x.base}%, ${x.pips} pips), roll ${x.roll} → ${tag}`;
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
        g.items.map((it) => `<p class="ann">${tagFor(it)}<span class="ann-text" data-cipher-id="ann-${it.id}" data-raw-text="${esc(it.text)}">${esc(it.text)}</span></p>`).join('')
      }</article>`;
    }).join('') || '<p class="hint">No dispatches yet.</p>';
    $('btnMore').disabled = items.length < S.feedLimit;
    document.body.classList.toggle('cipher-on', S.cipher);
    applyCipher($('feed'), S.cipher);
  }

  function renderCipherButton() {
    const b = $('btnCipher');
    b.setAttribute('aria-pressed', String(S.cipher));
    b.textContent = S.cipher ? '[ CIPHER: ON ]' : '[ CIPHER: OFF ]';
  }

  // ---------------------------------------------------------------------------------------------- metrics & charts
  function renderMetrics() {
    const m = S.view.metrics;
    const era3 = S.view.clock.era === 'III';
    const row = (name, val, warn = false) => `<div class="metric${warn ? ' warn' : ''}"><span class="name">${esc(name)}</span>`
      + `<span class="val">${fmt(val)}</span><span class="bar"><i style="width:${Math.max(0, Math.min(100, val))}%"></i></span></div>`;
    const war = [
      row('Territorial control', m.territorial_control),
      row('Logistics index', m.logistics_index),
      row('Diplomatic clout', m.diplomatic_clout),
      row('Economic vitality', m.economic_vitality),
      row('War exhaustion', m.war_exhaustion, m.war_exhaustion >= 60),
      row('Volatility', m.volatility, m.volatility >= 60),
      row('Intel edge', m.intel_edge),
      row('Rival strength', m.rival_strength),
    ];
    const dev = [
      row('GDP index', m.gdp_index),
      row('Trade & supply chains', m.trade_supply_chains),
      row('Maritime security', m.maritime_security),
      row('Domestic stability', m.domestic_stability),
      row('Tech & infrastructure', m.tech_infrastructure),
      row('Conflict intensity', m.intensity, m.intensity >= 60),
    ];
    const sepA = `<div class="metric-sep">${era3 ? 'DEVELOPMENT (ERA III FOCUS)' : 'THEATER'}</div>`;
    const sepB = `<div class="metric-sep">${era3 ? 'THEATER' : 'DEVELOPMENT'}</div>`;
    $('metrics').innerHTML = era3 ? sepA + dev.join('') + sepB + war.join('') : sepA + war.join('') + sepB + dev.join('');
    const p = S.view.pressure;
    $('metricsMeta').textContent = `ceasefire ${fmt(p.ceasefire, 2)} · neutrality ${fmt(p.neutrality, 2)} · drawdown ${fmt(p.drawdown, 2)}`;
  }

  function drawCharts() {
    if (!S.view) return;
    S.chart = S.chart || S.game.charts();
    renderLegend($('chartLegend'), S.chart.series);
    renderLineChart($('lineChart'), $('chartTip'), S.chart, { range: S.range, tableEl: $('chartTable') });
    renderRadar($('radarChart'), $('radarTip'), S.view.radar, { legendEl: $('radarLegend'), tableEl: $('radarTable') });
  }

  // ---------------------------------------------------------------------------------------------- apply view
  function applyView(view, { flash = false, full = true } = {}) {
    S.view = view;
    if (S.selected && !view.dice.some((d) => d.die_id === S.selected && !d.section)) S.selected = null;
    renderHeader();
    renderBoard();
    if (!full) return;
    S.chart = null;
    S.feedLimit = 24;
    renderResults();
    renderFeed();
    renderMetrics();
    drawCharts();
    if (flash) {
      for (const id of ['results', 'feed']) {
        const el = $(id);
        el.classList.remove('flash');
        void el.offsetWidth;
        el.classList.add('flash');
      }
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
    renderBoard();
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
    const r = act(() => S.game.endTurn());
    if (!r) return;
    applyView(r.game, { flash: true });
    const res = r.resolution;
    const wins = res.results.filter((x) => x.success).length;
    const swan = res.black_swan ? ` · BLACK SWAN: ${res.black_swan.name}` : '';
    toast(`${res.ym} resolved: ${wins}/5 sections succeeded · control ${fmt(res.control_after)}%${swan}`);
  }

  async function fastSim(months) {
    if (S.busy || !S.view || S.view.game.finished) return;
    setBusy(true);
    await nextFrame();
    try {
      const r = act(() => S.game.fastSim(months, 'advisor'));
      if (!r) return;
      applyView(r.game, { flash: true });
      const first = r.summary[0];
      const last = r.summary[r.summary.length - 1];
      const swans = r.summary.filter((x) => x.swan).map((x) => x.swan);
      toast(`FAST-SIM ${r.months} months (${first ? first.ym : ''} → ${last ? last.ym : ''}) · control ${last ? fmt(last.control) : '—'}%`
        + (swans.length ? ` · ${swans.join(', ')}` : ''));
    } finally {
      setBusy(false);
    }
  }

  function loadOlder() {
    S.feedLimit += 60;
    renderFeed();
  }

  // ---------------------------------------------------------------------------------------------- new game dialog
  function openNew() {
    $('newOverlay').hidden = false;
    const side = S.view ? S.view.game.side : 'north';
    for (const radio of $('newForm').querySelectorAll('input[name="side"]')) radio.checked = radio.value === side;
    $('newForm').querySelector('select[name="dice"]').value = String(S.view ? S.view.game.dice_count : 5);
    $('newForm').querySelector('input[name="side"]:checked')?.focus();
  }

  function closeNew() {
    $('newOverlay').hidden = true;
    $('btnNew').focus();
  }

  function submitNew(ev) {
    ev.preventDefault();
    const fd = new FormData($('newForm'));
    const seed = String(fd.get('seed') || '').trim();
    const opts = { side: fd.get('side') || 'north', dice: Number(fd.get('dice') || 5), seed: seed ? Number(seed) : null };
    const v = act(() => S.game.newGame(opts));
    if (!v) return;
    S.selected = null;
    applyView(v);
    closeNew();
    toast(`New game · seed ${v.game.seed} · ${v.factions.player}`);
  }

  // ---------------------------------------------------------------------------------------------- wiring
  function bind() {
    $('tray').addEventListener('click', (ev) => {
      const b = ev.target.closest('.die');
      if (b) dieTapped(b.dataset.die, false);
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
    $('btnCipher').addEventListener('click', () => {
      S.cipher = !S.cipher;
      saveCipherPref(S.cipher);
      renderCipherButton();
      document.body.classList.toggle('cipher-on', S.cipher);
      applyCipher($('feed'), S.cipher);
    });
    for (const b of $('rangeSeg').querySelectorAll('.seg-btn')) {
      b.addEventListener('click', () => {
        S.range = b.dataset.range;
        for (const o of $('rangeSeg').querySelectorAll('.seg-btn')) o.setAttribute('aria-pressed', String(o === b));
        drawCharts();
      });
    }
    document.addEventListener('keydown', (ev) => {
      if (!$('newOverlay').hidden) {
        if (ev.key === 'Escape') closeNew();
        return;
      }
      if (ev.target.closest && ev.target.closest('input, select, textarea')) return;
      if (/^[1-5]$/.test(ev.key) && S.view) {
        sectionTapped(SECTION_ORDER[Number(ev.key) - 1]);
        ev.preventDefault();
      } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) {
        endTurn();
        ev.preventDefault();
      } else if (ev.key === 'Escape' && S.selected) {
        S.selected = null;
        renderBoard();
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
      ro.observe($('radarWrap'));
    } else {
      root.addEventListener('resize', onResize);
    }
  }

  function boot() {
    bind();
    renderCipherButton();
    try {
      S.game = new Game();
      applyView(S.game.view());
    } catch (err) {
      $('statusLine').textContent = `Could not start the game: ${err && err.message ? err.message : err}`;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
