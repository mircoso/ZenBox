// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Web version only (the Flutter app loads the page from file:): offline support, install button, donation and footer links.
(() => {
  if (!location.protocol.startsWith('http')) return;
  document.getElementById('web-footer').hidden = false;
  document.getElementById('donate').hidden = false; // not in the store apps: their rules restrict donation links

  const root = new URL('..', document.currentScript.src); // the site root, also from /en/
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(new URL('sw.js', root)).catch((err) => console.warn('Service worker:', err));
  }

  // Installation. Chrome and Edge send beforeinstallprompt; iPhone and iPad never do, so there
  // (and wherever the event is missing) the button explains the steps for the device.
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  if (standalone) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const os = ios ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'pc';
  const btn = document.getElementById('install');
  const tip = document.getElementById('tip');
  const help = document.getElementById('install-help');
  for (const el of help.querySelectorAll('[data-os]')) el.hidden = el.dataset.os !== os;
  btn.hidden = false;
  tip.hidden = os === 'pc' || Zen.store.get('tipInstall', false);

  let prompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
  function install() {
    if (!prompt) { help.showModal(); return; }
    prompt.prompt().catch(() => help.showModal());
    prompt = null; // a prompt can be used only once; the browser sends a new event if it can be shown again
  }
  function closeTip() { tip.hidden = true; Zen.store.set('tipInstall', true); }
  btn.addEventListener('click', install);
  document.getElementById('tip-install').addEventListener('click', install);
  document.getElementById('tip-close').addEventListener('click', closeTip);
  window.addEventListener('appinstalled', () => { btn.hidden = true; closeTip(); });
})();
