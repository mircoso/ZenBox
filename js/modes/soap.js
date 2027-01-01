// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Soap cutting: swipe across the bar to slice it; small slices fall and crumble.
(() => {
  // Lengths are in units of R (about half a bar) from the centre of the bar, so a resize changes only R.
  let W = 0, H = 0, R = 100, cx = 0, cy = 0, soap = null, pieces = [], crumbs = [];
  let slices = 0, next = 0, kind = 0, scrape = null;
  const blades = new Map(); // one blade per finger
  const SMALL = 0.1; // slices below this part of the bar fall

  const oval = (a, b) => Array.from({ length: 40 }, (_, i) => [Math.cos((i / 40) * Math.PI * 2) * a, Math.sin((i / 40) * Math.PI * 2) * b]);
  // Rectangle with round corners. Every shape must be convex: slices then stay convex too.
  function bar(a, b, r) {
    const pts = [];
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sy], q) => {
      for (let i = 0; i <= 6; i++) {
        const t = (q + i / 6) * Math.PI / 2;
        pts.push([sx * (a - r) + Math.cos(t) * r, sy * (b - r) + Math.sin(t) * r]);
      }
    });
    return pts;
  }
  const SOAPS = [
    { fill: '#f9b4c4', side: '#d98297', mark: '#fde0e7', pattern: 'stripes', shape: () => bar(1.15, 0.78, 0.22) },
    { fill: '#a8e0cb', side: '#6fb39a', mark: '#dff6ec', pattern: 'dots', shape: () => oval(1.15, 0.82) },
    { fill: '#c9b6f5', side: '#9580cb', mark: '#ebe2ff', pattern: 'waves', shape: () => bar(1.05, 0.9, 0.35) },
    { fill: '#ffe08a', side: '#d8ae48', mark: '#fff4cf', pattern: 'rings', shape: () => oval(0.95, 0.95) },
    { fill: '#9fd0f5', side: '#6a9fc8', mark: '#dff0ff', pattern: 'layers', shape: () => bar(1.15, 0.7, 0.1) }
  ];

  function area(pts) {
    let s = 0;
    pts.forEach(([x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; s += x * y2 - x2 * y; });
    return Math.abs(s / 2);
  }
  function centre(pts) {
    let s = 0, sx = 0, sy = 0;
    pts.forEach(([x, y], i) => {
      const [x2, y2] = pts[(i + 1) % pts.length], c = x * y2 - x2 * y;
      s += c; sx += (x + x2) * c; sy += (y + y2) * c;
    });
    return [sx / (3 * s), sy / (3 * s)];
  }
  // x, y: how far the piece has moved from its place in the bar; c: its centre, which it turns around.
  const piece = (pts, x, y, vx, vy) => ({ pts, x, y, vx, vy, rot: 0, vr: 0, falling: false, c: centre(pts), area: area(pts) });

  function place(w, h) {
    W = w; H = h;
    const free = H - Zen.inset.top - Zen.inset.bottom;
    R = Math.max(40, Math.min(W * 0.36, free * 0.36, 210));
    cx = W / 2; cy = Zen.inset.top + free * 0.46;
  }

  function spawn() {
    soap = SOAPS[kind++ % SOAPS.length];
    const pts = soap.shape();
    soap.area = area(pts);
    pieces = pieces.filter(p => p.falling);
    pieces.push(Object.assign(piece(pts, 0, 0, 0, 0), { age: 0 }));
    for (const b of blades.values()) b.inside.clear();
  }

  const resting = () => pieces.filter(p => !p.falling);

  function crumble(x, y, n, power) {
    for (let i = 0; i < n && crumbs.length < 250; i++) {
      crumbs.push({ x, y, vx: Zen.rand(-1, 1) * power, vy: Zen.rand(-1.6, 0) * power, r: Zen.rand(0.012, 0.04), rot: Zen.rand(0, 6), life: Zen.rand(0.5, 1.1), fill: Math.random() < 0.5 ? soap.fill : soap.mark });
    }
  }

  function crunch(vol) {
    for (let i = 0; i < 7; i++) Zen.noise({ dur: Zen.rand(0.02, 0.06), vol: vol * Zen.rand(0.5, 1), type: 'bandpass', freq: Zen.rand(1400, 4200), q: 1.4, delay: i * Zen.rand(0.012, 0.03) });
  }

  // Splits a piece along the line from a to b (points in bar units).
  function cut(p, a, b) {
    const ax = a[0] - p.x, ay = a[1] - p.y, dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 0.06) return false;
    const side = ([x, y]) => dx * (y - ay) - dy * (x - ax);
    const one = [], two = [];
    p.pts.forEach((q, i) => {
      const r = p.pts[(i + 1) % p.pts.length], s = side(q), t = side(r);
      if (s >= 0) one.push(q);
      if (s <= 0) two.push(q);
      if (s * t < 0) {
        const k = s / (s - t), m = [q[0] + (r[0] - q[0]) * k, q[1] + (r[1] - q[1]) * k];
        one.push(m); two.push(m);
      }
    });
    if (one.length < 3 || two.length < 3 || area(one) < 0.002 || area(two) < 0.002) return false;
    const nx = -dy / len, ny = dx / len;
    pieces.splice(pieces.indexOf(p), 1);
    for (const [pts, s] of [[one, 1], [two, -1]]) {
      const n = piece(pts, p.x, p.y, p.vx + nx * s * 0.3, p.vy + ny * s * 0.3);
      if (n.area < soap.area * SMALL) { n.falling = true; n.vx += nx * s * 0.6; n.vy = -1; n.vr = Zen.rand(-3, 3); slices++; }
      pieces.push(n);
    }
    for (let k = 0.1; k < 1; k += 0.15) crumble(a[0] + dx * k, a[1] + dy * k, 2, 0.7);
    crunch(0.3);
    Zen.tone(Zen.rand(170, 230), { dur: 0.12, vol: 0.14, type: 'triangle', slide: 0.6 });
    Zen.vibrate([8, 12, 14]);
    Zen.hud(Zen.t('Fette: {n}', { n: slices }));
    if (!resting().length) { next = 0.9; Zen.chord(5, { vol: 0.06 }); }
    return true;
  }

  const unit = (x, y) => [(x - cx) / R, (y - cy) / R];
  function contains(p, [x, y]) {
    x -= p.x; y -= p.y;
    let sign = 0;
    for (let i = 0; i < p.pts.length; i++) {
      const [x1, y1] = p.pts[i], [x2, y2] = p.pts[(i + 1) % p.pts.length];
      const s = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1);
      if (s && sign && (s > 0) !== (sign > 0)) return false;
      if (s) sign = s;
    }
    return true;
  }
  // Where the segment a-b crosses the outline of the piece, in order.
  function crossings(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], out = [];
    p.pts.forEach(([x, y], i) => {
      const q = p.pts[(i + 1) % p.pts.length], ex = q[0] - x, ey = q[1] - y, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) return;
      const ox = x + p.x - a[0], oy = y + p.y - a[1];
      const t = (ox * ey - oy * ex) / den, u = (ox * dy - oy * dx) / den;
      if (t > 0 && t <= 1 && u >= 0 && u < 1) out.push(t);
    });
    return out.sort((m, n) => m - n).map(t => [a[0] + dx * t, a[1] + dy * t]);
  }

  function path(ctx, pts) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x * R, y * R));
    ctx.closePath();
  }

  function pattern(ctx) {
    ctx.strokeStyle = ctx.fillStyle = soap.mark;
    ctx.lineWidth = R * 0.09;
    ctx.beginPath();
    if (soap.pattern === 'stripes') for (let k = -2.2; k < 2.2; k += 0.32) { ctx.moveTo((k - 0.5) * R, R); ctx.lineTo((k + 0.5) * R, -R); }
    if (soap.pattern === 'layers') for (const y of [-0.4, 0, 0.4]) { ctx.moveTo(-1.2 * R, y * R); ctx.lineTo(1.2 * R, y * R); }
    if (soap.pattern === 'rings') for (const r of [0.75, 0.5]) { ctx.moveTo(r * R, 0); ctx.arc(0, 0, r * R, 0, Math.PI * 2); }
    if (soap.pattern === 'waves') for (let y = -0.8; y < 1; y += 0.32) for (let x = -1.2; x <= 1.2; x += 0.08) ctx[x === -1.2 ? 'moveTo' : 'lineTo'](x * R, (y + Math.sin(x * 7) * 0.07) * R);
    if (soap.pattern !== 'dots') { ctx.stroke(); } else {
      for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) { const x = (i + (j % 2) / 2) * 0.36 * R, y = j * 0.34 * R; ctx.moveTo(x + R * 0.07, y); ctx.arc(x, y, R * 0.07, 0, Math.PI * 2); }
      ctx.fill();
    }
    ctx.font = `800 ${Math.round(R * 0.5)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = soap.side; ctx.fillText('ZEN', 0, R * 0.03);
    ctx.textBaseline = 'alphabetic';
  }

  Zen.register({
    id: 'soap', name: Zen.t('Taglia il sapone'), emoji: '🧼', color: '#f9b4c4',
    desc: Zen.t('Passa il dito e affetta la saponetta: le fette si sbriciolano.'),
    actions: [{ label: Zen.t('🧼 Nuovo sapone'), run: () => { next = 0; spawn(); Zen.tone(Zen.note(6), { dur: 0.25, vol: 0.08 }); } }],
    start(w, h) { place(w, h); blades.clear(); pieces = []; crumbs = []; slices = 0; next = 0; spawn(); Zen.hud(Zen.t('Taglia con il dito')); },
    resize: place,
    down(x, y, id) {
      const p = unit(x, y), blade = { p, inside: new Map(), trail: [{ p, t: 0 }] };
      for (const q of resting()) if (contains(q, p)) blade.inside.set(q, p);
      blades.set(id, blade);
      if (!scrape) scrape = Zen.loopNoise({ type: 'bandpass', freq: 2600, q: 0.8 });
    },
    move(x, y, id) {
      const blade = blades.get(id);
      if (!blade) return;
      const a = blade.p, b = unit(x, y), d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d < 0.01) return;
      for (const p of resting()) {
        for (const c of crossings(p, a, b)) {
          if (!blade.inside.has(p)) { blade.inside.set(p, c); continue; }
          const from = blade.inside.get(p);
          blade.inside.delete(p);
          if (cut(p, from, c)) break; // its two halves wait for the next stroke
        }
      }
      blade.p = b; blade.trail.push({ p: b, t: 0 });
      if (scrape) scrape.set(blade.inside.size ? Math.min(0.16, d) : 0);
    },
    up(x, y, id) {
      const blade = blades.get(id);
      if (!blade) return;
      // Lifted inside the soap: a long enough stroke still cuts all the way.
      for (const [p, from] of blade.inside) if (!p.falling && pieces.includes(p) && Math.hypot(blade.p[0] - from[0], blade.p[1] - from[1]) > 0.45) cut(p, from, blade.p);
      blades.delete(id);
      if (scrape) scrape.set(0);
    },
    stop() { if (scrape) scrape.stop(); scrape = null; blades.clear(); },
    update(dt) {
      const floor = (H - Zen.inset.bottom - cy) / R;
      for (const p of pieces) {
        if (p.age !== undefined) p.age += dt;
        if (p.falling) { p.vy += 9 * dt; p.rot += p.vr * dt; } else { const k = Math.exp(-7 * dt); p.vx *= k; p.vy *= k; }
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.falling && p.y + p.c[1] > floor) { p.gone = true; crumble(p.x + p.c[0], floor, 12, 1.5); crunch(0.12); }
      }
      pieces = pieces.filter(p => !p.gone);
      for (const c of crumbs) { c.vy += 9 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.life -= dt; }
      crumbs = crumbs.filter(c => c.life > 0);
      for (const b of blades.values()) { for (const t of b.trail) t.t += dt; b.trail = b.trail.filter((t, i) => t.t < 0.15 || i === b.trail.length - 1); }
      if (next > 0) { next -= dt; if (next <= 0) spawn(); }
    },
    draw(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#fdf7ef'); g.addColorStop(1, '#eadfe9');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const depth = R * 0.16;
      for (const p of pieces.filter(q => !q.falling).concat(pieces.filter(q => q.falling))) {
        const grow = p.age < 0.25 ? 0.7 + 1.2 * p.age : 1;
        const pose = (dy) => { ctx.translate(cx + (p.x + p.c[0]) * R, cy + (p.y + p.c[1]) * R + dy); ctx.rotate(p.rot); ctx.scale(grow, grow); ctx.translate(-p.c[0] * R, -p.c[1] * R); };
        if (!p.falling) { ctx.save(); pose(depth * 1.9); path(ctx, p.pts); ctx.fillStyle = 'rgba(70,40,70,0.12)'; ctx.fill(); ctx.restore(); }
        ctx.fillStyle = soap.side;
        for (let k = depth; k > 0; k -= 4) { ctx.save(); pose(k); path(ctx, p.pts); ctx.fill(); ctx.restore(); }
        ctx.save(); pose(0);
        path(ctx, p.pts); ctx.fillStyle = soap.fill; ctx.fill();
        ctx.save(); ctx.clip(); pattern(ctx); ctx.restore();
        path(ctx, p.pts); ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.restore();
      }
      for (const c of crumbs) {
        ctx.save(); ctx.translate(cx + c.x * R, cy + c.y * R); ctx.rotate(c.rot);
        ctx.globalAlpha = Math.min(1, c.life * 3); ctx.fillStyle = c.fill;
        ctx.fillRect(-c.r * R, -c.r * R, c.r * 2 * R, c.r * 2 * R);
        ctx.restore();
      }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const b of blades.values()) {
        ctx.strokeStyle = soap.side; ctx.lineWidth = 3; // the cut being made
        for (const from of b.inside.values()) { ctx.beginPath(); ctx.moveTo(cx + from[0] * R, cy + from[1] * R); ctx.lineTo(cx + b.p[0] * R, cy + b.p[1] * R); ctx.stroke(); }
        ctx.strokeStyle = 'rgba(90,80,120,0.35)'; ctx.lineWidth = 4;
        ctx.beginPath(); b.trail.forEach(({ p }, i) => ctx[i ? 'lineTo' : 'moveTo'](cx + p[0] * R, cy + p[1] * R)); ctx.stroke();
      }
    }
  });
})();
