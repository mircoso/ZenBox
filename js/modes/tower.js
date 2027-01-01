// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Tower. Odd levels: stack the sliding blocks up to the flag. Even levels: throw a ball into three baskets,
// each at a different distance. Endless mode: only the tower, with a saved record.
(() => {
  let W = 0, H = 0, ground = 0, free = 0, hue = 200;
  let endless = false, level = 1, state = 'play', wait = 0, time = 0; // state: play, over (tower missed), won
  let note = { text: '', t: 0 }, confetti = [];
  let best = Zen.store.get('tower.best', 0);

  const ballLevel = () => !endless && level % 2 === 0;
  const say = (text, t = 2.5) => { note = { text, t }; };

  function place(w, h) {
    W = w; H = h;
    ground = H - Zen.inset.bottom - 24;
    free = Math.max(120, ground - Zen.inset.top);
  }

  // ---- Stacking: x and w are in units of the first block, heights in blocks ----
  const SPEED = 0.75, SNAP = 0.045;
  let stack = [], mover = null, falls = [], cam = 0, perfect = 0;
  const unit = () => Math.min(W * 0.46, 230);
  const blockH = () => Zen.clamp(free / 13, 18, 36);
  const reach = () => Math.min(1.1, W / 2 / unit() - 0.1);
  const goal = () => Math.min(24, 6 + Math.ceil(level / 2) * 2);
  const built = () => stack.length - 1; // the base doesn't count

  function newMover() {
    const top = stack[stack.length - 1], side = stack.length % 2 ? -1 : 1;
    const fast = endless ? built() * 0.025 : Math.ceil(level / 2) * 0.06 + built() * 0.012;
    mover = { x: side * reach(), w: top.w, dir: -side, v: SPEED + Math.min(1, fast) };
  }

  function drop() {
    const top = stack[stack.length - 1], d = mover.x - top.x, over = top.w - Math.abs(d);
    const color = hue + stack.length * 9;
    if (over <= 0.02) {
      falls.push({ x: mover.x, w: mover.w, y: stack.length, vy: 0, vx: mover.dir * 0.3, rot: 0, vr: mover.dir, c: color });
      mover = null; state = 'over';
      say(Zen.t('Mancato! Tocca per riprovare'), Infinity);
      Zen.tone(180, { dur: 0.5, vol: 0.12, type: 'triangle', slide: 0.5 });
      Zen.vibrate(40);
      return;
    }
    if (Math.abs(d) < SNAP) {
      perfect++;
      // A run of perfect drops gives back a bit of width.
      const w = perfect >= 3 ? Math.min(1, top.w + 0.05) : top.w;
      stack.push({ x: top.x, w, c: color, flash: 0.4 });
      Zen.tone(Zen.note(4 + Math.min(10, perfect)), { dur: 0.5, vol: 0.14 });
      Zen.tone(Zen.note(6 + Math.min(10, perfect)), { dur: 0.6, vol: 0.07, delay: 0.06 });
      Zen.vibrate([10, 20, 10]);
      say(Zen.t('Perfetto!'), 0.8);
    } else {
      perfect = 0;
      const s = Math.sign(d), cut = Math.abs(d);
      stack.push({ x: top.x + d / 2, w: over, c: color, flash: 0 });
      falls.push({ x: top.x + s * (top.w / 2 + cut / 2), w: cut, y: stack.length - 1, vy: 0, vx: s * 0.35, rot: 0, vr: s * 2, c: color });
      Zen.tone(Zen.rand(190, 220), { dur: 0.14, vol: 0.18, type: 'triangle', slide: 0.7 });
      Zen.noise({ dur: 0.06, vol: 0.12, type: 'bandpass', freq: 900 });
      Zen.vibrate(14);
    }
    if (endless && built() > best) { best = built(); Zen.store.set('tower.best', best); }
    hud();
    if (!endless && built() >= goal()) win(); else newMover();
  }

  // ---- Throwing: metres, with the ball starting at x = 0 and the ground at y = 0 ----
  const G = 9.8, VMAX = 17, START = 1.1, BALL = 0.32, BASKET = 1.1;
  let ball = null, aim = null, targets = [], hit = 0, view = 8, pop = 0;

  function newTargets() {
    const m = level / 2, grow = Math.min(6, m - 1);
    targets = [[3.5, 5.5], [6.5, 9], [10.5, 13.5]].map(([a, b], i) => ({
      x: Zen.rand(a, b) + grow * (i + 1) / 3,
      base: m > 1 ? Zen.randInt(0, Math.min(3, m - 1)) * 0.7 : 0, // blocks under the basket
      w: Math.max(1.5, 2.3 - m * 0.1),
      swing: m > 3 && i === 1 ? 0.9 : 0 // from the eighth level the second basket moves
    }));
    if (m > 2) Zen.shuffle(targets); // near and far in any order
    hit = 0; ball = null; aim = null; view = targets[0].x;
  }
  const target = () => targets[Math.min(hit, 2)];
  const targetX = (t) => t.x + (Zen.reducedMotion ? 0 : Math.sin(time * 1.1) * t.swing);
  const scale = () => Math.min(W / (view + 4.2), free / 6.5);
  const sx = (x) => (W - (view + 4.2) * scale()) / 2 + (x + 1.9) * scale();
  const sy = (y) => ground - y * scale();

  // Pull back and release, like a slingshot.
  function shot() {
    const dx = aim.x0 - aim.x, dy = aim.y - aim.y0, d = Math.hypot(dx, dy);
    if (d < 14) return null;
    const v = VMAX * Math.min(1, d / Zen.clamp(Math.min(W, H) * 0.42, 110, 260));
    return { vx: (dx / d) * v, vy: (dy / d) * v };
  }

  function flyBall(dt) {
    const t = target(), bx = targetX(t), top = t.base + BASKET, px = ball.x, py = ball.y;
    ball.t += dt;
    ball.vy -= G * dt;
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.y < BALL && ball.vy < 0) {
      ball.y = BALL;
      if (ball.vy < -1) { Zen.tone(260, { dur: 0.1, vol: Math.min(0.15, -ball.vy * 0.015), slide: 0.6 }); ball.vy *= -0.55; } else ball.vy = 0;
      ball.vx *= 0.75;
    }
    const half = t.w / 2;
    if (py >= top && ball.y < top && Math.abs(ball.x - bx) < half - 0.05) { score(bx, top); return; }
    // The sides of the basket and the blocks below it.
    if (ball.y < top && Math.abs(ball.x - bx) < half + BALL) {
      const s = px < bx ? -1 : 1;
      ball.x = bx + s * (half + BALL); ball.vx = s * Math.abs(ball.vx) * 0.45;
      Zen.noise({ dur: 0.07, vol: 0.14, type: 'bandpass', freq: 500 });
    }
    ball.trail.push([ball.x, ball.y]); if (ball.trail.length > 26) ball.trail.shift();
    if (ball.t > 7 || ball.x > view + 5 || ball.x < -5 || (ball.y <= BALL && Math.abs(ball.vx) < 0.25 && !ball.vy)) ball = null;
  }

  function score(x, y) {
    hit++; ball = null; pop = 0.5;
    burst(sx(x), sy(y), 40);
    Zen.chord(4 + hit, { vol: 0.09, dur: 0.9 });
    Zen.vibrate([20, 30, 30]);
    hud();
    if (hit >= 3) win(); else say(Zen.t('Canestro! Ora a {n} metri', { n: Math.round(target().x) }), 2);
  }

  // ---- Levels ----
  function hud() {
    Zen.hud(endless ? Zen.t('Altezza {n} · record {r}', { n: built(), r: best })
      : Zen.t('Livello {n} · {a}/{b}', ballLevel() ? { n: level, a: hit, b: 3 } : { n: level, a: built(), b: goal() }));
  }

  function begin() {
    state = 'play'; wait = 0; falls = []; cam = 0; perfect = 0; aim = null; ball = null;
    stack = [{ x: 0, w: 1, c: hue, flash: 0 }]; mover = null;
    if (ballLevel()) { newTargets(); say(Zen.t('Trascina indietro e lascia per lanciare'), 4); }
    else { newMover(); say(endless ? Zen.t('Tocca per appoggiare il blocco') : Zen.t('Tocca per appoggiare il blocco: arriva alla bandiera'), 3); }
    hud();
  }

  function burst(x, y, n) {
    for (let i = 0; i < n; i++) confetti.push({ x, y, vx: Zen.rand(-260, 260), vy: Zen.rand(-480, -80), life: Zen.rand(0.8, 1.6), c: `hsl(${Zen.rand(0, 360)}, 85%, 65%)`, rot: Zen.rand(0, 6) });
  }

  function win() {
    state = 'won'; wait = 1.8; mover = null;
    Zen.store.set('tower.level', level + 1); // now, in case the game is closed during the party
    say(Zen.t('Livello {n} completato!', { n: level }), 1.8);
    burst(W / 2, H * 0.45, 90);
    Zen.chord(5, { vol: 0.1, dur: 1.6, spread: 0.1 });
    Zen.vibrate([30, 40, 60]);
  }

  function restart() {
    if (state === 'won') return;
    const fresh = state === 'play' && (ballLevel() ? !hit : built() === 0);
    if (!endless && fresh && level > 1) { Zen.askFirstLevel(() => { level = 1; Zen.store.set('tower.level', level); begin(); }); return; }
    begin();
    Zen.tone(Zen.note(4), { dur: 0.25, vol: 0.1, slide: 0.5 });
  }

  const lit = (h, l) => `hsl(${h % 360}, 62%, ${l}%)`;
  function block(ctx, x, y, w, h, c) {
    ctx.fillStyle = lit(c, 62); ctx.fillRect(x, y, w, h);
    ctx.fillStyle = lit(c, 75); ctx.fillRect(x, y, w, h * 0.22);
    ctx.fillStyle = lit(c, 50); ctx.fillRect(x, y + h * 0.85, w, h * 0.15);
  }

  function drawTower(ctx) {
    const U = unit(), h = blockH(), X = (x) => W / 2 + x * U, Y = (i) => ground - (i + 1 - cam) * h;
    if (!endless) { // flag at the height to reach
      const y = Y(goal()), x = X(-0.5) - 26;
      ctx.strokeStyle = 'rgba(70,60,110,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#f2622e'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 26); ctx.lineTo(x + 22, y - 18); ctx.lineTo(x, y - 10); ctx.fill();
    }
    stack.forEach((b, i) => {
      const y = Y(i);
      if (y > H) return;
      block(ctx, X(b.x - b.w / 2), y, b.w * U, h, b.c);
      if (b.flash > 0) { ctx.strokeStyle = `rgba(255,255,255,${b.flash * 2.5})`; ctx.lineWidth = 3; ctx.strokeRect(X(b.x - b.w / 2), y, b.w * U, h); }
    });
    if (mover) block(ctx, X(mover.x - mover.w / 2), Y(stack.length), mover.w * U, h, hue + stack.length * 9);
    for (const f of falls) {
      ctx.save(); ctx.translate(X(f.x), Y(f.y) + h / 2); ctx.rotate(f.rot);
      block(ctx, (-f.w * U) / 2, -h / 2, f.w * U, h, f.c); ctx.restore();
    }
  }

  function drawBallLevel(ctx) {
    const S = scale(), t = target(), bx = targetX(t), r = Math.max(7, BALL * S);
    ctx.fillStyle = '#8cc78f'; ctx.fillRect(0, ground, W, H - ground);
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; // one mark per metre
    for (let m = 1; m < view + 3; m++) ctx.fillRect(sx(m) - 1, ground, 2, m % 5 ? 6 : 12);
    for (let y = 0; y < t.base - 0.01; y += 0.7) block(ctx, sx(bx - t.w * 0.4), sy(y + 0.7), t.w * 0.8 * S, 0.7 * S, hue + y * 40);
    const grow = 1 + pop * 0.25, w = t.w * S * grow, y = sy(t.base + BASKET), h = BASKET * S;
    // The bounce follows the sides, the opening is the top edge.
    ctx.fillStyle = '#d9a05b'; ctx.beginPath(); ctx.moveTo(sx(bx) - w / 2, y); ctx.lineTo(sx(bx) + w / 2, y); ctx.lineTo(sx(bx) + w * 0.38, y + h); ctx.lineTo(sx(bx) - w * 0.38, y + h); ctx.fill();
    ctx.strokeStyle = 'rgba(110,69,25,0.45)'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (const k of [0.33, 0.66]) { ctx.moveTo(sx(bx) - w * (0.5 - 0.12 * k), y + h * k); ctx.lineTo(sx(bx) + w * (0.5 - 0.12 * k), y + h * k); }
    ctx.stroke();
    ctx.strokeStyle = '#8a5a26'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx(bx) - w / 2, y); ctx.lineTo(sx(bx) + w / 2, y); ctx.stroke();
    ctx.fillStyle = '#4a4468'; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(Zen.t('{n} m', { n: Math.round(t.x) }), sx(bx), y - 14);

    if (ball) ball.trail.forEach(([x, by], i) => { ctx.fillStyle = `rgba(242,98,46,${(i / ball.trail.length) * 0.3})`; ctx.beginPath(); ctx.arc(sx(x), sy(by), r * 0.6, 0, Math.PI * 2); ctx.fill(); });
    // Stand, ball in hand and the first part of its path.
    ctx.fillStyle = lit(hue + 60, 55); ctx.fillRect(sx(-0.45), sy(START - BALL), 0.9 * S, (START - BALL) * S);
    let px = sx(0), py = sy(START);
    const s = aim && !ball ? shot() : null;
    if (s) {
      px -= s.vx * 1.6; py += s.vy * 1.6;
      ctx.strokeStyle = 'rgba(70,60,110,0.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sx(0), sy(START)); ctx.lineTo(px, py); ctx.stroke();
      ctx.fillStyle = 'rgba(70,60,110,0.55)';
      for (let i = 1; i <= 9; i++) { const k = i * 0.08; ctx.beginPath(); ctx.arc(sx(s.vx * k), sy(START + s.vy * k - (G * k * k) / 2), 3.6 - i * 0.2, 0, Math.PI * 2); ctx.fill(); }
    }
    if (ball) { px = sx(ball.x); py = sy(ball.y); }
    if (state === 'won') return;
    const g = ctx.createRadialGradient(px - r * 0.3, py - r * 0.3, 1, px, py, r);
    g.addColorStop(0, '#ffb08a'); g.addColorStop(1, '#f2622e');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
  }

  Zen.register({
    id: 'tower', name: Zen.t('Torre'), emoji: '🧱', color: '#f2b06b',
    desc: Zen.t('Impila i blocchi e lancia la pallina nei canestri, un livello dopo l’altro.'),
    actions: [
      { label: Zen.t('⟲ Ricomincia'), run: restart },
      { label: Zen.t('♾️ Senza fine / livelli'), run: () => { endless = !endless; Zen.tone(Zen.note(7), { dur: 0.2, vol: 0.08 }); begin(); } }
    ],
    start(w, h) { place(w, h); level = Zen.store.get('tower.level', 1); endless = false; confetti = []; begin(); },
    resize: place,
    down(x, y, id) {
      if (state === 'won') return;
      if (state === 'over') { begin(); return; }
      if (!ballLevel()) { drop(); return; }
      if (!ball && !aim) aim = { id, x0: x, y0: y, x, y };
    },
    move(x, y, id) { if (aim && aim.id === id) { aim.x = x; aim.y = y; } },
    up(x, y, id) {
      if (!aim || aim.id !== id) return;
      aim.x = x; aim.y = y;
      const s = shot();
      aim = null;
      if (!s || !ballLevel() || state !== 'play') return;
      ball = { x: 0, y: START, vx: s.vx, vy: s.vy, t: 0, trail: [] };
      Zen.tone(300, { dur: 0.2, vol: 0.12, slide: 2 });
      Zen.noise({ dur: 0.15, vol: 0.08, type: 'bandpass', freq: 1200 });
      Zen.vibrate(12);
    },
    stop() { aim = null; ball = null; },
    update(dt) {
      time += dt;
      if (note.t > 0) note.t -= dt;
      pop = Math.max(0, pop - dt);
      if (mover) {
        mover.x += mover.dir * mover.v * dt;
        const r = reach();
        if (Math.abs(mover.x) > r) { mover.x = Math.sign(mover.x) * r; mover.dir = -Math.sign(mover.x); }
      }
      cam += (Math.max(0, stack.length - Math.floor((free * 0.62) / blockH())) - cam) * Math.min(1, dt * 5);
      for (const b of stack) if (b.flash > 0) b.flash -= dt;
      for (const f of falls) { f.vy += 26 * dt; f.y -= f.vy * dt; f.x += f.vx * dt; f.rot += f.vr * dt; }
      falls = falls.filter(f => f.y > cam - 8);
      if (targets.length) view += (target().x - view) * Math.min(1, dt * 3);
      // Small steps, so that a fast ball can't jump over the edge of the basket.
      for (let i = 0; i < 4 && ball; i++) flyBall(dt / 4);
      for (const c of confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 700 * dt; c.rot += dt * 8; c.life -= dt; }
      confetti = confetti.filter(c => c.life > 0);
      if (wait > 0) { wait -= dt; if (wait <= 0) { level++; hue = (hue + 47) % 360; begin(); } }
    },
    draw(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H), h = hue + cam * 6;
      g.addColorStop(0, `hsl(${(h + 20) % 360}, 65%, 86%)`); g.addColorStop(1, `hsl(${(h + 70) % 360}, 70%, 94%)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      if (ballLevel()) drawBallLevel(ctx); else drawTower(ctx);
      for (const c of confetti) {
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.globalAlpha = Math.min(1, c.life);
        ctx.fillStyle = c.c; ctx.fillRect(-4, -2, 8, 4); ctx.restore();
      }
      if (note.t > 0) {
        ctx.globalAlpha = Math.min(1, note.t * 3);
        ctx.font = '600 15px system-ui, sans-serif'; ctx.textAlign = 'center';
        const w = Math.min(W - 16, ctx.measureText(note.text).width + 32), y = Zen.inset.top + 22;
        ctx.fillStyle = 'rgba(58,50,92,0.92)';
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect((W - w) / 2, y - 18, w, 36, 18); else ctx.rect((W - w) / 2, y - 18, w, 36);
        ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(note.text, W / 2, y + 5, w - 20);
        ctx.globalAlpha = 1;
      }
    }
  });
})();
