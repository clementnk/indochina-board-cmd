// INDOCHINA-2025 // BOARD_CMD — 04-charts.js
// SVG: campaign line chart (+ dice-intervention markers), the hex theater map and faction flags.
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

  }

  // ================================================================================================ board map (hex)
  // Hex theater map built from real geography: MAP_HEX (generated by scripts/build_map.py from Natural Earth, public
  // domain) lists Vietnam's hexes with their terrain color and band (0-7 north→south, band 3/4 meet at 17°N) plus Laos
  // and Cambodia. Hexes are drawn as raised tiles (2.5D). The static layer is built once; each turn only the overlay
  // (control tint per band, markers, counters, lines, cartouche) is redrawn.
  // <map-hex> generated by scripts/build_map.py from Natural Earth (public domain); do not edit by hand.
  const MAP_HEX = {"w":636,"h":936,"r":7.0,"lon0":100.0,"lat1":23.6,"ppd":60,"edges":[21.3,20.0,18.6,17.0,14.5,12.0,10.4],"vn":[[26,2,0,"c1cbaf"],[24,3,0,"b0bd9e"],[25,3,0,"b2bda1"],[26,3,0,"aeb99f"],[27,3,0,"adb9a1"],[24,4,0,"afbea2"],[25,4,0,"a3b39c"],[26,4,0,"a8b89c"],[27,4,0,"aeba9f"],[28,4,0,"d6ddc1"],[29,4,0,"aab79e"],[30,4,0,"b9c5a7"],[32,4,0,"cad2af"],[12,5,0,"a9bcac"],[16,5,0,"b0bdaa"],[18,5,0,"b5c2a4"],[20,5,0,"bdc8ab"],[21,5,0,"b7bfa4"],[22,5,0,"b9bfa7"],[23,5,0,"b2bfa9"],[24,5,0,"95a48b"],[25,5,0,"b4c6ab"],[26,5,0,"afb99c"],[27,5,0,"c3cfb6"],[28,5,0,"c3d0b5"],[29,5,0,"b4be9f"],[30,5,0,"d4dbb8"],[31,5,0,"bbc7aa"],[32,5,0,"bdcbab"],[33,5,0,"bdcbab"],[12,6,0,"9eb4a1"],[13,6,0,"9eb59f"],[14,6,0,"8da393"],[16,6,0,"bdc9b0"],[17,6,0,"a3b49f"],[18,6,0,"96a491"],[19,6,0,"abbca0"],[20,6,0,"c0cfad"],[21,6,0,"aeb69a"],[22,6,0,"9dab90"],[23,6,0,"a6b29a"],[24,6,0,"a4b49b"],[25,6,0,"d1dcc1"],[26,6,0,"aabba2"],[27,6,0,"adb89a"],[28,6,0,"b8c5a8"],[29,6,0,"b0bea3"],[30,6,0,"b1bea1"],[31,6,0,"bbcdb1"],[32,6,0,"c0cdaf"],[11,7,0,"90a88f"],[12,7,0,"9fb69c"],[13,7,0,"a1af97"],[14,7,0,"9eb09d"],[15,7,0,"889983"],[16,7,0,"96a88f"],[17,7,0,"b3c0a4"],[18,7,0,"b3c6b5"],[19,7,0,"acb69f"],[20,7,0,"c4d0af"],[21,7,0,"d0d9bb"],[22,7,0,"bdc3a3"],[23,7,0,"b8c2a2"],[24,7,0,"b6c8ad"],[25,7,0,"b2c2a4"],[26,7,0,"9caf97"],[27,7,0,"aec0a9"],[28,7,0,"c3ceb4"],[29,7,0,"beccb2"],[30,7,0,"adc1a6"],[31,7,0,"c1cfb0"],[32,7,0,"c0d1b3"],[12,8,0,"a2baa1"],[13,8,0,"9eb59b"],[14,8,0,"8da48d"],[15,8,0,"9fb49c"],[16,8,0,"a8b9a2"],[17,8,0,"c0ccad"],[18,8,0,"a3b099"],[19,8,0,"8ea594"],[20,8,0,"b9cbb8"],[21,8,0,"c7d1b2"],[22,8,0,"becaaa"],[23,8,0,"b6c1a2"],[24,8,0,"c7d2b2"],[25,8,0,"9caf96"],[26,8,0,"bbcbab"],[27,8,0,"b3c7ab"],[28,8,0,"a6b8a0"],[29,8,0,"abbba0"],[30,8,0,"9db298"],[31,8,0,"baccaf"],[32,8,0,"c4d1b0"],[12,9,0,"9fb69e"],[13,9,0,"b6cbb5"],[14,9,0,"b2c5b0"],[15,9,0,"a4b8a2"],[16,9,0,"b7c4ab"],[17,9,0,"c6d3b7"],[18,9,0,"bdcaad"],[19,9,0,"b0c0a9"],[20,9,0,"b2c0ab"],[21,9,0,"b9c6a9"],[22,9,0,"beccae"],[23,9,0,"c3cfb0"],[24,9,0,"b4c7ab"],[25,9,0,"cbd7b6"],[26,9,0,"c8d6b8"],[27,9,0,"b4c8ab"],[28,9,0,"afc4a7"],[29,9,0,"b2c5ab"],[30,9,0,"b4c7ac"],[31,9,0,"c0d2b8"],[32,9,0,"c5d2b1"],[13,10,0,"9fb79e"],[14,10,0,"bed2b8"],[15,10,0,"b2c0a6"],[16,10,0,"acb9a1"],[17,10,0,"b4c2a7"],[18,10,0,"bfceb3"],[19,10,0,"c3d0b8"],[20,10,0,"bccbb5"],[21,10,0,"91a190"],[22,10,0,"a2b197"],[23,10,0,"cad1af"],[24,10,0,"c6d4b3"],[25,10,0,"cdd7b9"],[26,10,0,"d7e0bc"],[27,10,0,"cad4b4"],[28,10,0,"becead"],[29,10,0,"beccb1"],[30,10,0,"bccfba"],[31,10,0,"c5d3b4"],[32,10,0,"bcccaf"],[33,10,0,"cdd4b3"],[34,10,0,"d2dbbc"],[15,11,0,"b3c4b0"],[16,11,0,"b4bea8"],[17,11,0,"b1c2a7"],[18,11,0,"b1c2a8"],[19,11,0,"a4b39b"],[20,11,0,"a4b5a3"],[21,11,0,"aabba6"],[22,11,0,"adb89a"],[23,11,0,"aebba0"],[24,11,0,"ccd7b5"],[25,11,0,"d6ddb7"],[26,11,0,"cdd6b5"],[27,11,0,"c3cfaf"],[28,11,0,"d4dbb6"],[29,11,0,"c6d3b4"],[30,11,0,"c1ceb0"],[31,11,0,"abc1a5"],[32,11,0,"c9d3b3"],[33,11,0,"d5ddbe"],[34,11,0,"d6ddb9"],[35,11,0,"c6d4b6"],[15,12,0,"b2c5a9"],[16,12,0,"ced9bb"],[17,12,0,"bcc6af"],[18,12,0,"b9c9ab"],[19,12,0,"c9d5b5"],[20,12,0,"b2bfa1"],[21,12,0,"a9bcae"],[22,12,0,"b8c2a6"],[23,12,0,"a4b49f"],[24,12,0,"c3ccaa"],[25,12,0,"dde1b8"],[26,12,0,"dce1b9"],[27,12,0,"d3d8b6"],[28,12,0,"a6b498"],[29,12,0,"e0e4ba"],[30,12,0,"dde1ba"],[31,12,0,"d1d9b4"],[32,12,0,"ccd6b6"],[33,12,0,"d1d9b7"],[34,12,0,"c6d0b0"],[35,12,0,"b9caac"],[36,12,0,"b1be9f"],[37,12,0,"c3cfb6"],[38,12,0,"aeb89a"],[39,12,0,"a6c5c5"],[14,13,0,"abbc9f"],[15,13,0,"d2dcc0"],[16,13,0,"b9c1a6"],[17,13,0,"b9c7b0"],[18,13,0,"b6c4a7"],[19,13,0,"c0ccac"],[20,13,0,"c1ccac"],[21,13,0,"a8b7a0"],[22,13,0,"a5b39c"],[23,13,0,"abb699"],[24,13,0,"bbc8a8"],[25,13,0,"dbe1bb"],[26,13,0,"e6e6bc"],[27,13,0,"e4e6bc"],[28,13,0,"d8ddb6"],[29,13,0,"e7e8bd"],[30,13,0,"e4e6bc"],[31,13,0,"e3e5ba"],[32,13,0,"dce2bd"],[33,13,0,"cad8bd"],[34,13,0,"bccab0"],[35,13,0,"c7d3b5"],[36,13,0,"b4c7ae"],[37,13,0,"b3ccc4"],[15,14,1,"b1bfa6"],[16,14,1,"b5c7ad"],[17,14,1,"beccaf"],[18,14,1,"c9d1b8"],[19,14,1,"b6c6ab"],[20,14,1,"cbd4b1"],[21,14,1,"c0c8aa"],[22,14,1,"bbc6a8"],[23,14,1,"bcc4a4"],[24,14,1,"adbfa4"],[25,14,1,"c7d1b0"],[26,14,1,"d9deb8"],[27,14,1,"e9eabe"],[28,14,1,"e2e3bb"],[29,14,1,"e6e8bc"],[30,14,1,"e2e5bc"],[31,14,1,"e9e9bd"],[32,14,1,"d2d8b3"],[33,14,1,"b7c8ae"],[34,14,1,"bac8ab"],[35,14,1,"a9c1a6"],[36,14,1,"adbfa5"],[37,14,1,"aac7bb"],[15,15,1,"abbea2"],[16,15,1,"c9d8c4"],[17,15,1,"a6b59a"],[18,15,1,"becaac"],[19,15,1,"b9c2a1"],[20,15,1,"becaac"],[21,15,1,"c4d2b4"],[22,15,1,"acbc9f"],[23,15,1,"ccd5ba"],[24,15,1,"bfcbb0"],[25,15,1,"c3cfb1"],[26,15,1,"c9d2af"],[27,15,1,"dfe1b7"],[28,15,1,"e7e7be"],[29,15,1,"e4e6bc"],[30,15,1,"dee3bb"],[31,15,1,"e9eabe"],[32,15,1,"e8e9bd"],[33,15,1,"bbd3c9"],[34,15,1,"acc8c1"],[35,15,1,"adc8c2"],[17,16,1,"aec2aa"],[18,16,1,"c3d3ba"],[22,16,1,"a2b49a"],[23,16,1,"b7c1a4"],[24,16,1,"bcc7ac"],[25,16,1,"aebaa1"],[26,16,1,"b4c0a2"],[27,16,1,"c9d3b3"],[28,16,1,"d9dcb4"],[29,16,1,"eaebbe"],[30,16,1,"e5e8bd"],[31,16,1,"e5e8bd"],[32,16,1,"e9eabe"],[33,16,1,"e5e7bd"],[23,17,1,"98aa92"],[24,17,1,"b4c3aa"],[25,17,1,"b8c3a6"],[26,17,1,"ccd7ba"],[27,17,1,"bcc8aa"],[28,17,1,"dfe5bc"],[29,17,1,"e3e6bc"],[30,17,1,"e5e7bd"],[31,17,1,"e5e8bd"],[32,17,1,"cedcc2"],[22,18,1,"cbd7bc"],[23,18,1,"c2d3bb"],[24,18,1,"a0b29b"],[25,18,1,"b6c3a8"],[26,18,1,"a0b399"],[27,18,1,"d0dab6"],[28,18,1,"ccd6b2"],[29,18,1,"d1d7b4"],[30,18,1,"e0e4bb"],[31,18,1,"e7e9be"],[32,18,1,"e7e9be"],[23,19,1,"acbda5"],[24,19,1,"c1cdb4"],[25,19,1,"b6c3a7"],[26,19,1,"c3d0b1"],[27,19,1,"becbaa"],[28,19,1,"d3dab3"],[29,19,1,"dfe4bb"],[30,19,1,"e4e7bc"],[31,19,1,"e7e9be"],[25,20,1,"9daf97"],[26,20,1,"c2cead"],[27,20,1,"d7dcb6"],[28,20,1,"e5e7be"],[29,20,1,"dadfb9"],[30,20,1,"e5e8bd"],[31,20,1,"cadac6"],[24,21,2,"98b097"],[25,21,2,"a2b69f"],[26,21,2,"d5dbb4"],[27,21,2,"e6e9be"],[28,21,2,"e5e7bd"],[29,21,2,"b4d0cc"],[24,22,2,"9fb5a0"],[25,22,2,"a2b79e"],[26,22,2,"bbcbad"],[27,22,2,"c5d4b3"],[28,22,2,"e0e3b9"],[29,22,2,"c6d7c4"],[20,23,2,"bac9b1"],[21,23,2,"b7c3a7"],[22,23,2,"a1b096"],[23,23,2,"b0bb9f"],[24,23,2,"bfcaac"],[25,23,2,"b0c3a6"],[26,23,2,"b0c5a8"],[27,23,2,"c7d5b5"],[28,23,2,"dae0bd"],[20,24,2,"adbdaa"],[21,24,2,"c8d7b9"],[22,24,2,"9bae93"],[23,24,2,"c8d6bf"],[24,24,2,"9db69d"],[25,24,2,"b0bfa6"],[26,24,2,"c0cbaa"],[27,24,2,"dee2bb"],[28,24,2,"d4dcb6"],[20,25,2,"9cb29e"],[21,25,2,"a4b7a1"],[22,25,2,"b3c4a8"],[23,25,2,"bdcaae"],[24,25,2,"b0c3a7"],[25,25,2,"becbb0"],[26,25,2,"dbdfb7"],[27,25,2,"dee1b9"],[28,25,2,"aac9cb"],[22,26,2,"98af98"],[23,26,2,"a1b69e"],[24,26,2,"c5d1b1"],[25,26,2,"d3dab7"],[26,26,2,"dfe3be"],[27,26,2,"d5d8b2"],[28,26,2,"abcbcd"],[23,27,2,"a5bea5"],[24,27,2,"b0bea3"],[25,27,2,"d4dcb7"],[26,27,2,"dde2ba"],[27,27,2,"e0e3bc"],[26,28,2,"c2ceac"],[27,28,2,"e0e2ba"],[28,28,2,"e8e9be"],[25,29,3,"99af95"],[26,29,3,"b5c4a5"],[27,29,3,"e5e7bd"],[28,29,3,"e1e4c1"],[26,30,3,"b0c4ac"],[27,30,3,"cbd6b9"],[28,30,3,"d1dab6"],[29,30,3,"ededc0"],[26,31,3,"adc3b0"],[27,31,3,"9eb399"],[28,31,3,"d2ddb9"],[29,31,3,"d3ddba"],[30,31,3,"dde1bb"],[28,32,3,"a2b79d"],[29,32,3,"bbcdb0"],[30,32,3,"b1c6a9"],[31,32,3,"cfd8b7"],[32,32,3,"b2cfcb"],[28,33,3,"96a890"],[29,33,3,"bcccaf"],[30,33,3,"c2d0af"],[31,33,3,"c7d3b9"],[29,34,3,"b3c8b0"],[30,34,3,"c4d6be"],[31,34,3,"c0cbab"],[32,34,3,"ccd9c0"],[29,35,3,"bacdb3"],[30,35,3,"a7bea4"],[31,35,3,"b9cdb6"],[32,35,3,"d0dabf"],[31,36,3,"aec3aa"],[32,36,3,"aec1a5"],[33,36,3,"dadcb6"],[31,37,3,"a2baa0"],[32,37,3,"b0c5a8"],[33,37,3,"dce2bb"],[34,37,3,"d7dec0"],[33,38,4,"a9bca7"],[34,38,4,"bccdad"],[35,38,4,"dfe2bb"],[32,39,4,"bfccb1"],[33,39,4,"b0c0a4"],[34,39,4,"d3dab6"],[35,39,4,"e2e5bc"],[36,39,4,"bbd1c9"],[33,40,4,"c6ceb0"],[34,40,4,"c4d3b9"],[35,40,4,"c0cfb2"],[36,40,4,"dadfb9"],[37,40,4,"dce0bf"],[34,41,4,"bfd1b6"],[35,41,4,"b5c9b4"],[36,41,4,"cbd7bb"],[37,41,4,"dde2bc"],[38,41,4,"bad1c7"],[36,42,4,"b4c5a8"],[37,42,4,"adc3aa"],[38,42,4,"c0cfb0"],[39,42,4,"c0d3c3"],[40,42,4,"9fc2c8"],[36,43,4,"acbea4"],[37,43,4,"b3c7af"],[38,43,4,"b6cbb6"],[39,43,4,"b5c8b3"],[40,43,4,"b9d1c6"],[37,44,4,"9cb098"],[38,44,4,"a8b79e"],[39,44,4,"aebea7"],[40,44,4,"b4bf9f"],[41,44,4,"e4e6be"],[36,45,4,"97ad96"],[37,45,4,"a5bca2"],[38,45,4,"a2b7a1"],[39,45,4,"a2b59f"],[40,45,4,"c7d2b6"],[41,45,4,"e8e8bf"],[37,46,4,"afc5ac"],[38,46,4,"a8bfaa"],[39,46,4,"9fb59c"],[40,46,4,"c9d4b3"],[41,46,4,"ced5b4"],[42,46,4,"e1e3bb"],[38,47,4,"b0c1a8"],[39,47,4,"98af99"],[40,47,4,"cbd4b4"],[41,47,4,"c9d8c2"],[42,47,4,"c6d0b2"],[43,47,4,"b6cec6"],[38,48,4,"a5bca7"],[39,48,4,"a5bba6"],[40,48,4,"adc1ac"],[41,48,4,"bcceaf"],[42,48,4,"b4c5ab"],[43,48,4,"dfe1b8"],[44,48,4,"bbd1c4"],[37,49,4,"98b09b"],[38,49,4,"bbcbb3"],[39,49,4,"92a28e"],[40,49,4,"a5b9a5"],[41,49,4,"adb99b"],[42,49,4,"d3dfc8"],[43,49,4,"dbdeb9"],[38,50,4,"c5cfb4"],[39,50,4,"b0c0a7"],[40,50,4,"a9bca3"],[41,50,4,"b2c8b0"],[42,50,4,"b5c3ab"],[43,50,4,"b2c2a5"],[44,50,4,"d6ddbb"],[37,51,4,"c0d2b7"],[38,51,4,"ccd7b8"],[39,51,4,"adc0a7"],[40,51,4,"a2baa0"],[41,51,4,"b1c8b1"],[42,51,4,"bbcbb3"],[43,51,4,"bcceb2"],[44,51,4,"bcc9aa"],[38,52,4,"adc1ab"],[39,52,4,"c5d1af"],[40,52,4,"b3c4aa"],[41,52,4,"b4c8b1"],[42,52,4,"9db99f"],[43,52,4,"9ebaa0"],[44,52,4,"a3b398"],[45,52,4,"b6cfc9"],[36,53,5,"a0b4a1"],[37,53,5,"b7c9b2"],[38,53,5,"bdcbae"],[39,53,5,"dfe4c0"],[40,53,5,"a8c1a7"],[41,53,5,"a0b49f"],[42,53,5,"aabfa3"],[43,53,5,"a9bda2"],[44,53,5,"cbd6b5"],[37,54,5,"a6c0a7"],[38,54,5,"9eb59f"],[39,54,5,"c7d3b5"],[40,54,5,"c2d0b2"],[41,54,5,"b3c4a9"],[42,54,5,"adc1a5"],[43,54,5,"a6b89c"],[44,54,5,"9eb49e"],[45,54,5,"d9ddb6"],[37,55,5,"c7d5b6"],[38,55,5,"c3d1b4"],[39,55,5,"d5debc"],[40,55,5,"ced8b5"],[41,55,5,"b2bca0"],[42,55,5,"d6dbb6"],[43,55,5,"c5cfb1"],[44,55,5,"e3e3bb"],[45,55,5,"c4cdaa"],[37,56,5,"b1c9ae"],[38,56,5,"cbd6b4"],[39,56,5,"d1dab8"],[40,56,5,"c7d0af"],[41,56,5,"ccd5b4"],[42,56,5,"d1dab7"],[43,56,5,"b5c8b1"],[44,56,5,"aabfa9"],[45,56,5,"d8dcba"],[46,56,5,"aac8ce"],[37,57,5,"bbcdb0"],[38,57,5,"bfd0b1"],[39,57,5,"ccd7b7"],[40,57,5,"c5d0b0"],[41,57,5,"ced7b5"],[42,57,5,"c1d2b9"],[43,57,5,"b2c5ad"],[44,57,5,"bcc6aa"],[45,57,5,"a9bcab"],[38,58,5,"c1ceae"],[39,58,5,"ced9bb"],[40,58,5,"d1dab8"],[41,58,5,"c5d2b1"],[42,58,5,"d1dcb8"],[43,58,5,"a2baa2"],[44,58,5,"b4c5a9"],[45,58,5,"b8c8aa"],[37,59,5,"d3dcb9"],[38,59,5,"d2dcb9"],[39,59,5,"c1d2b5"],[40,59,5,"d2dcbd"],[41,59,5,"ccd8bd"],[42,59,5,"d1d8b6"],[43,59,5,"b8c8ae"],[44,59,5,"b8c9ab"],[45,59,5,"ced4b3"],[38,60,5,"d1dcba"],[39,60,5,"dbe2bd"],[40,60,5,"cfdcbf"],[41,60,5,"d5ddbb"],[42,60,5,"b1c5a8"],[43,60,5,"ccd6b3"],[44,60,5,"c2cdac"],[45,60,5,"bcccad"],[46,60,5,"cad5be"],[37,61,5,"c9d7b8"],[38,61,5,"c8d4b4"],[39,61,5,"d6e0bf"],[40,61,5,"d3dcbc"],[41,61,5,"cfd6b2"],[42,61,5,"b7c7a8"],[43,61,5,"d8e0bd"],[44,61,5,"cedbbc"],[45,61,5,"d5debe"],[46,61,5,"b9cab3"],[38,62,5,"b5ccb0"],[39,62,5,"dee5c1"],[40,62,5,"d5dfc0"],[41,62,5,"cbd3b0"],[42,62,5,"dfe3bc"],[43,62,5,"d9e0c3"],[44,62,5,"d0dbc0"],[45,62,5,"a5baa5"],[46,62,5,"97b1af"],[37,63,5,"bbcfb4"],[38,63,5,"d2dbb8"],[39,63,5,"dee4c1"],[40,63,5,"ced8b5"],[41,63,5,"e0e5c1"],[42,63,5,"bbd0b6"],[43,63,5,"b7caaf"],[44,63,5,"a9b597"],[45,63,5,"bbcfc1"],[46,63,5,"97bcc3"],[38,64,5,"d6dfbd"],[39,64,5,"d0dab7"],[40,64,5,"c4d4b5"],[41,64,5,"c4d6c1"],[42,64,5,"91a590"],[43,64,5,"9cb09d"],[44,64,5,"a7b89c"],[45,64,5,"b3c4a9"],[46,64,5,"8cb0b7"],[35,65,5,"afc7b0"],[36,65,5,"b6cbb0"],[37,65,5,"ced8b4"],[38,65,5,"a3baa4"],[39,65,5,"afc7ac"],[40,65,5,"cedabf"],[41,65,5,"adc1ae"],[42,65,5,"c0d4c1"],[43,65,5,"9dab90"],[44,65,5,"d5ddbc"],[45,65,5,"bfd1c2"],[34,66,5,"b0c8ac"],[35,66,5,"c6d5b7"],[36,66,5,"b5ccaf"],[37,66,5,"cbd7b6"],[38,66,5,"beccac"],[39,66,5,"afc4a6"],[40,66,5,"b6c7ad"],[41,66,5,"b6c6b4"],[42,66,5,"b1c2a7"],[43,66,5,"a1b49f"],[44,66,5,"aebea2"],[45,66,5,"afb89a"],[32,67,6,"d2dcbb"],[33,67,6,"d6deba"],[34,67,6,"d0dcbb"],[35,67,6,"d4ddba"],[36,67,6,"cddabd"],[37,67,6,"c0ceaf"],[38,67,6,"c6d5bc"],[39,67,6,"bacdb7"],[40,67,6,"cbd7b8"],[41,67,6,"b9c6a9"],[42,67,6,"b9c8ab"],[43,67,6,"afbfa1"],[44,67,6,"b4bda1"],[45,67,6,"a8c6ca"],[30,68,6,"cedab6"],[32,68,6,"c6d5b4"],[33,68,6,"d0dbb9"],[34,68,6,"c6d6b6"],[35,68,6,"d2ddbc"],[36,68,6,"c1d2b4"],[37,68,6,"a8c0a7"],[38,68,6,"c1d3b9"],[39,68,6,"cbd7b5"],[40,68,6,"c7d3b3"],[41,68,6,"d7dcb8"],[42,68,6,"d0d7b7"],[43,68,6,"b1bb9f"],[44,68,6,"d2d8b5"],[45,68,6,"c8d0b1"],[29,69,6,"d9dfb9"],[30,69,6,"dfe3bc"],[31,69,6,"cbd8b5"],[32,69,6,"d5debb"],[33,69,6,"d5deba"],[34,69,6,"d7dfbc"],[35,69,6,"afc6ab"],[36,69,6,"cad8b6"],[37,69,6,"bfceb3"],[38,69,6,"cfd7b4"],[39,69,6,"d6e0bf"],[40,69,6,"aabaa4"],[41,69,6,"b9c4a6"],[42,69,6,"a1b79e"],[43,69,6,"a8b498"],[44,69,6,"cddac7"],[29,70,6,"e2e5bc"],[30,70,6,"e3e5bd"],[31,70,6,"dfe1b9"],[32,70,6,"d1dab6"],[33,70,6,"d0dbb8"],[34,70,6,"d0dab8"],[35,70,6,"adc7ab"],[36,70,6,"b4c7aa"],[37,70,6,"d6dfbc"],[38,70,6,"bdcfb7"],[39,70,6,"a5b599"],[40,70,6,"a8bb9f"],[41,70,6,"a9b79c"],[42,70,6,"becfb2"],[43,70,6,"bac5a6"],[44,70,6,"b2c6b8"],[30,71,6,"d9e0bb"],[31,71,6,"dce2bc"],[32,71,6,"cdd9b7"],[33,71,6,"ccd8b7"],[34,71,6,"b9ceaf"],[35,71,6,"d6d5b2"],[36,71,6,"cfdab8"],[37,71,6,"e0e4bd"],[38,71,6,"bcccb1"],[39,71,6,"b2c5ab"],[40,71,6,"d9dcb5"],[41,71,6,"e6e7c2"],[42,71,6,"b0cbca"],[31,72,6,"dfe3bc"],[32,72,6,"dbe2bc"],[33,72,6,"d9e0bb"],[34,72,6,"e1e5bd"],[35,72,6,"d6dfbc"],[36,72,6,"d2dcba"],[37,72,6,"dae1bd"],[38,72,6,"bed0b3"],[39,72,6,"b7c4a6"],[40,72,6,"d8ddb6"],[41,72,6,"dfdbbb"],[25,73,6,"e2e7bc"],[26,73,6,"e5e9bd"],[27,73,6,"e4e7be"],[28,73,6,"e4e7bd"],[29,73,6,"e1e5bc"],[30,73,6,"e7e9bd"],[31,73,6,"e2e6bd"],[32,73,6,"e0e4bd"],[33,73,6,"e3e4bc"],[34,73,6,"d7dfbb"],[35,73,6,"ccdaba"],[36,73,6,"d7deb8"],[37,73,6,"dee3c2"],[38,73,6,"d8deba"],[39,73,6,"dbdcba"],[25,74,6,"e4e8be"],[26,74,6,"dbe2ba"],[27,74,6,"e0e4bd"],[28,74,6,"dfe4bc"],[29,74,6,"e3e7bd"],[30,74,6,"d7dfb9"],[31,74,6,"d2dcb8"],[32,74,6,"e4e8bf"],[33,74,6,"e5e7bd"],[34,74,6,"cad9bf"],[35,74,6,"dce2be"],[36,74,6,"cbd7b5"],[37,74,6,"c7d4b2"],[38,74,6,"c2d4c2"],[22,75,6,"e4e7bd"],[23,75,6,"e5e6bd"],[24,75,6,"dfe4be"],[25,75,6,"e1e5bd"],[26,75,6,"e4e7bd"],[27,75,6,"dee4bc"],[28,75,6,"dbe2ba"],[29,75,6,"e4e8bd"],[30,75,6,"d0dbb8"],[31,75,6,"dce2bb"],[32,75,6,"e0e6c0"],[33,75,6,"d2dfc2"],[34,75,6,"b4cec5"],[35,75,6,"bed0bf"],[36,75,6,"b9d0c4"],[20,76,7,"a7c5ba"],[23,76,7,"dde2bb"],[24,76,7,"e4e7bd"],[25,76,7,"dce2ba"],[26,76,7,"e1e6bd"],[27,76,7,"e6e9be"],[28,76,7,"d9e1ba"],[29,76,7,"dee4bc"],[30,76,7,"e6e8be"],[31,76,7,"ccd9b7"],[32,76,7,"c9d9bf"],[33,76,7,"c0d6c8"],[24,77,7,"c7d8c5"],[25,77,7,"e4e7bd"],[26,77,7,"ecedbf"],[27,77,7,"e9ebbe"],[28,77,7,"e1e5bd"],[29,77,7,"e2e6bd"],[30,77,7,"d8e1c0"],[31,77,7,"d3debd"],[32,77,7,"e5e8be"],[33,77,7,"a8c9cc"],[26,78,7,"e7e9be"],[27,78,7,"e7e9bd"],[28,78,7,"dde3bb"],[29,78,7,"d0dec3"],[30,78,7,"dde3bc"],[31,78,7,"e6e8bd"],[32,78,7,"c7d8c4"],[33,78,7,"a4c6ca"],[24,79,7,"e6e8be"],[25,79,7,"e8eabf"],[26,79,7,"e3e7bd"],[27,79,7,"eaebbf"],[28,79,7,"dae1bb"],[29,79,7,"e6eac0"],[30,79,7,"cedcc1"],[31,79,7,"e4e7be"],[32,79,7,"9cc4d1"],[24,80,7,"aeccc8"],[25,80,7,"dae1bb"],[26,80,7,"e2e5bc"],[27,80,7,"e0e5bd"],[28,80,7,"e3e7bd"],[29,80,7,"eaebbf"],[30,80,7,"dfe4bb"],[31,80,7,"c7d8c3"],[32,80,7,"cfdbc0"],[24,81,7,"c0d2b3"],[25,81,7,"e1e6bd"],[26,81,7,"dde2bb"],[27,81,7,"e9ebbf"],[28,81,7,"e7e9be"],[29,81,7,"e9e8bd"],[30,81,7,"c8d9c5"],[24,82,7,"b6cfc1"],[25,82,7,"dfe4bc"],[26,82,7,"dfe4bc"],[27,82,7,"ebecbf"],[28,82,7,"e8e9be"],[29,82,7,"afcdcd"],[24,83,7,"e2e6bc"],[25,83,7,"dfe5bc"],[26,83,7,"e0e4bc"],[24,84,7,"bed3bf"],[25,84,7,"cfdab7"],[26,84,7,"dee0ba"],[24,85,7,"bad0bf"],[25,85,7,"c3d7c5"]],"laos_upper":[[8,7],[9,7],[10,7],[8,8],[9,8],[10,8],[11,8],[8,9],[9,9],[10,9],[11,9],[9,10],[10,10],[11,10],[12,10],[9,11],[10,11],[11,11],[12,11],[13,11],[14,11],[9,12],[10,12],[11,12],[12,12],[13,12],[14,12],[4,13],[5,13],[9,13],[10,13],[11,13],[12,13],[13,13],[4,14],[5,14],[6,14],[7,14],[8,14],[9,14],[10,14],[11,14],[12,14],[13,14],[14,14],[3,15],[4,15],[5,15],[6,15],[7,15],[8,15],[9,15],[10,15],[11,15],[12,15],[13,15],[14,15],[2,16],[3,16],[4,16],[5,16],[6,16],[7,16],[8,16],[9,16],[10,16],[11,16],[12,16],[13,16],[14,16],[15,16],[16,16],[19,16],[20,16],[21,16],[1,17],[2,17],[3,17],[4,17],[5,17],[6,17],[7,17],[8,17],[9,17],[10,17],[11,17],[12,17],[13,17],[14,17],[15,17],[16,17],[17,17],[18,17],[19,17],[20,17],[21,17],[22,17],[1,18],[2,18],[3,18],[4,18],[5,18],[6,18],[7,18],[8,18],[9,18],[10,18],[11,18],[12,18],[13,18],[14,18],[15,18],[16,18],[17,18],[18,18],[19,18],[20,18],[21,18],[0,19],[2,19],[3,19],[4,19],[5,19],[6,19],[7,19],[8,19],[9,19],[10,19],[11,19],[12,19],[13,19],[14,19],[15,19],[16,19],[17,19],[18,19],[19,19],[20,19],[21,19],[22,19],[3,20],[4,20],[5,20],[6,20],[7,20],[8,20],[9,20],[10,20],[11,20],[12,20],[13,20],[14,20],[15,20],[16,20],[17,20],[18,20],[19,20],[20,20],[21,20],[22,20],[23,20],[24,20],[2,21],[3,21],[4,21],[5,21],[6,21],[7,21],[8,21],[9,21],[10,21],[11,21],[12,21],[13,21],[14,21],[15,21],[16,21],[17,21],[18,21],[19,21],[20,21],[21,21],[22,21],[23,21],[2,22],[3,22],[4,22],[5,22],[6,22],[7,22],[8,22],[9,22],[10,22],[11,22],[12,22],[13,22],[14,22],[15,22],[16,22],[17,22],[18,22],[19,22],[20,22],[21,22],[22,22],[23,22],[2,23],[3,23],[5,23],[6,23],[7,23],[8,23],[9,23],[10,23],[11,23],[12,23],[13,23],[14,23],[15,23],[16,23],[17,23],[18,23],[19,23],[6,24],[7,24],[8,24],[9,24],[10,24],[11,24],[12,24],[13,24],[14,24],[15,24],[16,24],[17,24],[18,24],[19,24],[6,25],[7,25],[8,25],[9,25],[10,25],[11,25],[12,25],[13,25],[14,25],[15,25],[16,25],[17,25],[18,25],[19,25],[7,26],[8,26],[9,26],[10,26],[11,26],[12,26],[13,26],[14,26],[15,26],[16,26],[17,26],[18,26],[19,26],[20,26],[21,26],[6,27],[7,27],[8,27],[9,27],[10,27],[11,27],[12,27],[13,27],[14,27],[15,27],[16,27],[17,27],[18,27],[19,27],[20,27],[21,27],[22,27],[7,28],[8,28],[9,28],[10,28],[11,28],[12,28],[13,28],[14,28],[15,28],[16,28],[17,28],[18,28],[19,28],[20,28],[21,28],[22,28],[23,28],[24,28],[25,28],[5,29],[6,29],[7,29],[8,29],[9,29],[10,29],[11,29],[12,29],[13,29],[14,29],[15,29],[16,29],[17,29],[18,29],[19,29],[20,29],[21,29],[22,29],[23,29],[24,29],[6,30],[7,30],[8,30],[9,30],[10,30],[11,30],[12,30],[13,30],[14,30],[15,30],[16,30],[19,30],[20,30],[21,30],[22,30],[23,30],[24,30],[25,30]],"laos_lower":[[6,31],[7,31],[8,31],[9,31],[11,31],[12,31],[13,31],[14,31],[15,31],[20,31],[21,31],[22,31],[23,31],[24,31],[25,31],[6,32],[7,32],[8,32],[12,32],[13,32],[14,32],[15,32],[21,32],[22,32],[23,32],[24,32],[25,32],[26,32],[27,32],[5,33],[6,33],[7,33],[21,33],[22,33],[23,33],[24,33],[25,33],[26,33],[27,33],[5,34],[6,34],[23,34],[24,34],[25,34],[26,34],[27,34],[28,34],[5,35],[23,35],[24,35],[25,35],[26,35],[27,35],[28,35],[24,36],[25,36],[26,36],[27,36],[28,36],[29,36],[30,36],[24,37],[25,37],[26,37],[27,37],[28,37],[29,37],[30,37],[24,38],[25,38],[26,38],[27,38],[28,38],[29,38],[30,38],[31,38],[32,38],[24,39],[25,39],[26,39],[27,39],[28,39],[29,39],[30,39],[31,39],[24,40],[25,40],[26,40],[27,40],[28,40],[29,40],[30,40],[31,40],[32,40],[24,41],[25,41],[26,41],[27,41],[28,41],[29,41],[30,41],[31,41],[32,41],[33,41],[25,42],[26,42],[27,42],[28,42],[29,42],[30,42],[31,42],[32,42],[33,42],[34,42],[35,42],[25,43],[26,43],[27,43],[28,43],[29,43],[30,43],[31,43],[32,43],[33,43],[34,43],[35,43],[27,44],[28,44],[29,44],[30,44],[31,44],[32,44],[33,44],[34,44],[35,44],[36,44],[28,45],[29,45],[30,45],[31,45],[32,45],[33,45],[34,45],[35,45],[28,46],[29,46],[30,46],[31,46],[32,46],[33,46],[34,46],[35,46],[36,46],[27,47],[28,47],[29,47],[30,47],[31,47],[32,47],[33,47],[34,47],[35,47],[36,47],[37,47],[27,48],[28,48],[29,48],[30,48],[31,48],[32,48],[33,48],[34,48],[35,48],[36,48],[37,48],[27,49],[28,49],[29,49],[30,49],[31,49],[32,49],[33,49],[34,49],[35,49],[36,49],[28,50],[29,50],[30,50],[31,50],[32,50],[33,50],[34,50],[35,50],[36,50],[37,50],[27,51],[28,51],[29,51],[30,51],[31,51],[32,51],[33,51],[34,51],[35,51],[36,51],[27,52],[28,52],[29,52],[30,52],[31,52],[33,52],[34,52],[35,52],[26,53],[27,53],[28,53],[29,53],[27,54],[28,54],[29,54],[30,54],[29,55]],"cambodia":[[32,52],[36,52],[37,52],[16,53],[17,53],[18,53],[19,53],[20,53],[21,53],[22,53],[23,53],[24,53],[30,53],[31,53],[32,53],[33,53],[34,53],[35,53],[15,54],[16,54],[17,54],[18,54],[19,54],[20,54],[21,54],[22,54],[23,54],[24,54],[25,54],[26,54],[31,54],[32,54],[33,54],[34,54],[35,54],[36,54],[14,55],[15,55],[16,55],[17,55],[18,55],[19,55],[20,55],[21,55],[22,55],[23,55],[24,55],[25,55],[26,55],[27,55],[28,55],[30,55],[31,55],[32,55],[33,55],[34,55],[35,55],[36,55],[14,56],[15,56],[16,56],[17,56],[18,56],[19,56],[20,56],[21,56],[22,56],[23,56],[24,56],[25,56],[26,56],[27,56],[28,56],[29,56],[30,56],[31,56],[32,56],[33,56],[34,56],[35,56],[36,56],[13,57],[14,57],[15,57],[16,57],[17,57],[18,57],[19,57],[20,57],[21,57],[22,57],[23,57],[24,57],[25,57],[26,57],[27,57],[28,57],[29,57],[30,57],[31,57],[32,57],[33,57],[34,57],[35,57],[36,57],[12,58],[13,58],[14,58],[15,58],[16,58],[17,58],[18,58],[19,58],[20,58],[21,58],[22,58],[23,58],[24,58],[25,58],[26,58],[27,58],[28,58],[29,58],[30,58],[31,58],[32,58],[33,58],[34,58],[35,58],[36,58],[37,58],[12,59],[13,59],[14,59],[15,59],[16,59],[17,59],[18,59],[19,59],[20,59],[21,59],[22,59],[23,59],[24,59],[25,59],[26,59],[27,59],[28,59],[29,59],[30,59],[31,59],[32,59],[33,59],[34,59],[35,59],[36,59],[12,60],[13,60],[14,60],[15,60],[16,60],[17,60],[18,60],[19,60],[20,60],[21,60],[22,60],[23,60],[24,60],[25,60],[26,60],[27,60],[28,60],[29,60],[30,60],[31,60],[32,60],[33,60],[34,60],[35,60],[36,60],[37,60],[12,61],[13,61],[14,61],[15,61],[16,61],[17,61],[18,61],[19,61],[20,61],[21,61],[22,61],[23,61],[24,61],[25,61],[26,61],[27,61],[28,61],[29,61],[30,61],[31,61],[32,61],[33,61],[34,61],[35,61],[36,61],[13,62],[14,62],[15,62],[16,62],[17,62],[18,62],[19,62],[20,62],[21,62],[22,62],[23,62],[24,62],[25,62],[26,62],[27,62],[28,62],[29,62],[30,62],[31,62],[32,62],[33,62],[34,62],[35,62],[36,62],[37,62],[13,63],[14,63],[15,63],[16,63],[17,63],[18,63],[19,63],[20,63],[21,63],[22,63],[23,63],[24,63],[25,63],[26,63],[27,63],[28,63],[29,63],[30,63],[31,63],[32,63],[33,63],[34,63],[35,63],[36,63],[14,64],[15,64],[16,64],[17,64],[18,64],[19,64],[20,64],[21,64],[22,64],[23,64],[24,64],[25,64],[26,64],[27,64],[28,64],[29,64],[30,64],[31,64],[32,64],[33,64],[34,64],[35,64],[36,64],[37,64],[13,65],[14,65],[15,65],[16,65],[17,65],[18,65],[19,65],[20,65],[21,65],[22,65],[23,65],[24,65],[25,65],[26,65],[27,65],[28,65],[29,65],[30,65],[31,65],[32,65],[33,65],[34,65],[14,66],[15,66],[16,66],[17,66],[18,66],[19,66],[20,66],[21,66],[22,66],[23,66],[24,66],[25,66],[26,66],[27,66],[28,66],[29,66],[30,66],[31,66],[32,66],[33,66],[14,67],[15,67],[16,67],[17,67],[18,67],[19,67],[20,67],[21,67],[22,67],[23,67],[24,67],[25,67],[26,67],[27,67],[28,67],[29,67],[30,67],[31,67],[15,68],[16,68],[17,68],[18,68],[19,68],[20,68],[21,68],[22,68],[23,68],[24,68],[25,68],[26,68],[27,68],[28,68],[29,68],[31,68],[15,69],[16,69],[17,69],[18,69],[19,69],[20,69],[21,69],[22,69],[23,69],[24,69],[25,69],[26,69],[27,69],[28,69],[16,70],[17,70],[18,70],[19,70],[20,70],[21,70],[22,70],[23,70],[24,70],[25,70],[26,70],[27,70],[28,70],[15,71],[16,71],[17,71],[18,71],[19,71],[20,71],[21,71],[22,71],[23,71],[24,71],[25,71],[26,71],[27,71],[28,71],[29,71],[16,72],[17,72],[19,72],[20,72],[21,72],[22,72],[23,72],[24,72],[25,72],[26,72],[27,72],[28,72],[29,72],[30,72],[18,73],[19,73],[20,73],[21,73],[22,73],[23,73],[24,73],[18,74],[19,74],[20,74],[21,74],[22,74],[23,74],[24,74],[21,75]]};
  // </map-hex>
  // Marker/label anchors (lon, lat) chosen so markers, labels, counters and cities do not collide.
  const MAP_ZONES = [
    { key: 'viet_bac', label: 'VIET BAC', at: [104.6, 22.5] }, { key: 'red_river', label: 'RED RIVER DELTA', at: [106.9, 20.6] },
    { key: 'thanh_nghe', label: 'THANH–NGHE', at: [105.6, 19.2] }, { key: 'quang_tri', label: 'QUANG TRI', at: [106.5, 17.9] },
    { key: 'central_coast', label: 'CENTRAL COAST', at: [108.5, 15.4] }, { key: 'highlands', label: 'HIGHLANDS', at: [108.3, 13.4] },
    { key: 'saigon', label: 'SAIGON', at: [107.4, 11.6] }, { key: 'mekong', label: 'MEKONG DELTA', at: [106.0, 10.0] },
  ];
  const MAP_CITIES = [
    ['Hanoi', 105.85, 21.03], ['Dien Bien Phu', 103.02, 21.39, 1], ['Hue', 107.58, 16.46], ['Da Nang', 108.22, 16.05],
    ['Saigon', 106.70, 10.78], ['Vientiane', 102.63, 17.97, 1], ['Luang Prabang', 102.13, 19.89, 1],
    ['Phnom Penh', 104.92, 11.56, 1], ['Pleiku', 108.0, 13.98, 1],
  ];
  const MAP_LABELS = [
    ['CHINA', 104.2, 23.35, 'land'], ['LAOS', 102.9, 19.0, 'land'], ['LAOS', 105.6, 15.6, 'land'], ['CAMBODIA', 104.4, 12.9, 'land'],
    ['THAILAND', 101.2, 15.2, 'land'], ['Gulf of Tonkin', 107.9, 18.95, 'sea'], ['South China Sea', 109.3, 12.3, 'sea'],
    ['Gulf of Thailand', 102.3, 9.6, 'sea'],
  ];
  const NORTH_COLOR = '#d95926';
  const SOUTH_COLOR = '#3987e5';
  const geoX = (lon) => (lon - MAP_HEX.lon0) * MAP_HEX.ppd;
  const geoY = (lat) => (MAP_HEX.lat1 - lat) * MAP_HEX.ppd;
  const hexCenter = (col, row) => [Math.sqrt(3) * MAP_HEX.r * (col + 0.5 * (row & 1)), 1.5 * MAP_HEX.r * row];
  /** Pointy-top hex outline as a compact relative SVG subpath (top vertex, then six fixed steps). */
  const hexSteps = {};
  function hexD(col, row, scale = 0.94, dy = 0) {
    const [cx, cy] = hexCenter(col, row);
    const rr = MAP_HEX.r * scale;
    const st = hexSteps[scale] || (hexSteps[scale] = { a: (rr * 0.866).toFixed(2), b: (rr * 0.5).toFixed(2), v: rr.toFixed(2) });
    return `M${cx.toFixed(1)},${(cy + dy - rr).toFixed(1)}l${st.a},${st.b}v${st.v}l-${st.a},${st.b}l-${st.a},-${st.b}v-${st.v}z`;
  }
  const hexesD = (list, scale, dy) => list.map(([c, rw]) => hexD(c, rw, scale, dy)).join('');
  const flagMini = (key, x, y, w = 36) => `<svg x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w}" height="${(w * 2) / 3}" viewBox="0 0 30 20" preserveAspectRatio="none">${(FLAGS[key] || FLAGS.drv).body}</svg>`;

  /** Wooden-block counters: cubes for armies, discs for foreign forces, laid out in a small grid. */
  function blocks(cx, cy, n, color, shape = 'cube') {
    let out = '';
    const per = 4, step = 14;
    for (let i = 0; i < n; i++) {
      const x = cx + (i % per) * step - ((Math.min(n, per) - 1) * step) / 2;
      const y = cy + Math.floor(i / per) * step;
      out += shape === 'disc'
        ? `<ellipse cx="${x.toFixed(1)}" cy="${(y + 3).toFixed(1)}" rx="6" ry="4" fill="#000" opacity=".45"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.6" fill="${color}" stroke="#0009"/>`
        : `<rect x="${(x - 5.5).toFixed(1)}" y="${(y - 2.5).toFixed(1)}" width="11" height="11" rx="1.5" fill="#000" opacity=".45"/>`
          + `<rect x="${(x - 5.5).toFixed(1)}" y="${(y - 5.5).toFixed(1)}" width="11" height="11" rx="1.5" fill="${color}" stroke="#0009"/>`
          + `<rect x="${(x - 5.5).toFixed(1)}" y="${(y - 5.5).toFixed(1)}" width="11" height="3" rx="1.5" fill="#fff" opacity=".3"/>`;
    }
    return out;
  }

  /** Crossed swords where a battle was fought this month. */
  const battleMark = (x, y) => `<g filter="url(#mapShadow)" class="mp-battle"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="#1b140b" stroke="#ffd25a" stroke-width="2"/>`
    + `<text x="${x.toFixed(1)}" y="${(y + 6).toFixed(1)}" class="mp-swords">⚔</text></g>`;
  let hexBandD = null;
  /** The static layer: sea, raised Laos/Cambodia/Vietnam hex tiles with terrain color, labels and city pins. */
  function hexBase() {
    const W = MAP_HEX.w, H = MAP_HEX.h;
    hexBandD = MAP_ZONES.map((z, i) => hexesD(MAP_HEX.vn.filter((x) => x[2] === i), 0.94, 0));
    const neighbours = MAP_HEX.laos_upper.concat(MAP_HEX.laos_lower, MAP_HEX.cambodia);
    let g = '<defs><radialGradient id="hexSea" cx="60%" cy="45%" r="75%"><stop offset="0" stop-color="#1d4a63"/><stop offset="1" stop-color="#0b1f2c"/></radialGradient>'
      + '<pattern id="mapHatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="10" fill="#f0d36a" opacity=".7"/></pattern>'
      + '<filter id="mapShadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="1.5" flood-opacity=".6"/></filter></defs>';
    // Each country's hex shape is defined once and reused (<use>) for the raised edges.
    g += `<defs><path id="hxN" d="${hexesD(neighbours, 0.94, 0)}"/><path id="hxV" d="${hexesD(MAP_HEX.vn, 0.94, 0)}"/></defs>`;
    g += `<rect width="${W}" height="${H}" fill="url(#hexSea)"/>`;
    // neighbours (raised, muted)
    g += '<use href="#hxN" y="3.5" fill="#1c1a12"/>';
    g += '<use href="#hxN" fill="#737552"/>';
    // Vietnam: two-step extrusion, then the hexes in their real terrain colors
    g += '<use href="#hxV" y="4.5" fill="#120e08"/><use href="#hxV" y="2.2" fill="#3b2f1d"/>';
    // terrain: hexes grouped by (lightly quantized) relief color, one path per color
    const byColor = {};
    for (const [c, rw, , col] of MAP_HEX.vn) {
      const q = col.match(/../g).map((h) => Math.min(255, Math.round(parseInt(h, 16) / 10) * 10).toString(16).padStart(2, '0')).join('');
      (byColor[q] || (byColor[q] = [])).push([c, rw]);
    }
    g += Object.entries(byColor).map(([col, list]) => `<path d="${hexesD(list, 0.94, 0)}" fill="#${col}"/>`).join('');
    g += '<use href="#hxV" fill="none" stroke="#fff8e0" stroke-opacity=".22" stroke-width=".8"/>';
    // control tints: built once here, recolored each turn by renderBoardMap
    g += `<path class="hx-tint" data-z="lu" d="${hexesD(MAP_HEX.laos_upper, 0.94, 0)}"/><path class="hx-tint" data-z="ll" d="${hexesD(MAP_HEX.laos_lower, 0.94, 0)}"/>`;
    g += hexBandD.map((d, i) => `<path class="hx-tint" data-z="${i}" d="${d}"><title>${esc(MAP_ZONES[i].label)}</title></path>`).join('');
    for (const [t, lon, lat, kind] of MAP_LABELS) g += `<text x="${geoX(lon).toFixed(1)}" y="${geoY(lat).toFixed(1)}" class="${kind === 'sea' ? 'mp-sea' : 'mp-land'}">${esc(t)}</text>`;
    return `<g class="hex-base">${g}</g>`;
  }
  /** City pins standing on the board (drawn above the tints). */
  function cityPins() {
    let g = '';
    for (const [name, lon, lat, small] of MAP_CITIES) {
      const x = geoX(lon), y = geoY(lat);
      g += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x.toFixed(1)}" y2="${(y - 9).toFixed(1)}" stroke="#111" stroke-width="2"/>`
        + `<circle cx="${x.toFixed(1)}" cy="${(y - 10).toFixed(1)}" r="${small ? 3.6 : 5}" fill="#fff6dc" stroke="#111" stroke-width="1.5"/>`
        + `<text x="${(x + 7).toFixed(1)}" y="${(y - 6).toFixed(1)}" class="mp-city${small ? ' small' : ''}">${esc(name)}</text>`;
    }
    return g;
  }

  /**
   * Draws the board. `b` = { north_share, era, structure, line, player_bloc, us, power, rival_strength, flags: {north,
   * south}, maritime, sovereignty, threat: {name} | null, ym, status }.
   */
  function renderBoardMap(svg, b) {
    if (!svg || !b || !MAP_HEX) return;
    const W = MAP_HEX.w, H = MAP_HEX.h;
    if (!svg.querySelector || !svg.querySelector('.hex-base')) {
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = `${hexBase()}<g class="hex-dyn"></g>`;
    }
    const unifiedSide = b.structure === 'unified_north' ? 'north' : b.structure === 'unified_south' ? 'south' : null;
    const strN = b.player_bloc === 'north' ? b.power : b.rival_strength / 50;
    const strS = b.player_bloc === 'south' ? b.power : b.rival_strength / 50;
    // Province control comes from the engine (b.provinces); older callers fall back to the share profile.
    const prov = b.provinces ? Object.fromEntries(b.provinces.map((p) => [p.key, p])) : null;
    const ownerF = (f) => (f >= 0.65 ? 'north' : f <= 0.35 ? 'south' : 'contested');
    const owners = MAP_ZONES.map((z, i) => {
      if (prov && prov[z.key]) return ownerF(prov[z.key].f);
      if (unifiedSide) return unifiedSide;
      const p = ((i + 0.5) / MAP_ZONES.length) * 100;
      return b.north_share >= p + 5 ? 'north' : b.north_share <= p - 5 ? 'south' : 'contested';
    });
    let frontLat = null;
    for (let i = 1; i < owners.length; i++) if (owners[i - 1] !== owners[i]) { frontLat = MAP_HEX.edges[i - 1]; break; }
    const tint = { north: NORTH_COLOR, south: SOUTH_COLOR };
    const fillOf = (o) => (o === 'contested' ? 'url(#mapHatch)' : tint[o]);
    const laos = (lower) => {
      const lk = lower ? 'laos_lower' : 'laos_upper';
      if (prov && prov[lk]) return ownerF(prov[lk].f);
      if (unifiedSide) return unifiedSide;
      const s = b.north_share;
      return lower ? (s > 58 ? 'north' : s > 48 ? 'contested' : 'south') : (s > 40 ? 'north' : s > 30 ? 'contested' : 'south');
    };
    let g = '';
    // recolor the static tint layer (no geometry is rebuilt per turn)
    const tints = { lu: [laos(false), 0.24], ll: [laos(true), 0.24] };
    owners.forEach((o, i) => { tints[i] = [o, 0.42]; });
    const tintEls = svg.querySelectorAll ? svg.querySelectorAll('.hx-tint') : [];
    for (const el of tintEls) {
      const [o, op] = tints[el.getAttribute('data-z')];
      el.setAttribute('fill', fillOf(o));
      el.setAttribute('opacity', String(o === 'contested' ? 0.85 : op));
    }
    g += cityPins();
    // islands beyond the frame
    const ok = b.maritime >= 45;
    const isl = (lat, name) => {
      const x = W - 16, y = geoY(lat);
      return `<path d="M${x},${y - 9} L${x + 9},${y} L${x},${y + 9} L${x - 9},${y}Z" fill="${ok ? '#3fbf7f' : '#ef6b6b'}" stroke="#111" stroke-width="1.2" filter="url(#mapShadow)"/>`
        + `<text x="${x - 14}" y="${y + 5}" class="mp-isl">${name} →</text>`;
    };
    g += isl(16.5, 'PARACELS') + isl(9.4, 'SPRATLYS');
    // zone markers, labels, counters
    MAP_ZONES.forEach((z, i) => {
      const ax = geoX(z.at[0]), ay = geoY(z.at[1]);
      const o = owners[i];
      const nearFront = frontLat !== null && Math.abs(z.at[1] - frontLat) < 2;
      const fx = ax - 46, fy = ay - 30;
      g += o === 'contested'
        ? `<g filter="url(#mapShadow)"><rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="58" height="22" rx="3" fill="#e8c95a" stroke="#2b2b2b"/><text x="${(fx + 29).toFixed(1)}" y="${(fy + 15.5).toFixed(1)}" class="mp-chip">CONTEST</text></g>`
        : `<g filter="url(#mapShadow)"><rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="42" height="30" rx="3" fill="#f6eed8" stroke="#2b2b2b"/>${flagMini(b.flags[o], fx + 3, fy + 3, 36)}</g>`;
      g += `<text x="${(ax + 2).toFixed(1)}" y="${(ay - 12).toFixed(1)}" class="mp-zone">${esc(z.label)}</text>`;
      const by = ay + 12;
      if (unifiedSide) g += blocks(ax, by, 2, tint[unifiedSide]);
      else if (o === 'contested') g += blocks(ax - 26, by, 2 + Math.round(strN), NORTH_COLOR) + blocks(ax + 30, by, 2 + Math.round(strS), SOUTH_COLOR);
      else {
        const str = o === 'north' ? strN : strS;
        g += blocks(ax, by, Math.max(1, Math.round((nearFront ? 3 : 1) + str * (nearFront ? 2 : 1))), tint[o]);
        if (nearFront) g += blocks(ax + 44, by + 14, 1, o === 'north' ? SOUTH_COLOR : NORTH_COLOR);
      }
      if (b.us && o === 'south' && nearFront) g += blocks(ax - 40, by + 18, 2, '#f4f7fb', 'disc');
      if (prov && prov[z.key] && prov[z.key].battle) g += battleMark(ax + 70, ay - 18);
    });
    // battles in Laos this month
    if (prov) {
      if (prov.laos_upper && prov.laos_upper.battle) g += battleMark(geoX(102.6), geoY(20.2));
      if (prov.laos_lower && prov.laos_lower.battle) g += battleMark(geoX(105.4), geoY(16.4));
    }
    // partition parallel (true latitude) or the front line
    const lat = b.structure === 'partition' && b.line ? b.line : frontLat;
    if (lat !== null && !unifiedSide) {
      const y = geoY(lat), x0 = geoX(102.0), x1 = geoX(109.8);
      const label = b.structure === 'partition' && b.line ? `${b.line}TH PARALLEL` : 'FRONT LINE';
      g += `<line x1="${x0.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#111" stroke-width="5" opacity=".55"/>`
        + `<line x1="${x0.toFixed(1)}" y1="${y.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#f0c14b" stroke-width="2.6" stroke-dasharray="10 6"/>`
        + `<text x="${(x1 - 4).toFixed(1)}" y="${(y - 7).toFixed(1)}" class="mp-front">${label}</text>`;
      if (b.threat) {
        const tx = geoX(103.6);
        g += `<g filter="url(#mapShadow)"><circle cx="${tx.toFixed(1)}" cy="${y.toFixed(1)}" r="13" fill="#8a2323" stroke="#ff8a8a" stroke-width="2"/>`
          + `<text x="${tx.toFixed(1)}" y="${(y + 6).toFixed(1)}" class="mp-warn">!</text></g>`
          + `<text x="${tx.toFixed(1)}" y="${(y - 20).toFixed(1)}" class="mp-threat">⚠ ${esc(b.threat.name)}</text>`;
      }
    }
    // weather badges, one per climate region
    if (b.weather) {
      const spots = { north: [100.75, 23.0], central: [100.75, 16.6], south: [100.75, 12.2] };
      for (const [reg, [lon, lat]] of Object.entries(spots)) {
        const w = b.weather[reg];
        if (!w) continue;
        const x = geoX(lon), y = geoY(lat);
        g += `<g filter="url(#mapShadow)"><rect x="${(x - 4).toFixed(1)}" y="${(y - 20).toFixed(1)}" width="138" height="30" rx="15" fill="#f3ead2" stroke="#2b2b2b"/>`
          + `<text x="${(x + 10).toFixed(1)}" y="${(y + 1).toFixed(1)}" class="mp-wx-ico">${esc(w.icon)}</text>`
          + `<text x="${(x + 26).toFixed(1)}" y="${(y - 1).toFixed(1)}" class="mp-wx">${esc(w.label)}</text></g>`;
      }
    }
    // cartouche
    const cy = H - 128;
    g += `<g filter="url(#mapShadow)"><rect x="12" y="${cy}" width="250" height="114" rx="5" fill="#f3ead2" stroke="#2b2b2b" stroke-width="1.5"/></g>`
      + `<text x="26" y="${cy + 34}" class="mp-cart-big">${esc(b.ym)}</text>`
      + `<text x="26" y="${cy + 56}" class="mp-cart">${esc(b.status)}</text>`
      + `<rect x="26" y="${cy + 68}" width="222" height="12" rx="2" fill="${SOUTH_COLOR}"/><rect x="26" y="${cy + 68}" width="${(222 * b.north_share / 100).toFixed(1)}" height="12" rx="2" fill="${NORTH_COLOR}"/>`
      + `<text x="26" y="${cy + 100}" class="mp-cart">${unifiedSide ? `SOVEREIGNTY ${Math.round(b.sovereignty)}%` : `NORTH ${Math.round(b.north_share)}% · SOUTH ${Math.round(100 - b.north_share)}%`}`
      + `${b.drift !== undefined ? ` · DRIFT ${Math.round(b.drift)}%` : ''}</text>`;
    const dyn = svg.querySelector ? svg.querySelector('.hex-dyn') : null;
    if (dyn) dyn.innerHTML = g;
    else svg.innerHTML += `<g class="hex-dyn">${g}</g>`;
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

  BC.charts = { esc, renderLegend, renderLineChart, renderBoardMap, flagSvg, FLAG_KEYS: Object.keys(FLAGS) };
})(typeof window !== 'undefined' ? window : globalThis);
