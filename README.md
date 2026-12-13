# skillam

プロジェクトごとに、Claude Code で使う Skill・MCP サーバー・権限のセットを付け替える Mac アプリ。

複数のプロジェクトを横断して Claude Code を使っていると、「このディレクトリではどの Skill が使えるか」「どの MCP サーバーに繋ぐか」「どんな tool permissions を与えるか」が、プロジェクトごとに `.claude/settings.json` と `.mcp.json` へ手で書き散らされていく。skillam はそれを **ロール** という単位にまとめ、プロジェクト（ディレクトリ）へ割り当てて適用する。

「ビジネス向けハーネス」「エンジニアリング向けハーネス」をロールとして定義しておき、作業するディレクトリに付け替える、という使い方を想定している。

```
ロール（サービスアカウントのようなもの）
  ├─ Skills          ~/.claude/skills、プラグイン提供分、プロジェクト固有
  ├─ MCP サーバー     接続情報。シークレットは暗号化して別管理
  ├─ サブエージェント  既存 .md への参照、または skillam 上で作成
  └─ Permissions     settings.json の allow / deny
        │
        └─ 割り当て ─→ プロジェクト（ディレクトリ）
                          └─ 適用 ─→ 実ファイルへマージ書き込み
```

## インストール

```bash
brew tap yut0takagi/tap
brew trust --cask yut0takagi/tap/skillam
brew install --cask skillam
```

