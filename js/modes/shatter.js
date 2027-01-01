// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Smash objects: tap them and watch them shatter into shards. Tough ones need several hits, and some
// (heals) repair themselves when left alone.
(() => {
  let W = 0, H = 0, obj = null, shards = [], flashes = [], broken = 0, respawn = 0, kind = 0;

  const SHAPES = [
    // hits: how many it takes (default 1); heals: repairs itself; thud: pitch of a hit that does not break it
    { name: 'piatto', fill: '#f7f4ee', stroke: '#3c6fb4', make: (R) => regular(48, R, 0) },
    { name: 'cassa', hits: 3, thud: 260, fill: '#b9803f', stroke: '#6e4519', make: (R) => [[-R * 0.9, -R * 0.8], [R * 0.9, -R * 0.8], [R * 0.9, R * 0.8], [-R * 0.9, R * 0.8]] },
    { name: 'vetro', fill: 'rgba(170, 220, 255, 0.55)', stroke: 'rgba(255,255,255,0.9)', make: (R) => [[-R, -R * 0.8], [R, -R * 0.8], [R, R * 0.8], [-R, R * 0.8]] },
    { name: 'ghiaccio', hits: 4, heals: true, thud: 3200, fill: '#a9def5', stroke: '#5fa9cf', make: (R) => [[-R * 0.75, -R * 0.85], [R * 0.75, -R * 0.85], [R * 0.9, -R * 0.7], [R * 0.9, R * 0.7], [R * 0.75, R * 0.85], [-R * 0.75, R * 0.85], [-R * 0.9, R * 0.7], [-R * 0.9, -R * 0.7]] },
    { name: 'piastrella', fill: '#d9774b', stroke: '#8a4325', make: (R) => regular(8, R, Math.PI / 8) },
    { name: 'roccia', hits: 5, thud: 180, fill: '#8d8a93', stroke: '#55525c', make: (R) => ROCK.map(([x, y]) => [x * R, y * R]) },
    { name: 'gemma', fill: '#b48cff', stroke: '#6c42c9', make: (R) => regular(6, R, Math.PI / 6) },
    { name: 'cristallo', hits: 6, heals: true, thud: 2200, fill: '#6fe3b4', stroke: '#2a9d74', make: (R) => [[0, -R], [R * 0.55, -R * 0.45], [R * 0.55, R * 0.45], [0, R], [-R * 0.55, R * 0.45], [-R * 0.55, -R * 0.45]] }
  ];
  const ROCK = [[-0.95, 0.1], [-0.7, -0.55], [-0.15, -0.82], [0.45, -0.75], [0.9, -0.25], [0.98, 0.3], [0.6, 0.72], [-0.1, 0.8], [-0.7, 0.62]];
  const HEAL_WAIT = 1.8, HEAL_STEP = 1; // seconds without hits before the first crack closes, then between cracks

  function regular(n, R, rot) {
    return Array.from({ length: n }, (_, i) => [Math.cos(rot + (i / n) * Math.PI * 2) * R, Math.sin(rot + (i / n) * Math.PI * 2) * R]);
  }

  function spawnObject() {
    const s = SHAPES[kind % SHAPES.length];
    const R = Math.min(W, H) * 0.3;
    const cx = W / 2, cy = H / 2;
    // cracks: one per hit taken, in units of R from the centre (so they survive a resize)
    obj = { s, cx, cy, poly: s.make(R).map(([x, y]) => [x + cx, y + cy]), t: 0, R, cracks: [], rest: 0, shake: 0, glow: 0 };
  }

  const hitsLeft = () => (obj.s.hits || 1) - obj.cracks.length;

  // A hit that only cracks the object.
  function crack(ix, iy) {
    const lines = [], n = Zen.randInt(4, 6), base = Zen.rand(0, Math.PI * 2);
    for (let i = 0; i < n; i++) {
      const a = base + ((i + Zen.rand(-0.3, 0.3)) / n) * Math.PI * 2;
      const [ex, ey] = ray(obj.poly, ix, iy, a), len = Zen.rand(0.35, 0.85), pts = [];
      for (let k = 0; k <= 4; k++) {
        const f = (k / 4) * len, j = k ? obj.R * 0.05 : 0;
        pts.push([(ix + (ex - ix) * f + Zen.rand(-j, j) - obj.cx) / obj.R, (iy + (ey - iy) * f + Zen.rand(-j, j) - obj.cy) / obj.R]);
      }
      lines.push(pts);
    }
    obj.cracks.push(lines);
    obj.rest = 0;
    obj.shake = 0.25;
    for (let i = 0; i < 4; i++) { // small chips
      const c = obj.R * Zen.rand(0.03, 0.07);
      addShard([[ix - c, iy], [ix + c, iy - c], [ix + c * 0.6, iy + c]].map(([x, y]) => [x + Zen.rand(-c, c), y]), ix, iy, 0.6);
    }
    paintShards(obj.s);
    const left = hitsLeft();
    Zen.hud(left === 1 ? Zen.t('Ancora un colpo!') : Zen.t('Ancora {n} colpi', { n: left }));
    Zen.noise({ dur: 0.12, vol: 0.35, type: 'bandpass', freq: obj.s.thud, q: 1.2 });
    Zen.tone(obj.s.thud * (1 + obj.cracks.length * 0.08), { dur: 0.15, vol: 0.08, type: 'triangle', slide: 0.6 });
    Zen.vibrate(18 + obj.cracks.length * 5);
  }

  function heal() {
    obj.cracks.pop();
    obj.rest = HEAL_WAIT - HEAL_STEP;
    obj.glow = 0.5;
    Zen.hud(obj.cracks.length ? Zen.t('Si sta riparando!') : Zen.t('Come nuovo!'));
    Zen.tone(Zen.note(8 - obj.cracks.length), { dur: 0.4, vol: 0.07, attack: 0.03, slide: 1.3 });
  }

  function paintShards(s) { shards.forEach(sh => { if (!sh.fill) { sh.fill = s.fill; sh.stroke = s.stroke; } }); }

  function inside(poly, x, y) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  // First intersection of a ray from (ox, oy) at angle a with the polygon outline.
  function ray(poly, ox, oy, a) {
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
      const ex = x2 - x1, ey = y2 - y1;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((x1 - ox) * ey - (y1 - oy) * ex) / den;
      const u = ((x1 - ox) * dy - (y1 - oy) * dx) / den;
      if (t > 0 && u >= 0 && u <= 1 && t < best) best = t;
    }
    return [ox + dx * best, oy + dy * best];
  }

  function addShard(pts, ix, iy, power) {
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const dx = cx - ix, dy = cy - iy, d = Math.hypot(dx, dy) || 1;
    const sp = Zen.rand(120, 380) * power;
    shards.push({
      pts: pts.map(([x, y]) => [x - cx, y - cy]), x: cx, y: cy,
      vx: (dx / d) * sp + Zen.rand(-40, 40), vy: (dy / d) * sp - Zen.rand(80, 260),
      rot: 0, vr: Zen.rand(-6, 6), shade: Zen.rand(-0.15, 0.2)
    });
  }

  function shatter(ix, iy) {
    const poly = obj.poly, s = obj.s;
    const K = Zen.randInt(9, 14);
    const base = Zen.rand(0, Math.PI * 2);
    const angles = Array.from({ length: K }, (_, i) => base + ((i + Zen.rand(-0.35, 0.35)) / K) * Math.PI * 2).sort((a, b) => a - b);
    for (let i = 0; i < K; i++) {
      const a0 = angles[i], a1 = i + 1 < K ? angles[i + 1] : angles[0] + Math.PI * 2;
      const outer = [];
      for (let k = 0; k <= 4; k++) outer.push(ray(poly, ix, iy, a0 + ((a1 - a0) * k) / 4));
      const f = Zen.rand(0.3, 0.6);
      const inner = outer.map(([x, y]) => [ix + (x - ix) * f, iy + (y - iy) * f]);
      addShard([[ix, iy], ...inner], ix, iy, 0.6);
      addShard([...inner, ...outer.slice().reverse()], ix, iy, 1);
    }
    paintShards(s);
    if (!Zen.reducedMotion) flashes.push({ x: ix, y: iy, t: 0 }); // skip the white flash for reduced motion
    obj = null;
    broken++;
    kind++;
    respawn = 0.9;
    Zen.hud(Zen.t('{n} oggetti rotti', { n: broken }));
    Zen.noise({ dur: 0.45, vol: 0.4, type: 'highpass', freq: 2500 });
    Zen.noise({ dur: 0.18, vol: 0.35, type: 'bandpass', freq: 700, q: 0.8 });
    for (let i = 0; i < 6; i++) Zen.tone(Zen.rand(2200, 5200), { dur: Zen.rand(0.1, 0.4), vol: 0.04, delay: Zen.rand(0.02, 0.35) });
    Zen.vibrate([25, 15, 45]);
  }

  function polyPath(ctx, pts) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }

  const mode = {
    id: 'shatter', name: Zen.t('Rompi tutto'), emoji: '🔨', color: '#ffb36b',
    desc: Zen.t('Alcuni oggetti resistono a più colpi, altri si riparano se ti fermi.'),
    actions: [{ label: Zen.t('🔄 Cambia oggetto'), run: () => { if (obj) { kind++; spawnObject(); } } }],
    start(w, h) { W = w; H = h; shards = []; flashes = []; broken = 0; respawn = 0; spawnObject(); Zen.hud(Zen.t('Tocca l’oggetto')); },
    resize(w, h) {
      W = w; H = h;
      if (obj) { const { cracks, rest, t } = obj; spawnObject(); Object.assign(obj, { cracks, rest, t }); }
    },
    down(x, y) {
      if (!obj || obj.t <= 0.2 || !inside(obj.poly, x, y)) return;
      if (hitsLeft() > 1) crack(x, y); else shatter(x, y);
    },
    update(dt) {
      if (obj) {
        obj.t += dt; obj.rest += dt;
        obj.shake = Math.max(0, obj.shake - dt); obj.glow = Math.max(0, obj.glow - dt);
        if (obj.s.heals && obj.cracks.length && obj.rest >= HEAL_WAIT) heal();
      }
      for (const s of shards) { s.vy += 1300 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += s.vr * dt; }
      shards = shards.filter(s => s.y < H + 120 && s.x > -200 && s.x < W + 200);
      for (const f of flashes) f.t += dt;
      flashes = flashes.filter(f => f.t < 0.3);
      if (respawn > 0) { respawn -= dt; if (respawn <= 0) spawnObject(); }
    },
    draw(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#2b2d42'); g.addColorStop(1, '#4a3b52');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      if (obj) {
        const k = Math.min(1, obj.t / 0.25);
        const sc = 0.6 + 0.4 * (1 - Math.pow(1 - k, 3)) + (k >= 1 ? Math.sin(obj.t * 2) * 0.01 : 0);
        ctx.save();
        const shake = Zen.reducedMotion ? 0 : Math.sin(obj.shake * 90) * obj.shake * 30;
        ctx.translate(obj.cx + shake, obj.cy); ctx.scale(sc, sc); ctx.translate(-obj.cx, -obj.cy);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.save(); ctx.translate(6, 10); polyPath(ctx, obj.poly); ctx.fill(); ctx.restore();
        polyPath(ctx, obj.poly);
        ctx.fillStyle = obj.s.fill; ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = obj.s.stroke; ctx.stroke();
        ctx.save(); polyPath(ctx, obj.poly); ctx.clip();
        if (obj.s.name === 'piatto') {
          ctx.strokeStyle = obj.s.stroke; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(obj.cx, obj.cy, obj.R * 0.72, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([6, 8]);
          ctx.beginPath(); ctx.arc(obj.cx, obj.cy, obj.R * 0.86, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
        } else if (obj.s.name === 'cassa') {
          const { cx, cy, R } = obj;
          ctx.strokeStyle = obj.s.stroke; ctx.lineWidth = 3;
          ctx.beginPath();
          for (const k of [-0.4, 0, 0.4]) { ctx.moveTo(cx - R, cy + R * k); ctx.lineTo(cx + R, cy + R * k); }
          ctx.stroke();
          ctx.lineWidth = R * 0.14; ctx.strokeStyle = '#93602a';
          ctx.strokeRect(cx - R * 0.83, cy - R * 0.73, R * 1.66, R * 1.46);
        } else if (obj.s.name === 'roccia') {
          ctx.fillStyle = 'rgba(0,0,0,0.13)';
          for (const [x, y, r] of [[-0.45, -0.2, 0.14], [0.35, -0.4, 0.1], [0.5, 0.25, 0.17], [-0.15, 0.4, 0.12], [0.05, -0.05, 0.07]]) {
            ctx.beginPath(); ctx.arc(obj.cx + x * obj.R, obj.cy + y * obj.R, r * obj.R, 0, Math.PI * 2); ctx.fill();
          }
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 10;
          ctx.beginPath(); ctx.moveTo(obj.cx - obj.R, obj.cy + obj.R * 0.2); ctx.lineTo(obj.cx - obj.R * 0.2, obj.cy - obj.R); ctx.stroke();
          ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(obj.cx - obj.R * 0.6, obj.cy + obj.R * 0.5); ctx.lineTo(obj.cx + obj.R * 0.2, obj.cy - obj.R * 0.6); ctx.stroke();
        }
        // Cracks: a dark line with a light edge, readable on every material.
        ctx.lineJoin = 'round';
        for (const [dx, style, width] of [[1.5, 'rgba(255,255,255,0.55)', 2], [0, 'rgba(25,20,35,0.75)', 2.5]]) {
          ctx.strokeStyle = style; ctx.lineWidth = width;
          ctx.beginPath();
          for (const lines of obj.cracks) for (const pts of lines) {
            pts.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](obj.cx + x * obj.R + dx, obj.cy + y * obj.R + dx));
          }
          ctx.stroke();
        }
        if (obj.glow > 0) { ctx.fillStyle = `rgba(200,255,235,${obj.glow * 0.7})`; ctx.fillRect(0, 0, W, H); }
        ctx.restore();
        ctx.restore();

        // One dot per hit still needed; green dots: it repairs itself.
        const total = obj.s.hits || 1;
        if (total > 1) for (let i = 0; i < total; i++) {
          ctx.fillStyle = i < hitsLeft() ? (obj.s.heals ? '#8ff0c6' : '#ffd9a0') : 'rgba(255,255,255,0.18)';
          ctx.beginPath(); ctx.arc(obj.cx + (i - (total - 1) / 2) * 20, obj.cy + obj.R + 34, 6, 0, Math.PI * 2); ctx.fill();
        }
      }

      for (const s of shards) {
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
        polyPath(ctx, s.pts);
        ctx.fillStyle = s.fill; ctx.fill();
        ctx.fillStyle = s.shade > 0 ? `rgba(255,255,255,${s.shade})` : `rgba(0,0,0,${-s.shade})`;
        ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = s.stroke; ctx.stroke();
        ctx.restore();
      }
      for (const f of flashes) {
        const r = 20 + f.t * 400;
        ctx.fillStyle = `rgba(255,255,255,${0.6 * (1 - f.t / 0.3)})`;
        ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, Math.PI * 2); ctx.fill();
      }
    }
  };
  Zen.register(mode);
})();
