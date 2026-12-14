import Fraction from 'fraction.js'
import { type Scalar, rate, rational, integer, round } from './time.js'
export {
  type Scalar,
  type Rounding,
  secondsToFrames,
  framesToSeconds,
  convertFrame,
  normalizeFps,
} from './time.js'

export type TrackMode = 'layered' | 'exclusive' | 'cuts'
export type Kind = 'subtitle' | 'audio' | 'video' | 'event'
export type Cue = {
  id: string
  /** Shared labels link only the boundaries meant to coincide. */
  sync?: string
  syncEnd?: string
} & (
  | { start: Scalar; end: Scalar; startFrame?: never; endFrame?: never }
  | { startFrame: Scalar; endFrame: Scalar; start?: never; end?: never }
)
export interface Track {
  id: string
  kind: Kind
  mode?: TrackMode
  events: readonly Cue[]
}
export interface Timeline {
  sourceFps: Scalar
  targetFps: Scalar
  frameCount?: Scalar
  toleranceMs?: Scalar
  tracks: readonly Track[]
}
export type Code =
  | 'OUT_OF_RANGE'
  | 'SOURCE_OVERLAP'
  | 'TARGET_OVERLAP'
  | 'CUT_GAP'
  | 'INSUFFICIENT_FRAMES'
  | 'SHORT_EVENT'
  | 'BOUNDARY_MOVED'
  | 'TIMING_ERROR'
  | 'SOURCE_DRIFT'
  | 'TARGET_DRIFT'
  | 'UNPAIRED_SYNC'
  | 'INCOMPLETE_SYNC'
export interface Diagnostic {
  code: Code
  severity: 'error' | 'warning'
  track?: string
  ids?: string[]
  sync?: string
  requiredFrames?: string
  availableFrames?: string
  /** Absolute maximum boundary error or spread, in exact milliseconds. */
  ms?: string
}
export interface Placed {
  id: string
  startFrame: string
  endFrame: string
  sourceStart: string
  sourceEnd: string
  startErrorMs: string
  endErrorMs: string
}
export interface TrackResult {
  id: string
  kind: Kind
  mode: TrackMode
  ok: boolean
  events: Placed[]
}
export interface SyncReport {
  label: string
  members: { track: string; id: string; edge: 'start' | 'end' }[]
  sourceSpreadMs: string
  targetSpreadMs: string | null
}
export interface Result {
  ok: boolean
  sourceFps: string
  targetFps: string
  tracks: TrackResult[]
  sync: SyncReport[]
  diagnostics: Diagnostic[]
  maxErrorMs: string | null
}

interface Item {
  cue: Cue
  a: Fraction // exact positions in target frames
  b: Fraction
  left?: bigint
  right?: bigint
}
interface Anchor {
  item: Item
  track: string
  edge: 'start' | 'end'
}

// Reject malformed JS/JSON at the API boundary instead of accepting arrays
// with attached properties or leaking a native property-access error.
function record(value: unknown, where: string) {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    throw new TypeError('Expected an object for ' + where)
}
function name(id: unknown): asserts id is string {
  if (typeof id !== 'string' || !id.trim()) throw new TypeError('Expected a non-empty identifier')
}
function unique(ids: Set<string>, id: string) {
  name(id)
  if (ids.has(id)) throw new RangeError('Duplicate id: ' + id)
  ids.add(id)
}

function parse(cue: Cue, source: Fraction, target: Fraction): Item {
  const frames = 'startFrame' in cue || 'endFrame' in cue
  if (frames && ('start' in cue || 'end' in cue)) throw new TypeError('Mixed units')
  const a = frames ? new Fraction(integer(cue.startFrame!)).div(source) : rational(cue.start)
  const b = frames ? new Fraction(integer(cue.endFrame!)).div(source) : rational(cue.end)
  if (!a.lt(b)) throw new RangeError('Expected start < end: ' + cue.id)
  return { cue, a: a.mul(target), b: b.mul(target) }
}

