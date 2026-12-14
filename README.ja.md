# CueSpindle

**Precision Timeline & Frame Retiming Toolkit**

[比較デモを開く](https://zakuzakuro22-boop.github.io/CueSpindle/) · [v0.1.0 ソース一式（ZIP）](https://github.com/zakuzakuro22-boop/CueSpindle/archive/refs/tags/v0.1.0.zip)

[English](README.md) ・ [API仕様](docs/API.ja.md) ・ [検証結果](docs/VALIDATION.md) ・ [変更履歴](CHANGELOG.md) ・ [安全な報告方法](SECURITY.md)

120 fpsで1フレームだけ見せた演出を24 fpsに変換すると、両端が同じ11番に丸められ、演出が消えることがあります。CueSpindleは1フレーム分の表示を確保し、その結果、映像と音声・字幕の開始が何ミリ秒ずれたかを示します。

**v0.1.0**　 CueSpindle独自のコードと文書には[MITライセンス](LICENSE)を適用しています。同梱するライブラリの条件は[第三者表記](THIRD_PARTY_NOTICES.md)を参照してください。npmでは配布していません。上記のZIPを展開してから次の手順に進んでください。

## 最初の起動

**Node.js 22以上とnpm**を用意し、package.jsonのあるフォルダーで次のコマンドを実行します。PowerShellでnpmが実行ポリシーにより止まる場合は、`npm` を `npm.cmd` に置き換えてください。ネット接続は依存取得時に必要です。esbuildが使うOS別のオプション依存は有効にします。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm test
npm run test:readme
```

自動テスト34件と日英READMEの例が両方成功すれば準備完了です。ブラウザーで `demo/index.html` を開き、変換先を24から120 fpsに切り替えて同期差を比べてください。「API 入出力」で元データと結果を確認できます。新規取得直後のソースにビルド済みのdistは含まれません。`npm run build:pages` ではオフライン確認用の静的サイトが `_site/` に生成されます。外部には送信しません。

## サンプルを実行する

次をプロジェクト直下のpackage.jsonと同じ場所に `example.mjs` として保存し、`node example.mjs` を実行してください。パッケージ名はこのプロジェクト自身を参照します。行末コメントと同じ5行を確認できます。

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

印は [11, 12) に残り、開始時刻のずれは約8.33ミリ秒から41.67ミリ秒に変わります。戻り値のokは全トラックを配置できたかを示し、trueでも警告はあり得ます。失敗したトラックには部分的な結果を残しません。

|配置の方針|使いどころ|
|---|---|
|layered（既定）|音声やアニメーションの重複を許し、衝突を報告する|
|exclusive|字幕間の空白を最低1フレーム残し、重複を拒否する|
|cuts|隣り合うカットが連続することを要求し、出力境界を共有する|

23.976、29.97、59.94 fpsは順に24000/1001、30000/1001、60000/1001を表します。十進数29.97を厳密に指定するには `"2997/100"` を使います。計算済みの `0.1 + 0.2` は `0.3` と区別され、わずかな差も空白として検出されます。境界の一致が必要なら `"3/10"` や `"0.3"` を渡し、別FPSへの再出力にも元の時刻を使ってください。

## 他のプロジェクトに組み込む

先にソースをビルドします。ソースのフォルダー名が `CueSpindle` なら、同じ親フォルダーにある別のnpmプロジェクトで `npm install --ignore-scripts ../CueSpindle` を実行し、上の例を利用側でも試せます。フォルダー名は実際のパスに合わせてください。ローカル参照のため、元のフォルダーを残します。

- JavaScriptはES Modulesです。TypeScriptは `.mts` または `"type": "module"` のプロジェクトにし、ES2022とNodeNextを指定します。[型付きの利用例](tests/consumer.ts)も参照してください。
- ブラウザーでは通常のscriptタグで `dist/cuespindle.global.js` を先に読み込み、`CueSpindle.framesToSeconds(30000, 29.97)` のように呼びます。単体変換のbigintはJSON保存前に文字列化します。タイムラインの結果はそのままJSONにできます。
- 対象は固定FPSの時刻情報です。動画や音声の内容解析、フレーム補間、音声の再サンプリング、可変FPS解析、SMPTE表示は行いません。同期差を比較する境界はラベルで指定します。

[開発参加ガイド](CONTRIBUTING.md) ・ [第三者表記](THIRD_PARTY_NOTICES.md) ・ [初回リリースノート](docs/RELEASE_NOTES_v0.1.0.md) ・ [開発計画](docs/ROADMAP.md)
