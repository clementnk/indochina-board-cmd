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

  BC.charts = { esc, renderLegend, renderLineChart, renderRadar, flagSvg, FLAG_KEYS: Object.keys(FLAGS) };
})(typeof window !== 'undefined' ? window : globalThis);