// Reserve one frame for each future cue and each intentional gap. When the
// budget is tight, place earlier boundaries first, within the feasible range.
function allocate(items: Item[], mode: TrackMode, track: string, diagnostics: Diagnostic[]) {
  if (!items.length) return
  if (mode === 'layered') {
    for (const item of items) {
      item.left = round(item.a)
      item.right = round(item.b)
      if (item.right === item.left) {
        item.left = round(item.a, 'floor')
        item.right = item.left + 1n
      }
    }
    return
  }

  const first = items[0]!,
    last = items[items.length - 1]!
  const lower = round(first.a, 'floor'),
    upper = round(last.b, 'ceil')
  const edges = [first.a]
  for (const item of items) {
    if (!edges[edges.length - 1]!.equals(item.a)) edges.push(item.a)
    edges.push(item.b)
  }
  const required = BigInt(edges.length - 1)
  if (required > upper - lower) {
    diagnostics.push({
      track,
      severity: 'error',
      code: 'INSUFFICIENT_FRAMES',
      requiredFrames: String(required),
      availableFrames: String(upper - lower),
    })
    return
  }
  let min = lower
  const positions = edges.map((edge, i) => {
    const max = upper - required + BigInt(i)
    const ideal = round(edge)
    const x = ideal < min ? min : ideal > max ? max : ideal
    min = x + 1n
    return x
  })
  let cursor = 0
  for (const item of items) {
    if (!edges[cursor]!.equals(item.a)) cursor++
    item.left = positions[cursor]!
    item.right = positions[++cursor]!
  }
}

function spread(values: Fraction[]): Fraction {
  let low = values[0]!,
    high = low
  for (const x of values) {
    if (x.lt(low)) low = x
    if (x.gt(high)) high = x
  }
  return high.sub(low)
}

