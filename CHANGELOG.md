# Changelog

## Unreleased · 0.1.0 candidate

### Added

- Exact seconds, frames and cross-rate conversion, including common 1001-based video rates.
- Layered, exclusive and continuous-cut placement with explicit capacity and range errors.
- Synchronization labels, before/after spread, per-boundary errors and structured warnings.
- ES modules, TypeScript declarations, local browser build, synthetic comparison demo and bilingual documentation.
- Test matrix and a manually gated, separate Pages workflow. Neither publishes an npm package.

### Fixed during review

- Equivalent decimal rate labels with a plus sign, leading zeroes or scientific notation now select the same broadcast ratio. Explicit ratios retain their literal values.
- The runtime rejects arrays masquerading as timelines, tracks or cues.
- The comparison demo no longer describes the original rate as a fixed 120 fps after a user selects another rate. Its deployment assets now work below a project subpath.

### Limitations

- Every cue needs positive duration. Exact decimal comparisons preserve even tiny gaps. Converting timestamps does not retime media.
- There is no prior public release. See the [candidate notes](docs/RELEASE_NOTES_v0.1.0.md).
