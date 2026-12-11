// INDOCHINA-2025 // BOARD_CMD — 04-charts.js
// Responsive SVG telemetry: Campaign line chart (+ dice-intervention markers) and the 11-axis Strategic Power Radar.
(function (root) {
  'use strict';
  const BC = root.BC = root.BC || {};

  // Dependency-free; redrawn on demand (data change or container resize), never in a loop.
  // Palette validated with the dataviz validator on surface #0f1216 (dark): CTL #d95926, LOG #3987e5,
  // ECO #199e70, ATT #9085e9; interventions #c98500 (secondary encoding: bars in their own strip).

  const GRID = '#232b34';
  const AXIS = '#313b46';
  const USER = '#c98500';
  const SURFACE = '#0f1216';
  const SHORT = { control: 'CTL', logistics: 'LOG', economy: 'ECO', attrition: 'ATT' };

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function fmt(v) {
    return (Math.round(Number(v) * 10) / 10).toFixed(1);
  }

  function widthOf(el, fallback = 340) {
    const w = el && el.getBoundingClientRect ? el.getBoundingClientRect().width : 0;
    return Math.max(240, Math.floor(w || fallback));
  }

  function placeTip(tip, wrap, x, y) {
    const ww = wrap.clientWidth;
    tip.hidden = false;
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    let left = x + 12;
    if (left + tw > ww - 4) left = Math.max(4, x - tw - 12);
    let top = y - th - 8;
    if (top < 0) top = y + 14;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }

  // ================================================================================================ line chart
  function renderLegend(legendEl, series) {
    if (!legendEl) return;
    legendEl.innerHTML = series.map((s) => (
      `<span class="key"><i class="sw" style="background:${esc(s.color)}"></i>${esc(s.label)}</span>`
    )).join('') + `<span class="key"><i class="sw dot" style="background:${USER}"></i>Dice committed (pips)</span>`;
  }

  function sliceRange(points, range) {
    if (range === 'all' || !points.length) return points;
    const n = Number(range) + 1;
    return points.slice(Math.max(0, points.length - n));
  }

  function renderLineChart(svg, tip, chart, opts = {}) {
    if (!svg || !chart) return;
    const wrap = svg.parentElement;
    const range = opts.range || '24';
    const pts = sliceRange(chart.points || [], range);
    const series = chart.series || [];
    const W = widthOf(wrap);
    const narrow = W < 420;
    const H = narrow ? 230 : 280;
    const m = { l: 30, r: narrow ? 34 : 40, t: 16, b: 46 };
    const stripH = 16;
    const plotB = H - m.b - stripH - 4;
    const iw = W - m.l - m.r;
    const ih = plotB - m.t;
    const n = pts.length;
    const x = (i) => m.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
    const y = (v) => m.t + ih - (Math.max(0, Math.min(100, v)) / 100) * ih;

    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('width', String(W));
    svg.setAttribute('height', String(H));
    const parts = [];

    // era bands
    let start = 0;
    for (let i = 1; i <= n; i++) {
      if (i === n || pts[i].era !== pts[start].era) {
        const era = pts[start].era;
        const x0 = x(start);
        const x1 = i === n ? x(n - 1) : x(i);
        if (era === 'II') parts.push(`<rect x="${x0}" y="${m.t}" width="${Math.max(0, x1 - x0)}" height="${ih}" fill="#ffffff" fill-opacity="0.035"/>`);
        if (x1 - x0 > 34) parts.push(`<text x="${x0 + 4}" y="${m.t + 11}" font-size="10" fill="#5f6a75">ERA ${esc(era)}</text>`);
        start = i;
      }
    }
    // grid + y labels
    for (const v of [0, 25, 50, 75, 100]) {
      parts.push(`<line x1="${m.l}" x2="${m.l + iw}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? AXIS : GRID}" stroke-width="1"/>`);
      parts.push(`<text x="${m.l - 6}" y="${y(v) + 3.5}" font-size="10" text-anchor="end">${v}</text>`);
    }
    // x labels (years / months)
    if (n) {
      const maxTicks = Math.max(2, Math.floor(iw / (narrow ? 62 : 74)));
      const step = Math.max(1, Math.ceil(n / maxTicks));
      for (let i = 0; i < n; i += step) {
        const label = pts[i].ym === 'start' ? '1945-09' : pts[i].ym;
        const text = n > 140 ? label.slice(0, 4) : label;
        parts.push(`<text x="${x(i)}" y="${H - 8}" font-size="10" text-anchor="middle">${esc(text)}</text>`);
      }
    }
    // intervention strip (dice committed)
    const stripTop = plotB + 6;
    parts.push(`<line x1="${m.l}" x2="${m.l + iw}" y1="${stripTop + stripH}" y2="${stripTop + stripH}" stroke="${GRID}"/>`);
    const bw = Math.max(1.5, Math.min(8, (iw / Math.max(1, n)) * 0.7));
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      if (!p.pips) continue;
      const h = Math.max(2, Math.min(stripH, (p.pips / 36) * stripH));
      parts.push(`<rect x="${x(i) - bw / 2}" y="${stripTop + stripH - h}" width="${bw}" height="${h}" rx="1" fill="${USER}"/>`);
    }
    // marks (era starts, settlements, escalations, black swans)
    const firstI = n ? pts[0].i : 0;
    const lastI = n ? pts[n - 1].i : 0;
    for (const mk of chart.marks || []) {
      const idx = mk.turn + 1 - firstI;
      if (mk.turn + 1 < firstI || mk.turn + 1 > lastI || idx < 0 || idx >= n) continue;
      const mx = x(idx);
      parts.push(`<line x1="${mx}" x2="${mx}" y1="${m.t}" y2="${plotB}" stroke="#5f6a75" stroke-dasharray="2 3" stroke-width="1"/>`);
    }
    // series lines
    const ends = [];
    for (const s of series) {
      if (!n) break;
      const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[s.key]).toFixed(1)}`).join('');
      parts.push(`<path d="${d}" fill="none" stroke="${esc(s.color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
      ends.push({ s, y: y(pts[n - 1][s.key]) });
    }
    // direct labels at the line ends (collision-avoided), in text ink with a colored tick beside them
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 11) ends[i].y = ends[i - 1].y + 11;
    for (const e of ends) {
      const lx = m.l + iw + 4;
      parts.push(`<rect x="${lx}" y="${e.y - 1}" width="6" height="2" fill="${esc(e.s.color)}"/>`);
      parts.push(`<text x="${lx + 9}" y="${e.y + 3.5}" font-size="10" fill="#c3ccd5">${SHORT[e.s.key] || esc(e.s.label)}</text>`);
    }
    // crosshair layer
    parts.push(`<line class="xh" x1="0" x2="0" y1="${m.t}" y2="${plotB}" stroke="#8e98a3" stroke-width="1" visibility="hidden"/>`);
    for (const s of series) {
      parts.push(`<circle class="xh-dot" data-k="${esc(s.key)}" r="4" fill="${esc(s.color)}" stroke="${SURFACE}" stroke-width="2" visibility="hidden"/>`);
    }
    parts.push(`<rect class="hit" x="${m.l}" y="0" width="${iw}" height="${H}" fill="transparent"/>`);
    svg.innerHTML = parts.join('');
    svg._chart = { pts, series, x, y, m, n, iw };

    if (!svg.dataset.bound) {
      svg.dataset.bound = '1';
      const move = (ev) => {
        const c = svg._chart;
        if (!c || !c.n) return;
        const rect = svg.getBoundingClientRect();
        const scale = rect.width / Number(svg.getAttribute('width') || rect.width);
        const px = (ev.clientX - rect.left) / scale;
        const rel = Math.max(0, Math.min(1, (px - c.m.l) / Math.max(1, c.iw)));
        const i = c.n <= 1 ? 0 : Math.round(rel * (c.n - 1));
        const p = c.pts[i];
        const cx = c.x(i);
        const xh = svg.querySelector('.xh');
        xh.setAttribute('x1', cx);
        xh.setAttribute('x2', cx);
        xh.setAttribute('visibility', 'visible');
        for (const dot of svg.querySelectorAll('.xh-dot')) {
          dot.setAttribute('cx', cx);
          dot.setAttribute('cy', c.y(p[dot.dataset.k]));
          dot.setAttribute('visibility', 'visible');
        }
        tip.innerHTML = `<div class="muted">${esc(p.label)} · ERA ${esc(p.era)}</div>` + c.series.map((s) => (
          `<div class="row"><i class="sw" style="background:${esc(s.color)}"></i>${esc(s.label)} <b>${fmt(p[s.key])}</b></div>`
        )).join('') + `<div class="row"><i class="sw" style="background:${USER}"></i>Dice ${p.dice_used || 0} · ${p.pips || 0} pips</div>`;
        placeTip(tip, svg.parentElement, cx * scale, (ev.clientY - rect.top));
      };
      const leave = () => {
        tip.hidden = true;
        svg.querySelector('.xh')?.setAttribute('visibility', 'hidden');
        for (const dot of svg.querySelectorAll('.xh-dot')) dot.setAttribute('visibility', 'hidden');
      };
      svg.addEventListener('pointermove', move);
      svg.addEventListener('pointerdown', move);
      svg.addEventListener('pointerleave', leave);
    }

    if (opts.tableEl) {
      const rows = (chart.points || []).slice(-36).reverse();
      opts.tableEl.innerHTML = `<thead><tr><th>Month</th>${series.map((s) => `<th>${esc(s.label)}</th>`).join('')}<th>Dice</th><th>Pips</th></tr></thead><tbody>${
        rows.map((p) => `<tr><td>${esc(p.label)}</td>${series.map((s) => `<td>${fmt(p[s.key])}</td>`).join('')}<td>${p.dice_used || 0}</td><td>${p.pips || 0}</td></tr>`).join('')
      }</tbody>`;
    }
  }

  // ================================================================================================ radar
  function renderRadar(svg, tip, radar, opts = {}) {
    if (!svg || !radar) return;
    const wrap = svg.parentElement;
    const S = Math.min(520, widthOf(wrap));
    const full = S >= 440;
    const pad = full ? 78 : 30;
    const cx = S / 2;
    const cy = S / 2;
    const R = S / 2 - pad;
    const k = radar.axes.length;
    const ang = (i) => -Math.PI / 2 + (i / k) * Math.PI * 2;
    const pt = (i, v) => [cx + Math.cos(ang(i)) * R * (v / 100), cy + Math.sin(ang(i)) * R * (v / 100)];
    const parts = [];
    svg.setAttribute('viewBox', `0 0 ${S} ${S}`);
    svg.setAttribute('width', String(S));
    svg.setAttribute('height', String(S));

    for (const ring of [25, 50, 75, 100]) {
      const d = radar.axes.map((_, i) => pt(i, ring).map((n) => n.toFixed(1)).join(',')).join(' ');
      parts.push(`<polygon points="${d}" fill="none" stroke="${ring === 100 ? AXIS : GRID}" stroke-width="1"/>`);
    }
    radar.axes.forEach((name, i) => {
      const [ex, ey] = pt(i, 100);
      parts.push(`<line x1="${cx}" y1="${cy}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${GRID}" stroke-width="1"/>`);
      const [lx, ly] = pt(i, full ? 112 : 116);
      const cos = Math.cos(ang(i));
      const anchor = Math.abs(cos) < 0.2 ? 'middle' : cos > 0 ? 'start' : 'end';
      const label = full ? name : radar.short[i];
      parts.push(`<text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" font-size="${full ? 10.5 : 10}" text-anchor="${anchor}" fill="#c3ccd5">${esc(label)}</text>`);
    });
    parts.push(`<text x="${cx + 3}" y="${cy - R / 2 + 3}" font-size="9" fill="#5f6a75">50</text>`);

    const poly = (vals, color, dash, fillOpacity) => {
      const d = vals.map((v, i) => pt(i, v).map((n) => n.toFixed(1)).join(',')).join(' ');
      return `<polygon points="${d}" fill="${color}" fill-opacity="${fillOpacity}" stroke="${color}" stroke-width="2" stroke-linejoin="round"${dash ? ' stroke-dasharray="5 4"' : ''}/>`;
    };
    parts.push(poly(radar.rival, '#3987e5', true, 0.08));
    parts.push(poly(radar.player, '#d95926', false, 0.18));
    radar.player.forEach((v, i) => {
      const [px, py] = pt(i, v);
      parts.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4" fill="#d95926" stroke="${SURFACE}" stroke-width="2"/>`);
    });
    parts.push(`<circle class="rx" r="7" fill="none" stroke="#e9eef3" stroke-width="1.5" visibility="hidden"/>`);
    parts.push(`<rect class="hit" x="0" y="0" width="${S}" height="${S}" fill="transparent"/>`);
    svg.innerHTML = parts.join('');
    svg._radar = { radar, cx, cy, R, k, ang, pt, S };

    if (opts.legendEl) {
      opts.legendEl.innerHTML = `<span class="key"><i class="sw" style="background:#d95926"></i>${esc(radar.labels.player)} (you)</span>`
        + `<span class="key" style="color:#3987e5"><i class="sw dash"></i><span style="color:#c3ccd5">${esc(radar.labels.rival)}</span></span>`;
    }
    if (opts.tableEl) {
      opts.tableEl.innerHTML = `<thead><tr><th>Axis</th><th>You</th><th>Rival</th></tr></thead><tbody>${
        radar.axes.map((a, i) => `<tr><td>${esc(a)}</td><td>${fmt(radar.player[i])}</td><td>${fmt(radar.rival[i])}</td></tr>`).join('')
      }</tbody>`;
    }

    if (!svg.dataset.bound) {
      svg.dataset.bound = '1';
      const move = (ev) => {
        const c = svg._radar;
        if (!c) return;
        const rect = svg.getBoundingClientRect();
        const scale = rect.width / c.S;
        const px = (ev.clientX - rect.left) / scale - c.cx;
        const py = (ev.clientY - rect.top) / scale - c.cy;
        if (Math.hypot(px, py) < 8) return;
        let a = Math.atan2(py, px) + Math.PI / 2;
        if (a < 0) a += Math.PI * 2;
        const i = Math.round((a / (Math.PI * 2)) * c.k) % c.k;
        const [hx, hy] = c.pt(i, c.radar.player[i]);
        const ring = svg.querySelector('.rx');
        ring.setAttribute('cx', hx);
        ring.setAttribute('cy', hy);
        ring.setAttribute('visibility', 'visible');
        tip.innerHTML = `<div class="muted">${esc(c.radar.axes[i])}</div>`
          + `<div class="row"><i class="sw" style="background:#d95926"></i>You <b>${fmt(c.radar.player[i])}</b></div>`
          + `<div class="row"><i class="sw" style="background:#3987e5"></i>Rival <b>${fmt(c.radar.rival[i])}</b></div>`;
        const wrapRect = svg.parentElement.getBoundingClientRect();
        placeTip(tip, svg.parentElement, ev.clientX - wrapRect.left, ev.clientY - wrapRect.top);
      };
      const leave = () => {
        tip.hidden = true;
        svg.querySelector('.rx')?.setAttribute('visibility', 'hidden');
      };
      svg.addEventListener('pointermove', move);
      svg.addEventListener('pointerdown', move);
      svg.addEventListener('pointerleave', leave);
    }
  }

  // ================================================================================================ board map
  // Original, stylized (not to scale) Indochina board: Vietnam cut into 8 bands north→south between a western border
  // and the coast, Laos and Cambodia to the west, islands at sea. Each band shows its controller (flag marker and tint)
  // and wooden-block counters; the front line sits where the northern share puts it.
  const MAP_W = [[95, 30], [110, 70], [150, 120], [178, 160], [196, 200], [206, 235], [214, 265], [220, 295], [214, 330],
    [196, 352], [170, 368], [150, 388], [146, 420], [152, 455], [160, 505]];
  const MAP_C = [[255, 30], [262, 80], [245, 105], [236, 135], [232, 170], [226, 205], [236, 240], [250, 275], [258, 310],
    [262, 345], [256, 380], [242, 410], [226, 440], [204, 468], [180, 492], [160, 505]];
  const MAP_ZONES = [
    { key: 'viet_bac', label: 'VIET BAC', y: [30, 90], terrain: '#3d5a34' },
    { key: 'red_river', label: 'RED RIVER DELTA', y: [90, 135], terrain: '#57663a' },
    { key: 'thanh_nghe', label: 'THANH–NGHE', y: [135, 195], terrain: '#4a5e37' },
    { key: 'quang_tri', label: 'QUANG TRI', y: [195, 240], terrain: '#516238' },
    { key: 'central_coast', label: 'CENTRAL COAST', y: [240, 300], terrain: '#5b6a3d' },
    { key: 'highlands', label: 'HIGHLANDS', y: [300, 360], terrain: '#3f5a35' },
    { key: 'saigon', label: 'SAIGON', y: [360, 420], terrain: '#5f6d3e' },
    { key: 'mekong', label: 'MEKONG DELTA', y: [420, 505], terrain: '#61703f' },
  ];
  const MAP_CITIES = [
    { name: 'Hanoi', x: 200, y: 112 }, { name: 'Dien Bien Phu', x: 120, y: 88, small: true }, { name: 'Hue', x: 222, y: 222 },
    { name: 'Da Nang', x: 240, y: 266 }, { name: 'Saigon', x: 206, y: 402 }, { name: 'Vientiane', x: 132, y: 196, small: true },
    { name: 'Phnom Penh', x: 150, y: 402, small: true },
  ];
  const NORTH_COLOR = '#d95926';
  const SOUTH_COLOR = '#3987e5';

  function xAt(line, y) {
    for (let i = 1; i < line.length; i++) {
      const [x0, y0] = line[i - 1];
      const [x1, y1] = line[i];
      if (y <= y1) return x0 + ((x1 - x0) * (y - y0)) / Math.max(1, y1 - y0);
    }
    return line[line.length - 1][0];
  }
  function bandPath(y0, y1) {
    const pts = [];
    for (let y = y0; y <= y1; y += 5) pts.push([xAt(MAP_W, y), y]);
    for (let y = y1; y >= y0; y -= 5) pts.push([xAt(MAP_C, y), y]);
    return `M${pts.map(([x, y]) => `${x.toFixed(1)},${y}`).join('L')}Z`;
  }
  const flagMini = (key, x, y, w = 18) => `<svg x="${x}" y="${y}" width="${w}" height="${(w * 2) / 3}" viewBox="0 0 30 20" preserveAspectRatio="none">${(FLAGS[key] || FLAGS.drv).body}</svg>`;

  /** Wooden-block counters: squares for armies, discs for foreign forces, laid out in a small grid. */
  function blocks(cx, cy, n, color, shape = 'cube') {
    let out = '';
    const per = 4;
    for (let i = 0; i < n; i++) {
      const col = i % per;
      const row = Math.floor(i / per);
      const x = cx + col * 7.5 - ((Math.min(n, per) - 1) * 7.5) / 2;
      const y = cy + row * 7.5;
      out += shape === 'disc'
        ? `<ellipse cx="${x.toFixed(1)}" cy="${(y + 1.4).toFixed(1)}" rx="3.2" ry="2.2" fill="#000" opacity=".35"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.1" fill="${color}" stroke="#0008" stroke-width=".5"/>`
        : `<rect x="${(x - 3).toFixed(1)}" y="${(y - 1.6).toFixed(1)}" width="6" height="6" rx="1" fill="#000" opacity=".35"/><rect x="${(x - 3).toFixed(1)}" y="${(y - 3).toFixed(1)}" width="6" height="6" rx="1" fill="${color}" stroke="#0008" stroke-width=".5"/>`;
    }
    return out;
  }

  /**
   * Draws the board. `b` = { north_share, era, structure, line, player_bloc, us, power, rival_strength, flags: {north,
   * south}, maritime, sovereignty, threat: {name} | null, ym, status }.
   */
  function renderBoardMap(svg, b) {
    if (!svg || !b) return;
    const unified = b.era === 'III' && (b.structure === 'unified_north' || b.structure === 'unified_south');
    const sovSide = b.structure === 'unified_north' ? 'north' : 'south';
    const strN = b.player_bloc === 'north' ? b.power : b.rival_strength / 50;
    const strS = b.player_bloc === 'south' ? b.power : b.rival_strength / 50;
    const owner = (i) => {
      if (b.structure === 'unified_north' || b.structure === 'unified_south') return sovSide;
      const p = ((i + 0.5) / MAP_ZONES.length) * 100;
      if (b.north_share >= p + 5) return 'north';
      if (b.north_share <= p - 5) return 'south';
      return 'contested';
    };
    const owners = MAP_ZONES.map((z, i) => owner(i));
    let front = null;
    for (let i = 1; i < owners.length; i++) {
      if (owners[i - 1] !== owners[i]) { front = MAP_ZONES[i].y[0]; break; }
    }
    const tint = { north: NORTH_COLOR, south: SOUTH_COLOR, contested: '#c9b458' };
    let g = '';
    // sea, neighbours, Laos, Cambodia
    g += '<defs><linearGradient id="seaG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b4258"/><stop offset="1" stop-color="#0f2c3d"/></linearGradient>'
      + '<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="#c9b458" opacity=".35"/></pattern></defs>';
    g += '<rect x="0" y="0" width="320" height="540" fill="url(#seaG)"/>';
    g += '<path d="M0,0 L320,0 L320,30 L255,30 L95,30 L40,60 L0,70Z" fill="#454a36"/>';
    g += '<path d="M0,70 L40,60 L30,120 L80,180 L120,250 L150,300 L170,335 L110,335 L80,390 L110,430 L146,420 L152,455 L120,540 L0,540Z" fill="#4a4b38"/>';
    const laosUp = 'M40,60 L95,30 L110,70 L150,120 L178,160 L196,200 L120,200 L80,180 L30,120Z';
    const laosLo = 'M80,180 L120,200 L196,200 L206,235 L214,265 L220,295 L214,330 L170,335 L150,300 L120,250Z';
    const camb = 'M110,335 L214,330 L196,352 L170,368 L150,388 L146,420 L110,430 L80,390Z';
    const laosOwner = (lo) => {
      if (unified) return sovSide;
      const s = b.north_share;
      if (lo) return s > 58 ? 'north' : s > 48 ? 'contested' : 'south';
      return s > 40 ? 'north' : s > 30 ? 'contested' : 'south';
    };
    const region = (d, fill, ownerKey, label, lx, ly) => `<path d="${d}" fill="${fill}" stroke="#1b2418" stroke-width="1"/>`
      + (ownerKey ? `<path d="${d}" fill="${ownerKey === 'contested' ? 'url(#hatch)' : tint[ownerKey]}" opacity="${ownerKey === 'contested' ? 1 : 0.22}"/>` : '')
      + `<text x="${lx}" y="${ly}" class="map-region">${label}</text>`;
    g += region(laosUp, '#4b5a3a', laosOwner(false), 'UPPER LAOS', 92, 128);
    g += region(laosLo, '#526040', laosOwner(true), 'LOWER LAOS', 160, 268);
    g += region(camb, '#5a6141', null, 'CAMBODIA', 150, 372);
    g += '<text x="150" y="20" class="map-region">CHINA</text><text x="30" y="300" class="map-region">THAILAND</text>'
      + '<text x="290" y="150" class="map-sea">GULF OF<tspan x="290" dy="9">TONKIN</tspan></text><text x="292" y="330" class="map-sea">SOUTH<tspan x="292" dy="9">CHINA SEA</tspan></text>';
    // Vietnam bands
    MAP_ZONES.forEach((z, i) => {
      const d = bandPath(z.y[0], z.y[1]);
      const o = owners[i];
      g += `<path d="${d}" fill="${z.terrain}" stroke="#1b2418" stroke-width="1.2"><title>${esc(z.label)}: ${o}</title></path>`;
      g += `<path d="${d}" fill="${o === 'contested' ? 'url(#hatch)' : tint[o]}" opacity="${o === 'contested' ? 1 : 0.26}" pointer-events="none"/>`;
    });
    // routes (rail / Route 1) and the trail
    g += `<path d="M200,112 ${MAP_C.slice(3, 14).map(([x, y]) => `L${x - 14},${y}`).join(' ')} L206,402" fill="none" stroke="#e9dcb4" stroke-width="1" stroke-dasharray="3 2" opacity=".55"/>`;
    g += '<path d="M180,150 C150,200 165,260 185,300 C190,330 175,350 185,380" fill="none" stroke="#c98500" stroke-width="1.1" stroke-dasharray="1.5 2.5" opacity=".8"/>';
    // labels, control markers and blocks
    MAP_ZONES.forEach((z, i) => {
      const yMid = (z.y[0] + z.y[1]) / 2;
      const xMid = (xAt(MAP_W, yMid) + xAt(MAP_C, yMid)) / 2;
      const o = owners[i];
      g += `<text x="${(xMid + 4).toFixed(1)}" y="${(z.y[0] + 11).toFixed(1)}" class="map-zone">${esc(z.label)}</text>`;
      const mk = o === 'contested' ? null : b.flags[o];
      g += mk
        ? `<g class="map-marker"><rect x="${(xMid - 30).toFixed(1)}" y="${(z.y[0] + 3).toFixed(1)}" width="22" height="16" rx="2" fill="#efe6cf" stroke="#2b2b2b" stroke-width=".8"/>${flagMini(mk, xMid - 28, z.y[0] + 5, 18)}</g>`
        : `<g class="map-marker"><rect x="${(xMid - 34).toFixed(1)}" y="${(z.y[0] + 3).toFixed(1)}" width="30" height="12" rx="2" fill="#c9b458" stroke="#2b2b2b" stroke-width=".8"/><text x="${(xMid - 19).toFixed(1)}" y="${(z.y[0] + 11.5).toFixed(1)}" class="map-chip">CONTEST</text></g>`;
      const nearFront = front !== null && Math.abs(yMid - front) < 70;
      const by = z.y[0] + 26;
      if (unified) {
        g += blocks(xMid, by, 2, tint[sovSide]);
      } else if (o === 'contested') {
        g += blocks(xMid - 14, by, 2 + Math.round(strN), NORTH_COLOR) + blocks(xMid + 16, by, 2 + Math.round(strS), SOUTH_COLOR);
      } else {
        const str = o === 'north' ? strN : strS;
        g += blocks(xMid, by, Math.max(1, Math.round((nearFront ? 3 : 1) + str * (nearFront ? 2 : 1))), tint[o]);
        if (nearFront) g += blocks(xMid + 22, by + 8, 1, o === 'north' ? SOUTH_COLOR : NORTH_COLOR);
      }
      if (b.us && o === 'south' && nearFront) g += blocks(xMid - 22, by + 10, 2, '#e9eef3', 'disc');
    });
    // cities
    for (const c of MAP_CITIES) {
      g += `<circle cx="${c.x}" cy="${c.y}" r="${c.small ? 2 : 2.8}" fill="#efe6cf" stroke="#111" stroke-width=".8"/>`
        + `<text x="${c.x + 4}" y="${c.y + 3}" class="map-city${c.small ? ' small' : ''}">${esc(c.name)}</text>`;
    }
    // islands (maritime security)
    const isl = (x, y, name) => {
      const ok = b.maritime >= 45;
      return `<path d="M${x},${y - 5} L${x + 5},${y} L${x},${y + 5} L${x - 5},${y}Z" fill="${ok ? '#3fbf7f' : '#ef6b6b'}" stroke="#111" stroke-width=".6"/>`
        + `<text x="${x}" y="${y + 13}" class="map-sea">${name}</text>`;
    };
    g += isl(292, 200, 'PARACELS') + isl(284, 458, 'SPRATLYS');
    // front line
    if (front !== null) {
      const x0 = xAt(MAP_W, front) - 18;
      const x1 = xAt(MAP_C, front) + 10;
      const label = b.structure === 'partition' && b.line ? `${b.line}TH PARALLEL` : 'FRONT LINE';
      g += `<line x1="${x0.toFixed(1)}" y1="${front}" x2="${x1.toFixed(1)}" y2="${front}" stroke="#f0c14b" stroke-width="1.6" stroke-dasharray="5 3"/>`
        + `<text x="${(x1 + 3).toFixed(1)}" y="${front + 3}" class="map-front">${label}</text>`;
      if (b.threat) {
        g += `<g class="map-threat"><circle cx="${(x0 + 6).toFixed(1)}" cy="${front}" r="7" fill="#7a2323" stroke="#ef6b6b"/>`
          + `<text x="${(x0 + 6).toFixed(1)}" y="${front + 3.5}" class="map-warn">!</text>`
          + `<text x="${(x0 - 4).toFixed(1)}" y="${front - 10}" class="map-threat-label">${esc(b.threat.name)}</text></g>`;
      }
    }
    // cartouche
    g += `<g class="map-cartouche"><rect x="6" y="470" width="128" height="62" rx="3" fill="#efe6cf" stroke="#2b2b2b"/>`
      + `<text x="14" y="486" class="map-cart-big">${esc(b.ym)}</text>`
      + `<text x="14" y="499" class="map-cart">${esc(b.status)}</text>`
      + `<rect x="14" y="506" width="110" height="7" fill="${SOUTH_COLOR}"/><rect x="14" y="506" width="${(110 * b.north_share / 100).toFixed(1)}" height="7" fill="${NORTH_COLOR}"/>`
      + `<text x="14" y="525" class="map-cart">${unified ? `SOVEREIGNTY ${Math.round(b.sovereignty)}%` : `NORTH ${Math.round(b.north_share)}% · SOUTH ${Math.round(100 - b.north_share)}%`}</text></g>`;
    svg.setAttribute('viewBox', '0 0 320 540');
    svg.innerHTML = g;
  }

  // ================================================================================================ faction flags
  // Small inline SVG flags (3:2, viewBox 30×20). The Royal Lao emblem is a simplified silhouette.
  function starPath(cx, cy, R) {
    const rIn = R * 0.382;
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 ? rIn : R;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
    }
    return `M${pts.join('L')}Z`;
  }
  const STAR = starPath(15, 10.4, 6);
  const FLAGS = {
    drv: { title: 'Democratic Republic of Vietnam', body:
      `<rect width="30" height="20" fill="#da251d"/><path d="${STAR}" fill="#ffde00"/>` },
    nlf: { title: 'National Liberation Front', body:
      `<rect width="30" height="10" fill="#da251d"/><rect y="10" width="30" height="10" fill="#1f6fc5"/><path d="${STAR}" fill="#ffde00"/>` },
    lao: { title: 'Lao Issara / Pathet Lao', body:
      '<rect width="30" height="20" fill="#ce1126"/><rect y="5" width="30" height="10" fill="#002868"/><circle cx="15" cy="10" r="4" fill="#fff"/>' },
    fra: { title: 'French Union (France)', body:
      '<rect width="10" height="20" fill="#0055a4"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ef4135"/>' },
    sov: { title: 'State of Vietnam / Republic of Vietnam', body:
      '<rect width="30" height="20" fill="#ffd700"/><g fill="#da251d"><rect y="6.67" width="30" height="1.33"/>'
      + '<rect y="9.33" width="30" height="1.33"/><rect y="12" width="30" height="1.33"/></g>' },
    caodai: { title: 'Cao Dai', body:
      '<rect width="30" height="6.67" fill="#ffd200"/><rect y="6.67" width="30" height="6.67" fill="#1f5fbf"/>'
      + '<rect y="13.33" width="30" height="6.67" fill="#d0202a"/>' },
    hoahao: { title: 'Hoa Hao', body: '<rect width="30" height="20" fill="#8a4b2a"/>' },
    // Foreign patrons (simplified: the USSR emblem is reduced to its star, the US canton has no stars).
    prc: { title: "People's Republic of China", body:
      `<rect width="30" height="20" fill="#de2910"/><g fill="#ffde00"><path d="${starPath(5, 5.2, 3)}"/>`
      + `<path d="${starPath(10, 2, 1)}"/><path d="${starPath(12, 4, 1)}"/><path d="${starPath(12, 7, 1)}"/>`
      + `<path d="${starPath(10, 9, 1)}"/></g>` },
    ussr: { title: 'Soviet Union', body:
      `<rect width="30" height="20" fill="#cc0000"/><path d="${starPath(5, 3.4, 1.6)}" fill="none" stroke="#ffd700" stroke-width="0.5"/>`
      + '<path d="M3 9.5 L7 5.5 L8 6.5 L4 10.5Z" fill="#ffd700"/><path d="M4.2 6.2 A3.4 3.4 0 1 0 8.6 9.4 L7.6 9 A2.4 2.4 0 1 1 4.6 7Z" fill="#ffd700"/>' },
    usa: { title: 'United States', body:
      `<rect width="30" height="20" fill="#fff"/><g fill="#b22234">${[0, 2, 4, 6, 8, 10, 12].map((i) => `<rect y="${(i * 20 / 13).toFixed(2)}" width="30" height="${(20 / 13).toFixed(2)}"/>`).join('')}</g>`
      + '<rect width="12" height="10.77" fill="#3c3b6e"/>' },
    rlg: { title: 'Kingdom of Laos', body:
      '<rect width="30" height="20" fill="#ce1126"/><g fill="#fff">'
      + '<rect x="14.7" y="2.2" width="0.6" height="6"/><rect x="13.6" y="2.6" width="2.8" height="0.8"/>'
      + '<rect x="13" y="3.8" width="4" height="0.8"/><rect x="12.4" y="5" width="5.2" height="0.8"/>'
      + '<ellipse cx="16" cy="11.4" rx="4.6" ry="2.5"/><circle cx="10.6" cy="10.4" r="1.5"/>'
      + '<circle cx="12.1" cy="9.6" r="1.5"/><circle cx="13.6" cy="9.4" r="1.4"/>'
      + '<rect x="9.4" y="10.8" width="0.8" height="3.4"/><rect x="12.3" y="12.6" width="1.2" height="2.4"/>'
      + '<rect x="14.6" y="12.8" width="1.2" height="2.2"/><rect x="17" y="12.8" width="1.2" height="2.2"/>'
      + '<rect x="19.2" y="12.4" width="1.2" height="2.6"/><rect x="9" y="15" width="12.5" height="1"/>'
      + '<rect x="10" y="16" width="10.5" height="1.2"/></g>' },
  };

  /** Inline SVG flag for a faction flag key ('drv', 'nlf', 'lao', 'fra', 'sov', 'caodai', 'hoahao', 'rlg'). */
  function flagSvg(key, { cls = 'flag', label = true } = {}) {
    const f = FLAGS[key] || FLAGS.drv;
    const a11y = label ? `role="img" aria-label="${esc(`Flag: ${f.title}`)}"` : 'aria-hidden="true"';
    return `<svg class="${esc(cls)}" viewBox="0 0 30 20" preserveAspectRatio="none" ${a11y}><title>${esc(f.title)}</title>${f.body}</svg>`;
  }

  BC.charts = { esc, renderLegend, renderLineChart, renderRadar, renderBoardMap, flagSvg, FLAG_KEYS: Object.keys(FLAGS) };
})(typeof window !== 'undefined' ? window : globalThis);
