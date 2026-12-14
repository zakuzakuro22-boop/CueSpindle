import assert from 'node:assert/strict'
import test from 'node:test'
import {
  normalizeFps,
  secondsToFrames,
  framesToSeconds,
  convertFrame,
  convertTimeline,
} from 'framesync-engine'

const timeline = (events) => ({
  sourceFps: 30,
  targetFps: 30,
  tracks: [{ id: 'v', kind: 'video', mode: 'cuts', events }],
})

test('decimal labels are canonical across leading zeros, sign and scientific input', () => {
  for (const [label, fps] of [
    ['+23.976', '24000/1001'],
    ['023.97600', '24000/1001'],
    ['2997e-2', '30000/1001'],
    ['+059.940E0', '60000/1001'],
  ]) {
    assert.equal(normalizeFps(label), fps)
    assert.equal(normalizeFps(label), normalizeFps(Number(label)))
  }
  assert.equal(normalizeFps('23976/1000'), '2997/125')
  assert.equal(normalizeFps('29.9700000000000001'), '299700000000000001/10000000000000000')
  assert.equal(normalizeFps('60000/1001'), '60000/1001')
  assert.equal(secondsToFrames('2.997e1', 100), 2997n)
})

test('adjacent exact decimals remain contiguous without hiding real tiny gaps', () => {
  const first = { id: 'A', start: 0, end: '3/10' }
  const last = { id: 'B', start: '0.3', end: 1 }
  const result = convertTimeline(timeline([first, last]))
  assert.equal(result.ok, true)
  assert.equal(result.tracks[0].events[0].endFrame, '9')
  for (const start of ['0.30000000000000000001', 0.1 + 0.2]) {
    const r = convertTimeline(timeline([first, { ...last, start }]))
    assert.equal(r.diagnostics[0].code, 'CUT_GAP')
  }
  assert.equal(secondsToFrames('0.3', 30, 'ceil'), 9n)
  assert.equal(secondsToFrames(0.1 + 0.2, 30, 'ceil'), 10n)
})

test('no accidental float conversion near a half, through zero or at extreme exponents', () => {
  for (const sign of [1n, -1n]) {
    const base = (1n << 160n) + 41n,
      scale = 10n ** 80n
    for (const offset of [-1n, 0n, 1n]) {
      const num = sign * (base * scale + scale / 2n + offset)
      assert.equal(secondsToFrames(num + '/' + scale, 1), sign * (base + (offset < 0n ? 0n : 1n)))
    }
  }
  assert.equal(secondsToFrames(Number.MIN_VALUE, 24, 'ceil'), 1n)
  assert.equal(secondsToFrames(-Number.MIN_VALUE, 24, 'floor'), -1n)
  assert.equal(secondsToFrames('1e-1000', '1e1000'), 1n)
  assert.equal(secondsToFrames('-0.0', 24), 0n)
})

test('all directed pairs over eight rates, signed positions, three rounding modes', () => {
  const rates = [
    [24000n, 1001n],
    [24n, 1n],
    [25n, 1n],
    [30000n, 1001n],
    [30n, 1n],
    [50n, 1n],
    [60000n, 1001n],
    [120n, 1n],
  ]
  for (const [p, q] of rates)
    for (const [r, s] of rates) {
      for (const f of [-(2n ** 90n), -5n, -1n, 0n, 1n, 5n, 2n ** 90n + 37n]) {
        const exact = f * q * r,
          divisor = p * s
        for (const mode of ['floor', 'ceil', 'nearest']) {
          const y = convertFrame(f, p + '/' + q, r + '/' + s, mode)
          const residual = y * divisor - exact
          if (mode === 'floor') assert.ok(-divisor < residual && residual <= 0n)
          if (mode === 'ceil') assert.ok(0n <= residual && residual < divisor)
          if (mode === 'nearest') {
            assert.ok(2n * residual >= -divisor && 2n * residual <= divisor)
            if (2n * residual === divisor || 2n * residual === -divisor) assert.ok(residual * exact > 0n)
          }
        }
      }
    }
})

test('more than a week of adjacent non-integral target cuts has no accumulated error', () => {
  const events = Array.from({ length: 20000 }, (_, i) => ({
    id: String(i),
    startFrame: i * 1001,
    endFrame: (i + 1) * 1001,
  }))
  const r = convertTimeline({ ...timeline(events), sourceFps: 23.976, targetFps: 25, toleranceMs: 20 })
  assert.equal(r.ok, true)
  assert.equal(r.diagnostics.length, 0)
  const output = r.tracks[0].events
  assert.equal(output.length, events.length)
  for (const [i, x] of output.entries()) {
    const exact = BigInt(i + 1) * 1001n * 1001n * 25n
    assert.equal(BigInt(x.endFrame), (exact + 12000n) / 24000n)
    assert.equal(x.startFrame, i ? output[i - 1].endFrame : '0')
    if (i % 1000 === 0) assert.equal(secondsToFrames(x.sourceEnd, 23.976), BigInt((i + 1) * 1001))
  }
})

test('unexpected object shapes are rejected even if they have named properties', () => {
  const e = { id: 'e', start: 0, end: 1 },
    t = timeline([e])
  for (const input of [
    null,
    Object.assign([], t),
    { ...t, tracks: [null] },
    { ...t, tracks: [Object.assign([], t.tracks[0])] },
    timeline([null]),
    timeline([Object.assign([], e)]),
    timeline(Array(1)),
  ])
    assert.throws(() => convertTimeline(input), TypeError)
  for (const n of ['1 1/2', 'NaN', '0/0', 'e+1', '+', '3.14.15', '1/0.1', '1e99999'])
    assert.throws(() => secondsToFrames(n, 25))
})

test('same track ids and sync labels cannot shadow object methods', () => {
  const t = timeline([
    { id: '__proto__', start: 0, end: 1, sync: 'constructor' },
    { id: 'toString', start: 1, end: 2, sync: 'constructor' },
  ])
  t.tracks[0].id = '__proto__'
  const r = convertTimeline(t)
  assert.equal(r.sync[0].targetSpreadMs, '1000')
  assert.equal(r.tracks[0].events[0].id, '__proto__')
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r)
})

test('boundary that exceeds the final frame by a fraction of a nanosecond is rejected', () => {
  const exact = { id: 'x', start: '1/1000000000', end: '1' }
  const input = { ...timeline([exact]), frameCount: 30 }
  assert.equal(convertTimeline(input).ok, true)
  const result = convertTimeline({
    ...timeline([{ ...exact, end: '1.00000000000000000000001' }]),
    frameCount: 30,
  })
  assert.equal(result.diagnostics[0].code, 'OUT_OF_RANGE')
  assert.equal(result.tracks[0].events.length, 0)
})

test('sub-frame tolerance compares rational values rather than rounded text', () => {
  const cue = { id: 'x', start: '1/30', end: '1/15' }
  const input = { ...timeline([cue]), targetFps: 25 }
  const limit = convertTimeline({ ...input, toleranceMs: '40/3' })
  assert.equal(limit.maxErrorMs, '40/3')
  assert.deepEqual(
    limit.diagnostics.map((d) => d.code),
    ['SHORT_EVENT'],
  )
  assert.deepEqual(
    convertTimeline({ ...input, toleranceMs: '13.33333333333333333333' }).diagnostics.map((d) => d.code),
    ['SHORT_EVENT', 'TIMING_ERROR'],
  )
})
