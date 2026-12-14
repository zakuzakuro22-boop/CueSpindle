# Contributing to FrameSync Engine

This private release candidate is licensed under the [MIT License](LICENSE). Submit only work you have the right to license under these terms and preserve all third-party notices. Contact the maintainer before proposing a new dependency or contributing external materials.

## Reproduce a timing issue

Start with [the source quick start](README.md) or [日本語の導入手順](README.ja.md). For a regular bug, supply the smallest synthetic set of cues, both rates, frame limit, mode, tolerance, expected intervals and actual diagnostics. State Node, OS and browser versions. Do not attach footage, project archives, account data, secrets or private paths. Follow [SECURITY.md](SECURITY.md) for sensitive findings.

## Validate a change

1. Keep one purpose per branch. Preserve exact arithmetic and the zero-based, half-open convention. Describe any change to rounding, rate aliases, ordering, synchronization or error codes.
2. Add a regression test with a numeric reference independent of the implementation. Keep input values immutable. Update both [API](docs/API.md) and [日本語API](docs/API.ja.md), and the [changelog](CHANGELOG.md).
3. After dependency installation run `npm test`, `npm run test:readme`, `npm run build:pages` and `npm run check:local`. Run `npm run format` on files you intend to change and inspect the diff. Generated builds and test caches stay local.
4. Run `npm run check` with Google Chrome installed. For a separate browser executable set `CHROME_PATH`. To run the Playwright engines, install them via `node node_modules/playwright-core/cli.js install chromium firefox webkit` and set `BROWSERS=chromium,firefox,webkit` in the environment. On Linux the browser binaries may require OS dependencies. A WebKit run is not a Safari certification.
5. Review third-party notices and use only code you can license. Avoid new runtime dependencies unless they solve a demonstrated problem. Include the upstream license, provenance and tests for any added dependency. Do not add generated bundles, registry credentials or remote deployment keys.

For large changes, share the problem and outward-facing behavior before proposing a new API. A useful report should let another developer reproduce the problem without access to the original media.
