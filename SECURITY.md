# Security policy

This repository is being prepared for its first release. No public version is currently supported. Review applies to the current candidate. Future supported versions will be recorded here.

## Reporting a vulnerability

Do **not** use a public issue, discussion, pull request or sample project to disclose sensitive details. Once private vulnerability reporting is enabled on the official repository, use **Security → Report a vulnerability**. If this is unavailable, use an existing private channel directly with the maintainer to request a confidential contact route. Wait for that route before sharing details. There is currently no public reporting inbox.

Include the affected revision or version, runtime, a minimal synthetic reproducer, expected behavior and impact. Remove real videos, private filenames, credentials and unpublished source data. The maintainer should reproduce privately, assess affected versions, coordinate a fix, add regression tests and agree on disclosure timing before publishing details.

## Input boundaries

Process trusted metadata or validate a plain data structure at the application boundary. Require a maximum payload size, event count, string length, bigint size and processing budget appropriate for your application. Exact arithmetic can become expensive. The library does not sandbox getters, proxies or executable input. Avoid evaluating input as code. Treat track and cue identifiers as untrusted text when rendering the report.

The demo uses synthetic local data. It needs no uploads or API keys. Review [dependency notices](THIRD_PARTY_NOTICES.md) and [safety notes](docs/SAFETY.md) when updating the bundle.

## 日本語

機密性のある問題は公開IssueやPRに記載しないでください。正式リポジトリで非公開報告が有効になった後は Security の「Report a vulnerability」を利用してください。利用できない間は、既知の非公開経路で管理者に連絡方法を確認し、経路が確立するまで詳細の送信を控えてください。再現には個人情報や映像素材を含まない最小限の時刻データを使用してください。
