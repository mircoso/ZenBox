// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
// Web version only: one Google AdSense banner in the menu, never on the game screen, where constant
// tapping would cause accidental clicks. The store apps use AdMob instead (lib/ad_config.dart).
// While AD_SLOT is empty ads are off and nothing is loaded from Google. tools/build-web.js reads
// AD_SLOT too: it relaxes the security headers and switches the privacy texts. See README.md.
(() => {
  const AD_CLIENT = 'ca-pub-5549664777890806';
  const AD_SLOT = ''; // set to 2423426159 (ad unit "ZenBox menu") once AdSense approves mircoso.com
  if (!AD_SLOT || !location.protocol.startsWith('http')) return;

  const box = document.getElementById('ad');
  const ins = document.createElement('ins');
  ins.className = 'adsbygoogle';
  ins.dataset.adClient = AD_CLIENT;
  ins.dataset.adSlot = AD_SLOT;
  ins.dataset.adFormat = 'horizontal';
  ins.dataset.fullWidthResponsive = 'false';
  box.appendChild(ins);
  box.hidden = false;

  // Google's consent message (AdSense > Privacy & messaging) comes with the same script.
  // Once it is available, the menu button lets players change their choice.
  const fc = window.googlefc = window.googlefc || {};
  fc.callbackQueue = fc.callbackQueue || [];
  fc.callbackQueue.push({ CONSENT_API_READY: () => Zen.showPrivacyButton(true) });
  document.getElementById('privacy').addEventListener('click', () => fc.callbackQueue.push(fc.showRevocationMessage));

  (window.adsbygoogle = window.adsbygoogle || []).push({});
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + AD_CLIENT;
  s.onerror = () => { box.hidden = true; }; // offline or ad blocker
  document.head.appendChild(s);
})();
