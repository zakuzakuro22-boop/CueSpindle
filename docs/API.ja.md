# FrameSync Engine 0.1.0　API仕様

[English](API.md) ・ [日本語README](../README.ja.md)

ES Modulesとブラウザーの `FrameSync` は同じ5関数を提供する。型定義は [time.ts](../src/time.ts) と [index.ts](../src/index.ts) から生成する。

## 時刻とフレームレート

- `Scalar` は文字列、bigint、number。整数、小数、指数表記、分数（例 `"-1/7"`、分母は正の整数）を受け付ける。文字列は前後空白を除いて最大2,048文字、指数の絶対値は最大1,000。numberはJavaScriptが出力する十進表記で扱う。既に失われた精度は復元できないため、精密な入力には文字列かbigintを使う。
- FPS指定に限り、23.976、29.97、59.94をそれぞれ24000/1001、30000/1001、60000/1001として扱う。先頭の0、プラス符号、指数表記も数値が等しければ同じ扱い（例 `+029.970` と `2997e-2`）。スラッシュで指定した分数は常に記載どおりの値を使う。十進数29.97そのものは `"2997/100"` と指定する。秒数にはこの読み替えを行わない。
- `0.1 + 0.2` をそのまま渡すと `0.30000000000000004` になり、30 fpsのceilでは10。文字列 `"3/10"` なら9。小さな時刻差は暗黙に無視しない。
- フレーム番号は整数。単体変換は負のオフセットにも対応。丸めモードは `nearest`（既定、ちょうど半分は絶対値が大きい側）、`floor`（負の無限大側）、`ceil`（正の無限大側）。
- 0始まりで開始を含み終了を含まない。[12, 14) の長さは2フレーム。映像のフレーム格子上に音声と字幕の時刻も投影して比較する。音声のリサンプリング、再生速度変更、ドロップフレームの表示番号変換は行わない。

|関数|戻り値|
|---|---|
|`normalizeFps(fps)`|約分したFPSの文字列|
|`secondsToFrames(seconds, fps, mode?)`|指定の丸めを行ったbigint|
|`framesToSeconds(frame, fps)`|秒の有理数文字列|
|`convertFrame(frame, sourceFps, targetFps, mode?)`|元フレーム × 変換先FPS ÷ 元FPSを最後に一度だけ丸めたbigint|
|`convertTimeline(input: Timeline)`|入力を変更せず、JSON保存できるResultを返す|

有理数が整数なら `"2"` のように返す。単体変換のbigintをJSONに入れる場合は明示的に文字列へ変換する。

## Timelineの入力

|フィールド|意味|
|---|---|
|`sourceFps` と `targetFps`|必須。正のScalar。フレーム指定の全イベントが元FPSを共有する。|
|`frameCount?`|変換先で利用可能な総フレーム数。0以上の整数。終了位置の上限であり、尺を引き伸ばす指定ではない。省略時は上限なし。|
|`toleranceMs?`|0以上の許容誤差。既定10ミリ秒。ちょうど等しい場合は警告なし。|
|`tracks`|Trackの配列。空も許容。|
|`Track`|タイムライン内で一意のid、kind、任意のmode、events配列。kindは video / audio / subtitle / event から選択。配置方法はmodeで決まる。|
|`Cue`|トラック内で一意のidと、秒単位のstart・end、または元フレームのstartFrame・endFrameのいずれか一組。同じイベントでの単位混在不可。終了は開始より後。|
|`sync?` と `syncEnd?`|それぞれ開始・終了に付ける同期ラベル。同時刻を意図する境界に同じ文字列を指定する。異なる種類のトラックや開始と終了の組み合わせも比較可能。|

IDとラベルは空白だけの文字列を不可とし、大文字・小文字を区別する。型やレートの誤り、IDの重複、不適切な単位、長さ0、逆向きの区間などはTypeErrorまたはRangeError。瞬間イベントは元の1フレームや音声1サンプル分など、正の長さを明示する。配置不能は例外の代わりに診断を返す。

## 配置方針

各境界を元の絶対時刻から厳密に求め、開始時刻順に安定ソートする。同じ入力を別FPSへ再変換する場合は元時刻を使い、丸め後の出力を繰り返し入力しない。

|mode|処理|
|---|---|
|layered（既定）|重複可。個別四捨五入で消える区間は開始時刻を含む1フレームに置く。重なりを変換前後で報告する。|
|exclusive|重複不可。隣接区間の境界を共有し、元に正の空白があれば最低1フレームの空白を残す。|
|cuts|重複・途中の空白ともに不可。隣接カットは同じ境界を共有する。|

exclusiveとcutsでは先頭の開始を切り下げ、末尾の終了を切り上げた範囲内で配分する。残りの区間と必要な空白に各1フレームを予約し、先の境界から順に置ける最寄りの位置を選ぶ。全体の誤差の最小化は保証しない。範囲外から余白を借りず、収まらないトラックは出力を空にする。frameCountを大きくしても元の区間群の範囲内で不足する場合は解決しない。

## 結果と診断

`Result` は ok、正規化したsourceFps・targetFps、tracks、sync、diagnostics、maxErrorMs を返す。エラーがあるとokがfalseになる。成功したトラックは残るため、一括書き出し前に全体のokを確認する。警告はokがtrueでも返る。

- 各トラックは id、kind、mode、ok、元時刻順のeventsを持つ。各結果は id、元の秒数 sourceStart・sourceEnd、変換後 startFrame・endFrame、境界差 startErrorMs・endErrorMs を持つ。差は出力から入力を引いた符号付きミリ秒。負なら早い。maxErrorMsは変換できた境界の最大絶対誤差。配置成功がなければnull。数値は約分した文字列で返す。
- syncの各要素は label、members（track、id、edge）、sourceSpreadMs、targetSpreadMs を持つ。ずれは同じラベルの最も遅い時刻と早い時刻の差。失敗したトラックの境界が含まれると変換後の値はnull。ラベルなしの関係の推定や、関連トラックの自動移動は行わない。
- diagnosticsの各要素には code と severity がある。内容に応じて track、ids、sync、ms、requiredFrames、availableFrames を持つ。重複は衝突の代表例を示し、全組み合わせの列挙は行わない。

|code|重要度と対応|
|---|---|
|OUT_OF_RANGE|エラー。開始が負または終了が上限超過。元区間や上限を見直す。|
|SOURCE_OVERLAP|layeredなら警告、それ以外はエラー。元の重複を確認する。|
|TARGET_OVERLAP|警告。layeredで配置後に重複。|
|CUT_GAP|エラー。途中の空白を閉じるかexclusiveを使う。|
|INSUFFICIENT_FRAMES|エラー。必要数と利用可能数を確認し、FPS・尺・区間構成を見直す。|
|SHORT_EVENT|警告。変換先の1フレームより短い区間を保持。|
|BOUNDARY_MOVED|警告。個別四捨五入と異なる位置へ境界を移動。|
|TIMING_ERROR|警告。区間内の最大境界誤差が許容値を超過。|
|SOURCE_DRIFT / TARGET_DRIFT|警告。同期グループの変換前／後の時刻差が許容値を超過。|
|UNPAIRED_SYNC / INCOMPLETE_SYNC|警告。同期対象が1つだけ、または対象トラックで変換失敗。|

トラック内n区間に対する比較回数はO(n log n)、保存領域はO(n)。多倍長整数の演算コストは桁数に依存する。外部入力を扱うアプリ側でデータ量を制限する。
