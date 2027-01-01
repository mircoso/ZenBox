// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Shared utilities: settings, synthesized audio, haptics, random helpers and the mode registry.
const Zen = (() => {
  const store = {
    get(k, d) {
      try { const v = localStorage.getItem('zenbox.' + k); return v === null ? d : JSON.parse(v); }
      catch { return d; }
    },
    set(k, v) { try { localStorage.setItem('zenbox.' + k, JSON.stringify(v)); } catch { /* storage unavailable */ } }
  };
  const settings = { sound: store.get('sound', true), haptics: store.get('haptics', true) };

  // ---- Audio (everything is synthesized, no sound files) ----
  let ac = null, master = null, noiseBuf = null;
  function audio() {
    if (!settings.sound) return null;
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      audioSession();
      master = ac.createGain();
      master.gain.value = 0.6;
      master.connect(ac.destination);
    }
    wake();
    return ac;
  }
  // iOS also has an 'interrupted' state (phone call, app switch), so resume from anything but 'running'.
  function wake() { if (ac && ac.state !== 'running' && !document.hidden) ac.resume().catch(() => { /* needs a tap */ }); }
  // iOS mutes Web Audio when the side switch is on silent, unless the page declares it plays media.
  function audioSession() {
    try { if (navigator.audioSession) navigator.audioSession.type = settings.sound ? 'playback' : 'auto'; } catch { /* unsupported */ }
  }
  function setSound(on) {
    settings.sound = on;
    store.set('sound', on);
    audioSession();
    if (!on) { if (ac) ac.suspend().catch(() => {}); return; }
    tone(note(5), { dur: 0.4, vol: 0.15 }); // audible confirmation
  }
  // iOS lets audio start only when the finger is lifted, not on pointerdown: every tap wakes it up if needed.
  for (const type of ['touchend', 'pointerup', 'click', 'keydown']) {
    document.addEventListener(type, () => { if (settings.sound) audio(); }, { capture: true, passive: true });
  }
  // In background, free the audio for other apps; coming back, a fresh resume avoids a context that is running but mute.
  document.addEventListener('visibilitychange', () => {
    if (!ac) return;
    if (document.hidden) ac.suspend().catch(() => {});
    else if (settings.sound) wake();
  });
  function tone(freq, { dur = 0.3, type = 'sine', vol = 0.2, attack = 0.005, delay = 0, slide = 0 } = {}) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function getNoise(a) {
    if (!noiseBuf) {
      noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function noise({ dur = 0.3, vol = 0.2, type = 'highpass', freq = 1000, q = 1, delay = 0 } = {}) {
    const a = audio(); if (!a) return;
    const t = a.currentTime + delay;
    const s = a.createBufferSource(); s.buffer = getNoise(a);
    const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // Continuous filtered noise whose volume can be changed live (e.g. raking sand).
  function loopNoise({ type = 'bandpass', freq = 800, q = 0.7 } = {}) {
    const a = audio(); if (!a) return null;
    const s = a.createBufferSource(); s.buffer = getNoise(a); s.loop = true;
    const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain(); g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(master); s.start();
    return {
      set(v) { g.gain.setTargetAtTime(v, a.currentTime, 0.05); },
      stop() { try { g.gain.setTargetAtTime(0, a.currentTime, 0.05); s.stop(a.currentTime + 0.3); } catch { /* already stopped */ } }
    };
  }
  // Major pentatonic: any combination of notes sounds pleasant.
  const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0];
  function note(i) {
    const oct = Math.floor(i / 5);
    return SCALE[((i % 5) + 5) % 5] * Math.pow(2, oct);
  }
  function chord(base, { vol = 0.08, dur = 1.2, spread = 0.06 } = {}) {
    [0, 2, 4, 7].forEach((step, k) => tone(note(base + step), { dur, vol, attack: 0.02, delay: k * spread }));
  }

  // Bridge to the Flutter shell (app/ in the stores): a JavaScriptChannel named ZenNative.
  // In a normal browser it doesn't exist and everything falls back to web APIs.
  function native(type, data = {}) {
    const ch = window.ZenNative;
    if (!ch || typeof ch.postMessage !== 'function') return false;
    try { ch.postMessage(JSON.stringify({ type, ...data })); return true; } catch { return false; }
  }

  function vibrate(pattern) {
    if (!settings.haptics || !pattern) return;
    // Android WebView and iOS have no navigator.vibrate: the app turns this into native haptics.
    if (native('vibrate', { pattern: Array.isArray(pattern) ? pattern : [pattern] })) return;
    if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* unsupported */ } }
  }

  const rand = (a, b) => a + Math.random() * (b - a);
  const randInt = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }

  // Asks before going back to level 1 (dialog in index.html), then runs the given function.
  function askFirstLevel(run) {
    const d = document.getElementById('first-level');
    d.returnValue = '';
    d.onclose = () => { if (d.returnValue === 'first') run(); };
    d.showModal();
  }

  const modes = [];
  const reducedMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  return {
    // inset: canvas area covered by the top bar / action buttons, updated by main.js on resize.
    store, settings, reducedMotion, inset: { top: 70, bottom: 70 }, native, audio, setSound, tone, noise, loopNoise, note, chord, vibrate,
    rand, randInt, clamp, shuffle, askFirstLevel, modes,
    register(m) { modes.push(m); },
    hud() { /* replaced by main.js */ }
  };
})();
