# ライセンス・公開範囲の監査記録

2026年12月15日 / 0.1.0 候補

**FrameSync Engineの独自部分には[MITライセンス](../LICENSE)を適用しています。** `Copyright (c) 2026 zakuzakuro22-boop`。package.jsonとロックファイルのルートはMIT、npm配布防止の設定は `private: true` です。第三者のコードには各提供元の条件が適用されます。

## 対象と出所

|範囲|由来と確認内容|表示・公開時の扱い|
|---|---|---|
|src、テスト、ビルド・検査スクリプト|先行する非公開の映像編集試作で調べた要件を基に、このプロジェクト用にAI支援で新規作成。秒の解釈、区間配分、診断はこのプロジェクトのソースで定義|独自部分は権利者の承認を受けMITを適用。元の試作のライセンスは変更しない|
|demo|HTML、CSS、図形、合成時刻のみ。外部画像、映像、音声、フォントファイルを同梱しない|独自部分と同じ扱い。第三者通知をリンクする|
|README、API、ガイド、CI定義|動作仕様とローカル検証から作成。GitHub公式アクションは外部参照。MITの標準許諾文を使用|MITを適用。配信時もライセンスを添付|
|実行時ライブラリ|[Fraction.js 5.3.4](https://registry.npmjs.org/fraction.js/5.3.4) のBigInt有理数演算・比較を再利用。ライセンスは[MIT](https://github.com/rawify/Fraction.js/blob/main/LICENSE)|Copyright (c) 2025 Robert Eisele。著作権表示と許諾文を保持する。独自部分の予定名義で置き換えない|

実行時の外部依存はFraction.jsのみ。ESMでは依存として読み込み、ブラウザー版にはコードが入ります。ビルドの入力一覧を検査し、独自の2モジュールとFraction.js本体以外がバンドルされた場合は失敗します。[第三者表記](../THIRD_PARTY_NOTICES.md)、ブラウザー版の先頭、配信用テキストに原文を収録し、インストール済みのLICENSEと照合します。ブラウザー版には独自部分のLICENSEも含めます。

## 開発用依存と配布物

|依存|固定版|直接パッケージのライセンス|用途|
|---|---|---|---|
|TypeScript|5.9.3|Apache-2.0|コンパイルと型検査|
|esbuild|0.25.12|MIT|ブラウザー版の生成。OS別のオプション依存を含む|
|playwright-core|1.56.1|Apache-2.0|ブラウザー操作|
|Prettier|3.6.2|MIT|書式統一|

ブラウザー版の出力にはesbuildが自動生成する[モジュール用の補助コード](https://github.com/evanw/esbuild/blob/v0.25.12/internal/runtime/runtime.go)（`__export`、`__copyProps`など）も含まれます。これらの小さな断片への義務を断定せず、念のため[esbuildのMIT原文](https://github.com/evanw/esbuild/blob/v0.25.12/LICENSE.md)とCopyright (c) 2020 Evan Wallaceを第三者表記、ブラウザー版の先頭、配信用テキストに収録しました。両パッケージの全文と配信リンクを自動検査します。

開発ツール各パッケージの許諾・通知はインストール先で管理します。これらのツールに内包された第三者部分にも個別の条件があります。開発ツール本体、ブラウザー、キャッシュ、node_modulesはソース公開・Pages配信の対象に含めません。将来これらを再配布する場合には各NOTICEや第三者の条件を再確認します。

[ローカル検査](../scripts/preflight.mjs)では、ロック内の取得先、SHA-512情報、ライセンス欄、テキスト形式、秘密鍵・代表的なトークン・埋め込み認証URL・メール・個人用パス・画像文字列のパターン、リンクを調べます。Git内部、依存配置先、ローカル専用記録、キャッシュは除外しており、履歴検査は別途必要です。パターン照合は権利や機密情報の不存在の保証にはなりません。

## 今後の確認事項

- [MIT標準文](https://opensource.org/license/mit) に従い、新規の寄稿を受け入れる際は商用利用、改変、再配布を許可できるかを確認します。権利主体、雇用・委託契約、共同制作者、AI利用時の契約や参照元はコードだけでは確定できません。
- 名称は既存の [framesync](https://www.npmjs.com/package/framesync) や [FrameSync製品](https://all-the-machines.com/products/framesync/) と似ています。検索結果だけでは商標や予約名の扱いを確定できません。
- 依存更新時はSOURCE、NOTICE、ビルド入力、公開対象を再確認します。実データを扱うアプリケーションでは外部からのイベント件数、桁数、総データ量に上限を設けます。
- 正式なMIT適用、リポジトリ公開、Pages配信、npm配布は別々の判断です。[公開可否の検査](../scripts/release-gate.mjs) は正式な承認の代わりにはなりません。
