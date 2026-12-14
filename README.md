# CueSpindle

**Precision Timeline & Frame Retiming Toolkit**

[Try the demo](https://zakuzakuro22-boop.github.io/CueSpindle/) · [Download v0.1.0 source (ZIP)](https://github.com/zakuzakuro22-boop/CueSpindle/archive/refs/tags/v0.1.0.zip)

[日本語](README.ja.md) · [API](docs/API.md) · [Tests](docs/VALIDATION.md) · [Changes](CHANGELOG.md) · [Security](SECURITY.md)

What happens to a one-frame edit when you export 120 fps footage at 24 fps? If both boundaries round to frame 11, the edit disappears. CueSpindle can reserve a frame for it, then show how far the sound and subtitle cues moved relative to the picture.

**v0.1.0** Original CueSpindle code and documentation are licensed under the [MIT License](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for bundled components. Download and extract the source archive to get started. No npm package is published.

## Quick start from source

Use **Node.js 22 or newer with npm** and a terminal at the root of the source folder. If PowerShell blocks the npm launcher, use `npm.cmd` in place of `npm`. Only dependency installation requires a network connection. Keep the platform-specific optional dependencies enabled for esbuild.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm test
npm run test:readme
```

Expect 34 passing tests and two passing README examples. Open `demo/index.html` in a modern browser after the build. A fresh checkout does not include `dist`. The Japanese demo uses synthetic timing data. Compare the initial 24 fps destination with 120 fps, then open the JSON section to inspect the exact results. Run `npm run build:pages` to prepare a local site in `_site/`. No deployment is involved.

## Run a conversion

Save the following as `example.mjs` beside the root package.json, then run `node example.mjs`. Node resolves the package from this project itself. You should see five lines matching the comments.

```js
import { convertTimeline, framesToSeconds, convertFrame } from 'cuespindle'

console.log(framesToSeconds(30000, 29.97))      // 1001
console.log(String(convertFrame(24000, 23.976, 59.94))) // 60000

const report = convertTimeline({
  sourceFps: 120,
  targetFps: 24,
  frameCount: 24,
  toleranceMs: 20,
  tracks: [
    { id: 'V', kind: 'video', mode: 'cuts', events: [
      { id: 'A', startFrame: 0, endFrame: 54 },
      { id: 'flash', startFrame: 54, endFrame: 55 },
      { id: 'B', startFrame: 55, endFrame: 120, sync: 'cue' }
    ] },
    { id: 'A', kind: 'audio', events: [
      { id: 'note', start: '55/120', end: '98/120', sync: 'cue' }
    ] },
    { id: 'S', kind: 'subtitle', mode: 'exclusive', events: [
      { id: 'title', startFrame: 56, endFrame: 110, sync: 'cue' }
    ] }
  ]
})

if (!report.ok) throw new Error(JSON.stringify(report.diagnostics))
const flash = report.tracks[0].events[1]
console.log(flash.startFrame, flash.endFrame) // 11 12
console.log(report.sync[0].targetSpreadMs)   // 125/3
console.log(report.diagnostics.some(d => d.code === 'TARGET_DRIFT')) // true
```

The output retains the flash at [11, 12), yet the synchronization spread rises from 8.33 to 41.67 ms. The warning tells the editor what to review. `ok` means every track could be placed. Warnings do not set it to false. A failed track returns no partial placements.

|Choose a mode|When to use it|
|---|---|
|`layered` (default)|Overlapping sound cues and animations. Keep positive events and report collisions.|
|`exclusive`|Subtitles. Preserve positive gaps and reject overlaps.|
|`cuts`|Continuous edits. Require neighboring source cuts to touch and output shared boundaries.|

For 23.976, 29.97 and 59.94 fps the rates are 24000/1001, 30000/1001 and 60000/1001. Pass an explicit ratio such as `"2997/100"` for a literal decimal rate. Use `"3/10"` or `"0.3"` instead of the already-rounded expression `0.1 + 0.2`. Even a tiny positive gap is significant. Use original timestamps for each new export.

## Use it in another project

Build the source first. From a **different** npm project next to a source folder named `CueSpindle`, run `npm install --ignore-scripts ../CueSpindle` (adjust the path to the actual folder). Save the same sample as `example.mjs` there. This is a local path, not a registry installation. Keep the source folder in place.

- JavaScript uses ES modules. TypeScript consumers can use `.mts` or a project with `"type": "module"`, target ES2022 and NodeNext resolution. See [the typed consumer](tests/consumer.ts).
- For a classic browser script, load `dist/cuespindle.global.js` before your code and call `CueSpindle.framesToSeconds(30000, 29.97)`. Use strings for JSON serialization of the scalar bigint frame results. The timeline report already uses JSON-compatible values.
- This is a constant-frame-rate metadata library. It does not analyze recordings, interpolate images, resample audio, read variable frame-rate timestamps or format SMPTE timecodes. Only explicitly linked edges are compared.

[Contribution guide](CONTRIBUTING.md) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Release notes](docs/RELEASE_NOTES_v0.1.0.md) · [Roadmap](docs/ROADMAP.md)
