// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Smash objects: tap a plate, a glass pane or a tile and watch it shatter into shards.
(() => {
  let W = 0, H = 0, obj = null, shards = [], flashes = [], broken = 0, respawn = 0, kind = 0;

  const SHAPES = [
    { name: 'piatto', fill: '#f7f4ee', stroke: '#3c6fb4', make: (R) => regular(48, R, 0) },
    { name: 'vetro', fill: 'rgba(170, 220, 255, 0.55)', stroke: 'rgba(255,255,255,0.9)', make: (R) => [[-R, -R * 0.8], [R, -R * 0.8], [R, R * 0.8], [-R, R * 0.8]] },
    { name: 'piastrella', fill: '#d9774b', stroke: '#8a4325', make: (R) => regular(8, R, Math.PI / 8) },
    { name: 'gemma', fill: '#b48cff', stroke: '#6c42c9', make: (R) => regular(6, R, Math.PI / 6) }
  ];

  function regular(n, R, rot) {
    return Array.from({ length: n }, (_, i) => [Math.cos(rot + (i / n) * Math.PI * 2) * R, Math.sin(rot + (i / n) * Math.PI * 2) * R]);
  }

  function spawnObject() {
    const s = SHAPES[kind % SHAPES.length];
    const R = Math.min(W, H) * 0.3;
    const cx = W / 2, cy = H / 2;
    obj = { s, cx, cy, poly: s.make(R).map(([x, y]) => [x + cx, y + cy]), t: 0, R };
  }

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
    shards.forEach(sh => { if (!sh.fill) { sh.fill = s.fill; sh.stroke = s.stroke; } });
    if (!Zen.reducedMotion) flashes.push({ x: ix, y: iy, t: 0 }); // skip the white flash for reduced motion
    obj = null;
    broken++;
    kind++;
    respawn = 0.9;
    Zen.hud(`${broken} oggetti rotti`);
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
    id: 'shatter', name: 'Rompi tutto', emoji: '🔨', color: '#ffb36b',
    desc: 'Piatti, vetri e piastrelle da mandare in mille pezzi.',
    actions: [{ label: '🔄 Cambia oggetto', run: () => { if (obj) { kind++; spawnObject(); } } }],
    start(w, h) { W = w; H = h; shards = []; flashes = []; broken = 0; respawn = 0; spawnObject(); Zen.hud('Tocca l’oggetto'); },
    resize(w, h) { W = w; H = h; if (obj) spawnObject(); },
    down(x, y) { if (obj && obj.t > 0.2 && inside(obj.poly, x, y)) shatter(x, y); },
    update(dt) {
      if (obj) obj.t += dt;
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
        ctx.translate(obj.cx, obj.cy); ctx.scale(sc, sc); ctx.translate(-obj.cx, -obj.cy);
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
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 10;
          ctx.beginPath(); ctx.moveTo(obj.cx - obj.R, obj.cy + obj.R * 0.2); ctx.lineTo(obj.cx - obj.R * 0.2, obj.cy - obj.R); ctx.stroke();
          ctx.lineWidth = 5;
          ctx.beginPath(); ctx.moveTo(obj.cx - obj.R * 0.6, obj.cy + obj.R * 0.5); ctx.lineTo(obj.cx + obj.R * 0.2, obj.cy - obj.R * 0.6); ctx.stroke();
        }
        ctx.restore();
        ctx.restore();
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
