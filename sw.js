// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
// Network first, cache as offline fallback: players always get the latest version when online.
// tools/build-web.js replaces VERSION with a hash of the files, so each release gets its own cache.
const VERSION = 'dev';
const PREFIX = 'zenbox-';
const CACHE = PREFIX + VERSION;
// tools/build-web.js fails if a published file is missing here.
const ASSETS = [
  './', 'en/', 'en/manifest.webmanifest', 'privacy/', 'css/style.css', 'manifest.webmanifest', 'icon.svg',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'js/core.js', 'js/i18n.js', 'js/main.js', 'js/pwa.js', 'js/ads.js',
  'js/modes/pop.js', 'js/modes/sand.js', 'js/modes/drops.js', 'js/modes/tubes.js', 'js/modes/breath.js', 'js/modes/shatter.js',
  'js/modes/mandala.js', 'js/modes/soap.js', 'js/modes/pond.js', 'js/modes/tower.js'
];

// ?v= skips the older copies that Cloudflare keeps for hours.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(ASSETS.map((a) => new Request(`${a}?v=${VERSION}`, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req).catch(async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(req, { ignoreSearch: true }))
      || (req.mode === 'navigate' && await cache.match('./', { ignoreSearch: true }))
      || Response.error();
  }));
});
