// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Musical drops: tap to drop, equal colours merge into a bigger drop and play a note.
(() => {
  const LIMIT = 80; // collisions are O(n²): beyond this the oldest small drop evaporates
  const COLORS = ['#7fd1ff', '#7ff0c8', '#b6f27f', '#ffe27f', '#ffb37f', '#ff8fb1', '#c99bff', '#ffffff'];
  const MAX = COLORS.length - 1;
  let W = 0, H = 0, drops = [], sparks = [], merges = 0, unit = 14;

  const radius = (lvl) => unit * (1 + lvl * 0.45);

  function spawn(x, y) {
    const r = Math.random();
    const lvl = r < 0.55 ? 0 : r < 0.85 ? 1 : 2;
    const rad = radius(lvl);
    if (drops.length >= LIMIT) {
      const minLvl = Math.min(...drops.map(d => d.lvl));
      const i = drops.findIndex(d => d.lvl === minLvl);
      burst(drops[i].x, drops[i].y, COLORS[drops[i].lvl], 6, 120);
      drops.splice(i, 1);
    }
    drops.push({ x: Zen.clamp(x, rad, W - rad), y: Math.max(Zen.inset.top + rad, y), vx: Zen.rand(-20, 20), vy: 0, lvl, r: rad, born: 0, dead: false });
    Zen.tone(Zen.note(lvl), { dur: 0.25, vol: 0.08, type: 'sine', slide: 1.5 });
    Zen.vibrate(6);
  }

  function burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = Zen.rand(speed * 0.3, speed);
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: Zen.rand(0.5, 1.1), color });
    }
  }

  function merge(a, b) {
    a.dead = b.dead = true;
    const lvl = a.lvl + 1;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    merges++;
    Zen.hud(`${merges} fusioni`);
    if (lvl >= MAX) {
      burst(x, y, COLORS[MAX], 60, 420);
      Zen.chord(10, { vol: 0.09, dur: 2, spread: 0.09 });
      Zen.vibrate([30, 40, 30, 40, 60]);
      return;
    }
    drops.push({ x, y, vx: (a.vx + b.vx) / 2, vy: Math.min(a.vy, b.vy) - 120, lvl, r: radius(lvl), born: 0, dead: false });
    burst(x, y, COLORS[lvl], 14, 200);
    Zen.tone(Zen.note(lvl + 5), { dur: 0.9, vol: 0.14, attack: 0.01 });
    Zen.tone(Zen.note(lvl + 7), { dur: 0.9, vol: 0.06, attack: 0.01, delay: 0.04 });
    Zen.vibrate(15 + lvl * 4);
  }

  function physics(dt) {
    for (const d of drops) {
      d.vy += 900 * dt;
      d.vx *= 0.995;
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.x < d.r) { d.x = d.r; d.vx = Math.abs(d.vx) * 0.4; }
      if (d.x > W - d.r) { d.x = W - d.r; d.vx = -Math.abs(d.vx) * 0.4; }
      if (d.y > H - d.r) { d.y = H - d.r; d.vy = -Math.abs(d.vy) * 0.3; d.vx *= 0.96; }
    }
    for (let i = 0; i < drops.length; i++) {
      const a = drops[i]; if (a.dead) continue;
      for (let j = i + 1; j < drops.length; j++) {
        const b = drops[j]; if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.01, min = a.r + b.r;
        if (dist >= min) continue;
        if (a.lvl === b.lvl && a.born > 0.15 && b.born > 0.15) { merge(a, b); break; }
        const nx = dx / dist, ny = dy / dist, overlap = min - dist;
        const ma = a.r * a.r, mb = b.r * b.r, tot = ma + mb;
        a.x -= nx * overlap * (mb / tot); a.y -= ny * overlap * (mb / tot);
        b.x += nx * overlap * (ma / tot); b.y += ny * overlap * (ma / tot);
        const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rv < 0) {
          const imp = -(1.3 * rv) / (1 / ma + 1 / mb);
          a.vx -= imp * nx / ma; a.vy -= imp * ny / ma;
          b.vx += imp * nx / mb; b.vy += imp * ny / mb;
        }
      }
    }
    drops = drops.filter(d => !d.dead);
  }

  const mode = {
    id: 'drops', name: 'Gocce musicali', emoji: '💧', color: '#a98bff',
    desc: 'Fai cadere gocce: quelle uguali si fondono e suonano una nota.',
    actions: [{ label: '🧽 Svuota', run: () => { for (const d of drops) burst(d.x, d.y, COLORS[d.lvl], 4, 150); drops = []; Zen.noise({ dur: 0.5, vol: 0.1, type: 'lowpass', freq: 900 }); } }],
    start(w, h) { W = w; H = h; drops = []; sparks = []; merges = 0; unit = Zen.clamp(Math.min(W, 520) / 28, 11, 18); Zen.hud('Tocca per far cadere'); },
    resize(w, h) { W = w; H = h; unit = Zen.clamp(Math.min(W, 520) / 28, 11, 18); },
    down(x, y) { spawn(x, y); },
    update(dt) {
      for (const d of drops) d.born += dt;
      const steps = 3;
      for (let s = 0; s < steps; s++) physics(dt / steps);
      for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 250 * dt; p.vx *= 0.98; p.life -= dt; }
      sparks = sparks.filter(p => p.life > 0);
    },
    draw(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#141a33'); g.addColorStop(1, '#2a1f45');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (const d of drops) {
        const pop = d.born < 0.18 ? 0.7 + d.born / 0.18 * 0.3 : 1;
        const r = d.r * pop;
        ctx.fillStyle = COLORS[d.lvl] + '33';
        ctx.beginPath(); ctx.arc(d.x, d.y, r * 1.35, 0, Math.PI * 2); ctx.fill();
        const rg = ctx.createRadialGradient(d.x - r * 0.35, d.y - r * 0.35, r * 0.1, d.x, d.y, r);
        rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.35, COLORS[d.lvl]); rg.addColorStop(1, COLORS[d.lvl] + 'cc');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(d.x, d.y, r, 0, Math.PI * 2); ctx.fill();
      }
      for (const p of sparks) {
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!drops.length && !sparks.length) {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.font = '16px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('Tocca lo schermo per far cadere una goccia', W / 2, H / 2);
      }
    }
  };
  Zen.register(mode);
})();
