// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Mandala: every stroke is repeated and mirrored around the centre.
(() => {
  // Like the sand garden, the drawing is a square offscreen canvas around the centre: it survives rotation and closing the game.
  let W = 0, H = 0, cx = 0, cy = 0, board = null, bctx = null, dpr = 1, size = 0;
  let maxR = 0, travel = 0, sung = 0, time = 0;
  const pens = new Map(); // one pen per finger
  const BG = '#171428';
  const PETALS = [6, 8, 12, 16];
  // First hue and how far it swings; 360 goes round the whole rainbow.
  const COLORS = [
    { name: Zen.t('Arcobaleno'), from: 0, span: 360 }, { name: Zen.t('Tramonto'), from: 310, span: 110 },
    { name: Zen.t('Oceano'), from: 150, span: 110 }, { name: Zen.t('Oro'), from: 28, span: 28 }
  ];
  let petals = Zen.store.get('mandala.petals', 12), color = Zen.store.get('mandala.color', 0) % COLORS.length;

  function place(w, h) {
    W = w; H = h;
    cx = W / 2; cy = (Zen.inset.top + H - Zen.inset.bottom) / 2;
    const s = Math.max(W, H) + 60, d = Zen.dpr || 1;
    if (board && s <= size && d === dpr) return;
    const old = board, oldSize = size;
    size = Math.max(s, size); dpr = d;
    board = document.createElement('canvas');
    board.width = board.height = Math.round(size * dpr);
    bctx = board.getContext('2d');
    bctx.scale(dpr, dpr);
    if (old) bctx.drawImage(old, (size - oldSize) / 2, (size - oldSize) / 2, oldSize, oldSize);
  }

  function hue(r) {
    const c = COLORS[color], k = travel / 900 + r / 400;
    return c.span === 360 ? (k * 360) % 360 : (c.from + c.span * (0.5 - 0.5 * Math.cos(k * Math.PI))) % 360;
  }

  // Runs fn once for each copy of the stroke, with the axes already turned and mirrored.
  function copies(ctx, x, y, fn) {
    for (let i = 0; i < petals; i++) {
      for (const mirror of [1, -1]) {
        ctx.save();
        ctx.translate(x, y); ctx.rotate((i / petals) * Math.PI * 2); ctx.scale(1, mirror);
        fn();
        ctx.restore();
      }
    }
  }

  function stroke(pen, x, y) {
    const mx = (pen.x + x) / 2, my = (pen.y + y) / 2, r = Math.hypot(x, y);
    bctx.strokeStyle = `hsl(${hue(r)}, 85%, 66%)`;
    bctx.lineWidth = pen.w; bctx.lineCap = 'round';
    copies(bctx, size / 2, size / 2, () => {
      bctx.beginPath(); bctx.moveTo(pen.mx, pen.my); bctx.quadraticCurveTo(pen.x, pen.y, mx, my); bctx.stroke();
    });
    Object.assign(pen, { x, y, mx, my });
    maxR = Math.max(maxR, r + pen.w);
  }

  function sing(r) {
    const k = Math.min(1, r / (Math.min(W, H) / 2));
    Zen.tone(Zen.note(Math.round(11 - k * 8)), { dur: 0.9, vol: 0.06, attack: 0.03 });
  }

  function save() {
    if (!maxR) { Zen.hud(Zen.t('Prima disegna qualcosa')); return; }
    const side = Math.min(board.width, Math.ceil((maxR + 24) * 2 * dpr)), off = (board.width - side) / 2;
    const out = document.createElement('canvas');
    out.width = out.height = side;
    const o = out.getContext('2d');
    o.fillStyle = BG; o.fillRect(0, 0, side, side);
    o.drawImage(board, off, off, side, side, 0, 0, side, side);
    out.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], 'mandala.png', { type: 'image/png' });
      // On phones the share sheet can put the image among the photos; on a computer it is a normal download.
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(() => { /* closed by the player */ });
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'mandala.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }, 'image/png');
  }

  const actions = [
    { label: Zen.t('🧽 Pulisci'), run: () => { bctx.clearRect(0, 0, size, size); maxR = 0; Zen.noise({ dur: 0.6, vol: 0.1, type: 'bandpass', freq: 700 }); } },
    { label: Zen.t('✳️ Petali'), run: () => { petals = PETALS[(PETALS.indexOf(petals) + 1) % PETALS.length]; Zen.store.set('mandala.petals', petals); Zen.hud(Zen.t('{n} petali', { n: petals })); Zen.tone(Zen.note(petals / 2), { dur: 0.3, vol: 0.08 }); } },
    { label: Zen.t('🎨 Colori'), run: () => { color = (color + 1) % COLORS.length; Zen.store.set('mandala.color', color); Zen.hud(COLORS[color].name); Zen.tone(Zen.note(6 + color), { dur: 0.3, vol: 0.08 }); } }
  ];
  // The store apps load the page from a file, where downloads and sharing don't work.
  if (location.protocol.startsWith('http')) actions.push({ label: Zen.t('💾 Salva'), run: save });

  Zen.register({
    id: 'mandala', name: Zen.t('Mandala'), emoji: '🌀', color: '#b79cff',
    desc: Zen.t('Disegna con il dito: ogni segno si ripete a specchio.'),
    actions,
    start(w, h) { pens.clear(); place(w, h); Zen.hud(Zen.t('Disegna con il dito')); },
    resize: place,
    down(x, y, id) {
      x -= cx; y -= cy;
      const pen = { x, y, mx: x, my: y, w: 5 };
      pens.set(id, pen);
      stroke(pen, x + 0.1, y); // a tap leaves a dot
      sing(Math.hypot(x, y)); Zen.hud('');
      Zen.vibrate(8);
    },
    move(x, y, id) {
      const pen = pens.get(id);
      if (!pen) return;
      x -= cx; y -= cy;
      const d = Math.hypot(x - pen.x, y - pen.y);
      if (d < 2) return;
      pen.w += (Zen.clamp(8 - d * 0.2, 2, 7) - pen.w) * 0.25; // quick strokes are thinner
      stroke(pen, x, y);
      travel += d; sung += d;
      if (sung > 70) { sung = 0; sing(Math.hypot(x, y)); }
    },
    up(x, y, id) { pens.delete(id); },
    stop() { pens.clear(); },
    update(dt) { time += dt; },
    draw(ctx) {
      ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
      const R = Math.min(W, H) / 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2;
        ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * size, cy + Math.sin(a) * size);
      }
      ctx.stroke();
      for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx, cy, (R * i) / 3.2, 0, Math.PI * 2); ctx.stroke(); }
      ctx.drawImage(board, cx - size / 2, cy - size / 2, size, size);
      for (const pen of pens.values()) {
        ctx.fillStyle = `hsla(${hue(Math.hypot(pen.x, pen.y))}, 90%, 80%, 0.35)`;
        const r = 10 + Math.sin(time * 6) * 2;
        copies(ctx, cx, cy, () => { ctx.beginPath(); ctx.arc(pen.x, pen.y, r, 0, Math.PI * 2); ctx.fill(); });
      }
    }
  });
})();
