// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
// ZenBox app shell: the web game (index.html, css/, js/ at the repo root, bundled as
// Flutter assets) runs in a WebView; a native AdMob banner sits below it.
import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_mobile_ads/google_mobile_ads.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';

import 'ad_config.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ZenApp());
}

// Same background colours as css/style.css, so there is no flash while the page loads.
const _lightBg = Color(0xFFF4EFE6);
const _darkBg = Color(0xFF1B1A1F);

class ZenApp extends StatelessWidget {
  const ZenApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'ZenBox',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(brightness: Brightness.light, scaffoldBackgroundColor: _lightBg),
      darkTheme: ThemeData(brightness: Brightness.dark, scaffoldBackgroundColor: _darkBg),
      home: const ZenShell(),
    );
  }
}

class ZenShell extends StatefulWidget {
  const ZenShell({super.key});

  @override
  State<ZenShell> createState() => _ZenShellState();
}

class _ZenShellState extends State<ZenShell> {
  late final WebViewController _web;
  bool _pageReady = false;

  bool _adsStarted = false;
  bool _privacyRequired = false;
  BannerAd? _banner;
  bool _bannerLoaded = false;
  int _bannerWidth = 0;

  @override
  void initState() {
    super.initState();
    _web = _createWebView();
    _gatherConsent();
  }

  @override
  void dispose() {
    _banner?.dispose();
    super.dispose();
  }

  // ---------------------------------------------------------------- WebView

  WebViewController _createWebView() {
    // iOS: let Web Audio start without extra user gestures and play inline.
    final PlatformWebViewControllerCreationParams params =
        WebViewPlatform.instance is WebKitWebViewPlatform
            ? WebKitWebViewControllerCreationParams(
                allowsInlineMediaPlayback: true,
                mediaTypesRequiringUserAction: const <PlaybackMediaTypes>{},
              )
            : const PlatformWebViewControllerCreationParams();

    final controller = WebViewController.fromPlatformCreationParams(params)
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel('ZenNative', onMessageReceived: _onMessage)
      ..setNavigationDelegate(NavigationDelegate(
        onPageFinished: (_) {
          _pageReady = true;
          _syncPrivacyButton();
        },
        // The game never leaves its own files: block anything else.
        onNavigationRequest: (request) => request.url.startsWith('file:') || request.url.startsWith('about:')
            ? NavigationDecision.navigate
            : NavigationDecision.prevent,
      ));

    final platform = controller.platform;
    if (platform is AndroidWebViewController) {
      AndroidWebViewController.enableDebugging(kDebugMode);
      platform.setMediaPlaybackRequiresUserGesture(false);
    }
    controller.loadFlutterAsset('index.html');
    return controller;
  }

  void _onMessage(JavaScriptMessage message) {
    Map<String, dynamic> msg;
    try {
      msg = jsonDecode(message.message) as Map<String, dynamic>;
    } catch (_) {
      return;
    }
    switch (msg['type']) {
      case 'vibrate':
        final pattern = (msg['pattern'] as List?)?.whereType<num>().map((n) => n.toInt()).toList() ?? const <int>[];
        _haptics(pattern);
      case 'privacy':
        ConsentForm.showPrivacyOptionsForm((FormError? error) {
          if (error != null) debugPrint('Privacy options form: ${error.message}');
        });
    }
  }

  /// Turns a navigator.vibrate pattern ([on, off, on, ...] in ms) into haptic taps.
  Future<void> _haptics(List<int> pattern) async {
    for (var i = 0; i < pattern.length; i++) {
      final ms = pattern[i];
      if (i.isEven && ms > 0) {
        if (ms <= 8) {
          await HapticFeedback.selectionClick();
        } else if (ms <= 15) {
          await HapticFeedback.lightImpact();
        } else if (ms <= 30) {
          await HapticFeedback.mediumImpact();
        } else {
          await HapticFeedback.heavyImpact();
        }
      }
      if (i < pattern.length - 1) await Future<void>.delayed(Duration(milliseconds: ms));
    }
  }

