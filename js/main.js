// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Menu, screen switching, canvas sizing, game loop and pointer routing.
(() => {
  const menu = document.getElementById('menu');
  const game = document.getElementById('game');
  const grid = document.getElementById('modes');
  const canvas = document.getElementById('canvas');
  const ctx = canvas.getContext('2d');
  const titleEl = document.getElementById('game-title');
  const hudEl = document.getElementById('hud');
  const actionsEl = document.getElementById('actions');
  const soundBtn = document.getElementById('toggle-sound');
  const hapticsBtn = document.getElementById('toggle-haptics');
  const topbar = game.querySelector('.topbar');

  let current = null, W = 0, H = 0, last = 0, raf = 0;
  Zen.hud = (text) => { hudEl.textContent = text; };

  for (const m of Zen.modes) {
    const b = document.createElement('button');
    b.className = 'card';
    b.style.setProperty('--c', m.color);
    b.innerHTML = `<span class="emoji">${m.emoji}</span><span class="name">${m.name}</span><span class="desc">${m.desc}</span>`;
    b.addEventListener('click', () => open(m));
    grid.appendChild(b);
  }

  function renderSettings() {
    soundBtn.textContent = Zen.settings.sound ? Zen.t('🔊 Suono attivo') : Zen.t('🔇 Suono spento');
    hapticsBtn.textContent = Zen.settings.haptics ? Zen.t('📳 Vibrazione attiva') : Zen.t('📴 Vibrazione spenta');
    soundBtn.setAttribute('aria-pressed', String(Zen.settings.sound));
    hapticsBtn.setAttribute('aria-pressed', String(Zen.settings.haptics));
  }
  soundBtn.addEventListener('click', () => { Zen.setSound(!Zen.settings.sound); renderSettings(); });
  hapticsBtn.addEventListener('click', () => { Zen.settings.haptics = !Zen.settings.haptics; Zen.store.set('haptics', Zen.settings.haptics); renderSettings(); Zen.vibrate(20); });
  renderSettings();

  // Ad consent settings: the app shows this button when the privacy rules (GDPR) require it.
  const privacyBtn = document.getElementById('privacy');
  privacyBtn.addEventListener('click', () => Zen.native('privacy'));
  Zen.showPrivacyButton = (show) => { privacyBtn.hidden = !show; };

  // About screen (web version): its address is #about, so the browser's back button and shared links work.
  const about = document.getElementById('about');
  function showAbout() {
    const on = location.hash === '#about' && !current;
    if (on === !about.hidden) return;
    about.hidden = !on;
    if (!current) menu.hidden = on;
    if (on) document.getElementById('about-back').focus({ preventScroll: true });
  }
  document.getElementById('about-link').addEventListener('click', (e) => {
    e.preventDefault();
    history.pushState({ about: true }, '', '#about');
    showAbout();
  });
  function closeAbout() {
    if (history.state && history.state.about) { history.back(); return; } // popstate below shows the menu
    history.replaceState(null, '', location.pathname + location.search);
    showAbout();
  }
  document.getElementById('about-back').addEventListener('click', closeAbout);

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    Zen.dpr = dpr;
    // Space covered by the top bar and the action buttons (taller on phones with a notch).
    const hasActions = actionsEl.children.length > 0;
    Zen.inset = {
      top: Math.round(topbar.getBoundingClientRect().bottom - r.top + 10),
      bottom: Math.round(r.bottom - (hasActions ? actionsEl.getBoundingClientRect().top : r.bottom) + 12)
    };
    if (current && current.resize) current.resize(W, H);
  }

  function open(m) {
    Zen.audio();
    menu.hidden = true;
    game.hidden = false;
    titleEl.textContent = `${m.emoji} ${m.name}`;
    hudEl.textContent = '';
    actionsEl.innerHTML = '';
    for (const a of m.actions || []) {
      const b = document.createElement('button');
      b.className = 'pill';
      b.textContent = a.label;
      b.addEventListener('click', () => a.run());
      actionsEl.appendChild(b);
    }
    current = null;
    resize();
    current = m;
    m.start(W, H);
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
    // One history entry per game, so the Android back button returns to the menu.
    if (!(history.state && history.state.zen)) history.pushState({ zen: m.id }, '');
  }

  function close() {
    if (current && current.save) current.save();
    if (current && current.stop) current.stop();
    const ask = document.getElementById('first-level');
    if (ask.open) ask.close('');
    current = null;
    cancelAnimationFrame(raf);
    game.hidden = true;
    menu.hidden = false;
  }
  function requestClose() {
    if (history.state && history.state.zen) history.back(); // popstate below closes the game
    else close();
  }
  window.addEventListener('popstate', () => { if (current) close(); showAbout(); });
  showAbout();

  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (current) {
      if (current.update) current.update(dt);
      ctx.clearRect(0, 0, W, H);
      current.draw(ctx, W, H);
    }
    raf = requestAnimationFrame(loop);
  }

  // Touch targets sit under the top bar, so canvas coordinates start at the canvas edge.
  function pos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', (e) => {
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const p = pos(e);
    if (current && current.down) current.down(p.x, p.y, e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pos(e);
    if (current && current.move) current.move(p.x, p.y, e.pointerId);
  });
  const up = (e) => {
    const p = pos(e);
    if (current && current.up) current.up(p.x, p.y, e.pointerId);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  document.getElementById('back').addEventListener('click', requestClose);
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return; // an open dialog closes by itself
    if (current) requestClose();
    else if (!about.hidden) closeAbout();
  });
  // Save progress when the tab is hidden or closed, not only when going back to the menu.
  const save = () => { if (current && current.save) current.save(); };
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  window.addEventListener('resize', () => { if (current) resize(); });
})();
