# 接続設定チェックリスト（未設定）

1. Cloudflareで既存Workerを確認し、別名の検証用Workerを作成。既存Workerを上書きしない。health-only draftを検証用に配置し、GET /health が bookingEnabled:false を返すことを確認。
2. 検証用D1/R2を別途作成。SQLの整合性を確認してから適用。R2公開アクセスは禁止。
3. 管理者認証を設定し、未認証の管理APIアクセスを拒否する。JWT検証実装が必要。
4. 距離計算APIをサーバー側に接続。テスト設定 stagingQuoteEnabled は検証完了まで false。
5. LINEチャネルアクセストークン、署名用シークレット、Square sandbox資格情報、距離APIキーはWorkerのSecrets等に保存。GitHub PagesのJS、Git履歴、チャットへ貼らない。
6. LINEのテスト宛先・Square sandboxのみで検証。本番通知・決済・受付は未許可。
7. 正式電話、メール、LINE URL、ドメインとSSLを確認。
8. 実機受入チェックリストを実施し、未合格項目がある限り公開切替しない。

現在のtest/config.jsのAPI URLは既存設定値であり、到達性や所有権は未確認。検証用URL確定後に差し替える。実際の設定値・秘密情報はこの文書に記載しない。
