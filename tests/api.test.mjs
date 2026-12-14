import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeFps,
  secondsToFrames,
  framesToSeconds,
  convertFrame,
  convertTimeline,
} from 'framesync-engine'

test('broadcast labels use the exact 1001 divisor and literal ratios win', () => {
  for (const [label, n] of [
    [23.976, 24000],
    [29.97, 30000],
    [59.94, 60000],
  ]) {
    assert.equal(normalizeFps(label), n + '/1001')
    assert.equal(normalizeFps(label + '00'), n + '/1001')
    assert.equal(framesToSeconds(n, label), '1001')
    assert.equal(secondsToFrames(1001, label), BigInt(n))
  }
  assert.equal(normalizeFps('2997/100'), '2997/100')
  assert.equal(normalizeFps('25.000'), '25')
  assert.equal(secondsToFrames(29.97, 100), 2997n)
})

test('exact decimals, scientific notation and signed fractions', () => {
  assert.equal(secondsToFrames('0.000000000000000001', '1000000000000000000'), 1n)
  assert.equal(secondsToFrames(1e-9, 1000000000), 1n)
  assert.equal(secondsToFrames('-1/3', 24), -8n)
  assert.equal(framesToSeconds(8, 24), '1/3')
  assert.equal(secondsToFrames('+.5', 1), 1n)
  assert.equal(secondsToFrames('0.4999999999999999999', 1), 0n)
})

test('signed rounding including ties and exact boundaries', () => {
  for (const [n, floor, ceil, nearest] of [
    [1.5, 1, 2, 2],
    [-1.5, -2, -1, -2],
    [-0.1, -1, 0, 0],
    [3, 3, 3, 3],
  ]) {
    assert.equal(secondsToFrames(n, 1, 'nearest'), BigInt(nearest))
    assert.equal(secondsToFrames(n, 1, 'floor'), BigInt(floor))
    assert.equal(secondsToFrames(n, 1, 'ceil'), BigInt(ceil))
  }
  assert.equal(convertFrame(1, 60, 30, 'floor'), 0n)
  assert.equal(convertFrame(-1, 60, 30), -1n)
})

test('24 hours, long fractional rates and integers beyond 2^53', () => {
  assert.equal(secondsToFrames(86400, 29.97), 2589411n)
  assert.equal(secondsToFrames(86400, 59.94), 5178821n)
  const n = 9007199254740993123456789n
  for (const rate of [23.976, 29.97, 59.94, 25, 120, '123/7']) {
    assert.equal(secondsToFrames(framesToSeconds(n, rate), rate), n)
  }
  assert.equal(convertFrame(n, 29.97, 59.94), 2n * n)
})

test('integer reference formula for 5,000 exact cross-rate conversions', () => {
  for (let i = 0n; i < 5000n; i++) {
    const f = i * 91234567n
    const expected = (f * 25n * 1001n + 12000n) / 24000n
    assert.equal(convertFrame(f, 23.976, 25), expected)
  }
})

test('reject malformed and unsafe numeric inputs', () => {
  for (const x of [
    NaN,
    Infinity,
    'NaN',
    false,
    [],
    {},
    null,
    undefined,
    '',
    '1/0',
    '1/-2',
    '0x1',
    '1e1001',
    '9'.repeat(2049),
    9007199254740992,
  ])
    assert.throws(() => secondsToFrames(x, 24))
  for (const x of [0, -1, '-2/3', '1e-2001', null, {}, 'bad']) assert.throws(() => normalizeFps(x))
  assert.throws(() => framesToSeconds('1/2', 30))
  assert.throws(() => secondsToFrames('1', 30, 'trunc'))
})

const cue = (id, start, end, sync) => ({ id, start, end, ...(sync && { sync }) })
const track = (events, mode = 'layered', id = 'V', kind = 'video') => ({ id, kind, mode, events })
const run = (tracks, extra = {}) => convertTimeline({ sourceFps: 60, targetFps: 30, tracks, ...extra })
const codes = (r) => r.diagnostics.map((d) => d.code)
const spans = (r) => r.tracks[0].events.map((e) => [e.startFrame, e.endFrame])

test('source frame conversion, sorting, JSON and immutability', () => {
  const a = Object.freeze({ id: 'one', startFrame: 0n, endFrame: 60n })
  const events = Object.freeze([cue('two', 1, 2), a])
  const r = run([track(events, 'cuts')])
  assert.deepEqual(spans(r), [
    ['0', '30'],
    ['30', '60'],
  ])
  assert.deepEqual(JSON.parse(JSON.stringify(r)), r)
  assert.equal(events[0].id, 'two')
  assert.equal(r.maxErrorMs, '0')
  assert.equal(r.tracks[0].events[0].sourceEnd, '1')
  assert.equal(r.ok, true)
})

