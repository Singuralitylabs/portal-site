# CI/CD 設計書

## 目次

1. [概要](#1-概要)
2. [設計方針](#2-設計方針)
   - [2.1 全体構成](#21-全体構成)
   - [2.2 自動化の判断基準](#22-自動化の判断基準)
3. [共通の権限設計](#3-共通の権限設計)
   - [3.1 ワークフローが持つ権限の制限](#31-ワークフローが持つ権限の制限)
   - [3.2 外部サービスのトークン管理](#32-外部サービスのトークン管理)
   - [3.3 トークン・設定値の一覧](#33-トークン設定値の一覧)
   - [3.4 GitHub Environments](#34-github-environments)
4. [リリース自動化](#4-リリース自動化)
   - [4.1 ワークフロー一覧](#41-ワークフロー一覧)
   - [4.2 ガード条件と同時実行制御](#42-ガード条件と同時実行制御)
   - [4.3 失敗時の扱い](#43-失敗時の扱い)
5. [Wiki 更新通知](#5-wiki-更新通知)
   - [5.1 ワークフローの動作](#51-ワークフローの動作)
   - [5.2 失敗時の扱い](#52-失敗時の扱い)
   - [5.3 Dependabot PR 通知](#53-dependabot-pr-通知)
6. [Supabase Keep Alive](#6-supabase-keep-alive)
   - [6.1 方式の選定](#61-方式の選定)
   - [6.2 ワークフローの動作](#62-ワークフローの動作)
   - [6.3 API キーの方針](#63-api-キーの方針)
   - [6.4 Secrets の登録手順](#64-secrets-の登録手順)
   - [6.5 失敗時の扱い](#65-失敗時の扱い)
   - [6.6 検証結果と限界](#66-検証結果と限界)
7. [GitHub Actions 失敗通知](#7-github-actions-失敗通知)
   - [7.1 対象と通知条件](#71-対象と通知条件)
   - [7.2 通知内容と権限](#72-通知内容と権限)
   - [7.3 監視対象の整合性とレビュー](#73-監視対象の整合性とレビュー)
   - [7.4 有効化と検証](#74-有効化と検証)

## 1. 概要

本ドキュメントは GitHub Actions で自動化されたワークフローの設計方針を記載する。

## 2. 設計方針

### 2.1 全体構成

GitHub Actions のワークフローは、大きく以下の役割に分かれる。

- **品質ゲート**: PR や push のたびにコードの品質を自動チェックする。詳細は [テスト設計書 4.1](./testing.md#41-github-actions-ワークフロー) を参照
- **リリース自動化**: 本番リリース作業の一部を自動化する。詳細は [セクション 4](#4-リリース自動化) を参照
- **チーム通知**: Wiki 更新や GitHub Actions の失敗を Slack へ自動連携する。詳細は [セクション 5](#5-wiki-更新通知) と [セクション 7](#7-github-actions-失敗通知) を参照
- **運用保守**: 外部サービス（Supabase）の稼働状態を維持する。詳細は [セクション 6](#6-supabase-keep-alive) を参照

### 2.2 自動化の判断基準

新しいワークフローを追加する際は、以下の基準に基づいて自動化の可否を判断する。

**自動化する条件:**

- 手順が定型的で、人間の判断を挟む必要がない
- 誤実行時の影響がリカバリー可能
- 自動化によりヒューマンエラーを削減できる

**手動で継続する条件:**

- 本番データの変更を伴い、ロールバックが困難
- セキュリティ上、人間による目視確認が必要
- ビジネスロジックの判断が必要

**半自動（承認ゲート付き）とする条件:**

- 自動実行は可能だが、人間の確認を経てから実行すべき
- 誤実行時の影響が大きく、事前チェックが必要

## 3. 共通の権限設計

GitHub Actions のワークフローが外部サービスやリポジトリを操作するには、**トークン**（操作権限を証明する文字列）が必要になる。本セクションでは、トークンの管理方針と、機密情報の保管方法を記載する。

### 3.1 ワークフローが持つ権限の制限

GitHub Actions のワークフローには、実行時に **`GITHUB_TOKEN`** というトークンが自動で付与される。このトークンを使って、PR の作成やタグの作成といったリポジトリ操作を行う。

デフォルトでは広い権限が付与されるため、各ワークフローで `permissions` を明示し、そのワークフローに必要な操作だけを許可する。これにより、万が一ワークフローに問題があった場合でも、意図しない操作（例: コードの書き換え）が起きないようにする。

### 3.2 外部サービスのトークン管理

GitHub 以外のサービス（例: フォークリポジトリ、Supabase）を操作する場合は、別途トークンを発行して使用する。

トークンの発行時は以下の方針に従う。

- **有効期限を設定する**: トークンが漏洩していた場合でも、期限切れ後は使用できなくなる
- **必要な権限だけを付与する**: そのワークフローが必要とする最小限の権限のみを付与し、漏洩時の影響範囲を限定する

### 3.3 トークン・設定値の一覧

**GITHUB_TOKEN:**

各ワークフローに自動で付与されるトークン。必要最小限の権限のみ許可し、各ワークフローでは `permissions` を明示してデフォルト権限に依存しない。

| ワークフロー                                                                                          | 権限                                     | 理由                                                             |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------- |
| [`release-pr.yml`](../.github/workflows/release-pr.yml)                                               | `contents: read`, `pull-requests: write` | リリース PR の作成に必要                                         |
| [`fork-sync.yml`](../.github/workflows/fork-sync.yml)                                                 | `contents: read`                         | 本体リポジトリの書き込みは不要（フォーク同期は別トークンで行う） |
| [`create-release.yml`](../.github/workflows/create-release.yml)                                       | `contents: write`                        | タグのプッシュと GitHub Release の作成に必要                     |
| [`wiki-slack-notification.yml`](../.github/workflows/wiki-slack-notification.yml)                     | `contents: read`                         | Wiki 更新イベントを受けて Slack 通知するために必要               |
| [`dependabot-slack-notification.yml`](../.github/workflows/dependabot-slack-notification.yml)         | `contents: read`, `pull-requests: read`  | オープン中の Dependabot PR の一覧取得と Slack 通知に必要         |
| [`supabase-keep-alive.yml`](../.github/workflows/supabase-keep-alive.yml)                             | なし（`permissions: {}`）                | リポジトリ操作を行わず、checkout も不要                          |
| [`action-failure-slack-notification.yml`](../.github/workflows/action-failure-slack-notification.yml) | `contents: read`                         | 通知workflow自身のコミットから共通Slack送信ヘルパーを取得する    |

**Secrets:**

機密情報はソースコードに書かず、GitHub の **Secrets**（暗号化された秘密情報）に保存する。登録場所: GitHub リポジトリの **Settings → Secrets and variables → Actions**

| 名前                                   | 内容                                                                                        | 使用箇所                                                                                                                                                                                                                                                                                | 備考                                                                                                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FORK_SYNC_TOKEN`                      | フォーク同期用トークン                                                                      | [`fork-sync.yml`](../.github/workflows/fork-sync.yml)                                                                                                                                                                                                                                   | 対象リポジトリをフォークのみに限定し、権限はコードの読み書きのみに制限する                                                                                                                                             |
| `SUPABASE_ACCESS_TOKEN`                | Supabase 接続用トークン                                                                     | [`db-types.yml`](../.github/workflows/db-types.yml)                                                                                                                                                                                                                                     |                                                                                                                                                                                                                        |
| `SLACK_WEBHOOK_URL`                    | Wiki 更新・GitHub Actions 失敗通知・Dependabot PR 通知で利用する Slack Incoming Webhook URL | [`wiki-slack-notification.yml`](../.github/workflows/wiki-slack-notification.yml)、[`dependabot-slack-notification.yml`](../.github/workflows/dependabot-slack-notification.yml)、[`action-failure-slack-notification.yml`](../.github/workflows/action-failure-slack-notification.yml) | GitHub リポジトリの **Settings → Secrets and variables → Actions → Secrets** に登録する。アプリ通知でも同一値を利用する方針だが、アプリ側の設定先は実行環境の環境変数（例: `.env.development` / ホスティング環境変数） |
| `SUPABASE_URL_PRODUCTION`              | 本番用 Supabase プロジェクトの Project URL                                                  | [`supabase-keep-alive.yml`](../.github/workflows/supabase-keep-alive.yml)                                                                                                                                                                                                               | 登録手順は [6.4](#64-secrets-の登録手順) を参照                                                                                                                                                                        |
| `SUPABASE_PUBLISHABLE_KEY_PRODUCTION`  | 本番用 Supabase プロジェクトの Publishable key（`sb_publishable_...`）                      | [`supabase-keep-alive.yml`](../.github/workflows/supabase-keep-alive.yml)                                                                                                                                                                                                               | レガシーの anon key は使用しない。理由は [6.3](#63-api-キーの方針) を参照                                                                                                                                              |
| `SUPABASE_URL_DEVELOPMENT`             | 開発用 Supabase プロジェクトの Project URL                                                  | [`supabase-keep-alive.yml`](../.github/workflows/supabase-keep-alive.yml)                                                                                                                                                                                                               |                                                                                                                                                                                                                        |
| `SUPABASE_PUBLISHABLE_KEY_DEVELOPMENT` | 開発用 Supabase プロジェクトの Publishable key（`sb_publishable_...`）                      | [`supabase-keep-alive.yml`](../.github/workflows/supabase-keep-alive.yml)                                                                                                                                                                                                               |                                                                                                                                                                                                                        |

**Variables:**

機密ではないがワークフローから参照する設定値は GitHub の **Variables** に保存する。登録場所: GitHub リポジトリの **Settings → Secrets and variables → Actions → Variables**

| 名前                  | 内容                                          | 使用ワークフロー                                      | 備考                                             |
| --------------------- | --------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------ |
| `SUPABASE_PROJECT_ID` | 型生成対象の Supabase Project ID              | [`db-types.yml`](../.github/workflows/db-types.yml)   |                                                  |
| `FORK_REPO`           | フォーク同期先リポジトリ（`owner/repo` 形式） | [`fork-sync.yml`](../.github/workflows/fork-sync.yml) | 同期先を切り替える際はこの値だけを変更すればよい |

### 3.4 GitHub Environments

承認ゲート付きのワークフローでは、GitHub の **Environments** 機能を利用する。Environment は事前にリポジトリ側で作成し、保護ルール（Required reviewers 等）を設定する必要がある。

**Required reviewers が未設定の場合、承認ゲートは事実上機能せずジョブが自動で進行する**ため、本番運用を開始する前に必ず設定する。

| 名前                 | 用途                                        | 使用ワークフロー                                                | 必須の保護ルール                              |
| -------------------- | ------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------- |
| `production-release` | タグ作成・GitHub Release 公開前の承認ゲート | [`create-release.yml`](../.github/workflows/create-release.yml) | Required reviewers にリリース承認権限者を登録 |

設定手順:

1. リポジトリの **Settings → Environments → New environment** で `production-release` を作成する
2. **Deployment protection rules → Required reviewers** にチェックを入れ、リリース承認権限を持つメンバー／チームを追加する

> **注意**: **Deployment branches and tags** を `release` のみに制限すると、`create-release.yml` を発火させる `pull_request` イベント（`github.ref` が `refs/pull/<n>/merge` になる）や、main ブランチからの `workflow_dispatch` 起動が Environment 制限ではじかれて承認段階に到達できない。本ワークフローでは Required reviewers のみで承認ゲートとし、branch 制限は **設定しない**（"No deployment branch policy" のまま）こと。

## 4. リリース自動化

本番環境リリース手順の一部を GitHub Actions で自動化する。

リリース手順の具体的な操作手順・チェックリストは [GitHub Wiki: 本番環境リリース手順](https://github.com/Singuralitylabs/portal-site/wiki/%E6%9C%AC%E7%95%AA%E7%92%B0%E5%A2%83%E3%83%AA%E3%83%AA%E3%83%BC%E3%82%B9%E6%89%8B%E9%A0%86) を参照すること。

### 4.1 ワークフロー一覧

| ワークフロー                                                    | 内容                                                                                                                                                    | トリガー                                              |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| [`release-pr.yml`](../.github/workflows/release-pr.yml)         | 品質チェック（build / type-check / lint / test）を実行し、事前作業の検出結果（マイグレーションファイル・新規環境変数）を含む main→release PR を作成する | 手動起動（バージョン番号を入力）                      |
| [`fork-sync.yml`](../.github/workflows/fork-sync.yml)           | フォークリポジトリの release ブランチを同期する                                                                                                         | release ブランチへの PR マージ後・自動 / 手動起動     |
| [`create-release.yml`](../.github/workflows/create-release.yml) | 承認ゲートを経て、Git タグと GitHub Release を作成する                                                                                                  | release ブランチへの PR マージ後・承認待ち / 手動起動 |

### 4.2 ガード条件と同時実行制御

#### ガード条件

[`create-release.yml`](../.github/workflows/create-release.yml) はタグ作成・Release 公開を行うため、誤実行を防ぐ複数のチェックを設定する。すべてのチェックを通過した場合のみ実行される。

| ガード                 | 内容                                                                         |
| ---------------------- | ---------------------------------------------------------------------------- |
| マージ済みチェック     | PR が実際にマージされた場合のみ動作する（PR をクローズしただけでは動かない） |
| PR タイトルチェック    | タイトルが「リリース」で始まる PR のみ対象とする                             |
| バージョン形式チェック | バージョン番号が `X.Y.Z` の形式でなければエラー終了する                      |
| タグ重複チェック       | 同じバージョンのタグが既に存在する場合はエラー終了する                       |
| 承認ゲート             | GitHub Environments で設定した承認者が承認するまで実行を保留する             |

#### 同時実行制御

[`create-release.yml`](../.github/workflows/create-release.yml) に `concurrency`（同時実行制御）を設定し、同じワークフローが複数同時に走ることを防止する。

```yaml
concurrency:
  group: create-release
  cancel-in-progress: false
```

`cancel-in-progress: false` を指定することで、実行中のジョブをキャンセルせず、後から起動されたジョブはキュー待ち（順番待ち）になる。

### 4.3 失敗時の扱い

| ワークフロー                                                    | 失敗した場合の影響                                           | 設計方針                                                   |
| --------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------- |
| [`release-pr.yml`](../.github/workflows/release-pr.yml)         | PR が作成されない。リリースプロセスは開始されない            | 手動での再実行が可能                                       |
| [`fork-sync.yml`](../.github/workflows/fork-sync.yml)           | フォークリポジトリが同期されない。本番デプロイには影響しない | リリース全体をブロックしない。ジョブサマリーに警告を出力   |
| [`create-release.yml`](../.github/workflows/create-release.yml) | タグ・Release が作成されない                                 | 手動での再実行が可能。タグ重複チェックにより二重作成を防止 |

#### `create-release.yml` 部分失敗時のリカバリ

[`create-release.yml`](../.github/workflows/create-release.yml) は「タグの push」と「GitHub Release の作成」を順次実行する。前段だけ成功して後段で失敗した場合、ワークフローを単純に再実行するとタグ重複チェックで停止するため、後段のみ手動で補完する必要がある。

| 失敗パターン                              | 状態                  | リカバリ手順                                                                                                                                                      |
| ----------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| タグ push 前に失敗                        | タグも Release も無い | バージョン番号を確認のうえ、`create-release.yml` を再実行する                                                                                                     |
| タグ push 成功 / Release 作成失敗         | タグのみ存在          | ワークフロー再実行は不可（タグ重複で停止）。**`gh release create vX.Y.Z --target release --title vX.Y.Z --generate-notes` を手動で実行**して Release のみ補完する |
| Release 作成成功 / 後続失敗（理論上のみ） | タグも Release もある | 後続ステップが追加された場合のみ該当。当該ステップだけを手動で補完する                                                                                            |

タグそのものを誤って作ってしまった場合は、`git push --delete origin vX.Y.Z` でリモートタグを削除してから再実行する。**ローカルタグの削除（`git tag -d`）も併せて行わないと、ローカルから誤って再 push されるおそれがある**点に注意する。

具体的な対応手順は [GitHub Wiki: 本番環境リリース手順](https://github.com/Singuralitylabs/portal-site/wiki/%E6%9C%AC%E7%95%AA%E7%92%B0%E5%A2%83%E3%83%AA%E3%83%AA%E3%83%BC%E3%82%B9%E6%89%8B%E9%A0%86) のトラブルシューティングを参照すること。

## 5. Wiki 更新通知

Wiki ページの更新内容をチームへ自動連携するため、[`.github/workflows/wiki-slack-notification.yml`](../.github/workflows/wiki-slack-notification.yml) を追加する。

Slack の通知先は、既存のアプリケーション通知と同じ `SLACK_WEBHOOK_URL` を共通利用する。Wiki 通知専用の Webhook URL は発行しない。

Wiki 更新通知に必要な `SLACK_WEBHOOK_URL` は、GitHub リポジトリの **Settings → Secrets and variables → Actions → Secrets** に登録する。

### 5.1 ワークフローの動作

| 項目     | 内容                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------- |
| トリガー | Wiki ページの作成・更新（`gollum`）                                                                       |
| 通知単位 | 1 イベントを 1 件の Slack 通知にまとめる。複数ページ更新時もページごとの個別通知には分割しない            |
| 通知内容 | ページ名（リンク）、操作種別、更新者、取得できる場合は compare revisions へのリンク                       |
| 通知先   | `SLACK_WEBHOOK_URL` Secret の既定チャネル                                                                 |
| 取得権限 | `GITHUB_TOKEN` の `contents: read` を利用する。ワークフロー内で Wiki リポジトリの追加 checkout は行わない |

`gollum` イベントでは対象 Wiki ページの情報を受け取り、ワークフローはその payload をもとに通知本文を組み立てる。ページ単位でページ名と操作種別を列挙し、取得できる場合は compare revisions へのリンクも併記する。

複数ページが同一イベントで更新された場合は、1 件の Slack 通知にまとめる。ページ単位でページ名・操作種別を列挙し、詳細確認は GitHub Wiki の compare revisions を参照する。

Slack 通知本文は Incoming Webhook の通常テキストとして送信し、最低限以下の情報を含める。

```text
Wiki が更新されました

- 更新者: <GitHub ユーザー名>
- トリガー: gollum

- ページ: <ページ名とリンク>
   操作: <created / edited>
   Compare: https://github.com/Singuralitylabs/portal-site/wiki/_compare/<revision>
```

### 5.2 失敗時の扱い

| 失敗パターン               | 影響                                                                                     | リカバリ手順                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `SLACK_WEBHOOK_URL` 未設定 | 設定不備としてジョブをエラー終了し、通知しない                                           | GitHub Actions の Secrets に `SLACK_WEBHOOK_URL` を登録し、失敗したワークフローを再実行する                        |
| Slack Webhook 送信失敗     | Slack 通知が送信されず、ジョブは失敗する。応答が10秒以内にない場合はリクエストを中断する | ActionsログでHTTPエラーまたはtimeoutを確認し、Webhook設定・チャンネル権限・Slackの応答状況を調査してから再実行する |

### 5.3 Dependabot PR 通知

更新PRの見落としを防ぐため、[`.github/workflows/dependabot-slack-notification.yml`](../.github/workflows/dependabot-slack-notification.yml) が、毎週月曜 11:00 (JST) にオープン中の Dependabot PR を Slack へ通知する（`workflow_dispatch` で手動実行も可能）。

- 通知先は Wiki 通知と同じ `SLACK_WEBHOOK_URL`（Actions Secret）を使う。
- Dependabot 起点の実行（`pull_request` / `pull_request_target`）には Dependabot secrets が渡り、通常の Actions Secrets は使えないため、PR 作成イベントではなく `schedule` で一覧を取得する。
- 一覧の取得には `GITHUB_TOKEN`（`pull-requests: read`）を使う。オープン中の Dependabot PR がない週は通知しない。
- 通知本文は [`scripts/dependabot-slack-notification.cjs`](../scripts/dependabot-slack-notification.cjs) が組み立て、送信は共通の `scripts/slack-webhook.cjs` を使う。

## 6. Supabase Keep Alive

ワークフロー定義: [`supabase-keep-alive.yml`](../.github/workflows/supabase-keep-alive.yml)（[#456](https://github.com/Singuralitylabs/portal-site/issues/456)）

Supabase 無料プランのプロジェクトは、直近 7 日間のユーザー由来の DB アクティビティが乏しいと自動で Pause される（[Project Pausing](https://supabase.com/docs/guides/platform/free-project-pausing)）。Pause されるとポータルが利用不能になり、復旧には Dashboard からの手動 Restore が必要になる。

Pause 予告メールを Slack へ通知する仕組みは [#148](https://github.com/Singuralitylabs/portal-site/issues/148) で整備済みだが、Pause 自体を防ぐ仕組みは無い。そこで、GitHub Actions から定期的に DB へ軽量クエリを送り、自動 Pause を防止する。

対象は同一 Organization にある以下の 2 プロジェクト（いずれも無料プラン）。

| ターゲット    | 用途         | Pause リスク                                     |
| ------------- | ------------ | ------------------------------------------------ |
| `production`  | Vercel 本番  | メンバーのアクセスで活動は発生するが、保証はない |
| `development` | ローカル開発 | 開発が止まった期間は確実に Pause 候補になる      |

### 6.1 方式の選定

| 方式                                  | 採否     | 理由                                                                                                                |
| ------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------- |
| GitHub Actions の `schedule`          | 採用     | アプリ改修が不要。既存 CI の規約と Secrets 管理にそのまま乗り、2 プロジェクトを 1 ワークフローで扱える              |
| Vercel Cron + 公開 API ルート         | 不採用   | 公開ルートの追加と `CRON_SECRET` 検証などアプリ改修が必要。本番デプロイ経由のため開発用プロジェクトを対象にできない |
| Supabase `pg_cron` による自己アクセス | 不採用   | DB 内部ジョブが「ユーザー由来のアクティビティ」として計上される保証がない                                           |
| 外部監視 SaaS                         | 不採用   | コード管理外の運用が増え、API キーを第三者サービスに預けることになる                                                |
| Pro プランへのアップグレード          | 別途検討 | 根本解決だが有料。本ワークフローは無料プランを継続する前提の暫定対策とする                                          |

### 6.2 ワークフローの動作

| 項目               | 内容                                                                                                                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| トリガー           | `schedule`（`0 0,12 * * *` UTC = JST 9:00 / 21:00 の 1 日 2 回）と `workflow_dispatch`（動作確認用の手動実行）                                                                                |
| 実行単位           | `strategy.matrix` で `production` / `development` を並列実行する。`fail-fast: false` とし、片方の失敗でもう片方を止めない                                                                     |
| リクエスト         | `GET ${SUPABASE_URL}/rest/v1/categories?select=id&limit=1` を `curl` で送信する                                                                                                               |
| 認証               | `apikey` ヘッダーに Publishable key を設定する（[6.3](#63-api-キーの方針) を参照）                                                                                                            |
| リトライ           | `curl --fail --retry 3 --retry-delay 10` で一時的なエラーに耐性を持たせる。`-o /dev/null` と併用するため `--fail` が必須（[#513](https://github.com/Singuralitylabs/portal-site/issues/513)） |
| 試行のタイムアウト | `--connect-timeout 10 --max-time 30`。1回の試行ごとに効き、タイムアウトもリトライされる。最悪でも約 150 秒で終わる                                                                            |
| 実行結果の記録     | HTTP ステータス・応答時間（最終試行）・実行時刻（UTC / JST）などを Step Summary に表で記録する。2xx 以外はジョブを失敗にする                                                                  |
| 権限               | `permissions: {}`。リポジトリ操作を行わないため checkout もしない                                                                                                                             |
| タイムアウト       | `timeout-minutes: 5`                                                                                                                                                                          |

実行頻度を 1 日 2 回とする理由は次のとおり。

- Pause の判定は「7 日間に 1 回でもアクセスがあれば回避できる」というものではなく、7 日間を通した DB アクティビティの量で行われる。公式ドキュメントは「過去 1 週間、毎日数回のユーザーリクエストが DB にあれば、たいてい十分」を目安としており、正確な回数は公開されていない。週 1 回のような低い頻度では、アクティビティが乏しいと判定されるおそれがある
- GitHub の `schedule` は遅延したり実行されなかったりすることがあり、ジョブが失敗することもある。1 日 2 回にしておけば、数回欠けても毎日のアクティビティを保てる
- 1 回の実行は数秒の `curl` だけで、頻度を上げることによるコストはほぼない

リクエスト先には、DB を経由する PostgREST のエンドポイントを使う。`/auth/v1/health` のように DB へクエリを発行しないエンドポイントは、DB アクティビティを発生させないため使わない。

`categories` テーブルの RLS ポリシーは `authenticated` ロールのみを対象としている。そのため、未ログイン（`anon` ロール）で送る本リクエストは 0 件を返すが、Postgres 上でクエリ自体は実行されるため、データを取得せずに DB アクティビティを発生させられる想定である。計上されるかどうかの検証状況は [6.6](#66-検証結果と限界) を参照。

各実行の結果は、Actions の実行画面の Summary で確認できる（成功・失敗を問わず記録する）。記録するのは対象（`production` / `development`）、結果、HTTP ステータス、応答時間（リトライした場合は最後の1回の試行の時間）、`curl` の終了コード、実行時刻（UTC / JST）で、Project URL・API キー・レスポンス本文は出力しない。記録は Actions のログ保持期間（既定 90 日）に従う。Slack には失敗時のみ通知し（[7](#7-github-actions-失敗通知)）、成功時の通知は行わない。

`schedule` トリガーはデフォルトブランチ（`main`）上の定義のみが実行される。また、公開リポジトリでは 60 日間リポジトリ活動が無いと `schedule` が自動で無効化される（GitHub からメール通知あり）。その場合は #148 の Pause 予告メール通知が最終防衛線となる。

### 6.3 API キーの方針

本ワークフローでは、レガシーの anon key ではなく **Publishable key**（`sb_publishable_...`）を使用する。

- Publishable key は JWT secret と独立して発行・失効できるため、漏洩時にアプリ本体のキーへ影響を与えずにローテーションできる

Publishable key は JWT ではないため、リクエストでは `apikey` ヘッダーのみに設定する。`Authorization: Bearer` ヘッダーは付けない（[API keys](https://supabase.com/docs/guides/getting-started/api-keys)）。

```bash
curl --fail --silent --show-error --connect-timeout 10 --max-time 30 \
  --retry 3 --retry-delay 10 \
  -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
  "$SUPABASE_URL/rest/v1/categories?select=id&limit=1" > /dev/null
```

Publishable key は公開を前提とした鍵だが、本リポジトリが `.env.development` を暗号化して扱っている方針に合わせ、Project URL とともに Secrets へ登録する。

アプリ本体が使用する API キーも、[#465](https://github.com/Singuralitylabs/portal-site/issues/465)（PR [#478](https://github.com/Singuralitylabs/portal-site/pull/478)）で `NEXT_PUBLIC_SUPABASE_ANON_KEY` から `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` へ移行済み。

### 6.4 Secrets の登録手順

本番用・開発用の各 Supabase プロジェクトについて、以下を実施する。

1. Supabase Dashboard の **Project Settings → API Keys** を開き、**Publishable and secret API keys** タブを選択する
2. **Create new API keys** ボタンが表示される場合は、Publishable key が未発行なので作成する。既存の `anon` / `service_role` キーはそのまま動作し続けるため、アプリ本体への影響はない
3. Publishable key（`sb_publishable_...`）と Project URL を控える
4. GitHub リポジトリの **Settings → Secrets and variables → Actions → Secrets** に、[3.3](#33-トークン設定値の一覧) の 4 件を登録する

### 6.5 失敗時の扱い

ワークフローが失敗しても、ポータルの動作には直ちに影響しない。Pause の判定は 7 日間を通した DB アクティビティの量で行われるため（[6.2](#62-ワークフローの動作) を参照）、1〜2 回の失敗であれば次回以降のスケジュール実行で補える。失敗が 1 日以上続く場合は、アクティビティが不足して Pause されるおそれがあるので対応する。

| 失敗パターン                             | 影響                                                                                           | リカバリ手順                                                                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Secrets 未設定                           | 設定不備としてジョブをエラー終了する。`::error::` で不足している Secret 名と対応手順を出力する | [6.4](#64-secrets-の登録手順) に従って Secrets を登録し、`workflow_dispatch` で再実行する                                       |
| リクエスト失敗（リトライ後も 4xx / 5xx） | 該当ターゲットのジョブが失敗する。もう一方のターゲットは継続する                               | Publishable key の失効、Project URL の誤り、プロジェクトの Pause 状態を確認する。Pause 済みの場合は Dashboard から Restore する |
| `schedule` の自動無効化                  | Keep Alive が実行されなくなる                                                                  | GitHub Actions の画面からワークフローを再度有効化する                                                                           |

ワークフローの失敗（`failure`・`timed_out`・`startup_failure`）は、[7. GitHub Actions 失敗通知](#7-github-actions-失敗通知) の仕組み（#476）により Slack に通知される。スケジュール実行は main ブランチ上で動くため、通知の対象になる。あわせて GitHub からもメールで通知される。なお、表にある「`schedule` の自動無効化」はワークフローの失敗ではないため Slack には通知されず、GitHub からのメールで把握する。

### 6.6 検証結果と限界

導入時（PR [#485](https://github.com/Singuralitylabs/portal-site/pull/485)）に確認できたことと、確認できていないことを記録する。

**確認できたこと:**

| 項目                   | 結果                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `development` への実行 | 手動・PR 上の実行で成功した。2026/11/19（JST）に API ログで `GET /rest/v1/categories?select=id&limit=1`（200）を確認 |
| `production` への実行  | 2026/11/20（JST）に成功（`curl --fail` のため 2xx 以外なら失敗する）。2026/11/30 の `workflow_dispatch` でも成功     |
| Secrets 未設定時の挙動 | `::error::` で不足している Secret 名と対応手順を出力し、ジョブが失敗することを確認した                               |
| Step Summary への記録  | 実行結果（HTTP ステータス・応答時間など）が記録されることを確認した                                                  |

**14 日間の観察と、その解釈:**

PR のレビュー期間中の 14 日間、`production` / `development` のどちらも Pause されず、Pause 予告メールも届かなかった。ただし、この結果は **Keep Alive の効果を示すものではない**。

- 期間中、本ワークフローは `main` に未マージで、`schedule` による定期実行は一度も行われていない（実行は手動・PR 上の数回のみ）
- 両プロジェクトには、メンバーの利用や開発による恒常的なアクセスがあり、Keep Alive がなくても Pause されない状態だった

**未検証の事項:**

- 未ログイン（Publishable key）で 0 件を返す SELECT が、Pause 判定上の「ユーザー由来の DB アクティビティ」として計上されるか
- 自然なアクセスがない期間に、1 日 2 回の実行で Pause を防げるか

**方針:**

チームの判断により、追加の検証（導入後 14 日間の見届け、本番の API ログ確認）は行わない。開発が止まるなどしてアクセスが減った時期に、Pause 予告メール（#148 の Slack 通知）が届いた場合や実際に Pause された場合は、Dashboard から Restore したうえで本節の前提を見直す。

- Supabase Dashboard の API ログに、Keep Alive のリクエストが記録されているかを確認する
- 記録されているのに Pause された場合は、リクエストの方式・頻度を再検討する（[6.1](#61-方式の選定) の Pro プランへのアップグレードを含む）

## 7. GitHub Actions 失敗通知

GitHub Actions の実行失敗を Slack で把握するため、[`.github/workflows/action-failure-slack-notification.yml`](../.github/workflows/action-failure-slack-notification.yml) で対象 workflow の完了結果を監視する。

### 7.1 対象と通知条件

`workflow_run` で以下の workflow を監視する。同一リポジトリ上の実行ブランチ（`workflow_run.head_branch`）が `main` または `release` で、完了結果が `failure`・`timed_out`・`startup_failure` の場合に通知する。成功・キャンセル・スキップ、その他の結論、対象外ブランチ、および fork からの実行は通知しない。

PR起因の実行もheadブランチで判定する。通常のmain→releaseのリリースでは `main` と表示され、PRのbaseがreleaseでもheadがhotfix等なら対象外となる。通知workflowはデフォルトブランチに存在する必要があるため、mainへのマージ後に有効になる。

| ワークフロー                                                                                             | 失敗通知の発生例                                                                     |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `Build Test` ([`build.yml`](../.github/workflows/build.yml))                                             | `npm ci` または `npm run build` が失敗する                                           |
| `Jest Unit Tests` ([`test.yml`](../.github/workflows/test.yml))                                          | Jest のテストが失敗する                                                              |
| `TypeScript Type Check` ([`typecheck.yml`](../.github/workflows/typecheck.yml))                          | `npx tsc --noEmit` または ESLint の型関連チェックが失敗する                          |
| `Format Check` ([`format-check.yml`](../.github/workflows/format-check.yml))                             | `npm run format:check` でフォーマット差分が検出される                                |
| `Supabase DB Types Consistency` ([`db-types.yml`](../.github/workflows/db-types.yml))                    | Supabase 設定不足、型生成失敗、または生成型の差分が検出される                        |
| `Check env encryption` ([`check_env_encryption.yml`](../.github/workflows/check_env_encryption.yml))     | `.env.development` の暗号化チェックに失敗する                                        |
| `Check console.log and debugger` ([`check_console_log.yml`](../.github/workflows/check_console_log.yml)) | 禁止対象の `console.log` / `debugger` が検出される                                   |
| `Release PR` ([`release-pr.yml`](../.github/workflows/release-pr.yml))                                   | バージョン検証、品質チェック、またはリリース PR 作成に失敗する                       |
| `Create Release` ([`create-release.yml`](../.github/workflows/create-release.yml))                       | リリース条件の検証、タグ作成、または GitHub Release 作成に失敗する                   |
| `Fork Sync` ([`fork-sync.yml`](../.github/workflows/fork-sync.yml))                                      | 必須設定の検証、またはフォークへの release ブランチ push に失敗する                  |
| `Supabase Keep Alive` ([`supabase-keep-alive.yml`](../.github/workflows/supabase-keep-alive.yml))        | Secrets 未設定、または Supabase へのリクエストが失敗する（Pause 済み・キー無効など） |

`Wiki Slack Notification` ([`wiki-slack-notification.yml`](../.github/workflows/wiki-slack-notification.yml)) はIssue #172で定めた対象10件の範囲外のため監視対象に含めない。Wiki通知を含めても失敗通知workflow自身を監視しなければ循環は起きない。`Dependabot Slack Notification` ([`dependabot-slack-notification.yml`](../.github/workflows/dependabot-slack-notification.yml)) もIssue #172で定めた対象10件の範囲外のため監視対象に含めない。このworkflowが失敗した場合は、GitHubから通知対象（cronを最後に更新したユーザー）へメールで届くほか、Actionsの実行ログで確認する。Wiki通知や失敗通知自体のエラーはGitHub Actionsの失敗通知・実行ログで確認する。共通Webhookの設定不備や障害は、同じWebhookへの通知では検知を保証できない。

Wiki更新通知と失敗通知は [`scripts/slack-webhook.cjs`](../scripts/slack-webhook.cjs) の送信処理を共有する。イベント固有の本文生成は各スクリプトが担当する。HTTPエラーはステータスのみを報告し、レスポンス本文はログへ出さない。失敗通知は `contents: read` のみで `github.workflow_sha`（通知workflow自身のコミット）をcheckoutし、認証情報を永続化しない。元runのheadコミットや成果物からコードを実行しない。

### 7.2 通知内容と権限

| 項目     | 内容                                                                          |
| -------- | ----------------------------------------------------------------------------- |
| 通知単位 | 対象 workflow の異常終了した実行回ごとに 1 件                                 |
| 通知内容 | workflow 名、headブランチ、結論、実行回数、トリガー、コミットSHA、実行回別URL |
| 通知先   | Wiki 更新通知と共通の `SLACK_WEBHOOK_URL` Secret の既定チャネル               |
| timeout  | Webhook送信の応答を10秒待ち、超過時はリクエストを中断してジョブを失敗させる   |

Slack 通知本文は Incoming Webhook の通常テキストとして送信する。

```text
GitHub Actions のワークフローが異常終了しました

- ワークフロー: Build Test
- ブランチ: main
- 結果: failure
- 実行回数: 2
- トリガー: workflow_dispatch
- コミット: コミットSHA
- 実行URL: https://github.com/owner/repository/actions/runs/123/attempts/2
```

### 7.3 監視対象の整合性とレビュー

`npm run lint:workflows` は全workflowをYAMLとして解析し、通知対象または明示的な除外対象（Wiki通知・Dependabot通知・失敗通知自身）に分類されているか検査する。追加・削除・名称変更・名前の重複・除外対象の変更を検出し、監視一覧の未更新をエラーにする。既存の `Format Check` で毎回実行するため、workflowの変更だけでも検査される。

workflowの追加・更新時は、監視一覧と本節の対象表を同時に見直す。新たに除外する場合は、チェックスクリプトの除外一覧へ明示し、理由を設計書へ記載する。AI Agentのレビューでも追加・削除・`name:` 変更と監視分類、実イベントのhead/base、異常終了条件、最小権限を確認し、`npm run lint:workflows` と `npx jest tests/scripts --runInBand --coverage=false` の実行結果を報告する。CI検査は実施を保証し、AIレビューは通知範囲や除外理由の妥当性を補完する。

### 7.4 有効化と検証

- `workflow_run` は通知 workflow がデフォルトブランチに存在する場合にのみ動作する。したがって、本リポジトリでは `main` へのマージ後に通知が有効になる。
- 本リポジトリでは通知確認のために意図的な失敗を起こさず、`main` または `release` 上で実際に失敗が発生した際に、Slack 通知と実行 URL を確認する。リリース作業は [本番環境リリース手順](https://github.com/Singuralitylabs/portal-site/wiki/%E6%9C%AC%E7%95%AA%E7%92%B0%E5%A2%83%E3%83%AA%E3%83%AA%E3%83%BC%E3%82%B9%E6%89%8B%E9%A0%86) に従う。
- 失敗通知を事前に試験する場合は、個人 fork を隔離環境として使う。通知 workflow を fork のデフォルトブランチに置き、試験用 `SLACK_WEBHOOK_URL` を設定したうえで、`main` または `release` 上の対象 workflow を失敗させて確認する。本リポジトリの本番通知先は試験に使わない。
- 通知が届かない場合は、対象 workflow と通知 workflow の両方の Actions 実行結果・ログ、ブランチ、Secret 設定を確認する。
