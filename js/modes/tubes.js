// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Colour sorting: pour liquids between tubes until each tube holds one colour.
(() => {
  // One row per level: colours, layers per tube, empty tubes, hidden layers (revealed when they reach the top).
  const LEVELS = [
    [3, 4, 2], [4, 4, 2], [5, 4, 2], [6, 4, 2], [7, 4, 2], [8, 4, 2],
    [5, 4, 2, true], [6, 5, 2], [7, 5, 2], [4, 4, 1], [8, 5, 2], [7, 4, 2, true], [5, 4, 1],
    [6, 6, 2], [6, 5, 2, true], [7, 6, 2], [6, 4, 1], [8, 5, 2, true], [8, 6, 2], [8, 6, 2, true]
  ];
  const REPEAT = 8; // after the last level, the hardest ones come back with new puzzles
  let CAP = 4, hidden = false, single = false;
  const PAL = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#c77dff', '#ff9f1c', '#2ec4b6', '#f78fb3'];
  let W = 0, H = 0, tubes = [], initial = [], history = [], sel = -1, level = 1, rects = [];
  let winTimer = 0, notice = { text: '', t: 0 }, confetti = [], shake = { i: -1, t: 0 };
  let cover = []; // for each tube, how many bottom layers the player has not seen yet

  const clone = (t) => t.map(x => x.slice());
  const rules = (n) => LEVELS[n <= LEVELS.length ? n - 1 : LEVELS.length - REPEAT + (n - LEVELS.length - 1) % REPEAT];
  const complete = (t) => t.length === CAP && t.every(c => c === t[0]);
  const solved = () => tubes.every(t => t.length === 0 || complete(t));

  // Depth-first search over pour moves: true if the puzzle can be solved.
  // Returns null when the search budget runs out (undecided).
  function solvable(start, budget = 8000) {
    const seen = new Set();
    const isDone = (ts) => ts.every(t => t.length === 0 || complete(t));
    const key = (ts) => ts.map(t => t.join('')).sort().join('|');
    const stack = [start];
    while (stack.length) {
      const ts = stack.pop();
      if (isDone(ts)) return true;
      const k = key(ts);
      if (seen.has(k)) continue;
      seen.add(k);
      if (seen.size > budget) return null;
      for (let a = 0; a < ts.length; a++) {
        const A = ts[a];
        if (!A.length || complete(A)) continue;
        const top = A[A.length - 1];
        let run = 1;
        while (run < A.length && A[A.length - 1 - run] === top) run++;
        let triedEmpty = false;
        for (let b = 0; b < ts.length; b++) {
          const B = ts[b];
          if (a === b || B.length >= CAP) continue;
          if (B.length && B[B.length - 1] !== top) continue;
          if (!B.length) {
            if (run === A.length || triedEmpty) continue; // pointless, or same as another empty tube
            triedEmpty = true;
          }
          const n = Math.min(run, CAP - B.length);
          const next = ts.map(t => t.slice());
          for (let i = 0; i < n; i++) next[b].push(next[a].pop());
          stack.push(next);
        }
      }
    }
    return false;
  }

  function newPuzzle() {
    let [n, , empty] = rules(level);
    CAP = rules(level)[1]; hidden = !!rules(level)[3]; single = empty === 1;
    // With one empty tube most shuffles have no solution: keep trying until one is proven solvable.
    for (let tries = 0; ; tries++) {
      if (tries === 500) { empty = 2; single = false; }
      const balls = Zen.shuffle([].concat(...Array.from({ length: n }, (_, c) => Array(CAP).fill(c))));
      tubes = [];
      for (let i = 0; i < n; i++) tubes.push(balls.slice(i * CAP, i * CAP + CAP));
      for (let i = 0; i < empty; i++) tubes.push([]);
      if (tubes.some(complete)) continue;
      if (solvable(tubes)) break;
    }
    initial = clone(tubes);
    cover = tubes.map(t => hidden ? Math.max(0, t.length - 1) : 0);
    history = []; sel = -1; winTimer = 0;
    notice = { text: hidden ? Zen.t('Strati coperti: si scoprono uno alla volta') : Zen.t('Attenzione: una sola provetta vuota'), t: hidden || single ? 3.5 : 0 };
    layout();
    Zen.hud(Zen.t('Livello {n}', { n: level }));
  }

  const ask = document.getElementById('tubes-restart');
  ask.addEventListener('close', () => {
    if (ask.returnValue !== 'first') return;
    level = 1; Zen.store.set('tubes.level', level);
    newPuzzle();
  });

  // First press: this level from the start. Pressed again with nothing to undo: offer to go back to level 1.
  function restart() {
    if (winTimer > 0) return;
    if (!history.length && level > 1) { ask.returnValue = ''; ask.showModal(); return; }
    notice = { text: history.length ? (level > 1 ? Zen.t('Livello da capo. Premi ancora per il livello 1') : Zen.t('Livello da capo')) : Zen.t('Sei già all’inizio'), t: 2.5 };
    tubes = clone(initial); history = []; sel = -1;
    Zen.tone(Zen.note(4), { dur: 0.25, vol: 0.1, slide: 0.5 });
    Zen.vibrate(15);
  }

  function layout() {
    const count = tubes.length;
    const TOP = Zen.inset.top + 18, BOTTOM = Zen.inset.bottom; // + room for the lifted tube
    const avail = Math.max(60, H - TOP - BOTTOM);
    const ratio = CAP * 0.95 + 0.4; // tube height / width
    // Pick the number of rows that gives the widest tubes that still fit both ways.
    let rows = 1, perRow = count, tw = 0;
    for (let r = 1; r <= count; r++) {
      const pr = Math.ceil(count / r);
      const w = Math.min(64, W / (pr * 1.7), (avail - (r - 1) * 24) / (r * ratio));
      if (w > tw) { tw = w; rows = r; perRow = pr; }
    }
    tw = Math.max(18, tw);
    const th = tw * ratio;
    const gapY = rows > 1 ? Zen.clamp((avail - rows * th) / (rows - 1), 0, 50) : 0;
    const totalH = rows * th + (rows - 1) * gapY;
    const y0 = TOP + (avail - totalH) / 2;
    rects = [];
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / perRow), col = i % perRow;
      const inRow = Math.min(perRow, count - row * perRow);
      const gapX = tw * 0.7;
      const rowW = inRow * tw + (inRow - 1) * gapX;
      rects.push({ x: (W - rowW) / 2 + col * (tw + gapX), y: y0 + row * (th + gapY), w: tw, h: th });
    }
  }

  function canPour(a, b) {
    const A = tubes[a], B = tubes[b];
    if (!A.length || B.length >= CAP) return false;
    return !B.length || B[B.length - 1] === A[A.length - 1];
  }

  function pour(a, b) {
    history.push(clone(tubes));
    let moved = 0;
    while (canPour(a, b) && (moved === 0 || tubes[a][tubes[a].length - 1] === tubes[b][tubes[b].length - 1])) {
      tubes[b].push(tubes[a].pop());
      Zen.tone(Zen.note(tubes[b].length + 3), { dur: 0.18, vol: 0.12, type: 'sine', slide: 1.25, delay: moved * 0.09 });
      moved++;
      if (cover[a] && tubes[a].length <= cover[a]) { cover[a] = tubes[a].length - 1; break; } // a new layer comes to light: stop here
    }
    if (complete(tubes[b])) cover[b] = 0;
    Zen.vibrate(12);
    if (complete(tubes[b])) {
      Zen.tone(Zen.note(10), { dur: 0.6, vol: 0.08, delay: moved * 0.09 });
    }
    if (solved()) {
      const last = level === LEVELS.length;
      winTimer = last ? 3.5 : 1.8;
      Zen.chord(5, { vol: 0.1, dur: 1.8, spread: 0.1 });
      Zen.vibrate([30, 40, 30, 40, 80]);
      for (let i = 0; i < (last ? 300 : 120); i++) {
        confetti.push({ x: W / 2, y: H / 2, vx: Zen.rand(-380, 380), vy: Zen.rand(-650, -150), life: Zen.rand(1.2, 2.2), c: PAL[i % PAL.length], rot: Zen.rand(0, 6) });
      }
      Zen.hud(last ? Zen.t('Tutti i 20 livelli!') : Zen.t('Livello {n} completato!', { n: level }));
    }
  }

  function hit(x, y) {
    return rects.findIndex(r => x >= r.x - 8 && x <= r.x + r.w + 8 && y >= r.y - 24 && y <= r.y + r.h + 8);
  }

  function tubePath(ctx, r) {
    const rad = r.w / 2;
    ctx.beginPath();
    ctx.moveTo(r.x, r.y);
    ctx.lineTo(r.x, r.y + r.h - rad);
    ctx.arc(r.x + rad, r.y + r.h - rad, rad, Math.PI, 0, true);
    ctx.lineTo(r.x + r.w, r.y);
  }

  const mode = {
    id: 'tubes', name: Zen.t('Provette'), emoji: '🧪', color: '#ff9fb6',
    desc: Zen.t('Travasa i colori finché ogni provetta ne ha uno solo.'),
    actions: [
      { label: Zen.t('↶ Annulla'), run: () => { if (history.length && winTimer <= 0) { tubes = history.pop(); sel = -1; Zen.tone(300, { dur: 0.1, vol: 0.08 }); } } },
      { label: Zen.t('⟲ Ricomincia'), run: restart },
      { label: Zen.t('🎲 Nuovo'), run: () => { if (winTimer <= 0) newPuzzle(); } } // during the win animation the next level is already coming
    ],
    start(w, h) { W = w; H = h; level = Zen.store.get('tubes.level', 1); confetti = []; newPuzzle(); },
    stop() { if (ask.open) ask.close(''); },
    resize(w, h) { W = w; H = h; layout(); },
    down(x, y) {
      if (winTimer > 0) return;
      const i = hit(x, y);
      if (i < 0) { sel = -1; return; }
      if (sel < 0) {
        if (tubes[i].length) { sel = i; Zen.tone(Zen.note(2), { dur: 0.08, vol: 0.06 }); }
      } else if (sel === i) {
        sel = -1;
      } else if (canPour(sel, i)) {
        pour(sel, i); sel = -1;
      } else {
        shake = { i, t: 0.3 };
        Zen.tone(140, { dur: 0.12, vol: 0.08, type: 'triangle' });
        Zen.vibrate([10, 30, 10]);
        sel = tubes[i].length ? i : -1;
      }
    },
    update(dt) {
      if (shake.t > 0) shake.t -= dt;
      if (notice.t > 0) notice.t -= dt;
      for (const c of confetti) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 700 * dt; c.vx *= 0.99; c.rot += dt * 8; c.life -= dt; }
      confetti = confetti.filter(c => c.life > 0);
      if (winTimer > 0) {
        winTimer -= dt;
        if (winTimer <= 0) { level++; Zen.store.set('tubes.level', level); newPuzzle(); }
      }
    },
    draw(ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#fdf1f6'); g.addColorStop(1, '#eef0ff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      rects.forEach((r0, i) => {
        let r = r0;
        let dx = 0;
        if (shake.i === i && shake.t > 0) dx = Math.sin(shake.t * 60) * 5;
        const lift = sel === i ? -18 : 0;
        r = { x: r0.x + dx, y: r0.y + lift, w: r0.w, h: r0.h };
        const seg = (r.h - r.w * 0.4) / CAP;
        ctx.save();
        tubePath(ctx, r); ctx.closePath(); ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        tubes[i].forEach((c, k) => {
          const y = r.y + r.h - (k + 1) * seg;
          const covered = k < cover[i];
          ctx.fillStyle = covered ? (k % 2 ? '#8d87a3' : '#9791ad') : PAL[c];
          ctx.fillRect(r.x, y, r.w, k === 0 ? seg + 2 : seg + 0.5);
          if (covered) {
            ctx.fillStyle = 'rgba(255,255,255,0.75)';
            ctx.font = `bold ${Math.round(Math.min(seg, r.w) * 0.55)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('?', r.x + r.w / 2, y + seg / 2);
            ctx.textBaseline = 'alphabetic';
          }
        });
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(r.x + r.w * 0.15, r.y + 6, r.w * 0.14, r.h - r.w * 0.6);
        ctx.restore();
        tubePath(ctx, r);
        ctx.strokeStyle = sel === i ? '#6b5bd6' : 'rgba(80, 70, 110, 0.45)';
        ctx.lineWidth = sel === i ? 3 : 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r.x - 4, r.y); ctx.lineTo(r.x + r.w + 4, r.y);
        ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
      });
      if (notice.t > 0) {
        // A short note (rule of a special level, restart), which doesn't block the game.
        const text = notice.text;
        ctx.globalAlpha = Math.min(1, notice.t * 2);
        ctx.font = '600 15px system-ui, sans-serif'; ctx.textAlign = 'center';
        const w = Math.min(W - 16, ctx.measureText(text).width + 32), y = H - Zen.inset.bottom - 30;
        ctx.fillStyle = 'rgba(58,50,92,0.92)';
        ctx.beginPath(); if (ctx.roundRect) ctx.roundRect((W - w) / 2, y - 18, w, 36, 18); else ctx.rect((W - w) / 2, y - 18, w, 36);
        ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillText(text, W / 2, y + 5, w - 20);
        ctx.globalAlpha = 1;
      }
      for (const c of confetti) {
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
        ctx.globalAlpha = Math.min(1, c.life);
        ctx.fillStyle = c.c; ctx.fillRect(-4, -2, 8, 4);
        ctx.restore();
      }
    }
  };
  Zen.register(mode);
})();
