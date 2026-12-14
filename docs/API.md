# FrameSync Engine · API reference (0.1.0)

[日本語](API.ja.md) · [Getting started](../README.md)

The ESM entry point and browser global `FrameSync` provide the same five functions. The TypeScript declarations are built from [time.ts](../src/time.ts) and [index.ts](../src/index.ts).

## Time and rate conventions

- `Scalar = string | bigint | number`. Use decimal text, signed numerator over positive integer denominator (e.g. `"-1/7"`), scientific notation or an integer. Number inputs use their JavaScript decimal spelling, including any precision already lost. Use strings or bigint for large integers. For example, the number `0.1 + 0.2` will be parsed as `0.30000000000000004`, so `ceil` at 30 fps returns 10. A string `"3/10"` gives 9. No epsilon is applied. String literals are limited to 2,048 characters after trimming and an exponent magnitude of 1,000.
- A positive FPS label of `23.976`, `29.97` or `59.94` selects `24000/1001`, `30000/1001` or `60000/1001` respectively. Equivalent decimal spellings such as `+029.970` and `2997e-2` are aliases as well. Ratios containing `/` are always literal. Use `"2997/100"` for literal decimal 29.97. Seconds are never aliases.
- All frames are integers. `Rounding` is `"nearest"` (default, half away from zero), `"floor"` or `"ceil"`. Scalar conversions allow negative offsets. No intermediate frame rounding is performed.
- Intervals are zero-based, half-open, with exclusive end. A cue at frames [12, 14) occupies frames 12 and 13. Audio and caption boundaries are projected onto the same video frame grid for comparison. This does not change media, samples, speed or SMPTE display numbering.

|Function|Return|
|---|---|
|`normalizeFps(fps)`|Reduced rate string|
|`secondsToFrames(seconds, fps, mode?)`|Rounded frame index as bigint|
|`framesToSeconds(frame, fps)`|Exact second value as a reduced string|
|`convertFrame(frame, sourceFps, targetFps, mode?)`|bigint from frame × target / source|
|`convertTimeline(input: Timeline)`|JSON-compatible Result. Input is left intact.|

Convert standalone bigint results to decimal strings before JSON serialization. An integer-valued rational string is returned as e.g. `"2"` rather than `"2/1"`.

## Timeline input

|Field|Contract|
|---|---|
|`sourceFps`, `targetFps`|Required positive Scalar values. All frame-based cues share sourceFps.|
|`frameCount?`|Nonnegative integer Scalar. Exclusive limit in **target frames**, not an instruction to stretch. Default is unbounded.|
|`toleranceMs?`|Nonnegative Scalar, default 10. An error equal to the threshold is within tolerance.|
|`tracks`|Array of Track. Empty timelines and tracks are allowed.|
|`Track`|`id` unique in the timeline, `kind` one of video, audio, subtitle, event, optional `mode` and an `events` array. Kind is descriptive and never changes policy.|
|`Cue`|`id` unique on its track and exactly one pair of Scalar fields, either `start` and `end` in seconds, or `startFrame` and `endFrame` in source frames. End must exceed start. Units may vary between cues.|
|`Cue.sync?`, `Cue.syncEnd?`|Free nonempty string labels for the start and end respectively. Give the same label to edges intended to coincide, even across kinds. Unlabeled edges have no inferred relationship.|

All IDs and labels are nonblank, case-sensitive strings. Validate external data before calling. Malformed types, duplicate IDs, invalid rates/units, zero or backwards durations and unsupported rounding throw TypeError or RangeError. Timeline conflicts produce diagnostics. For a point-like marker use a positive source duration, e.g. one audio sample as `"1/48000"` seconds. No implicit duration is assigned to zero-length events.

## Allocation

Every endpoint is computed from its absolute source time. Each track is stably sorted by source start and checked before placement. Fraction.js handles exact arithmetic. Independent nearest rounding is the reference for detecting policy changes.

|Mode|Policy|
|---|---|
|`layered` (default)|Allow overlaps. Round independently. If a positive span collapses, keep it in the frame containing its start. Report overlaps before and after.|
|`exclusive`|Disallow overlaps. Every positive gap between neighboring cues gets at least one frame. Adjacent cues share a boundary.|
|`cuts`|Disallow overlaps and gaps between neighboring cues. Adjacent cues share a boundary.|

For exclusive and cuts the local envelope runs from floor(first start) to ceil(last end) in target frames. Unrelated space outside the envelope is never borrowed. The allocator walks distinct edges, reserving one frame for each remaining span or required gap. It takes the nearest boundary in that feasible window, giving earlier boundaries priority. This deterministic policy does not minimize total error globally. If a track cannot fit it returns no placed cues, never a partial edit. The error reports the local budget. A positive frameCount cannot override that budget. Use the original input to regenerate at another FPS, avoiding repeated quantization.

## Results and diagnostics

`Result` holds `ok`, normalized `sourceFps` and `targetFps`, `tracks`, `sync`, `diagnostics` and `maxErrorMs`. Only errors set ok to false. Unaffected tracks are still present. Check ok before exporting a whole edit and review warnings separately.

- `TrackResult` includes id, kind, mode, ok, and events in source-start order. Each placed event has id, sourceStart/sourceEnd in seconds, startFrame/endFrame on the target and signed startErrorMs/endErrorMs (placed minus source). An early boundary has negative error. Numeric results are exact reduced strings. The largest absolute error over placed edges is maxErrorMs or null if none.
- Each sync report includes label, members (track, id, edge), sourceSpreadMs and targetSpreadMs. Spread is latest minus earliest across the group. A failed member makes the target spread null. Comparison warns about alignment without silently moving related tracks.
- Diagnostics include code and severity, plus track and ids for cue issues, sync for labels, ms for threshold violations, or requiredFrames and availableFrames for capacity. Overlap detection provides a representative already-active interval per conflicting cue, not every possible pair.

|Code|Severity and response|
|---|---|
|OUT_OF_RANGE|Error. Source starts before zero or ends after the target limit. Correct the range or explicitly change the limit.|
|SOURCE_OVERLAP|Warning on layered, error elsewhere. Check the reported IDs.|
|TARGET_OVERLAP|Warning. Layered outputs intersect. Inspect the affected pair.|
|CUT_GAP|Error. Close the gap or use exclusive.|
|INSUFFICIENT_FRAMES|Error. Raise target FPS, change timing or combine cues explicitly.|
|SHORT_EVENT|Warning. Span was shorter than one target frame and was retained.|
|BOUNDARY_MOVED|Warning. At least one boundary differs from independent nearest rounding.|
|TIMING_ERROR|Warning. Largest absolute cue boundary error exceeds tolerance.|
|SOURCE_DRIFT / TARGET_DRIFT|Warning. A sync group's input or output spread exceeds tolerance.|
|UNPAIRED_SYNC / INCOMPLETE_SYNC|Warning. One edge only, or a linked track failed.|

Sorting costs O(n log n) comparisons per track, with O(n) storage and additional big-integer costs. Place application-level limits on untrusted inputs and timeline size.
