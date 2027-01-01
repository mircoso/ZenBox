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

  const btn = document.getElementById('install');
  let prompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e;
    btn.hidden = false;
  });
  btn.addEventListener('click', () => {
    if (!prompt) return;
    prompt.prompt();
    prompt = null; // a prompt can be used only once; the browser sends a new event if it can be shown again
    btn.hidden = true;
  });
  window.addEventListener('appinstalled', () => { btn.hidden = true; });
})();
