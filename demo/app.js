'use strict'
const $ = (id) => document.getElementById(id)
const rates = [12, 15, 23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 120]
for (const rate of rates) {
  for (const id of ['from', 'to']) $(id).add(new Option(rate, rate))
}
const makeCue = (id, startFrame, endFrame, sync) => ({ id, startFrame, endFrame, sync })
const track = (id, kind, mode, events) => ({ id, kind, mode, events })
const scenes = {
  cut: {
    note: '元の映像で1フレームの印を挟み、次のカット・音・字幕の開始位置を比べます。',
    tracks: [
      track('映像', 'video', 'cuts', [
        makeCue('A', 0, 54),
        makeCue('印', 54, 55),
        makeCue('B', 55, 120, 'cue'),
      ]),
      track('音声', 'audio', 'layered', [makeCue('音', 55, 98, 'cue')]),
      track('字幕', 'subtitle', 'exclusive', [makeCue('字幕', 56, 110, 'cue')]),
    ],
  },
  gap: {
    note: '2つの字幕の間にある短い空白を最低1フレーム残します。',
    tracks: [
      track('映像', 'video', 'cuts', [makeCue('A', 0, 60), makeCue('B', 60, 120, 'cue')]),
      track('字幕', 'subtitle', 'exclusive', [makeCue('前半', 8, 59), makeCue('後半', 60, 115, 'cue')]),
    ],
  },
  overlap: {
    note: '音声は重ねられます。重なり禁止の字幕では同じ配置をエラーとして扱います。',
    tracks: ['音声', '字幕'].map((id, i) =>
      track(id, i ? 'subtitle' : 'audio', i ? 'exclusive' : 'layered', [
        makeCue('A', 8, 72),
        makeCue('B', 48, 112),
      ]),
    ),
  },
  budget: {
    note: '10フレーム分に3カットを配置。元が120 fpsなら変換先を60 fpsにすると収まります。',
    tracks: [
      track('映像', 'video', 'cuts', [makeCue('A', 0, 4), makeCue('印', 4, 5), makeCue('B', 5, 10)]),
    ],
  },
  range: {
    note: '出力の上限は20フレーム。範囲を超えるトラックは停止します。',
    frameCount: 20,
    tracks: [
      track('映像', 'video', 'cuts', [makeCue('A', 0, 80)]),
      track('字幕', 'subtitle', 'exclusive', [makeCue('字幕', 76, 120)]),
    ],
  },
}
const meanings = {
  SHORT_EVENT: '変換先の1フレーム未満の区間を保持しました。',
  BOUNDARY_MOVED: '区間や空白を守るため、個別丸めから境界を移動しました。',
  TIMING_ERROR: '境界の誤差が許容値を超えています。',
  SOURCE_OVERLAP: '変換前に区間が重なっています。',
  TARGET_OVERLAP: '変換後に区間が重なっています。',
  TARGET_DRIFT: '変換後の同期ずれが許容値を超えています。',
  SOURCE_DRIFT: '変換前に許容値を超える同期ずれがあります。',
  OUT_OF_RANGE: '指定した出力の範囲を超えています。',
  INSUFFICIENT_FRAMES: 'カットと空白を保持する枠が足りません。',
  CUT_GAP: '連続カットに空白があります。',
  UNPAIRED_SYNC: '対応する同期位置がありません。',
  INCOMPLETE_SYNC: '同期先の変換が停止しました。',
}
function el(tag, text, cls) {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (cls) node.className = cls
  return node
}
// Only the visualization converts small, synthetic results to floating point.
function ms(raw) {
  if (raw == null) return '—'
  const [n, d = 1] = raw.split('/')
  return (n / d).toFixed(2) + ' ms'
}
function plot(tracks, total, title, subtitle) {
  const heading = el('div', title, 'heading')
  heading.append(el('span', subtitle))
  const ruler = el('div', undefined, 'ruler')
  const step = Math.max(1, Math.ceil(total / 6))
  for (let i = 0; i <= total; i += step) {
    const tick = el('span', i, 'tick')
    tick.style.left = (i / total) * 100 + '%'
    ruler.append(tick)
  }
  $('lanes').append(heading, ruler)
  for (const t of tracks) {
    const line = el('div', undefined, 'lane')
    line.append(el('span', t.id))
    if (!t.ok) line.append(el('div', '変換停止 · 診断結果を確認', 'failed'))
    else {
      const row = el('div', undefined, 'track')
      row.style.setProperty('--step', 100 / total + '%')
      const split = $('scene').value === 'overlap'
      if (split) row.style.height = '53px'
      t.events.forEach(({ id, startFrame, endFrame }, i) => {
        const length = endFrame - startFrame
        const bar = el(
          'span',
          length / total > 0.095 ? id : '',
          length
            ? 'bar ' + t.kind + (id === '印' ? ' short' : t.kind === 'video' && id === 'B' ? ' alt' : '')
            : 'missing',
        )
        bar.title = id + '  [' + startFrame + ', ' + endFrame + ')'
        bar.style.left = (100 * startFrame) / total + '%'
        bar.style.width = (100 * length) / total + '%'
        if (length) {
          bar.style.top = split ? i * 26 + 'px' : '0'
          bar.style.height = split ? '26px' : '100%'
        }
        row.append(bar)
      })
      line.append(row)
    }
    $('lanes').append(line)
  }
}
function render() {
  const scene = scenes[$('scene').value]
  const { tracks, frameCount } = scene
  const sourceFps = $('from').value,
    targetFps = $('to').value,
    toleranceMs = Number($('threshold').value)
  const input = { sourceFps, targetFps, tracks, frameCount, toleranceMs }
  const r = FrameSync.convertTimeline(input)
  const frame = (x) => Number(FrameSync.convertFrame(x, sourceFps, targetFps))
  const simple = tracks.map((t) => ({
    ...t,
    ok: true,
    events: t.events.map((e) => ({
      id: e.id,
      startFrame: frame(e.startFrame),
      endFrame: frame(e.endFrame),
    })),
  }))
  const raw = simple.flatMap((t) => t.events),
    kept = r.tracks.flatMap((t) => t.events)
  const lost = raw.filter((x) => x.startFrame === x.endFrame).length
  const total = Math.max(1, frameCount ?? 0, ...[...raw, ...kept].map((x) => Number(x.endFrame)))
  $('limit').textContent = toleranceMs + ' ms'
  $('exact').textContent = r.sourceFps + ' → ' + r.targetFps
  $('description').textContent = scene.note
  $('count').textContent = total + ' frames' + (frameCount ? ' · 上限 ' + frameCount : '')
  $('lost').textContent = lost + ' 件'
  $('kept').textContent = kept.length + ' / ' + raw.length
  $('peak').textContent = ms(r.maxErrorMs)
  $('lanes').replaceChildren()
  plot(simple, total, '個別に四捨五入', lost ? lost + ' 件が消失' : '消失なし')
  plot(r.tracks, total, 'FrameSync Engine', r.ok ? '全区間を保持' : '一部または全体を停止')
  const group = r.sync[0]
  $('sync').classList.toggle('bad', !r.ok || r.diagnostics.some((x) => x.code === 'TARGET_DRIFT'))
  $('sync').textContent = group
    ? '開始のずれ　' + ms(group.sourceSpreadMs) + ' → ' + ms(group.targetSpreadMs)
    : r.ok
      ? 'すべての区間が収まりました。'
      : 'エラーのあるトラックは出力していません。'
  $('status').classList.toggle('bad', !r.ok)
  $('status').textContent = (r.ok ? '変換完了' : '要確認') + ' · ' + r.diagnostics.length + ' 件'
  $('issues').replaceChildren()
  for (const d of r.diagnostics) {
    const issue = el('div', undefined, 'issue')
    const detail = [
      d.track,
      d.ids?.join(' / '),
      meanings[d.code],
      d.ms && ms(d.ms),
      d.requiredFrames && '必要 ' + d.requiredFrames + ' / 利用可能 ' + d.availableFrames,
    ].filter(Boolean)
    issue.append(el('b', d.code), el('span', detail.join(' · ')))
    $('issues').append(issue)
  }
  if (!r.diagnostics.length) $('issues').textContent = '警告やエラーはありません。'
  $('times').replaceChildren()
  for (const t of r.tracks)
    for (const e of t.events) {
      const row = el('tr')
      for (const value of [
        t.id + ' ' + e.id,
        '[' + e.sourceStart + ', ' + e.sourceEnd + ')',
        '[' + e.startFrame + ', ' + e.endFrame + ')',
        ms(e.startErrorMs),
        ms(e.endErrorMs),
      ])
        row.append(el('td', value))
      $('times').append(row)
    }
  $('data').textContent = JSON.stringify({ input, result: r }, null, 2)
}
function defaults() {
  $('from').value = '120'
  $('to').value = '24'
  $('threshold').value = '20'
  render()
}
$('reset').onclick = () => {
  $('scene').value = 'cut'
  defaults()
}
$('scene').onchange = defaults
for (const id of ['from', 'to', 'threshold']) $(id).oninput = render
defaults()
