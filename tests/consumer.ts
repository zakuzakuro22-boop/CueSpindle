import {
  type Timeline,
  type Result,
  type Cue,
  secondsToFrames,
  framesToSeconds,
  convertTimeline,
} from 'framesync-engine'

const n: bigint = secondsToFrames('0.001', 59.94, 'ceil')
const t: string = framesToSeconds(n, 59.94)
const data: Timeline = {
  sourceFps: 59.94,
  targetFps: 24,
  tracks: [
    { id: 'titles', kind: 'subtitle', mode: 'exclusive', events: [{ id: 'caption', start: t, end: 2 }] },
  ],
}
const result: Result = convertTimeline(data)
// @ts-expect-error do not mix frames with seconds
const badCue: Cue = { id: 'a', start: 1, endFrame: 2 }
// @ts-expect-error unknown rounding policy
secondsToFrames(1, 25, 'approx')
