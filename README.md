# Stack

![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)
![Tauri](https://img.shields.io/badge/Desktop-Tauri_2.0-24C8DB)
![React](https://img.shields.io/badge/Frontend-React_18-61DAFB)
![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178C6)
![Rust](https://img.shields.io/badge/Backend-Rust-000000)
![SQLite](https://img.shields.io/badge/Database-SQLite-003B57)
![Vite](https://img.shields.io/badge/Bundler-Vite-646CFF)

![Stack hero](src/assets/images/wallpaper-1.jpg)

Local sample library manager for producers. Splice-inspired interface, fully offline.
Browse, filter by BPM/key, preview audio and MIDI, and organize your own library.

**Download:** [stack.swendl.com](https://stack.swendl.com)

## stack-desktop-plus（このフォーク）について

[swendlcode/stack-desktop](https://github.com/swendlcode/stack-desktop) v1.0.36
をもとに、外出先のスマホから使うための機能と、いくつかの不具合修正を加えたフォークです。
上の公式サイトからダウンロードできるのは本家版で、ここで説明する機能は入っていません。

### 追加した機能

- **Tailscale 経由のスマホアクセス:** **Settings › Web access** で HTTPS のリンクと
  QR コードを作れます。スマホで読み取るだけで、URL を入力・編集せずに開けます。
  Tailscale Serve を使い、インターネットへの一般公開（Funnel）はしません。
- **通信量を抑える音声プレビュー（Data Saver）:** スマホや Tailscale 経由では、
  PC 上の FFmpeg が音源を 64 kb/s の AAC（M4A）に変換してから送ります。
  変換結果は PC にキャッシュし（最大 512 MiB または 2,048 ファイル）、2 回目以降は
  変換せずに送ります。圧縮に失敗したときは原音を代わりに送らず、エラーを表示します。
  音質はスマホ側の **Settings › Web audio › Preview quality** で切り替えられます。
- **FFmpeg の自動検出（Windows）:** エクスプローラーから起動して PATH に FFmpeg が
  含まれていなくても、レジストリの PATH と WinGet のフォルダーから探します。
- **起動時の書き込みチェック:** データフォルダーに書き込めないときは、読み取り専用の
  まま動き続けず、理由をダイアログで表示して終了します。
- **日本語表示:** **Settings › Language / 言語** で、システムに合わせる・English・日本語を
  選べます。楽器やジャンルの分類など、検索に使う値は英語のままです。文言は
  `t('English')` で書き、訳は `src/i18n/ja/` に置きます。訳し漏れは
  `node scripts/check-i18n.mjs` で確認できます。

### 変更した操作

- サイドバーのフォルダー名を 1 回クリックしても、下の階層は開きません。開閉するのは、
  フォルダーアイコンより左側（`>` のある範囲）のクリックです（名前のダブルクリックでも
  開閉します）。

### 修正した不具合

- 一覧を ↑↓ キーで送ったとき、選択行が画面の端に来るとスクロールが上下に跳ねる問題
- 再生中に波形をクリックしてシークすると、再生が止まったり位置がずれたりする問題

### 現在のビルドの状態

| 項目 | 状態 |
| --- | --- |
| ベース | 本家 v1.0.36（バージョン番号は本家と同じ） |
| 対応 OS | Windows 11（x64）でビルド・動作を確認。macOS / Linux は未ビルド・未確認 |
| 配布形式 | `stack.exe` とインストール用スクリプトの ZIP。コード署名なし |
| ランチャー | スタートメニューに登録され、Raycast から「Stack Plus」で起動可能 |
| アップデート | 自動アップデートなし（アップデートの確認を無効化） |
| テスト | Rust のテスト 129 件、フロントエンドの回帰テスト 21 件が通過 |
| 実機確認 | Tailscale 経由でスマホから再生し、M4A に変換されて届くことを確認 |
| 未確認 | ホーム画面に追加したアイコンから開いたときの動作、iPhone / Android の機種差 |

### 使い方（Windows）

1. ZIP を展開し、`install-windows.cmd` をダブルクリックします。
   `stack.exe` が `%LOCALAPPDATA%\Programs\stack-desktop-plus` にコピーされ、
   スタートメニューに **Stack Plus** が追加されます。以降は Raycast や
   スタートメニューで「Stack Plus」と検索して起動できます。
   設定やライブラリは `%APPDATA%\app.stack.desktop` に保存されます。
   アンインストールは `install-windows.cmd /uninstall` で、ライブラリは残ります。
2. Data Saver を使うなら、PC に FFmpeg を入れます（例: `winget install Gyan.FFmpeg`）。
3. PC とスマホの両方に [Tailscale](https://tailscale.com) を入れ、同じアカウントでログインします。
4. `stack.exe` を起動し、**Settings › Web access** で **Serve Stack in a browser** と
   **Allow my Tailscale devices** をオンにします。
5. **Set up HTTPS… › Run command** を押し、表示された QR コードをスマホで読み取ります。
   開いたページをブックマークかホーム画面に追加しておくと、次からはそこから開けます。

外出先で使う間は、PC が起動していて、Stack と Tailscale が動いている必要があります。
**Settings › Launch Stack at startup** をオンにすると、PC の起動時に Stack も立ち上がります。
詳しい手順とトラブルシューティングは [Tailscale 接続ガイド](docs/remote-access-tailscale.md)
を参照してください。

### 既知の制限

- **自動アップデートはありません。** 本家のリリースで上書きされないよう、
  アップデートの確認を止めています。新しい版は ZIP を入れ替えて更新してください。
- **本家版とデータを共有します。** アプリ識別子（`app.stack.desktop`）とポート（9870）が
  本家と同じです。本家版と同時に起動しないでください。
- **サンプルエディターは原音を読み込みます。** Data Saver の対象は一覧からの試聴だけです。
- **Stack を終了すると、スマホからは使えません**（「502 Bad Gateway」になります）。
  PC がスリープ中のときも同様です。
- スマホのブラウザのデータを消すと、アクセス用の鍵も消えて「401」になります。
  PC の QR コードを読み直してください。

### このフォークのビルド（Windows）

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-local.ps1 -Release
```

ビルド結果は `%LOCALAPPDATA%\stack-desktop-plus-build\stack.exe` に出力されます。
続けて `scripts\install-windows.cmd` を実行すると、そのビルドをインストールして
スタートメニュー（Raycast）に登録します。
`-Release` を外すとデバッグビルドになります。リポジトリの中に出力しないのは、
サンドボックスがリポジトリに付けた整合性ラベルを exe が引き継ぎ、
データフォルダーに書き込めなくなる場合があるためです。
exe に埋め込まれるソースのパスは `/cargo`・`/rustup`・`/stack` に置き換え、
ビルドした人のユーザー名が残らないようにしています。

配布する ZIP には、Tailscale の接続情報（tailnet 名・端末名・IP アドレス）や
アクセス用の鍵は含まれません。これらは各自の PC で初回起動時や設定時に作られ、
`%APPDATA%\app.stack.desktop` に保存されます。

## Installation (macOS)

1. Download the `.dmg` from the releases page or [stack.swendl.com](https://stack.swendl.com)
2. Open the DMG and drag **Stack.app** to your Applications folder
3. If macOS says _"Stack is damaged and can't be opened"_, run this once in Terminal:

```bash
xattr -rd com.apple.quarantine /Applications/Stack.app
```

4. Launch Stack from Applications

> This warning appears because the app is not yet notarized with Apple. The command removes the quarantine flag macOS applies to downloaded files.

## Features

- Offline-first desktop app
- Fast indexing for samples, MIDI, and presets
- BPM/key filtering and full-text search
- Audio waveform and MIDI preview
- Folder-based browser with pack organization
- Browse your library from a phone or another computer on the same network, or remotely over Tailscale
- Save mobile data with on-demand compressed audio previews and a cache on the desktop host
- Auto-update flow via GitHub Releases (disabled in stack-desktop-plus)

## Tech Stack

- **Desktop:** Tauri 2.0
- **Frontend:** React 18 + TypeScript + Vite
- **Backend:** Rust
- **Database:** SQLite

![Stack browser preview](src/assets/images/wallpaper-2.jpg)

## Prerequisites

- Node.js 20+
- npm
- Rust 1.78+ (stable), install via [rustup](https://rustup.rs)
- macOS: Xcode Command Line Tools (`xcode-select --install`)

## Local Development

```bash
npm install
npm run tauri dev
```

## Production Build

```bash
npm run tauri build
```

The app stores SQLite in the platform-standard app data directory:

- macOS: `~/Library/Application Support/app.stack.desktop/stack.db`
- Linux: `~/.local/share/app.stack.desktop/stack.db`
- Windows: `%APPDATA%\\app.stack.desktop\\stack.db`

## Release

Push a version tag to trigger the release workflow:

```bash
git tag v1.0.0
git push origin v1.0.0
```

## Project Structure

```text
src/              React + TypeScript frontend
src-tauri/src/    Rust backend (commands, core, db, metadata, models)
```

## Browser & Network Access

Stack runs a small HTTP server while the desktop app is open, serving the *same*
UI from the *same* database. Open it in Chrome or Safari on this machine, or on
your phone, and you are looking at the same library — nothing is uploaded
anywhere.

Set it up in **Settings › Web access**:

1. **Serve Stack in a browser** — on by default. Binds `127.0.0.1` only.
2. **Allow other devices on this network** — off by default. Binds `0.0.0.0` so
   phones, tablets and other machines on the same Wi-Fi can reach it.
3. Copy the URL shown for **Other devices** and open it on the phone.

Both toggles and the port take effect immediately; the app does not need a
restart.

### Away from home

Use the Tailscale section in **Settings › Web access** to get a private HTTPS
link and QR code. Keep Stack and Tailscale running on the desktop, and connect
the phone to the same tailnet. No router port forwarding is needed. See the
[Tailscale setup guide](docs/remote-access-tailscale.md) for setup and troubleshooting.

For data-saving audio previews, install FFmpeg on the **desktop** and make it
available to Stack. The first preview creates a compressed copy; later previews
can reuse it. Your original files are not modified.

### Authentication

A random token is generated on first run and kept in the app data directory, so
the URL stays valid across launches. The URLs shown in Settings already include
it as `?token=…`.

- Local requests need no token when both LAN and Tailscale access are off.
- When LAN or Tailscale access is on, **every** request to `/__ipc`,
  `/__media` and `/__events` must present the token — as `?token=`, an
  `Authorization: Bearer …` header, or the `stack_token` cookie the server sets
  the first time a page is opened with a valid token. Anything else gets a 401.

The token is the only thing standing between your network and your library, and
the bridge exposes the full command set (including folder removal and plugin
deletion). Treat the link like a password, use it on networks you trust, and
leave LAN access off when you don't need it.

### Can I run Stack in Docker?

No, and there is no Stack Docker image. Stack is a desktop application: the Rust
backend and the native webview are one process, and the webview needs a display
server. There is nothing to run headless in a container.

What the network access above gives you is the same practical result for most
people — run the desktop app on the machine that holds your samples, turn on
**Allow other devices**, and use any browser on your network as the client.

## First Run

1. Launch the app.
2. Click **Add Folder** in the sidebar.
3. Select a folder containing samples, MIDI, or presets.
4. Wait for indexing to complete.
5. Search, filter, and preview assets in the Browser tab.

## License

MIT. See [LICENSE](LICENSE).
