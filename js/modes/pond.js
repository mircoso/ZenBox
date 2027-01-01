// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Koi pond: tap to feed the fish, hold to have them follow the finger. No score, they just grow.
(() => {
  let W = 0, H = 0, fish = [], food = [], ripples = [], pads = [], flies = [], time = 0;
  let eaten = 0, night = Zen.store.get('pond.night', false), finger = null, water = null;
  const MIN = 36, MAX = 82, MOST = 9, NEW_EVERY = 14; // a new fish arrives every NEW_EVERY pellets
  const KOI = [['#fff5ea', '#f2622e'], ['#ffb347', '#fff3df'], ['#f4f4f6', '#33333d'], ['#ffd966', '#e8871e'], ['#e4572e', '#fff2e0'], ['#dfe9f5', '#5b7fb5']];
  const BODY = [0.5, 0.88, 1, 0.97, 0.85, 0.66, 0.45, 0.28, 0.16]; // half width along the spine, head to tail

  function addFish(c, s, x = Zen.rand(0.2, 0.8) * W, y = Zen.rand(0.3, 0.7) * H) {
    const a = Zen.rand(0, Math.PI * 2);
    fish.push({
      c: c % KOI.length, s, x, y, a, wander: a, v: 30, phase: Zen.rand(0, 6),
      spine: BODY.map((_, i) => [x - Math.cos(a) * i * s / 8, y - Math.sin(a) * i * s / 8]),
      spots: Array.from({ length: 3 }, (_, i) => [1 + i * 2 + Zen.randInt(0, 1), Zen.rand(-0.5, 0.5), Zen.rand(0.6, 0.95)])
    });
  }

  function save() { Zen.store.set('pond.fish', fish.map(f => [f.c, Math.round(f.s * 10) / 10])); Zen.store.set('pond.eaten', eaten); }

  function ripple(x, y, r = 60) { ripples.push({ x, y, r, t: 0 }); if (ripples.length > 24) ripples.shift(); }

  function feed(x, y, n) {
    for (let i = 0; i < n && food.length < 40; i++) food.push({ x: Zen.clamp(x + Zen.rand(-16, 16), 14, W - 14), y: Zen.clamp(y + Zen.rand(-16, 16), Zen.inset.top, H - Zen.inset.bottom), t: 0 });
  }

  const plop = (vol) => Zen.tone(Zen.rand(320, 420), { dur: 0.14, vol, slide: 2.4 });

  function steer(f, dt) {
    let tx = null, ty = 0, speed = 34, turn = 1.6, best = Infinity;
    for (const p of food) { const d = Math.hypot(p.x - f.x, p.y - f.y); if (d < best) { best = d; tx = p.x; ty = p.y; } }
    if (tx !== null) { speed = 125; turn = 4.5; }
    else if (finger) { tx = finger.x; ty = finger.y; speed = Math.hypot(tx - f.x, ty - f.y) > 60 ? 105 : 40; turn = 3; }
    let want;
    if (tx !== null) want = Math.atan2(ty - f.y, tx - f.x);
    else {
      f.wander += Zen.rand(-2.2, 2.2) * dt * 2;
      want = f.wander;
      const m = 50;
      if (f.x < m || f.x > W - m || f.y < Zen.inset.top + m || f.y > H - Zen.inset.bottom - m) { want = Math.atan2(H / 2 - f.y, W / 2 - f.x); f.wander = want; }
    }
    // Keep a little distance from the others, so that they don't swim on top of each other.
    let px = Math.cos(want), py = Math.sin(want);
    for (const o of fish) {
      const dx = f.x - o.x, dy = f.y - o.y, d = Math.hypot(dx, dy), near = (f.s + o.s) * 0.35;
      if (o !== f && d > 0 && d < near) { px += (dx / d) * (1 - d / near); py += (dy / d) * (1 - d / near); }
    }
    want = Math.atan2(py, px);
    const diff = Math.atan2(Math.sin(want - f.a), Math.cos(want - f.a));
    f.a += Zen.clamp(diff, -turn * dt, turn * dt);
    f.v += (speed * (0.35 + 0.65 * Math.max(0, Math.cos(diff))) - f.v) * Math.min(1, dt * 3); // slow down to turn
    f.phase += dt * (2 + f.v * 0.07);
    f.x += Math.cos(f.a) * f.v * dt; f.y += Math.sin(f.a) * f.v * dt;
    const sway = f.a + Math.sin(f.phase) * 0.22;
    f.spine[0] = [f.x, f.y];
    const seg = f.s / 8;
    for (let i = 1; i < f.spine.length; i++) {
      const [x0, y0] = f.spine[i - 1];
      let [x, y] = f.spine[i];
      if (i === 1) { x = x0 - Math.cos(sway) * seg; y = y0 - Math.sin(sway) * seg; }
      const d = Math.hypot(x - x0, y - y0) || 1;
      f.spine[i] = [x0 + ((x - x0) / d) * seg, y0 + ((y - y0) / d) * seg];
    }
  }

  function eat(f, p) {
    food.splice(food.indexOf(p), 1);
    eaten++;
    f.s = Math.min(MAX, f.s + 1.2);
    ripple(p.x, p.y, 26);
    Zen.tone(Zen.note(Zen.randInt(5, 11)), { dur: 0.35, vol: 0.06, attack: 0.01 });
    Zen.vibrate(8);
    if (eaten % NEW_EVERY === 0 && fish.length < MOST) {
      addFish(fish.length, MIN, Math.random() < 0.5 ? -20 : W + 20, Zen.rand(0.35, 0.65) * H);
      Zen.hud(Zen.t('È arrivato un pesce nuovo!'));
      Zen.chord(5, { vol: 0.06 });
      save();
    } else Zen.hud(Zen.t('{n} pesci', { n: fish.length }));
  }

  // Outline of the body: down one side and back up the other.
  function outline(ctx, f) {
    const w = f.s * 0.17, left = [], right = [];
    f.spine.forEach(([x, y], i) => {
      const [ax, ay] = f.spine[Math.max(0, i - 1)], [bx, by] = f.spine[Math.min(f.spine.length - 1, i + 1)];
      const d = Math.hypot(ax - bx, ay - by) || 1, nx = (-(ay - by) / d) * BODY[i] * w, ny = ((ax - bx) / d) * BODY[i] * w;
      left.push([x + nx, y + ny]); right.unshift([x - nx, y - ny]);
    });
    const nose = [f.x + Math.cos(f.a) * w * 0.9, f.y + Math.sin(f.a) * w * 0.9];
    const pts = [nose, ...left, ...right];
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      const [x2, y2] = pts[(i + 1) % pts.length];
      if (!i) ctx.moveTo((pts[pts.length - 1][0] + x) / 2, (pts[pts.length - 1][1] + y) / 2);
      ctx.quadraticCurveTo(x, y, (x + x2) / 2, (y + y2) / 2);
    });
    ctx.closePath();
  }

  function drawFish(ctx, f) {
    const [base, mark] = KOI[f.c], w = f.s * 0.17;
    ctx.save(); ctx.translate(5, 9); outline(ctx, f); ctx.fillStyle = 'rgba(0,25,35,0.18)'; ctx.fill(); ctx.restore();
    const fin = (i, side, len) => {
      const [x, y] = f.spine[i], [x0, y0] = f.spine[i - 1], a = Math.atan2(y0 - y, x0 - x);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + side * (2.2 + Math.sin(f.phase) * 0.15));
      ctx.beginPath(); ctx.ellipse(len * 0.75, 0, len * 0.6, len * 0.24, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    };
    ctx.globalAlpha = 0.6; ctx.fillStyle = base;
    for (const side of [1, -1]) { fin(2, side, w * 1.9); fin(5, side, w * 1.1); }
    const [tx, ty] = f.spine[8], [ux, uy] = f.spine[6], ta = Math.atan2(ty - uy, tx - ux) - Math.sin(f.phase - 1.2) * 0.45, tl = f.s * 0.3;
    ctx.beginPath(); ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + Math.cos(ta + 0.7) * tl * 0.7, ty + Math.sin(ta + 0.7) * tl * 0.7, tx + Math.cos(ta + 0.45) * tl, ty + Math.sin(ta + 0.45) * tl);
    ctx.quadraticCurveTo(tx + Math.cos(ta) * tl * 0.5, ty + Math.sin(ta) * tl * 0.5, tx + Math.cos(ta - 0.45) * tl, ty + Math.sin(ta - 0.45) * tl);
    ctx.quadraticCurveTo(tx + Math.cos(ta - 0.7) * tl * 0.7, ty + Math.sin(ta - 0.7) * tl * 0.7, tx, ty);
    ctx.fill();
    ctx.globalAlpha = 1;
    outline(ctx, f); ctx.fillStyle = base; ctx.fill();
    ctx.save(); ctx.clip(); ctx.fillStyle = mark;
    for (const [i, off, r] of f.spots) {
      const [x, y] = f.spine[i], a = f.a + Math.PI / 2;
      ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * off * w, y + Math.sin(a) * off * w, r * w * 1.25, r * w * 0.85, f.a, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#20242c';
    for (const side of [1, -1]) { ctx.beginPath(); ctx.arc(f.x + Math.cos(f.a + side * 1.15) * w * 0.55, f.y + Math.sin(f.a + side * 1.15) * w * 0.55, Math.max(1.3, w * 0.13), 0, Math.PI * 2); ctx.fill(); }
  }

  function drawPad(ctx, p) {
    const r = p.r * Math.min(W, H), x = p.x * W + Math.sin(time * 0.4 + p.a) * 3, y = p.y * H + Math.cos(time * 0.33 + p.a) * 3;
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.a + Math.sin(time * 0.2 + p.a) * 0.06);
    for (const [dx, dy, fill] of [[4, 7, 'rgba(0,25,35,0.2)'], [0, 0, night ? '#2f6b55' : '#5fae6b']]) {
      ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(dx, dy); ctx.arc(dx, dy, r, 0.25, Math.PI * 2 - 0.25); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 1; i < 8; i++) { const a = 0.25 + i * 0.72; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85); }
    ctx.stroke();
    if (p.flower) for (const [n, len, fill] of [[8, 0.5, '#f7a9c4'], [6, 0.32, '#ffd9e6']]) {
      ctx.fillStyle = fill;
      for (let i = 0; i < n; i++) { ctx.save(); ctx.rotate((i / n) * Math.PI * 2 + len); ctx.beginPath(); ctx.ellipse(r * len * 0.6, 0, r * len * 0.55, r * len * 0.24, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      ctx.fillStyle = '#ffd75e'; ctx.beginPath(); ctx.arc(0, 0, r * 0.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  Zen.register({
    id: 'pond', name: Zen.t('Stagno'), emoji: '🐟', color: '#6fc7bd',
    desc: Zen.t('Dai da mangiare ai pesci: ti seguono e crescono.'),
    actions: [
      { label: Zen.t('🍚 Manciata'), run: () => { for (let i = 0; i < 8; i++) { const x = Zen.rand(0.1, 0.9) * W, y = Zen.rand(0.2, 0.8) * H; feed(x, y, 1); ripple(x, y, 30); } plop(0.14); } },
      { label: Zen.t('🌙 Giorno e notte'), run: () => { night = !night; Zen.store.set('pond.night', night); Zen.tone(Zen.note(night ? 2 : 7), { dur: 0.9, vol: 0.08, attack: 0.04 }); } }
    ],
    start(w, h) {
      W = w; H = h; fish = []; food = []; ripples = []; finger = null;
      eaten = Zen.store.get('pond.eaten', 0);
      const saved = Zen.store.get('pond.fish', null);
      for (const [c, s] of Array.isArray(saved) && saved.length ? saved.slice(0, MOST) : [[0, 46], [1, 40], [2, 52]]) addFish(c, s);
      pads = [[0.14, 0.24, 0.1, true], [0.88, 0.34, 0.08], [0.82, 0.76, 0.11, true], [0.1, 0.72, 0.07]].map(([x, y, r, flower]) => ({ x, y, r, flower, a: Zen.rand(0, 6) }));
      flies = Array.from({ length: 14 }, () => ({ x: Math.random(), y: Math.random(), p: Zen.rand(0, 6) }));
      water = Zen.loopNoise({ type: 'lowpass', freq: 420, q: 0.5 });
      if (water) water.set(0.03);
      Zen.hud(Zen.t('Tocca per dare il cibo'));
    },
    resize(w, h) {
      for (const f of fish) { const dx = f.x * (w / W - 1), dy = f.y * (h / H - 1); f.x += dx; f.y += dy; for (const s of f.spine) { s[0] += dx; s[1] += dy; } }
      for (const p of food) { p.x *= w / W; p.y *= h / H; }
      W = w; H = h;
    },
    down(x, y, id) { finger = { id, x, y, rx: x, ry: y }; ripple(x, y); feed(x, y, 3); plop(0.16); Zen.vibrate(10); },
    move(x, y, id) {
      if (!finger || finger.id !== id) return;
      finger.x = x; finger.y = y;
      if (Math.hypot(x - finger.rx, y - finger.ry) > 42) { ripple(x, y, 40); finger.rx = x; finger.ry = y; plop(0.04); }
    },
    up(x, y, id) { if (finger && finger.id === id) finger = null; },
    save,
    stop() { if (water) water.stop(); water = null; finger = null; },
    update(dt) {
      time += dt;
      for (const f of fish) {
        steer(f, dt);
        const p = food.find(q => q.t > 0.25 && Math.hypot(q.x - f.x, q.y - f.y) < 9 + f.s * 0.12);
        if (p) eat(f, p);
      }
      for (const p of food) p.t += dt;
      for (const r of ripples) r.t += dt;
      ripples = ripples.filter(r => r.t < 1.6);
    },
    draw(ctx) {
      const g = ctx.createRadialGradient(W / 2, H * 0.4, 10, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, night ? '#1f4a63' : '#7fd0c7'); g.addColorStop(1, night ? '#0d1f36' : '#3a8f99');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // Soft light moving on the water.
      ctx.fillStyle = night ? 'rgba(170,210,255,0.035)' : 'rgba(255,255,255,0.06)';
      for (let i = 0; i < 7; i++) {
        const x = (Math.sin(time * 0.07 + i * 2.1) * 0.5 + 0.5) * W, y = (Math.cos(time * 0.06 + i * 1.7) * 0.5 + 0.5) * H;
        ctx.beginPath(); ctx.ellipse(x, y, 90 + i * 14, 34 + i * 6, i + time * 0.03, 0, Math.PI * 2); ctx.fill();
      }
      for (const p of food) {
        const r = p.t < 0.25 ? 6 - p.t * 10 : 3.5;
        ctx.fillStyle = '#c98b4a'; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      }
      for (const f of fish) drawFish(ctx, f);
      if (night) { ctx.fillStyle = 'rgba(8,20,48,0.3)'; ctx.fillRect(0, 0, W, H); }
      ctx.lineWidth = 2;
      for (const r of ripples) for (const k of [0, 0.22]) {
        const t = (r.t - k) / 1.3;
        if (t <= 0 || t >= 1) continue;
        ctx.strokeStyle = `rgba(255,255,255,${0.45 * (1 - t)})`;
        ctx.beginPath(); ctx.arc(r.x, r.y, 4 + r.r * (1 - (1 - t) * (1 - t)), 0, Math.PI * 2); ctx.stroke();
      }
      for (const p of pads) drawPad(ctx, p);
      if (night) for (const f of flies) {
        const x = (f.x + Math.sin(time * 0.3 + f.p) * 0.05) * W, y = (f.y + Math.cos(time * 0.23 + f.p * 2) * 0.05) * H, k = 0.5 + 0.5 * Math.sin(time * 1.6 + f.p * 3);
        ctx.fillStyle = `rgba(240,255,150,${0.15 * k})`; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(250,255,190,${0.25 + 0.7 * k})`; ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
  });
})();
