// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Guided breathing: hold while inhaling, release while exhaling. Good cycles grow flowers.
(() => {
  const PHASES = [
    { name: Zen.t('Inspira'), dur: 4, from: 0, to: 1, press: true },
    { name: Zen.t('Trattieni'), dur: 2, from: 1, to: 1, press: true },
    { name: Zen.t('Espira'), dur: 6, from: 1, to: 0, press: false },
    { name: Zen.t('Pausa'), dur: 1.5, from: 0, to: 0, press: false }
  ];
  const GRACE = 0.5;
  let W = 0, H = 0, phase = -1, t = 0, pressing = new Set(), good = 0, counted = 0;
  let cycles = 0, flowers = [], stars = [], time = 0, feedback = 0;

  const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);

  function makeStars() {
    stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Zen.rand(0.5, 1.6), p: Math.random() * 6 }));
  }

  function nextPhase() {
    if (phase === PHASES.length - 1) endCycle();
    phase = (phase + 1) % PHASES.length;
    t = 0;
    if (phase === 0) { good = 0; counted = 0; Zen.tone(Zen.note(2), { dur: 3.5, vol: 0.07, attack: 1.2, slide: 1.5 }); }
    if (phase === 2) Zen.tone(Zen.note(7), { dur: 5, vol: 0.06, attack: 1.0, slide: 0.67 });
    Zen.vibrate(phase === 0 || phase === 2 ? 15 : 0);
  }

  function endCycle() {
    cycles++;
    const ok = counted > 0 && good / counted > 0.7;
    if (ok) {
      flowers.push({ x: Zen.rand(40, W - 40), y: Zen.rand(H * 0.72, H - 90), h: Zen.rand(0, 360), petals: Zen.randInt(5, 8), size: Zen.rand(12, 22), t: 0, rot: Zen.rand(0, 6) });
      if (flowers.length > 40) flowers.shift();
      Zen.chord(7, { vol: 0.06, dur: 2 });
      feedback = 1.5;
    }
    Zen.hud(Zen.t('Respiri {n} · Fiori {f}', { n: cycles, f: flowers.length }));
  }

  function drawFlower(ctx, f) {
    const k = Math.min(1, f.t / 1.2);
    const s = f.size * ease(k);
    ctx.strokeStyle = 'rgba(120, 200, 140, 0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(f.x, f.y + s); ctx.lineTo(f.x, H); ctx.stroke();
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot + time * 0.1);
    for (let i = 0; i < f.petals; i++) {
      ctx.rotate((Math.PI * 2) / f.petals);
      ctx.fillStyle = `hsla(${f.h}, 80%, 72%, 0.9)`;
      ctx.beginPath(); ctx.ellipse(0, -s * 0.7, s * 0.35, s * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  const mode = {
    id: 'breath', name: Zen.t('Respiro'), emoji: '🌸', color: '#8fe3c4',
    desc: Zen.t('Tieni premuto mentre inspiri, lascia mentre espiri. Fai sbocciare fiori.'),
    actions: [],
    // Read-only snapshot, handy for debugging and automated tests.
    state() { return { phase: phase < 0 ? null : PHASES[phase].name, press: phase < 0 ? false : PHASES[phase].press, cycles, flowers: flowers.length }; },
    start(w, h) {
      W = w; H = h; phase = -1; t = 0; cycles = 0; pressing.clear();
      flowers = Zen.store.get('breath.flowers', []).map(f => ({ ...f, x: f.x * W, y: f.y * H, t: 2 }));
      makeStars();
      Zen.hud(Zen.t('Fiori {f}', { f: flowers.length }));
    },
    resize(w, h) {
      flowers.forEach(f => { f.x = f.x / W * w; f.y = f.y / H * h; });
      W = w; H = h; makeStars();
    },
    down(x, y, id) { pressing.add(id); },
    up(x, y, id) { pressing.delete(id); },
    stop() { pressing.clear(); },
    // Called by main.js when leaving the mode and when the tab is hidden or closed.
    save() {
      Zen.store.set('breath.flowers', flowers.map(f => ({ x: f.x / W, y: f.y / H, h: f.h, petals: f.petals, size: f.size, rot: f.rot })));
    },
    update(dt) {
      time += dt; t += dt;
      for (const f of flowers) f.t += dt;
      if (feedback > 0) feedback -= dt;
      if (phase < 0) { if (t > 3) nextPhase(); return; }
      const p = PHASES[phase];
      if (t > GRACE) { counted += dt; if ((pressing.size > 0) === p.press) good += dt; }
      if (t >= p.dur) nextPhase();
    },
    draw(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#0f2027'); g.addColorStop(1, '#203a43');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (const s of stars) {
        ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.25 * Math.sin(time + s.p)})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      for (const f of flowers) drawFlower(ctx, f);

      let v = 0, label = Zen.t('Preparati…'), remain = Math.ceil(3 - t), ok = true;
      if (phase >= 0) {
        const p = PHASES[phase];
        v = p.from + (p.to - p.from) * ease(Math.min(1, t / p.dur));
        label = p.name; remain = Math.ceil(p.dur - t);
        ok = t <= GRACE || (pressing.size > 0) === p.press;
      }
      const cx = W / 2, cy = H * 0.42;
      const base = Math.min(W, H) * 0.12, amp = Math.min(W, H) * 0.16;
      const r = base + amp * v;
      const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.6);
      glow.addColorStop(0, 'rgba(143, 227, 196, 0.35)'); glow.addColorStop(1, 'rgba(143, 227, 196, 0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, r * 1.6, 0, Math.PI * 2); ctx.fill();
      const body = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      body.addColorStop(0, '#d9fff0'); body.addColorStop(1, '#5fc9a5');
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ok ? 'rgba(255,255,255,0.6)' : 'rgba(255,150,150,0.8)';
      ctx.lineWidth = pressing.size ? 5 : 2;
      ctx.beginPath(); ctx.arc(cx, cy, base + amp + 14, 0, Math.PI * 2); ctx.stroke();

      ctx.fillStyle = '#0f2a2a'; ctx.textAlign = 'center';
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.fillText(label, cx, cy + 2);
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(String(Math.max(0, remain)), cx, cy + 24);

      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '15px system-ui, sans-serif';
      const hint = phase < 0 ? Zen.t('Tieni premuto quando inspiri, lascia quando espiri')
        : PHASES[phase].press ? Zen.t('Tieni premuto lo schermo') : Zen.t('Lascia andare');
      ctx.fillText(feedback > 0 ? Zen.t('🌸 Un nuovo fiore è sbocciato') : hint, cx, cy + base + amp + 50);
    }
  };
  Zen.register(mode);
})();
