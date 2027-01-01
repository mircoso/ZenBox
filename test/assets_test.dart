// ZenBox - Copyright (C) 2026-2027 Mirco Solato - SPDX-License-Identifier: AGPL-3.0-or-later
// The app loads the web game from Flutter assets: every file index.html references
// must be inside a folder declared under flutter/assets in pubspec.yaml.
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('every file referenced by index.html is bundled as an asset', () {
    final pubspec = File('pubspec.yaml').readAsStringSync();
    final declared = RegExp(r'^\s+- (\S+)\s*$', multiLine: true)
        .allMatches(pubspec.split(RegExp(r'^\s+assets:\s*$', multiLine: true)).last)
        .map((m) => m.group(1)!)
        .toSet();
    expect(declared, contains('index.html'));

    final html = File('index.html').readAsStringSync();
    final refs = RegExp(r'(?:src|href)="([^"]+)"').allMatches(html).map((m) => m.group(1)!)
        // Web-only links: external sites, the privacy page and the about screen (#about, same page).
        .where((ref) => !ref.startsWith('https:') && !ref.startsWith('#') && !ref.endsWith('/'));
    expect(refs, isNotEmpty);
    for (final ref in refs) {
      expect(File(ref).existsSync(), isTrue, reason: '$ref is missing');
      final dir = ref.contains('/') ? '${ref.substring(0, ref.lastIndexOf('/'))}/' : ref;
      expect(declared, contains(dir), reason: '$ref is not covered by pubspec assets');
    }
  });
}
