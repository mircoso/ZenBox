// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Zen sand garden: drag to rake, tap to place a stone with ripples around it.
(() => {
  // The sand is a square offscreen canvas as large as the longest side, so rotating the
  // phone or resizing the window only shows a different part of it instead of wiping it.
  let W = 0, H = 0, sand = null, sctx = null, sandDpr = 1, sandSize = 0, grain = null;
  let stones = [], rake = null, hiss = null;

  // Small tile of sand grains, repeated as a pattern (much cheaper than one rect per grain).
  function grainTile(dpr) {
    const S = 128;
    const tile = document.createElement('canvas');
    tile.width = tile.height = Math.round(S * dpr);
    const t = tile.getContext('2d');
    t.scale(dpr, dpr);
    t.fillStyle = '#e9dcbf';
    t.fillRect(0, 0, S, S);
    for (let i = 0; i < (S * S) / 7; i++) {
      t.fillStyle = Math.random() < 0.5 ? 'rgba(150,120,80,0.12)' : 'rgba(255,255,245,0.25)';
      t.fillRect(Math.random() * S, Math.random() * S, 1.2, 1.2);
    }
    return tile;
  }

  function makeSand(keep = false) {
    const dpr = Zen.dpr || 1;
    const size = Math.max(W, H, 1);
    if (keep && sand && dpr === sandDpr && size <= sandSize) return; // still big enough
    const old = keep ? sand : null;
    if (!grain || dpr !== sandDpr) grain = grainTile(dpr);
    sand = document.createElement('canvas');
    sand.width = sand.height = Math.round(size * dpr);
    sctx = sand.getContext('2d');
    sctx.fillStyle = sctx.createPattern(grain, 'repeat');
    sctx.fillRect(0, 0, sand.width, sand.height);
    if (old) sctx.drawImage(old, 0, 0, sandSize * dpr, sandSize * dpr);
    sctx.scale(dpr, dpr);
    sandDpr = dpr; sandSize = size;
    if (!keep) stones = [];
  }

  function groove(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy);
    const nx = -dy / d, ny = dx / d;
    const teeth = 5, gap = 8;
    sctx.lineCap = 'round';
    for (let k = 0; k < teeth; k++) {
      const off = (k - (teeth - 1) / 2) * gap;
      sctx.strokeStyle = 'rgba(125, 98, 60, 0.30)';
      sctx.lineWidth = 3.2;
      sctx.beginPath();
      sctx.moveTo(x0 + nx * off, y0 + ny * off);
      sctx.lineTo(x1 + nx * off, y1 + ny * off);
      sctx.stroke();
      sctx.strokeStyle = 'rgba(255, 250, 235, 0.45)';
      sctx.lineWidth = 1.3;
      sctx.beginPath();
      sctx.moveTo(x0 + nx * (off + 2.2), y0 + ny * (off + 2.2));
      sctx.lineTo(x1 + nx * (off + 2.2), y1 + ny * (off + 2.2));
      sctx.stroke();
    }
  }

  function addStone(x, y) {
    const s = { x, y, r: Zen.rand(14, 28), rot: Zen.rand(0, Math.PI), sq: Zen.rand(0.7, 0.9), shade: Zen.randInt(70, 120), t: 0 };
    stones.push(s);
    for (let i = 1; i <= 4; i++) {
      const rr = s.r + 8 + i * 9;
      sctx.strokeStyle = 'rgba(125, 98, 60, 0.25)'; sctx.lineWidth = 3;
      sctx.beginPath(); sctx.ellipse(x, y, rr, rr * s.sq, s.rot, 0, Math.PI * 2); sctx.stroke();
      sctx.strokeStyle = 'rgba(255, 250, 235, 0.4)'; sctx.lineWidth = 1.2;
      sctx.beginPath(); sctx.ellipse(x, y, rr + 2, (rr + 2) * s.sq, s.rot, 0, Math.PI * 2); sctx.stroke();
    }
    Zen.tone(Zen.rand(150, 210), { dur: 0.25, vol: 0.25, slide: 0.7 });
    Zen.tone(Zen.note(Zen.randInt(5, 9)), { dur: 1.4, vol: 0.05, attack: 0.02, delay: 0.05 });
    Zen.vibrate(18);
  }

  const mode = {
    id: 'sand', name: Zen.t('Giardino zen'), emoji: '⛩️', color: '#e2c78d',
    desc: Zen.t('Trascina per rastrellare la sabbia, tocca per posare un sasso.'),
    actions: [
      { label: Zen.t('🌊 Liscia la sabbia'), run: () => { makeSand(); Zen.noise({ dur: 0.8, vol: 0.12, type: 'bandpass', freq: 600 }); } }
    ],
    start(w, h) { W = w; H = h; makeSand(); Zen.hud(Zen.t('Disegna con il dito')); },
    resize(w, h) { W = w; H = h; makeSand(true); },
    down(x, y, id) {
      rake = { id, x, y, moved: 0, t0: performance.now() };
      if (!hiss) hiss = Zen.loopNoise({ type: 'bandpass', freq: 900, q: 0.6 });
    },
    move(x, y, id) {
      if (!rake || rake.id !== id) return;
      const d = Math.hypot(x - rake.x, y - rake.y);
      if (d < 3) return;
      groove(rake.x, rake.y, x, y);
      rake.moved += d; rake.x = x; rake.y = y;
      if (hiss) hiss.set(Math.min(0.22, d / 50));
    },
    up(x, y, id) {
      if (!rake || rake.id !== id) return;
      if (rake.moved < 6 && performance.now() - rake.t0 < 350) addStone(x, y);
      rake = null;
      if (hiss) hiss.set(0);
    },
    stop() { if (hiss) hiss.stop(); hiss = null; rake = null; },
    update(dt) { for (const s of stones) s.t += dt; },
    draw(ctx) {
      ctx.drawImage(sand, 0, 0, W * sandDpr, H * sandDpr, 0, 0, W, H);
      for (const s of stones) {
        const k = Math.min(1, s.t * 6);
        ctx.save();
        ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.scale(k, k);
        ctx.fillStyle = 'rgba(60, 45, 25, 0.25)';
        ctx.beginPath(); ctx.ellipse(4, 6, s.r, s.r * s.sq, 0, 0, Math.PI * 2); ctx.fill();
        const g = ctx.createRadialGradient(-s.r * 0.3, -s.r * 0.3, 2, 0, 0, s.r);
        g.addColorStop(0, `rgb(${s.shade + 70},${s.shade + 65},${s.shade + 60})`);
        g.addColorStop(1, `rgb(${s.shade},${s.shade - 5},${s.shade - 10})`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(0, 0, s.r, s.r * s.sq, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  };
  Zen.register(mode);
})();