アプリと一緒に `skillam` コマンド（[ドリフト検知](#ドリフト検知)の `skillam check`）も入る。

`brew trust` が要るのは、Homebrew が公式以外の tap の Cask を、明示的に
信頼するまで読み込まないため（Homebrew 6.0.20 で確認）。省くと
`Refusing to load cask ... from untrusted tap` で止まる。

すでに `.dmg` で `/Applications/skillam.app` を入れている場合は、
最後の行を `brew install --cask --adopt skillam` にする。入れ直しにならず、
今あるアプリがそのまま Homebrew 管理下に入る。

macOS Ventura 以降。Homebrew を使わないなら
[Releases](https://github.com/yut0takagi/skillam/releases) の `.dmg` を開く
（Apple Silicon は `-arm64` が付いているほう、Intel は付いていないほう）。

更新は `brew upgrade --cask skillam`。アンインストールは
`brew uninstall --cask skillam` で、このとき `~/.skillam` のデータは残る。
データまで消すなら `--zap` を足すが、**適用履歴が消えると、skillam が既に
書いた設定を「skillam が書いたもの」と判別できなくなる**ので、消す前に
[packaging/homebrew/README.md](packaging/homebrew/README.md) を読んでほしい。

## はじめかた

1. **設定 → Skill の読み取り元** で、ロールに入れたい Skill を置いたフォルダを指定する（例: `~/.skillam/library`）
2. **設定** で自動検出ルート（例: `~/Develop`）を登録する
3. **プロジェクト** に未登録の候補が並ぶので、管理したいものを登録する
4. **ロール** を作り、カタログから Skill などを選ぶ
5. **プロジェクト詳細** でロールを割り当て、プレビューで差分を確認してから適用する

プレビューはディスクに一切書き込まない。適用を押すまで、プロジェクトのファイルは変わらない。

読み取り元を `~/.claude/skills` 以外にするのは、Claude Code が `~/.claude/skills`
の Skill を全プロジェクトで常に読み込むため。そこに置いたままでは、ロールで
付け外しできない。ロールで配りたい Skill は別のフォルダに置き、そこを読み取り元に
する。何も指定しなければ `~/.claude/skills` を読む。

## 中心にある約束

**skillam は、自分が書いたものしか消さない。**

適用のたびに「skillam が書いた対象」を履歴へ記録し、次の適用では「前回記録にあるが今回のロールには無い」項目だけを削除する。記録に無いもの、つまりユーザーが手で足した設定は、ロールに含まれていなくても残る。

**解釈できないものは、推測せずに失敗する。**

適用先に skillam が作っていないファイルやディレクトリがあれば、上書きせず中止する。既存の `settings.json` が壊れた JSON なら、空とみなして書き潰すのではなくエラーにする。

## 状態

バックエンド（Fastify + SQLite）と Web UI（React）が動く。ローカル専用。

| 機能 | 状態 |
|---|---|
| ロールの作成・編集（Skills / MCP / Agents / Permissions） | 動作 |
| プロジェクトの自動検出と登録 | 動作 |
| ローカル環境のカタログスキャン | 動作 |
| シークレットの暗号化保管（macOS キーチェーン + AES-256-GCM） | 動作 |
| 適用の diff プレビューと実行、適用履歴 | 動作 |
| 複数ロールの割り当てと合成 | 動作 |
| ドリフト検知（UI バッジ + `skillam check`） | 動作 |
| ロール定義のエクスポート / インポート | 動作 |
| Electron アプリ化と配布ビルド（署名済み .app / .dmg） | 動作 |
| プロジェクト群への配布（グループ / スコープ） | 動作 |

複数のロールを1つのプロジェクトに割り当てると、Skill / Agent / MCP / 権限が
合成されて適用される。`deny` は `allow` に優先し、別々のロールが同じ名前で
違うものを指していれば適用を中止する。詳細は
[docs/ROLE-COMPOSITION.md](docs/ROLE-COMPOSITION.md)。

ロールがプロジェクトに届く経路は3つある。強い順に:

| 経路 | 例 |
|---|---|
| 直接 | このプロジェクトだけ Playwright を足す |
| グループ | TypeScript を使う全 PJT に TS 用ロール |
| スコープ | `~/work/company` 配下すべてに社内規約ロール |

スコープはパスの前方一致で当たるので、配下にプロジェクトを置くだけで
ロールが降りてくる。グループは所属を明示する多対多で、ディレクトリの
位置に縛られない。適用プレビューには各項目の**出どころ**が出るので、
「なぜこれが入っているのか」を経路まで遡って確認できる。

## リポジトリから動かす

必要なもの: Node.js 20 以上、macOS（キーチェーン連携のため）。

### デスクトップアプリとして起動する

```bash
npm install
npm run rebuild -w @skillam/desktop   # 初回のみ。better-sqlite3 を Electron 向けにビルドする
npm run dev:app
```

ウィンドウが開く。サーバーは同じプロセス内で空きポートを取って起動し、終了すると一緒に止まる。

### ブラウザで開発する

```bash
npm run dev
```

サーバーが `127.0.0.1:4317`、Web UI が `localhost:5173` で起動する。ブラウザで `http://localhost:5173` を開く。HMR が効くので、UI をいじるときはこちらが速い。

データは `~/.skillam/skillam.db` に置かれる。別の場所を使うなら `SKILLAM_DB_PATH` を指定する。

```bash
SKILLAM_DB_PATH=/tmp/scratch.db npm run dev
```

画面での操作は[はじめかた](#はじめかた)と同じ。

## ドリフト検知

適用したあとに、skillam が書いた設定が誰かに変えられていないかを調べる。

```bash
skillam check              # 登録済みの全プロジェクト
skillam check <path>       # 1つだけ
skillam check --json       # 機械可読
```

`skillam` コマンドは Homebrew で入れると PATH に入る。`.dmg` で入れた場合は
`/Applications/skillam.app/Contents/Resources/bin/skillam check` で同じものが動く。
リポジトリから動かす場合は、`npm run build -w @skillam/server` のあと
`node apps/server/dist/cli.js check`。

データベースは画面と同じ `~/.skillam/skillam.db` を読む（`SKILLAM_DB_PATH` で変えられる）。

| 終了コード | 意味 |
|---|---|
| `0` | ドリフトなし |
| `1` | ドリフトあり |
| `2` | 実行できなかった（DB が無い、パスが未登録、設定ファイルが壊れている等） |

`1` と `2` を分けてあるのは、CI で「ドリフトを検出した」と「skillam 自体が動かなかった」を区別するため。混ぜると、設定ミスを緑のまま見逃す。

**手動で足した設定はドリフトとして報告しない。** 判定に使うのは適用時に記録した「skillam が書いた対象」だけで、そこに無いものは対象外。これは「自分が書いたものしか消さない」という約束の裏返しで、そうしないと自分で足した設定を毎回警告されることになる。

MCP サーバーは**名前が消えたか**だけでなく、**定義が書き換えられたか**も見る。`command` / `args` が差し替えられていれば `mcp-server-changed` として報告する。MCP サーバーは外部プロセスを起動するので、`command` を差し替えられて緑を返すのはドリフト検知の役割を果たせていない。

`env` は**キー名だけを記録し、値は記録しない**。ロールの env の値は必ずしも `secret_ref:` ではなく（カタログ取り込み以外の経路では生の値が入る）、記録は適用履歴に残るため。したがって env のキーの増減は検出するが、**値の書き換えは検出しない**。値まで見るにはマスターキーでの復号が必要で、読み取り専用の点検にそれを持ち込まない判断。

一度も適用していないプロジェクトは、比較対象が無いのでドリフトなしとして扱う。

## ロール定義のエクスポート / インポート

Roles 画面から JSON で持ち出し・取り込みができる。

**シークレットの値は含まれない。** 出力に入るのは `secret_ref:mcp:<server>:<key>` という参照キーだけで、`secrets` テーブルには触れない。取り込んだ先で参照が解決できなければ、適用しようとした時点で失敗するので、そこで登録すればよい。

**Skill とエージェントのパスは絶対パス。** 実体は各マシンの `~/.claude/` 配下などにあるため、そのままでは別のマシンで解決できない。取り込み時にパスの存在確認はしない（適用時に「リンク先が存在しません」で分かる）。

## 適用したときに起きること

| 対象 | 書き込み先 | 方式 |
|---|---|---|
| Skills | `<project>/.claude/skills/<name>` | シンボリックリンク |
| サブエージェント（reference） | `<project>/.claude/agents/<name>.md` | シンボリックリンク |
| サブエージェント（authored） | 同上 | 実ファイル書き出し |
| MCP サーバー | `<project>/.mcp.json` の `mcpServers` | マージ |
| Permissions | `<project>/.claude/settings.json` の `permissions.allow` / `deny` | マージ |

Skill をシンボリックリンクにしているのは、元ファイルを直せば全プロジェクトへ即座に反映されるため。`hooks` と `enabledPlugins` は読み書きしない。

`~/.claude/skills/` 配下の Skill は全プロジェクトで自動的に有効になるため、skillam からプロジェクト単位で無効化することはできない。適用でできるのは追加方向のみ。プロジェクトごとに付け外ししたい Skill は、`~/.claude/skills` の外に置いて **設定 → Skill の読み取り元** に指定する。

## シークレット

MCP サーバーの環境変数に実値が含まれている場合、スキャン時に暗号化して `secrets` テーブルへ退避し、参照（`secret_ref:mcp:<server>:<key>`）へ置き換える。

- マスターキー（256bit）は macOS キーチェーンに保管する（サービス名 `skillam`）
- 値は AES-256-GCM で暗号化して保存する
- 復号するのは、適用の書き込み直前と、UI で明示的に「表示」を押したときだけ
- diff プレビュー、API のレスポンス、適用履歴のいずれにも平文は現れない

## データモデル

```mermaid
erDiagram
    roles ||--o{ role_skills : "含む"
    roles ||--o{ role_mcp_servers : "含む"
    roles ||--o{ role_agents : "含む"
    roles ||--o| role_permissions : "持つ"
    roles ||--o{ project_roles : "割り当てられる"
    projects ||--o{ project_roles : "割り当てる"
    projects ||--o{ apply_history : "記録する"
    roles ||--o{ apply_history : "適用される"
    roles ||--o{ projects : "最後に適用された"
    groups ||--o{ project_groups : "所属させる"
    projects ||--o{ project_groups : "所属する"
    groups ||--o{ group_roles : "配る"
    roles ||--o{ group_roles : "配られる"
    scopes ||--o{ scope_roles : "配る"
    roles ||--o{ scope_roles : "配られる"

    roles {
        integer id PK
        text name UK
        text description
    }
    role_skills {
        integer id PK
        integer role_id FK
        text skill_source "user|project-local|plugin"
        text skill_path "リンク元の実体パス"
    }
    role_mcp_servers {
        integer id PK
        integer role_id FK
        text name
        text command_json
        text env_json "値は secret_ref: 参照"
    }
    role_agents {
        integer id PK
        integer role_id FK
        text name
        text source "reference|authored"
        text source_path "reference のリンク先"
        text markdown_body "authored の本文"
    }
    role_permissions {
        integer role_id PK "roles と 1 対 1"
        text permissions_json
    }
    projects {
        integer id PK
        text path UK
        text name
        integer auto_detected
        integer excluded
        integer last_applied_role_id FK
        text last_applied_at
    }
    project_roles {
        integer project_id PK "複合主キー"
        integer role_id PK
        integer priority "割り当て順"
    }
    apply_history {
        integer id PK
        integer project_id FK
        integer role_id FK "ロール削除で NULL"
        text managed_json "skillam が書いた対象"
        text diff_json
        text status "success|failed"
        text error_message
        text applied_at
    }
    secrets {
        integer id PK
        text ref_name UK "mcp:server:KEY"
        text encrypted_value "AES-256-GCM"
    }
    auto_detect_roots {
        integer id PK
        text path UK
    }
    groups {
        integer id PK
        text name UK
        text description
    }
    project_groups {
        integer project_id PK "複合主キー"
        integer group_id PK
    }
    group_roles {
        integer group_id PK "複合主キー"
        integer role_id PK
        integer priority
    }
    scopes {
        integer id PK
        text path UK "正規化済み。前方一致で当たる"
    }
    scope_roles {
        integer scope_id PK "複合主キー"
        integer role_id PK
        integer priority
    }
```

`apply_history.managed_json` がこのツールの要になっている。ここに「skillam が何を書いたか」が残っているから、次の適用でユーザーの手動設定と区別して掃除できる。`role_id` が `ON DELETE SET NULL` なのは、ロールを消しても履歴（と掃除に必要な記録）を失わないため。

`groups` / `scopes` はロールをプロジェクトへ届ける経路で、どちらを消しても
所属と割り当てが外れるだけで、プロジェクトとロール自体は残る。`scopes.path`
は登録時に正規化される（末尾スラッシュ付きだと、正規化済みの
`projects.path` と比較しても何にもマッチしないため）。

`secrets` は他のテーブルから外部キーで参照されない。`role_mcp_servers.env_json` の中に文字列として `secret_ref:...` が入り、適用時に名前で引く。この間接参照のおかげで、ロール定義をエクスポートしてもシークレットが付いてこない。

## 構成

```
apps/
  server/        Fastify + better-sqlite3
    src/
      catalog/   ローカル環境のスキャン
      roles/     ロール CRUD
      projects/  プロジェクト登録・自動検出
      groups/    グループと所属（配布経路）
      scopes/    パス前方一致のスコープ（配布経路）
      apply/     差分計算とマージ適用
      secrets/   キーチェーン連携・暗号化
      settings/  アプリ設定（Skill の読み取り元）
      db/        スキーマとマイグレーション
  desktop/       Electron のメインプロセス
    bin/skillam  CLI の入口。.app に同梱し、Homebrew が PATH に置く
  web/           Vite + React
    src/
      api/       型付き API クライアント
      pages/     Dashboard / Roles / Groups / Scopes / Projects / Catalog / Settings
      components/
docs/
  superpowers/
    specs/       設計書
    plans/       フェーズごとの実装計画
```

適用エンジンは「計画（純関数）」と「書き込み（副作用）」を分けてある。`plan-settings` / `plan-mcp` / `plan-materialize` は現在の状態とロール定義を受け取って次の状態を返すだけで、ファイルシステムに触れない。おかげでマージ判定のほとんどがファイルシステム無しでテストできる。

## 環境変数

すべて任意。指定しなければ既定値が使われる。

| 変数 | 既定値 | 用途 |
|---|---|---|
| `SKILLAM_DB_PATH` | `~/.skillam/skillam.db` | データベースの場所 |
| `SKILLAM_USER_SKILLS_ROOT` | 画面の設定、なければ `~/.claude/skills` | Skill をスキャンする先。指定すると画面の設定より優先され、画面からは変更できなくなる |
| `SKILLAM_USER_AGENTS_ROOT` | `~/.claude/agents` | Agent をスキャンする先 |
| `SKILLAM_PLUGINS_CACHE_ROOT` | `~/.claude/plugins/cache` | プラグイン由来の Skill / Agent をスキャンする先 |
| `SKILLAM_CLAUDE_JSON_PATH` | `~/.claude.json` | MCP サーバー定義の読み取り元 |
| `SKILLAM_DEV_URL` | （なし） | デスクトップアプリが読み込む URL。開発時に Vite を指す |

先頭の `~` は展開される。空文字（`SKILLAM_USER_SKILLS_ROOT=`）は未指定と同じ扱い。

```bash
# 別マシンから持ってきた ~/.claude を読み込ませる
SKILLAM_USER_SKILLS_ROOT=~/backup/claude/skills npm run dev
```

カタログのスキャン先を上書きすると、**適用先ではなく読み取り元**が変わる。実際に何が書き込まれるかはプレビューで確認できる。

## 開発

```bash
npm test                                    # server + web + desktop
npm run test -w @skillam/server
npm run test -w @skillam/web
npm run test -w @skillam/desktop
npx tsc --noEmit -p apps/server/tsconfig.json
npx tsc --noEmit -p apps/web/tsconfig.json
```

テストはすべて一時ディレクトリとインメモリ DB を使う。実際の `~/.claude` や `~/.skillam` には触れない。

ルートの `vitest.config.mts` が3つの workspace を projects として束ねているので、`npx vitest run` を直接叩いても各 workspace の設定（web の jsdom など）が使われる。

作業中の設計と進捗は [docs/ROLE-COMPOSITION.md](docs/ROLE-COMPOSITION.md) と [docs/HANDOFF.md](docs/HANDOFF.md)。

## ライセンス

Apache License 2.0. [LICENSE](LICENSE) を参照。