  /// Android back button: go back inside the game (game -> menu), then leave the app.
  Future<void> _onBack() async {
    if (await _web.canGoBack()) {
      await _web.goBack();
    } else {
      await SystemNavigator.pop();
    }
  }

  void _syncPrivacyButton() {
    if (!_pageReady) return;
    _web.runJavaScript('window.Zen && Zen.showPrivacyButton && Zen.showPrivacyButton($_privacyRequired)');
  }

  // ------------------------------------------------------- consent and ads

  /// GDPR/UMP: ask for consent when required (EU/UK), then start the ads.
  Future<void> _gatherConsent() async {
    final info = ConsentInformation.instance;
    info.requestConsentInfoUpdate(
      ConsentRequestParameters(),
      () => ConsentForm.loadAndShowConsentFormIfRequired((FormError? error) {
        if (error != null) debugPrint('Consent form: ${error.message}');
        _afterConsent(updateFailed: error != null);
      }),
      (FormError error) {
        debugPrint('Consent info update failed: ${error.message}');
        _afterConsent(updateFailed: true);
      },
    );
    // Consent given in a previous session: start right away, without waiting for the update.
    if (await info.canRequestAds()) _startAds();
  }

  Future<void> _afterConsent({bool updateFailed = false}) async {
    final info = ConsentInformation.instance;
    final status = await info.getPrivacyOptionsRequirementStatus();
    _privacyRequired = status == PrivacyOptionsRequirementStatus.required;
    _syncPrivacyButton();
    // In debug builds show the test banner even when the consent step fails (no message
    // configured for Google's test app id, or a slow emulator timing out the form).
    // Release builds only show ads that the consent rules allow.
    if (await info.canRequestAds() || (updateFailed && kDebugMode)) _startAds();
  }

  Future<void> _startAds() async {
    if (_adsStarted) return;
    _adsStarted = true;
    await MobileAds.instance.initialize();
    if (mounted) setState(() {}); // build() asks for a banner sized to the screen width
  }

  Future<void> _loadBanner(int width) async {
    await _banner?.dispose();
    _banner = null;
    if (mounted) setState(() => _bannerLoaded = false);

    final size = await AdSize.getLargeAnchoredAdaptiveBannerAdSize(width);
    if (size == null || !mounted || width != _bannerWidth) return;

    final ad = BannerAd(
      adUnitId: AdConfig.bannerId,
      size: size,
      request: const AdRequest(),
      listener: BannerAdListener(
        onAdLoaded: (ad) {
          if (!mounted || ad != _banner) {
            ad.dispose();
            return;
          }
          setState(() => _bannerLoaded = true);
        },
        onAdFailedToLoad: (ad, error) {
          debugPrint('Banner failed to load: ${error.message}');
          ad.dispose();
          if (ad == _banner) _banner = null;
        },
      ),
    );
    _banner = ad;
    await ad.load();
  }

  // ------------------------------------------------------------------- UI

  @override
  Widget build(BuildContext context) {
    final dark = MediaQuery.platformBrightnessOf(context) == Brightness.dark;
    final bg = dark ? _darkBg : _lightBg;
    _web.setBackgroundColor(bg);

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop) _onBack();
        },
        child: Scaffold(
          backgroundColor: bg,
          body: SafeArea(
            child: LayoutBuilder(builder: (context, constraints) {
              final width = constraints.maxWidth.truncate();
              if (_adsStarted && width != _bannerWidth) {
                _bannerWidth = width; // rotation or first layout: new banner for this width
                WidgetsBinding.instance.addPostFrameCallback((_) => _loadBanner(width));
              }
              final banner = _banner;
              return Column(children: [
                Expanded(child: WebViewWidget(controller: _web)),
                if (banner != null && _bannerLoaded)
                  SizedBox(
                    width: banner.size.width.toDouble(),
                    height: banner.size.height.toDouble(),
                    child: AdWidget(ad: banner),
                  ),
              ]);
            }),
          ),
        ),
      ),
    );
  }
}
