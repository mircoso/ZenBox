// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
import 'dart:io' show Platform;

import 'package:flutter/foundation.dart';

/// AdMob identifiers for ZenBox.
///
/// Debug builds always use Google's public test units: clicking real ads while
/// developing can get the AdMob account suspended.
/// The *application* ids live in android/app/src/main/AndroidManifest.xml
/// (com.google.android.gms.ads.APPLICATION_ID) and ios/Runner/Info.plist
/// (GADApplicationIdentifier): replace them there too when the real app exists.
class AdConfig {
  AdConfig._();

  // TODO(store): banner ad units of the "ZenBox" app in the AdMob account
  // (pub-5549664777890806). While empty, release builds also show test ads.
  static const String _androidBanner = '';
  static const String _iosBanner = '';

  static const String _testAndroidBanner = 'ca-app-pub-3940256099942544/9214589741';
  static const String _testIosBanner = 'ca-app-pub-3940256099942544/2435281174';

  static String get bannerId {
    final real = Platform.isAndroid ? _androidBanner : _iosBanner;
    if (kDebugMode || real.isEmpty) {
      return Platform.isAndroid ? _testAndroidBanner : _testIosBanner;
    }
    return real;
  }

  /// True while the real banner ids are still missing.
  static bool get usingTestAds => (Platform.isAndroid ? _androidBanner : _iosBanner).isEmpty;
}