test('sub-nanosecond events survive at six frame rates and at the right edge', () => {
  for (const targetFps of [23.976, 24, 29.97, 30, 59.94, 120]) {
    const r = run([track([cue('a', '0.123', '0.123000000000000000001')])], { targetFps })
    const [a, b] = spans(r)[0]
    assert.equal(BigInt(b) - BigInt(a), 1n)
    assert.ok(codes(r).includes('SHORT_EVENT'))
  }
  const r = run([track([cue('edge', '.999', 1)])], { frameCount: 30 })
  assert.deepEqual(spans(r), [['29', '30']])
  assert.ok(codes(r).includes('BOUNDARY_MOVED'))
  assert.equal(r.tracks[0].events[0].startErrorMs, '-97/3')
})

test('intentional gap preserved in exclusive mode and refused in cuts mode', () => {
  const events = [cue('a', 0, '.2'), cue('b', '.8', 1)]
  assert.deepEqual(spans(run([track(events, 'exclusive')])), [
    ['0', '6'],
    ['24', '30'],
  ])
  const result = run([track(events, 'cuts')])
  assert.deepEqual(codes(result), ['CUT_GAP'])
  assert.deepEqual(spans(result), [])
})

test('cuts allocate available budget globally, preserving adjacency', () => {
  const r = run([track([cue('b', '.001', '.002'), cue('a', 0, '.001'), cue('c', '.002', '.1')], 'cuts')])
  assert.deepEqual(spans(r), [
    ['0', '1'],
    ['1', '2'],
    ['2', '3'],
  ])
  assert.equal(r.ok, true)
})

test('impossible fixed cuts produce an atomic error without extending duration', () => {
  const r = run([track([cue('a', 0, '.02'), cue('b', '.02', '.04'), cue('c', '.04', '1/15')], 'cuts')], {
    frameCount: 2,
  })
  assert.deepEqual(r.diagnostics, [
    {
      code: 'INSUFFICIENT_FRAMES',
      severity: 'error',
      track: 'V',
      requiredFrames: '3',
      availableFrames: '2',
    },
  ])
  assert.deepEqual(spans(r), [])
  assert.equal(r.maxErrorMs, null)
  assert.equal(r.ok, false)
})

test('even a tiny gap requires capacity in exclusive mode', () => {
  const r = run([track([cue('a', 0, '.02'), cue('b', '.021', '.06')], 'exclusive')])
  assert.equal(r.diagnostics[0].requiredFrames, '3')
  assert.equal(r.diagnostics[0].availableFrames, '2')
})

test('layer overlap, duplicates in time and nested intervals survive with warnings', () => {
  const events = [cue('a', 0, 5), cue('b', 0, 5), cue('c', 1, 2), cue('d', 3, 4)]
  const r = run([track(events)])
  assert.equal(r.ok, true)
  assert.equal(spans(r).length, 4)
  assert.equal(codes(r).filter((c) => c === 'SOURCE_OVERLAP').length, 3)
  assert.equal(codes(r).filter((c) => c === 'TARGET_OVERLAP').length, 3)
  for (const mode of ['exclusive', 'cuts']) assert.equal(run([track(events, mode)]).ok, false)
})

test('quantization can create new overlap on layered tracks', () => {
  const r = run([track([cue('a', 0, '.001'), cue('b', '.002', '.003')])])
  assert.ok(!codes(r).includes('SOURCE_OVERLAP'))
  assert.ok(codes(r).includes('TARGET_OVERLAP'))
})

test('negative or late cues fail their track without discarding valid neighbors on other tracks', () => {
  for (const event of [cue('x', -1, 0), cue('x', 0, '1.00000001'), cue('x', 1, 2)]) {
    const r = run([track([event]), track([cue('x', 0, 1)], 'exclusive', 'A', 'audio')], {
      frameCount: 30,
    })
    assert.deepEqual(codes(r), ['OUT_OF_RANGE'])
    assert.equal(r.tracks[0].events.length, 0)
    assert.equal(r.tracks[1].events.length, 1)
    assert.equal(r.ok, false)
  }
  assert.equal(run([track([cue('x', 0, 1)])], { frameCount: 0 }).ok, false)
})

test('tolerance is inclusive, compares exact errors, and drift can increase after rounding', () => {
  const r = run(
    [
      track([cue('v', '.016', 1, 'beat')]),
      track([cue('a', '.017', 1, 'beat')], 'layered', 'A', 'audio'),
      track([cue('s', '.016', 1, 'beat')], 'layered', 'S', 'subtitle'),
    ],
    { toleranceMs: 1 },
  )
  assert.equal(r.sync[0].sourceSpreadMs, '1')
  assert.equal(r.sync[0].targetSpreadMs, '100/3')
  assert.ok(codes(r).includes('TARGET_DRIFT'))
  assert.ok(!codes(r).includes('SOURCE_DRIFT'))
  assert.equal(r.maxErrorMs, '49/3')
  const v = run([track([cue('v', '.01', 1)])], { toleranceMs: '10' })
  assert.ok(!codes(v).includes('TIMING_ERROR'))
})

test('source drift is visible even if target boundaries now match', () => {
  const r = run([
    track([{ ...cue('v', 0, 1), syncEnd: 'line' }]),
    track([cue('s', '1.013', 2, 'line')], 'layered', 'S', 'subtitle'),
  ])
  assert.equal(r.sync[0].sourceSpreadMs, '13')
  assert.equal(r.sync[0].targetSpreadMs, '0')
  assert.ok(codes(r).includes('SOURCE_DRIFT'))
  assert.ok(!codes(r).includes('TARGET_DRIFT'))
})

