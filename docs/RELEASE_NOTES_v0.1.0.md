# CueSpindle 0.1.0 · Initial release notes

**Precision Timeline & Frame Retiming Toolkit**

The [MIT License](../LICENSE) applies to the original CueSpindle work. [Try the interactive demo](https://zakuzakuro22-boop.github.io/CueSpindle/) or build the source locally. No npm package is published.

CueSpindle helps editors check what survives a frame rate change. In the supplied 120 → 24 fps example, independent rounding collapses a one-frame cue. Continuous placement preserves that cue and reports the resulting 41.67 ms spread between linked video, audio and subtitle boundaries.

## Included

- Five functions for rational FPS normalization, exact seconds, rounded frames, cross-rate indices and timeline conversion.
- Distinct policies for overlapping effects, spaced subtitles and adjoining cuts. Conflicts fail the affected track without a partial edit.
- Typed ESM API, browser bundle, five interactive examples and documentation in [English](../README.md) and [Japanese](../README.ja.md).

Build from the source folder using the README. Check both `ok` and `diagnostics` before applying an edit. Scalar frame results are bigint. Timeline reports use JSON-safe rational strings. A 29.97 label means 30000/1001. Use 2997/100 to request the literal decimal rate.

## Verification

[GitHub Actions](https://github.com/zakuzakuro22-boop/CueSpindle/actions/runs/49388026825) passed all seven jobs for `9bf8cb6`. Six jobs each ran 34 automated tests on Node.js 22, 24 and 26 across Windows and Ubuntu 24.04. A seventh job exercised the demo with Playwright Chromium, Firefox and WebKit on Ubuntu 24.04. See [validation details](VALIDATION.md) for local versions and test cases.

Safari on macOS and iOS remains unverified.

## Scope

The tool operates on fixed-rate metadata. It does not decode media, change audio speed, infer sync points or implement SMPTE display timecodes. See [license status](../LICENSE) and [third-party notices](../THIRD_PARTY_NOTICES.md).

## 日本語概要

CueSpindleの初回リリースです。GitHub ActionsはWindows・Ubuntu 24.04とNode.js 22・24・26の6構成、およびUbuntu上のブラウザー3種を検査する1ジョブの合計7件に合格しました。macOS・iOSのSafari実機は未検証です。秒・フレームの相互変換、3種類の配置、同期差の診断を提供します。短い区間を保持した場合も、同じタイミングに置く予定の境界がどれだけ離れたかを確認できます。[比較デモ](https://zakuzakuro22-boop.github.io/CueSpindle/)をブラウザーで試せます。[日本語README](../README.ja.md) と [API仕様](API.ja.md) から導入方法、誤差、制約をご確認ください。
