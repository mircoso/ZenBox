// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Musical drops: tap to drop, drag and throw, double tap to pop. Equal colours merge into a bigger drop and play a note.
// Drops thrown too hard break on impact, and big drops are unstable: they may tremble and break on their own.
(() => {
  const LIMIT = 80; // collisions are O(n²): beyond this the oldest small drop evaporates
  const COLORS = ['#7fd1ff', '#7ff0c8', '#b6f27f', '#ffe27f', '#ffb37f', '#ff8fb1', '#c99bff', '#ffffff'];
  const MAX = COLORS.length - 1;
  const MERGE_DELAY = 0.15, SPLIT_DELAY = 0.7; // seconds before a new drop / a fragment can merge
  const SAFE_THROW = 1200, HARD_THROW = 2400, MAX_THROW = 2800; // px/s on a phone: never breaks / always breaks / top speed
  const UNSTABLE = { 4: 0.03, 5: 0.06, 6: 0.1 }; // chance per second that a big drop starts to tremble
  const TREMBLE = 1.1; // seconds between the first tremble and the break: merging in time saves the drop
  let W = 0, H = 0, drops = [], sparks = [], merges = 0, breaks = 0, unit = 14;
  const TAP = 250, DOUBLE_TAP = 350; // ms: longest press that counts as a tap / longest pause between two taps
  let lastTap = null; // { d, x, y, t }: last drop tapped without dragging it
  const held = new Map(); // pointerId -> { d, x, y, trail } for the drops being dragged

  // The drops rest above the action buttons, not behind them.
  const floor = () => H - Zen.inset.bottom;

  const radius = (lvl) => unit * (1 + lvl * 0.45);

  function spawn(x, y) {
    const r = Math.random();
    const lvl = r < 0.55 ? 0 : r < 0.85 ? 1 : 2;
    const rad = radius(lvl);
    const free = drops.filter(d => !d.held);
    if (drops.length >= LIMIT && free.length) {
      const old = free.reduce((a, b) => (b.lvl < a.lvl ? b : a));
      burst(old.x, old.y, COLORS[old.lvl], 6, 120);
      drops.splice(drops.indexOf(old), 1);
    }
    const d = add(Zen.clamp(x, rad, W - rad), Math.max(Zen.inset.top + rad, Math.min(floor() - rad, y)), Zen.rand(-20, 20), 0, lvl);
    Zen.tone(Zen.note(lvl), { dur: 0.25, vol: 0.08, type: 'sine', slide: 1.5 });
    Zen.vibrate(6);
    return d;
  }

  function add(x, y, vx, vy, lvl, solo = MERGE_DELAY) {
    // solo: seconds left before it can merge; force: throw speed until the first impact; tremble: seconds left before it breaks
    const d = { x, y, vx, vy, lvl, r: radius(lvl), born: 0, solo, force: 0, tremble: 0, held: false, dead: false };
    drops.push(d);
    return d;
  }

  function score() { Zen.hud(breaks ? Zen.t('{n} fusioni · {b} rotte', { n: merges, b: breaks }) : Zen.t('{n} fusioni', { n: merges })); }

  // Breaks into two smaller drops of different size (so they don't merge again at once); the smallest ones just splash.
  function breakDrop(d) {
    d.dead = true;
    breaks++;
    score();
    burst(d.x, d.y, COLORS[d.lvl], 12 + d.lvl * 4, 260 + d.lvl * 20);
    const parts = d.lvl === 0 ? [] : d.lvl === 1 ? [0, 0] : [d.lvl - 1, d.lvl - 2];
    const side = Math.random() < 0.5 ? -1 : 1;
    parts.forEach((lvl, i) => {
      const dir = i ? -side : side;
      add(d.x + dir * radius(lvl) * 0.6, d.y, dir * Zen.rand(120, 260), -Zen.rand(120, 280), lvl, SPLIT_DELAY);
    });
    Zen.noise({ dur: 0.18, vol: 0.12, type: 'bandpass', freq: 1800, q: 0.9 });
    Zen.tone(Zen.note(d.lvl + 5), { dur: 0.35, vol: 0.1, slide: 0.45 });
    Zen.vibrate([12, 20, 18]);
  }

  // Double tap: the drop pops for good and pushes the others away.
  function explode(d) {
    d.dead = true;
    drops.splice(drops.indexOf(d), 1);
    breaks++;
    score();
    burst(d.x, d.y, COLORS[d.lvl], 24 + d.lvl * 8, 320 + d.lvl * 40);
    const reach = d.r * 5;
    for (const o of drops) {
      const dx = o.x - d.x, dy = o.y - d.y, dist = Math.hypot(dx, dy) || 0.01;
      if (o.held || dist > reach) continue;
      const push = 520 * (1 - dist / reach);
      o.vx += dx / dist * push; o.vy += dy / dist * push - push * 0.5;
    }
    Zen.noise({ dur: 0.25, vol: 0.15, type: 'lowpass', freq: 1600 });
    Zen.tone(Zen.note(d.lvl + 5), { dur: 0.6, vol: 0.14, slide: 2 });
    Zen.vibrate([20, 30, 30]);
  }

  // First impact after a throw: the harder the throw and the bigger the drop, the more likely it breaks.
  function impact(d) {
    const force = d.force;
    d.force = 0;
    if (!force || d.dead) return false;
    const scale = Zen.clamp(Math.min(W, H) / 400, 1, 2) * (1 - d.lvl * 0.06);
    const risk = (force / scale - SAFE_THROW) / (HARD_THROW - SAFE_THROW);
    if (Math.random() >= risk) return false;
    breakDrop(d);
    return true;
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
    score();
    if (lvl >= MAX) {
      burst(x, y, COLORS[MAX], 60, 420);
      Zen.chord(10, { vol: 0.09, dur: 2, spread: 0.09 });
      Zen.vibrate([30, 40, 30, 40, 60]);
      for (let i = 0; i < 4; i++) add(x, y, Zen.rand(-320, 320), -Zen.rand(150, 420), i % 3, SPLIT_DELAY);
      return;
    }
    add(x, y, Zen.clamp((a.vx + b.vx) / 2, -600, 600), Zen.clamp(Math.min(a.vy, b.vy) - 120, -700, 700), lvl);
    burst(x, y, COLORS[lvl], 14, 200);
    Zen.tone(Zen.note(lvl + 5), { dur: 0.9, vol: 0.14, attack: 0.01 });
    Zen.tone(Zen.note(lvl + 7), { dur: 0.9, vol: 0.06, attack: 0.01, delay: 0.04 });
    Zen.vibrate(15 + lvl * 4);
  }

  function physics(dt) {
    for (const h of held.values()) {
      // A held drop chases the finger, and still pushes the others around.
      h.d.vx = Zen.clamp((h.x - h.d.x) * 18, -1500, 1500);
      h.d.vy = Zen.clamp((h.y - h.d.y) * 18, -1500, 1500);
    }
    const top = Zen.inset.top, bottom = floor();
    for (const d of drops.slice()) {
      if (d.dead) continue;
      if (!d.held) { d.vy += 900 * dt; d.vx *= 0.995; }
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.force && (d.x < d.r || d.x > W - d.r || d.y > bottom - d.r || d.y < top + d.r) && impact(d)) continue;
      if (d.y < top + d.r && d.vy < 0) { d.y = top + d.r; d.vy = Math.abs(d.vy) * 0.3; }
      if (d.x < d.r) { d.x = d.r; d.vx = Math.abs(d.vx) * 0.4; }
      if (d.x > W - d.r) { d.x = W - d.r; d.vx = -Math.abs(d.vx) * 0.4; }
      if (d.y > bottom - d.r) { d.y = bottom - d.r; d.vy = -Math.abs(d.vy) * 0.3; d.vx *= 0.96; }
    }
    for (let i = 0; i < drops.length; i++) {
      const a = drops[i]; if (a.dead) continue;
      for (let j = i + 1; j < drops.length; j++) {
        const b = drops[j]; if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.01, min = a.r + b.r;
        if (dist >= min) continue;
        if (a.force || b.force) {
          const broke = [impact(a), impact(b)];
          if (broke[0]) break;
          if (broke[1]) continue;
        }
        if (a.lvl === b.lvl && a.solo <= 0 && b.solo <= 0) { merge(a, b); break; }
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
    for (const [id, h] of held) if (h.d.dead) held.delete(id);
  }

  const mode = {
    id: 'drops', name: Zen.t('Gocce musicali'), emoji: '💧', color: '#a98bff',
    desc: Zen.t('Lancia le gocce: quelle uguali si fondono, ma troppo forte si rompono.'),
    actions: [{ label: Zen.t('🧽 Svuota'), run: () => { for (const d of drops) burst(d.x, d.y, COLORS[d.lvl], 4, 150); drops = []; held.clear(); lastTap = null; Zen.noise({ dur: 0.5, vol: 0.1, type: 'lowpass', freq: 900 }); } }],
    start(w, h) { W = w; H = h; drops = []; sparks = []; held.clear(); lastTap = null; merges = breaks = 0; unit = Zen.clamp(Math.min(W, 520) / 28, 11, 18); Zen.hud(Zen.t('Tocca o lancia')); },
    resize(w, h) { W = w; H = h; unit = Zen.clamp(Math.min(W, 520) / 28, 11, 18); },
    down(x, y, id) {
      const t = performance.now(), tap = lastTap;
      lastTap = null;
      if (tap && t - tap.t < DOUBLE_TAP && Math.hypot(tap.x - x, tap.y - y) < 30 && !tap.d.held && drops.includes(tap.d) && Math.hypot(tap.d.x - x, tap.d.y - y) < tap.d.r + 24) { explode(tap.d); return; }
      // Pick up the closest drop under the finger, or make a new one.
      let d = null, best = Infinity;
      for (const o of drops) {
        const dist = Math.hypot(o.x - x, o.y - y) - o.r;
        if (!o.held && dist < 10 && dist < best) { best = dist; d = o; }
      }
      const fresh = !d; // the tap that creates a drop doesn't count towards the double tap
      if (fresh) d = spawn(x, y);
      d.held = true; d.force = 0;
      held.set(id, { d, x, y, fresh, start: { x, y, t }, trail: [{ x, y, t }] });
    },
    move(x, y, id) {
      const h = held.get(id); if (!h) return;
      const t = performance.now();
      h.x = x; h.y = y;
      h.trail.push({ x, y, t });
      while (h.trail.length > 2 && t - h.trail[0].t > 90) h.trail.shift();
    },
    up(x, y, id) {
      const h = held.get(id); if (!h) return;
      held.delete(id);
      const d = h.d, now = performance.now(), first = h.trail[0], end = h.trail[h.trail.length - 1];
      d.held = false;
      if (!h.fresh && now - h.start.t < TAP && Math.hypot(h.x - h.start.x, h.y - h.start.y) < 12) lastTap = { d, x: h.x, y: h.y, t: now };
      // Speed of the last finger movement; zero if the finger stopped before letting go.
      const dt = (end.t - first.t) / 1000;
      let vx = 0, vy = 0;
      if (dt > 0.008 && now - end.t < 80) { vx = (end.x - first.x) / dt; vy = (end.y - first.y) / dt; }
      const speed = Math.hypot(vx, vy), limit = MAX_THROW * Zen.clamp(Math.min(W, H) / 400, 1, 2);
      const k = speed > limit ? limit / speed : 1;
      d.vx = vx * k; d.vy = vy * k;
      d.force = speed * k;
      if (speed > 500) Zen.noise({ dur: 0.15, vol: Math.min(0.08, speed / 30000), type: 'bandpass', freq: 900 });
    },
    update(dt) {
      for (const d of drops.slice()) {
        d.born += dt; d.solo -= dt;
        if (d.tremble > 0) { d.tremble -= dt; if (d.tremble <= 0) breakDrop(d); }
        else if (d.born > 2 && Math.random() < (UNSTABLE[d.lvl] || 0) * dt) { d.tremble = TREMBLE; Zen.vibrate(8); }
      }
      const steps = 4;
      for (let s = 0; s < steps; s++) physics(dt / steps);
      for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 250 * dt; p.vx *= 0.98; p.life -= dt; }
      sparks = sparks.filter(p => p.life > 0);
    },
    draw(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#141a33'); g.addColorStop(1, '#2a1f45');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(0, floor(), W, H - floor());
      for (const d of drops) {
        const pop = d.born < 0.18 ? 0.7 + d.born / 0.18 * 0.3 : 1;
        const r = d.r * pop;
        const shake = d.tremble > 0 && !Zen.reducedMotion ? Math.sin(d.tremble * 70) * 3 : 0;
        ctx.save(); ctx.translate(shake, 0);
        ctx.fillStyle = COLORS[d.lvl] + '33';
        ctx.beginPath(); ctx.arc(d.x, d.y, r * 1.35, 0, Math.PI * 2); ctx.fill();
        const rg = ctx.createRadialGradient(d.x - r * 0.35, d.y - r * 0.35, r * 0.1, d.x, d.y, r);
        rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.35, COLORS[d.lvl]); rg.addColorStop(1, COLORS[d.lvl] + 'cc');
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(d.x, d.y, r, 0, Math.PI * 2); ctx.fill();
        if (d.tremble > 0) { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.stroke(); }
        ctx.restore();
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
        ctx.fillText(Zen.t('Tocca per creare una goccia,'), W / 2, H / 2 - 12);
        ctx.fillText(Zen.t('trascinala e lanciala contro le altre'), W / 2, H / 2 + 12);
        ctx.fillText(Zen.t('Due tocchi e scoppia'), W / 2, H / 2 + 36);
      }
    }
  };
  Zen.register(mode);
})();
