// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Endless bubble wrap. Golden bubbles pop their neighbours in a chain.
(() => {
  let W = 0, H = 0, bubbles = [], parts = [], queue = [], size = 60;
  let refill = 0, total = 0, time = 0, pressed = new Set();

  // Lay the sheet out for the current size. With `keep`, bubbles keep their state (popped,
  // colour, golden) and only move, so rotating the phone doesn't throw the sheet away.
  function build(keep = false) {
    const TOP = Zen.inset.top, BOTTOM = Zen.inset.bottom;
    size = Zen.clamp(Math.min(W, H - TOP - BOTTOM) / 6, 52, 84);
    const cols = Math.max(1, Math.floor((W - 16) / size));
    const rows = Math.max(1, Math.floor((H - TOP - BOTTOM) / size));
    const ox = (W - cols * size) / 2 + size / 2;
    const oy = TOP + (H - TOP - BOTTOM - rows * size) / 2 + size / 2;
    const old = keep ? bubbles : [];
    const hue = old.length ? old[0].h : Zen.rand(0, 360);
    bubbles = [];
    for (let i = 0; i < rows * cols; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      const b = old[i] || {
        h: (hue + (r + c) * 7) % 360,
        popped: false, t: 0, special: Math.random() < 0.06, wob: Math.random() * 6
      };
      bubbles.push(Object.assign(b, { x: ox + c * size, y: oy + r * size, r: size * 0.42 }));
    }
    if (!keep) { queue = []; refill = 0; return; } // pending chain pops belong to the old sheet
    queue = queue.filter(q => bubbles.includes(q.b));
    if (refill <= 0 && bubbles.every(b => b.popped)) refill = 1.1;
  }

  function pop(b, chain) {
    if (b.popped) return;
    b.popped = true; b.t = 0; total++;
    Zen.tone(Zen.rand(520, 880) * (1 + chain * 0.07), { dur: 0.09, type: 'triangle', vol: 0.22, slide: 0.45 });
    Zen.noise({ dur: 0.05, vol: 0.12, freq: 2500 });
    Zen.vibrate(b.special ? [20, 25, 20] : 10);
    for (let i = 0; i < 7; i++) {
      const a = Math.random() * Math.PI * 2, s = Zen.rand(60, 180);
      parts.push({ x: b.x, y: b.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, h: b.h, r: Zen.rand(2, 4) });
    }
    if (b.special) {
      for (const n of bubbles) {
        if (!n.popped && Math.hypot(n.x - b.x, n.y - b.y) < size * 1.5) queue.push({ b: n, chain: chain + 1, at: 0.06 });
      }
    }
    Zen.hud(Zen.t('{n} scoppiate', { n: total }));
    if (bubbles.every(x => x.popped)) {
      refill = 1.1;
      Zen.chord(5, { vol: 0.06 });
    }
  }

  function hit(x, y) {
    for (const b of bubbles) if (!b.popped && Math.hypot(b.x - x, b.y - y) < b.r) return b;
    return null;
  }

  const mode = {
    id: 'pop', name: Zen.t('Pluriball'), emoji: '🔵', color: '#7fc8ff',
    desc: Zen.t('Scoppia bolle all’infinito. Quelle dorate fanno reazione a catena.'),
    actions: [{ label: Zen.t('✨ Nuovo foglio'), run: () => build() }],
    start(w, h) { W = w; H = h; total = 0; parts = []; queue = []; build(); Zen.hud(Zen.t('Tocca o trascina')); },
    resize(w, h) { W = w; H = h; build(true); },
    down(x, y, id) { pressed.add(id); const b = hit(x, y); if (b) pop(b, 0); },
    move(x, y, id) { if (!pressed.has(id)) return; const b = hit(x, y); if (b) pop(b, 0); },
    up(x, y, id) { pressed.delete(id); },
    stop() { pressed.clear(); },
    update(dt) {
      time += dt;
      for (const b of bubbles) b.t += dt;
      for (const q of queue) q.at -= dt;
      const ready = queue.filter(q => q.at <= 0);
      queue = queue.filter(q => q.at > 0);
      for (const q of ready) pop(q.b, q.chain);
      for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; }
      parts = parts.filter(p => p.life > 0);
      if (refill > 0) { refill -= dt; if (refill <= 0) build(); }
    },
    draw(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#eaf6ff'); g.addColorStop(1, '#f6ecff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      for (const b of bubbles) {
        if (b.popped) {
          // flattened, wrinkled plastic
          const s = b.t < 0.12 ? 1 + b.t * 3 : 0.8;
          ctx.strokeStyle = `hsla(${b.h}, 40%, 60%, 0.35)`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let i = 0; i <= 10; i++) {
            const a = (i / 10) * Math.PI * 2;
            const rr = b.r * s * (0.85 + 0.12 * Math.sin(a * 3 + b.wob));
            const px = b.x + Math.cos(a) * rr, py = b.y + Math.sin(a) * rr;
            i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.stroke();
          continue;
        }
        const breathe = 1 + Math.sin(time * 2 + b.wob) * 0.02;
        const r = b.r * breathe;
        const rg = ctx.createRadialGradient(b.x - r * 0.35, b.y - r * 0.4, r * 0.1, b.x, b.y, r);
        if (b.special) {
          rg.addColorStop(0, '#fffbe0'); rg.addColorStop(0.6, '#ffd75e'); rg.addColorStop(1, '#e8a91c');
        } else {
          rg.addColorStop(0, `hsla(${b.h}, 90%, 97%, 0.95)`);
          rg.addColorStop(0.7, `hsla(${b.h}, 75%, 78%, 0.85)`);
          rg.addColorStop(1, `hsla(${b.h}, 60%, 62%, 0.9)`);
        }
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.ellipse(b.x - r * 0.35, b.y - r * 0.42, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
        if (b.special) {
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          const tw = 0.5 + 0.5 * Math.sin(time * 5 + b.wob);
          ctx.beginPath(); ctx.arc(b.x + r * 0.35, b.y + r * 0.1, 2 + tw * 2, 0, Math.PI * 2); ctx.fill();
        }
      }
      for (const p of parts) {
        ctx.fillStyle = `hsla(${p.h}, 80%, 70%, ${p.life * 2})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
    }
  };
  Zen.register(mode);
})();
