/** Settings page, settings sections and theme names. */
export const settings: Record<string, string> = {
  // Watched folders
  'Watched Folders': '監視フォルダ',
  'Re-scan all': 'すべて再スキャン',
  'No folders watched yet. Add one from the sidebar.':
    '監視しているフォルダはまだありません。サイドバーから追加してください。',
  Project: 'プロジェクト',
  'Remove folder': 'フォルダを削除',
  'Remove {name}': '{name}を削除',
  'Remove from Stack?': 'Stackから削除しますか？',
  'Reading…': '読み取り中…',
  '{size} · {files} files · {indexed} indexed':
    '{size} · {files}ファイル · {indexed}件インデックス済み',

  // Application preferences
  'Application Preferences': 'アプリの設定',
  'Controls how Stack behaves at the system level.': 'システム上でのStackの動作を設定します。',
  'Launch Stack at startup': 'スタートアップ時にStackを起動',
  'Automatically open Stack when you log in to your Mac.': 'ログイン時にStackを自動的に起動します。',
  'Confirm before removing a folder': 'フォルダの削除前に確認',
  'Show a confirmation dialog when removing a watched folder.':
    '監視フォルダを削除するときに確認ダイアログを表示します。',

  // Playback
  Playback: '再生',
  'Controls for audio preview behaviour.': '試聴の動作を設定します。',
  'Default volume': 'デフォルト音量',
  'Starting volume level for audio previews.': '試聴を始めるときの音量です。',
  'Auto-play next': '次を自動再生',
  'Automatically play the next track when the current one ends.':
    '再生が終わると、次のトラックを自動的に再生します。',

  // Theme
  Theme: 'テーマ',
  'Pick a preset or choose your own accent. Applies to the entire app.':
    'プリセットを選ぶか、アクセントカラーを指定してください。アプリ全体に適用されます。',
  Base: 'ベース',
  Dark: 'ダーク',
  Light: 'ライト',
  'Accent color': 'アクセントカラー',
  'Pick a custom color': 'カスタムカラーを選択',
  Ember: 'エンバー',
  Ocean: 'オーシャン',
  Forest: 'フォレスト',
  Grape: 'グレープ',
  Rose: 'ローズ',
  Gold: 'ゴールド',
  Mono: 'モノ',
  Daylight: 'デイライト',
  Paper: 'ペーパー',

  // Appearance
  Appearance: '外観',
  "How big the interface is, and what's shown in the asset list.":
    '画面の表示サイズと、アセット一覧に表示する項目を設定します。',
  'Show Plugins in sidebar': 'サイドバーにプラグインを表示',
  'Display the Plugins section in the left sidebar navigation.':
    '左のサイドバーにプラグインのセクションを表示します。',
  'Show Projects in sidebar': 'サイドバーにプロジェクトを表示',
  'Display the Projects section in the left sidebar navigation.':
    '左のサイドバーにプロジェクトのセクションを表示します。',
  'Show Splice in sidebar': 'サイドバーにSpliceを表示',
  'Display the Splice section in the left sidebar navigation.':
    '左のサイドバーにSpliceのセクションを表示します。',
  'Compact list view': 'コンパクトなリスト表示',
  'Denser rows without the category line — see more samples at once. Right-click the column header to toggle individual columns.':
    'カテゴリ行を省いて行を詰め、一度に多くのサンプルを表示します。列の見出しを右クリックすると、列ごとに表示を切り替えられます。',
  'Show waveform': '波形を表示',
  'Display the waveform visualiser in the player bar.': 'プレイヤーバーに波形を表示します。',
  'Show BPM badge': 'BPMバッジを表示',
  'Display the BPM tag on each asset row.': '各アセットの行にBPMのタグを表示します。',
  'Show key badge': 'キーバッジを表示',
  'Display the musical key tag on each asset row.': '各アセットの行にキーのタグを表示します。',
  'Sticky toolbar in browser': 'ブラウザのツールバーを固定',
  'Keep the filter toolbar and column header pinned when scrolling inside a pack or folder.':
    'パックやフォルダ内をスクロールしても、フィルターのツールバーと列の見出しを固定表示します。',
  'Show Playground pill': 'プレイグラウンドのバッジを表示',
  'Show Playground badge in sidebar while using virtual folder organization.':
    '仮想フォルダで整理している間、サイドバーにプレイグラウンドのバッジを表示します。',
  'Enable Playground mode': 'プレイグラウンドモードを有効にする',
  'Safe virtual folder organization. Turning this off enables real file moves on disk.':
    '仮想フォルダで安全に整理できます。オフにすると、ディスク上のファイルが実際に移動されるようになります。',
  'Disable Playground mode?': 'プレイグラウンドモードを無効にしますか？',
  'Turning Playground off means drag/reorder will move real folders on disk.':
    'プレイグラウンドをオフにすると、ドラッグや並べ替えでディスク上の実際のフォルダが移動します。',
  'This can permanently change your actual sample-pack structure.':
    'サンプルパックの実際のフォルダ構成が、元に戻せない形で変わる可能性があります。',
  'Disable Playground': 'プレイグラウンドを無効にする',

  // Interface scale
  'Interface scale': '表示倍率',
  'Makes everything bigger, not just the text. Cmd/Ctrl + and Cmd/Ctrl - do the same from anywhere in the app, Cmd/Ctrl 0 goes back to 100%.':
    '文字だけでなく画面全体を拡大します。アプリ内のどこでもCmd/Ctrl + とCmd/Ctrl - で拡大・縮小でき、Cmd/Ctrl 0で100%に戻ります。',
  Smaller: '縮小',
  Bigger: '拡大',
  'Back to 100%': '100%に戻す',

  // Labels
  Labels: 'ラベル',
  'A label is a colour plus a tag. Renaming or deleting one here reaches every sample carrying it.':
    'ラベルは色とタグの組み合わせです。ここで名前を変更または削除すると、そのラベルが付いたすべてのサンプルに反映されます。',
  'New label': '新しいラベル',
  'Delete the label "{name}"?\n\nIt is removed from every sample that carries it. Nothing else about those samples changes.':
    'ラベル「{name}」を削除しますか？\n\nこのラベルが付いたすべてのサンプルから外されます。サンプルのそれ以外の内容は変わりません。',
  "No labels yet. Add one here, or create it from a sample's right-click menu.":
    'ラベルはまだありません。ここで追加するか、サンプルの右クリックメニューから作成してください。',
  'Change colour of {name}': '{name}の色を変更',
  'Change colour': '色を変更',
  'Label name': 'ラベル名',
  'Add label': 'ラベルを追加',

  // Plugin folders
  'Standard VST, VST3, AU, CLAP and AAX locations are scanned automatically.':
    'VST、VST3、AU、CLAP、AAXの標準の保存場所は自動的にスキャンされます。',
  'Add Plugin Folders': 'プラグインフォルダを追加',
  'Add Plugin Folder': 'プラグインフォルダを追加',
  'Standard system plugin folders are scanned automatically. Add a folder only if you keep plugins somewhere unusual.':
    'システム標準のプラグインフォルダは自動的にスキャンされます。別の場所にプラグインを置いている場合のみ、フォルダを追加してください。',

  // Library
  Library: 'ライブラリ',
  'Controls how your sample library is indexed and maintained.':
    'サンプルライブラリのインデックス作成と管理方法を設定します。',
  'Watch for file changes': 'ファイルの変更を監視',
  'Automatically re-index files when they are added, moved, or deleted.':
    'ファイルが追加・移動・削除されると、自動的にインデックスを更新します。',
  'Analyse audio in background': 'バックグラウンドで音声を解析',
  'Generate waveforms and extract BPM/key data after indexing.':
    'インデックス作成後に、波形を生成してBPMとキーを抽出します。',
  'Indexer threads': 'インデックス作成のスレッド数',
  'Parallel workers for scanning. Your machine has {cores} logical cores. For large libraries (100k+ files) use half your core count to avoid DB contention.':
    'スキャンを並列で実行する数です。このパソコンの論理コア数は{cores}です。大規模なライブラリ（10万ファイル以上）では、DBの競合を避けるためコア数の半分にしてください。',
  '{count} threads (max)': '{count}スレッド（最大）',
  '{count} threads': '{count}スレッド',
  'Results per page': '1ページの表示件数',
  'How many assets to show per page in the browser.': 'ブラウザの1ページに表示するアセットの数です。',
  '{count} per page': '{count}件/ページ',

  // Audio diagnostics
  'Audio diagnostics': 'オーディオ診断',
  'Copy log carries the last few hundred audio events, including what happened before a silence. Clear log empties the record first, so a fault you are about to reproduce is all that is in it. Show log file opens the record Stack writes itself, which also holds what the audio device reported.':
    '「ログをコピー」は、音が出なくなる前の出来事も含め、直近数百件のオーディオイベントをコピーします。「ログを消去」で記録を空にしてから不具合を再現すると、その不具合だけが記録されます。「ログファイルを表示」はStack自身が書き出す記録の場所を開きます。オーディオデバイスからの報告もここに含まれます。',
  'played (context: {state})': '再生しました（context: {state}）',
  'error: {error}': 'エラー: {error}',
  Engine: 'エンジン',
  'backend (Rust)': 'バックエンド (Rust)',
  'Output device': '出力デバイス',
  none: 'なし',
  'Sample rate': 'サンプルレート',
  Volume: '音量',
  Playing: '再生中',
  yes: 'はい',
  no: 'いいえ',
  Context: 'コンテキスト',
  'not created': '未作成',
  'Output gain': '出力ゲイン',
  'Output latency': '出力レイテンシー',
  'User gesture active': 'ユーザー操作が有効',
  unknown: '不明',
  'Decoded in cache': 'デコード済みキャッシュ',
  'Clock last moved': 'クロックの最終更新',
  'not yet': 'まだなし',
  '{ms} ms ago': '{ms} ms前',
  'Output level': '出力レベル',
  'not confirmed': '未確認',
  Recovering: '復旧中',
  'Test tone': 'テスト音',
  Copied: 'コピーしました',
  'Copy log': 'ログをコピー',
  Cleared: '消去しました',
  'Clear log': 'ログを消去',
  'Show log file': 'ログファイルを表示',
  'Verbose audio logging': '詳細なオーディオログ',
  'Print detailed playback traces to the developer console (for support). Reload after enabling.':
    '再生の詳細なトレースを開発者コンソールに出力します（サポート用）。有効にした後は再読み込みしてください。',

  // About
  About: 'このアプリについて',
  Version: 'バージョン',
  'Open onboarding': '初期設定ガイドを開く',
  'Buy me a coffee': 'コーヒーをごちそうする',

  // Web access
  'Web access': 'Webアクセス',
  'Open your library in a browser while Stack is running.':
    'Stackの起動中、ブラウザでライブラリを開けます。',
  'Serve Stack in a browser': 'ブラウザ向けにStackを配信',
  'Serve the app on this computer.': 'このパソコンでアプリを配信します。',
  'Allow other devices on this network': 'このネットワーク上の他のデバイスを許可',
  'Let phones and other machines on this Wi-Fi reach it.':
    '同じWi-Fiに接続したスマートフォンや他のパソコンからアクセスできるようにします。',
  Port: 'ポート',
  'Anyone with this link can browse and edit your library. Treat it like a password.':
    'このリンクを知っている人は誰でも、ライブラリの閲覧と編集ができます。パスワードと同じように扱ってください。',
  'This computer': 'このパソコン',
  'Other devices ({ip})': '他のデバイス（{ip}）',
  'Scan with your phone camera.': 'スマートフォンのカメラで読み取ってください。',
  'No local network address found. Connect to Wi-Fi or Ethernet and reopen Settings.':
    'ローカルネットワークのアドレスが見つかりません。Wi-Fiか有線LANに接続して、設定を開き直してください。',
  'Port {port} could not be opened — it is probably in use. Try another port.':
    'ポート{port}を開けませんでした。使用中の可能性があります。別のポートを指定してください。',
  Copy: 'コピー',
  Open: '開く',
  'QR code: {label}': 'QRコード: {label}',

  // Web audio
  'Web audio': 'Web音声',
  'Audio previews in this browser only. Editing uses the original file.':
    'このブラウザでの試聴にのみ適用されます。編集には元のファイルを使います。',
  'Preview quality': '試聴の音質',
  'Auto uses Data Saver on mobile, Tailscale addresses, and browsers reporting Save-Data. Data Saver requires FFmpeg on the Stack host.':
    '「自動」では、モバイル端末、Tailscaleのアドレス、Save-Dataを通知するブラウザでデータ節約を使います。データ節約には、StackをホストするパソコンにFFmpegが必要です。',
  'Web audio preview quality': 'Web試聴の音質',
  'Auto ({mode})': '自動（{mode}）',
  'Data Saver': 'データ節約',
  Original: 'オリジナル',

  // Tailscale
  'Tailscale was not found on this computer.': 'このパソコンにTailscaleが見つかりませんでした。',
  'Tailscale is {state}. Open the Tailscale app and sign in.':
    'Tailscaleの状態: {state}。Tailscaleアプリを開いてサインインしてください。',
  'not connected': '未接続',
  'this tailnet': 'このtailnet',
  'Connected as {device} ({where}).': '{device}として接続中です（{where}）。',
  'Connected ({where}).': '接続中です（{where}）。',
  'Tailscale access is on. Manage it from the Stack desktop app.':
    'Tailscaleアクセスはオンです。Stackのデスクトップアプリで管理してください。',
  'Allow my Tailscale devices': '自分のTailscaleデバイスを許可',
  "Open Stack from your own phone or laptop anywhere, over your private tailnet. Always needs the access link; doesn't change Tailscale on its own.":
    '自分のスマートフォンやノートパソコンから、プライベートなtailnet経由でどこからでもStackを開けます。アクセスには常に専用リンクが必要です。Tailscaleの設定が自動で変更されることはありません。',
  'Checking Tailscale…': 'Tailscaleを確認中…',
  'Check again': '再確認',
  'Get Tailscale': 'Tailscaleを入手',
  'Tailscale {funnel} is on for port 443 of this computer, which puts it on the public internet. Stack never turns Funnel on. Turn it off with {command}.':
    'このパソコンのポート443でTailscale {funnel}がオンになっているため、インターネットに公開されています。StackがFunnelをオンにすることはありません。{command}でオフにしてください。',
  'Phone over Tailscale (HTTPS)': 'スマートフォンからTailscale経由（HTTPS）',
  'Scan with a phone signed in to the same tailnet. Only your tailnet can reach it.':
    '同じtailnetにサインインしたスマートフォンで読み取ってください。アクセスできるのは自分のtailnetだけです。',
  'Runs: {command}': '実行: {command}',
  'Stop HTTPS sharing': 'HTTPS共有を停止',
  'Private HTTPS link via Tailscale Serve (recommended for phones).':
    'Tailscale ServeによるプライベートなHTTPSリンクです（スマートフォンに推奨）。',
  'Set up HTTPS…': 'HTTPSを設定…',
  'Stack will run this on your computer:': 'このパソコンで次のコマンドを実行します:',
  'Shares Stack at {url} with your tailnet only — not Funnel, not the public internet.':
    '{url}でStackを自分のtailnetにのみ共有します。Funnelは使わず、インターネットには公開しません。',
  'The access token is still required for every request.':
    'すべてのリクエストで、引き続きアクセストークンが必要です。',
  'Stays on after Stack quits, until you press “Stop HTTPS sharing”.':
    'Stackを終了しても、「HTTPS共有を停止」を押すまで共有は続きます。',
  'HTTPS certificates aren’t enabled for your tailnet yet — Tailscale will give you a link to turn them on.':
    'このtailnetではHTTPS証明書がまだ有効になっていません。有効にするためのリンクがTailscaleから表示されます。',
  'Running…': '実行中…',
  'Run command': 'コマンドを実行',
  'Port 443 of this computer already serves something else in Tailscale, so Stack left it alone. Use the HTTP link below, or free 443 yourself.':
    'このパソコンのポート443は、Tailscaleで別の用途に使われているため、Stackは変更していません。下のHTTPリンクを使うか、ご自身でポート443を空けてください。',
  'The Tailscale command-line tool wasn’t found, so the HTTPS setup isn’t available. The HTTP link still works when “Allow other devices on this network” is on.':
    'Tailscaleのコマンドラインツールが見つからないため、HTTPSは設定できません。「このネットワーク上の他のデバイスを許可」がオンなら、HTTPリンクは使えます。',
  'Over Tailscale (HTTP)': 'Tailscale経由（HTTP）',
  'Encrypted by Tailscale end to end, but the browser sees plain HTTP. Prefer the HTTPS link if you have it.':
    '通信はTailscaleによってエンドツーエンドで暗号化されますが、ブラウザからは通常のHTTPに見えます。HTTPSリンクがある場合は、そちらをおすすめします。',
  'No link yet: set up HTTPS above, or turn on “Allow other devices on this network” for a plain http:// tailnet link.':
    'まだリンクがありません。上でHTTPSを設定するか、「このネットワーク上の他のデバイスを許可」をオンにすると、tailnet用のhttp:// リンクが使えます。',
  'Open Tailscale admin': 'Tailscale管理画面を開く',

  // Messages from the Rust backend (src-tauri/src/server/tailscale.rs)
  'Could not read `tailscale status`.': '`tailscale status` を読み取れませんでした。',
  'Turn on web access and Tailscale access first.':
    '先にWebアクセスとTailscaleアクセスをオンにしてください。',
  'Stack is not listening on this port. Check Web access and try again.':
    'Stackがこのポートで待ち受けていません。Webアクセスの設定を確認して、もう一度お試しください。',
  'The Tailscale command-line tool was not found.':
    'Tailscaleのコマンドラインツールが見つかりませんでした。',
  'Tailscale is not connected on this computer.': 'このパソコンはTailscaleに接続していません。',
  'Tailscale Funnel is on for port 443. Turn it off before sharing Stack.':
    'ポート443でTailscale Funnelがオンになっています。オフにしてからStackを共有してください。',
  'Already shared over HTTPS.': 'すでにHTTPSで共有しています。',
  'HTTPS port 443 on this device already serves something else. Stack left it unchanged.':
    'このデバイスのHTTPSポート443は、すでに別の用途に使われています。Stackは変更していません。',
  'Could not read the current Tailscale Serve configuration.':
    '現在のTailscale Serveの設定を読み取れませんでした。',
  'Stack is now shared with your tailnet over HTTPS.': 'StackをHTTPSでtailnetに共有しました。',
  'Tailscale needs Serve/HTTPS enabled for your tailnet first. Open the link, enable it, then try again.':
    '先にtailnetでServe/HTTPSを有効にする必要があります。リンクを開いて有効にしてから、もう一度お試しください。',
  'Tailscale did not respond in time.': 'Tailscaleが時間内に応答しませんでした。',
  'tailscale serve failed.': 'tailscale serveの実行に失敗しました。',
  'HTTPS sharing is already off.': 'HTTPS共有はすでにオフです。',
  'Port 443 is not serving Stack, so Stack left it unchanged.':
    'ポート443はStackを配信していないため、変更していません。',
  'Stopped sharing Stack over Tailscale HTTPS.': 'Tailscale HTTPSでのStackの共有を停止しました。',
  'tailscale serve off failed.': 'tailscale serve offの実行に失敗しました。',
};