/** Convert half-open intervals. Impossible tracks have no partial output. */
export function convertTimeline(input: Timeline): Result {
  record(input, 'timeline')
  const source = rate(input.sourceFps),
    target = rate(input.targetFps)
  const limit = input.frameCount === undefined ? undefined : integer(input.frameCount)
  const tolerance = rational(input.toleranceMs === undefined ? 10 : input.toleranceMs)
  if ((limit !== undefined && limit < 0n) || tolerance.lt(0))
    throw new RangeError('Negative limit or tolerance')
  if (!Array.isArray(input.tracks)) throw new TypeError('Expected tracks array')
  const diagnostics: Diagnostic[] = [],
    tracks: TrackResult[] = [],
    sync: SyncReport[] = []
  const groups = new Map<string, Anchor[]>(),
    trackIds = new Set<string>()
  const ms = (x: Fraction) => x.mul(1000n).div(target)
  let maximum: Fraction | undefined

  for (const t of input.tracks as readonly Track[]) {
    record(t, 'track')
    const track = t.id,
      mode = t.mode === undefined ? 'layered' : t.mode
    unique(trackIds, track)
    if (
      !['video', 'audio', 'subtitle', 'event'].includes(t.kind) ||
      !['layered', 'cuts', 'exclusive'].includes(mode) ||
      !Array.isArray(t.events)
    )
      throw new TypeError('Invalid track: ' + track)
    const seen = new Set<string>()
    const items = Array.from(t.events as readonly Cue[], (cue) => {
      record(cue, 'event')
      unique(seen, cue.id)
      const item = parse(cue, source, target)
      for (const edge of ['start', 'end'] as const) {
        const key = edge === 'start' ? cue.sync : cue.syncEnd
        if (key === undefined) continue
        name(key)
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key)!.push({ item, edge, track })
      }
      return item
    }).sort((x, y) => x.a.compare(y.a))
    const start = diagnostics.length
    let furthest: Item | undefined
    for (const x of items) {
      if (x.a.lt(0) || (limit !== undefined && x.b.gt(limit)))
        diagnostics.push({ code: 'OUT_OF_RANGE', severity: 'error', track, ids: [x.cue.id] })
      if (furthest) {
        const ids = [furthest.cue.id, x.cue.id]
        if (x.a.lt(furthest.b))
          diagnostics.push({
            code: 'SOURCE_OVERLAP',
            severity: mode === 'layered' ? 'warning' : 'error',
            track,
            ids,
          })
        if (mode === 'cuts' && x.a.gt(furthest.b))
          diagnostics.push({ code: 'CUT_GAP', severity: 'error', track, ids })
      }
      if (!furthest || furthest.b.lt(x.b)) furthest = x
    }
    const failed = () => diagnostics.slice(start).some((d) => d.severity === 'error')
    if (!failed()) allocate(items, mode, track, diagnostics)
    const result: TrackResult = { id: track, kind: t.kind, mode, ok: !failed(), events: [] }
    tracks.push(result)
    if (!result.ok) continue

    let previous: Item | undefined
    for (const x of items) {
      const id = x.cue.id,
        left = x.left!,
        right = x.right!
      const a = ms(new Fraction(left).sub(x.a)),
        b = ms(new Fraction(right).sub(x.b))
      const peak = a.abs().gt(b.abs()) ? a.abs() : b.abs()
      if (!maximum || peak.gt(maximum)) maximum = peak
      if (x.b.sub(x.a).lt(1))
        diagnostics.push({ code: 'SHORT_EVENT', severity: 'warning', track, ids: [id] })
      if (left !== round(x.a) || right !== round(x.b))
        diagnostics.push({ code: 'BOUNDARY_MOVED', severity: 'warning', track, ids: [id] })
      if (peak.gt(tolerance))
        diagnostics.push({
          code: 'TIMING_ERROR',
          severity: 'warning',
          track,
          ids: [id],
          ms: peak.toFraction(),
        })
      result.events.push({
        id,
        startFrame: String(left),
        endFrame: String(right),
        sourceStart: x.a.div(target).toFraction(),
        sourceEnd: x.b.div(target).toFraction(),
        startErrorMs: a.toFraction(),
        endErrorMs: b.toFraction(),
      })
    }
    if (mode === 'layered') {
      // A short cue may snap back before another cue's rounded start.
      for (const x of items
        .slice()
        .sort((x, y) => (x.left! < y.left! ? -1 : x.left! > y.left! ? 1 : 0))) {
        if (previous && previous.right! > x.left!)
          diagnostics.push({
            code: 'TARGET_OVERLAP',
            severity: 'warning',
            track,
            ids: [previous.cue.id, x.cue.id],
          })
        if (!previous || previous.right! < x.right!) previous = x
      }
    }
  }

  for (const [label, group] of groups) {
    const before = ms(spread(group.map(({ item, edge }) => (edge === 'start' ? item.a : item.b))))
    const after = group.every((g) => g.item.left !== undefined)
      ? ms(
          spread(
            group.map(({ item, edge }) => new Fraction(edge === 'start' ? item.left! : item.right!)),
          ),
        )
      : null
    sync.push({
      label,
      members: group.map(({ item, edge, track }) => ({ track, edge, id: item.cue.id })),
      sourceSpreadMs: before.toFraction(),
      targetSpreadMs: after?.toFraction() ?? null,
    })
    if (group.length === 1) diagnostics.push({ code: 'UNPAIRED_SYNC', severity: 'warning', sync: label })
    if (before.gt(tolerance))
      diagnostics.push({
        code: 'SOURCE_DRIFT',
        severity: 'warning',
        sync: label,
        ms: before.toFraction(),
      })
    if (!after) diagnostics.push({ code: 'INCOMPLETE_SYNC', severity: 'warning', sync: label })
    else if (after.gt(tolerance))
      diagnostics.push({
        code: 'TARGET_DRIFT',
        severity: 'warning',
        sync: label,
        ms: after.toFraction(),
      })
  }
  return {
    ok: tracks.every((t) => t.ok),
    sourceFps: source.toFraction(),
    targetFps: target.toFraction(),
    tracks,
    sync,
    diagnostics,
    maxErrorMs: maximum?.toFraction() ?? null,
  }
}