test('reports incomplete and unpaired synchronization', () => {
  const r = run(
    [track([cue('v', 0, 2, 'x')]), track([cue('s', 0, 1, 'x'), cue('u', 0, 1, 'y')], 'layered', 'S')],
    { frameCount: 30 },
  )
  assert.equal(r.sync[0].targetSpreadMs, null)
  assert.ok(codes(r).includes('INCOMPLETE_SYNC'))
  assert.ok(codes(r).includes('UNPAIRED_SYNC'))
})

test('empty track and empty timeline have a defined result', () => {
  assert.equal(run([]).maxErrorMs, null)
  assert.equal(run([track([], 'cuts')]).ok, true)
})

test('bad schema and ambiguous units are rejected before use', () => {
  for (const a of [
    [track([cue('a', 0, 0)])],
    [track([cue('a', 2, 1)])],
    [track([cue('a', 0, 1), cue('a', 1, 2)])],
    [track([]), track([])],
    [track([{ ...cue('a', 0, 1), startFrame: 0 }])],
    [track([{ id: 'a', startFrame: 1 }])],
    [track([cue(' ', 0, 1)])],
    [track([], 'other')],
    [track([], 'cuts', 'x', 'music')],
    [track([{ ...cue('a', 0, 1), sync: '' }])],
  ])
    assert.throws(() => run(a))
  for (const o of [
    { toleranceMs: -1 },
    { frameCount: 1.5 },
    { frameCount: -1 },
    { tracks: {} },
    { toleranceMs: null },
  ])
    assert.throws(() => run([], o))
})

test('ten thousand consecutive 23.976 fps clips over 27 hours keep exact absolute boundaries', () => {
  const events = Array.from({ length: 10000 }, (_, i) => ({
    id: String(i),
    startFrame: i * 240,
    endFrame: (i + 1) * 240,
  }))
  const r = run([track(events, 'cuts')], { sourceFps: 23.976, targetFps: 29.97 })
  assert.ok(r.ok)
  assert.equal(r.maxErrorMs, '0')
  assert.equal(r.tracks[0].events.length, 10000)
  for (const [i, e] of r.tracks[0].events.entries()) {
    assert.equal(e.startFrame, String(i * 300))
    assert.equal(e.endFrame, String((i + 1) * 300))
  }
})

test('seeded interval sweep: legal budget or explicit failure, never partial output', () => {
  let seed = 17
  const random = () => (seed = (seed * 16807) % 2147483647)
  for (let i = 0; i < 400; i++) {
    const mode = i % 2 ? 'cuts' : 'exclusive'
    const events = []
    let t = 0,
      needed = 0
    for (let j = 0; j < 12; j++) {
      const gap = mode === 'cuts' || !j ? 0 : random() % 3
      t += gap
      const end = t + 1 + (random() % 9)
      needed += 1 + (gap ? 1 : 0)
      events.push({ id: String(j), startFrame: t, endFrame: end })
      t = end
    }
    const targetFps = [12, 24, 30, 60, 120][i % 5]
    const r = run([track(events, mode)], { sourceFps: 120, targetFps })
    const cap = Math.ceil((t * targetFps) / 120)
    assert.equal(r.ok, needed <= cap)
    if (!r.ok) {
      assert.deepEqual(spans(r), [])
      continue
    }
    let last = 0
    for (const [k, x] of r.tracks[0].events.entries()) {
      assert.ok(+x.endFrame > +x.startFrame && +x.endFrame <= cap)
      if (k && events[k].startFrame > events[k - 1].endFrame) assert.ok(+x.startFrame > last)
      else assert.equal(+x.startFrame, last)
      last = +x.endFrame
    }
  }
})

test('decimal labels have bounded input and literal rates remain distinct', () => {
  assert.throws(() => normalizeFps('29.97' + '0'.repeat(5000)))
  assert.equal(normalizeFps('5994/100'), '2997/50')
  assert.equal(normalizeFps('23.9760'), '24000/1001')
})
test('a large prime denominator and a distant frame retain a one-frame edit', () => {
  const f = 2n ** 90n
  const r = run([track([{ id: 'late', startFrame: f, endFrame: f + 1n }], 'exclusive')], {
    sourceFps: '1000003/1001',
    targetFps: '1000003/1001',
    frameCount: f + 1n,
  })
  assert.equal(r.ok, true)
  assert.deepEqual(spans(r), [[String(f), String(f + 1n)]])
  assert.equal(r.maxErrorMs, '0')
})
test('very short events inside a one-frame space cannot erase each other', () => {
  const events = [cue('a', 0, '1e-10'), cue('b', '1e-10', '2e-10')]
  const r = run([track(events, 'cuts')])
  assert.deepEqual(codes(r), ['INSUFFICIENT_FRAMES'])
  const layered = run([track(events)])
  assert.equal(spans(layered).length, 2)
  assert.ok(codes(layered).includes('TARGET_OVERLAP'))
})
