/** Sidebar, title and status bars, library pages, favorites, onboarding. */
export const library: Record<string, string> = {
  // App, first launch
  'Add your first folder': '最初のフォルダを追加',
  'Point Stack to a sample library folder to start indexing.':
    'サンプルライブラリのフォルダを指定すると、インデックス作成が始まります。',

  // What's New, error boundary
  "What's new": '更新内容',
  "What's new · v{version}": '更新内容 · v{version}',
  'Close (Esc)': '閉じる（Esc）',
  'Got it': 'OK',
  'Something went wrong': '問題が発生しました',
  'Try again': '再試行',

  // Sidebar and navigation
  'Library navigation': 'ライブラリのナビゲーション',
  'Open navigation': 'ナビゲーションを開く',
  'Close navigation': 'ナビゲーションを閉じる',
  'Drag to expand · Double-click to expand': 'ドラッグで展開 · ダブルクリックで展開',
  'Drag to resize · Double-click to reset': 'ドラッグで幅を調整 · ダブルクリックでリセット',
  'Collapse favorites': 'お気に入りを折りたたむ',
  'Expand favorites': 'お気に入りを展開',
  'Collapse {name}': '{name}を折りたたむ',
  'Expand {name}': '{name}を展開',

  // Title bar, window controls
  '{name} — drag to your DAW': '{name} — DAWにドラッグできます',
  'Switch to light theme': 'ライトテーマに切り替え',
  'Switch to dark theme': 'ダークテーマに切り替え',
  Minimize: '最小化',
  Maximize: '最大化',

  // Status bar, scan progress
  'Indexing {indexed}{slash}{total} {files}': 'インデックス作成中{indexed}{slash}{total} {files}',
  'Indexing {indexed} / {total}': 'インデックス作成中{indexed} / {total}',
  'Indexed {count} files': 'インデックス済み{count}ファイル',
  files: 'ファイル',
  '{count} files': '{count}ファイル',
  Ready: '準備完了',
  'Cancel indexing': 'インデックス作成を中止',
  'Indexing library': 'ライブラリのインデックスを作成中',
  'Finalising…': '仕上げ中…',
  'Scanning and cataloguing your sounds…': 'サウンドをスキャンして整理しています…',
  '1 file removed externally': 'アプリの外で1件のファイルが削除されました',
  '{count} files removed externally': 'アプリの外で{count}件のファイルが削除されました',

  // Updates
  'Not now': '今はしない',
  'Download and install': 'ダウンロードしてインストール',
  'Downloading…': 'ダウンロード中…',
  'Downloading — {percent}%': 'ダウンロード中 — {percent}%',
  Later: '後で',
  'Restart now': '今すぐ再起動',
  Dismiss: '閉じる',
  Updating: '更新中',
  Restart: '再起動',
  Failed: '失敗',
  Update: '更新',
  'Update Stack': 'Stackを更新',
  'Stack update': 'Stackの更新',
  'Downloading Stack {version}': 'Stack {version}をダウンロード中',
  'Stack {version} is installed — restart to finish':
    'Stack {version}をインストールしました。再起動すると完了します',
  'Stack {version} is available': 'Stack {version}を利用できます',
  'Version {version}': 'バージョン{version}',
  'Version {version} is installed': 'バージョン{version}をインストールしました',
  'The update did not install': '更新をインストールできませんでした',
  'The update did not install.': '更新をインストールできませんでした。',
  'Stack will close and reopen. Anything playing stops; your library and settings are untouched.':
    'Stackはいったん終了して起動し直します。再生中の音は止まりますが、ライブラリと設定は変わりません。',

  // Packs
  '{count} pack': '{count}パック',
  '{count} packs': '{count}パック',
  Pack: 'パック',
  packs: 'パック',
  'No packs yet. Add a folder to start.': 'パックはまだありません。フォルダを追加して始めましょう。',
  'No packs yet. Add a folder to start indexing.':
    'パックはまだありません。フォルダを追加すると、インデックス作成が始まります。',
  'Deleting…': '削除中…',
  'Rescanning…': '再スキャン中…',
  'Browse pack': 'パックを開く',
  'Rescan pack': 'パックを再スキャン',
  'Delete pack from library': 'ライブラリからパックを削除',
  'Add a description for this pack…': 'このパックの説明を追加…',
  Playground: 'プレイグラウンド',
  'Moving folder...': 'フォルダを移動中…',

  // Pack cover
  'Edit folder cover': 'フォルダのカバーを編集',
  'Cover · {name}': 'カバー · {name}',
  'Paste (⌘V) · drop a file · fetch from URL': '貼り付け（⌘V）· ファイルをドロップ · URLから取得',
  'Drop an image here or paste': 'ここに画像をドロップするか、貼り付けてください',
  'Fetch from URL': 'URLから取得',
  'https://…image.jpg or a page with og:image': 'https://…image.jpgまたはog:imageのあるページ',
  Fetch: '取得',
  'Fetching…': '取得中…',
  'Upload file…': 'ファイルを選択…',
  'Upload image…': '画像を選択…',
  'Paste from clipboard': 'クリップボードから貼り付け',
  'Remove artwork': 'アートワークを削除',
  'Click to paste from clipboard or upload an image':
    'クリックすると、クリップボードから貼り付けるか、画像を選択できます',
  unknown: '不明',
  'Unsupported image type: {type}. Use PNG, JPG or WebP.':
    '対応していない画像形式です：{type}。PNG、JPG、WebPを使ってください。',
  'Unsupported image type: "{type}". Use PNG, JPG, or WebP.':
    '対応していない画像形式です：「{type}」。PNG、JPG、WebPを使ってください。',
  'Could not save artwork: {error}': 'アートワークを保存できませんでした：{error}',
  'Save failed: {error}': '保存に失敗しました：{error}',
  'could not read {path}': '{path}を読み込めませんでした',
  'Drop failed: {error}': 'ドロップに失敗しました：{error}',
  'Clipboard read not supported here. Paste directly (⌘V) inside the modal.':
    'この環境ではクリップボードを読み取れません。このダイアログ内で直接貼り付けてください（⌘V）。',
  'Clipboard does not contain an image or URL.': 'クリップボードに画像もURLもありません。',
  'Clipboard read failed: {error}': 'クリップボードの読み取りに失敗しました：{error}',
  'Fetch failed: {error}': '取得に失敗しました：{error}',
  'Remove failed: {error}': '削除に失敗しました：{error}',

  // Splice
  'Splice library found — {count} packs': 'Spliceライブラリが見つかりました — {count}パック',
  'Splice library found — {packs} packs across {folders} folder':
    'Spliceライブラリが見つかりました — {folders}フォルダに{packs}パック',
  'Splice library found — {packs} packs across {folders} folders':
    'Spliceライブラリが見つかりました — {folders}フォルダに{packs}パック',
  '{root} · {count} folders': '{root} · {count}フォルダ',
  Import: 'インポート',
  'Importing…': 'インポート中…',
  'Import {count} more': 'さらに{count}件をインポート',
  'Dismiss Splice import': 'Spliceのインポート案内を閉じる',
  'Looking for a Splice library…': 'Spliceライブラリを探しています…',
  'No Splice library found': 'Spliceライブラリが見つかりません',
  'Add the folder from Settings if you keep it somewhere unusual.':
    '通常と違う場所に保存している場合は、設定からフォルダを追加してください。',

  // Favorites
  '{count} item': '{count}件',
  '{count} items': '{count}件',
  'This folder is empty. Drag a favorite sample here to add it.':
    'このフォルダは空です。お気に入りのサンプルをここにドラッグすると追加できます。',
  'No favorites yet. Heart a sample to add it here.':
    'お気に入りはまだありません。サンプルのハートを押すと、ここに追加されます。',
  'All favorites': 'すべてのお気に入り',
  'New folder': '新規フォルダ',
  'Create folder': 'フォルダを作成',
  'Delete folder': 'フォルダを削除',
  'Folder settings': 'フォルダ設定',
  'Folder settings…': 'フォルダ設定…',
  'Folder name': 'フォルダ名',
  Name: '名前',
  Color: 'カラー',
  'Set color {color}': 'カラーを{color}に設定',
  'Custom color': 'カスタムカラー',
  'Choose a custom color': 'カスタムカラーを選択',

  // Presets, MIDI, overlay
  'Search presets, synths, categories…': 'プリセット、シンセ、カテゴリを検索…',
  'No presets indexed.': 'インデックス済みのプリセットはありません。',
  'Search MIDI files, packs, instruments…': 'MIDIファイル、パック、楽器を検索…',
  'No MIDI files indexed.': 'インデックス済みのMIDIファイルはありません。',
  'Close overlay': 'オーバーレイを閉じる',
  'Search and drag files to your DAW...': '検索して、ファイルをDAWにドラッグ…',
  'Loading library...': 'ライブラリを読み込み中…',
  'No results found': '該当する結果はありません',
  'Drag files from rows directly into your DAW': '行からファイルをDAWへ直接ドラッグできます',

  // Onboarding
  'Onboarding {current}/{total}': 'はじめに{current}/{total}',
  Skip: 'スキップ',
  Back: '戻る',
  Next: '次へ',
  Finish: '完了',
  'Library setup': 'ライブラリの設定',
  'Open Settings and use Watched Folders to add your sample library. Stack will index it and keep it in sync.':
    '設定を開き、「監視フォルダ」からサンプルライブラリを追加してください。Stackがインデックスを作成し、内容を同期し続けます。',
  'Settings page': '設定画面',
  'Watched Folders': '監視フォルダ',
  'Watched folders': '監視フォルダ',
  'Re-scan all': 'すべて再スキャン',
  'Open Settings': '設定を開く',
  'Project workflow': 'プロジェクトの流れ',
  'Create and open projects': 'プロジェクトの作成と管理',
  'Go to Projects to add DAW project folders and open them as focused workspaces with versions and metadata.':
    '「プロジェクト」でDAWのプロジェクトフォルダを追加すると、バージョンやメタデータを確認できる専用の作業画面として開けます。',
  'Projects tab': 'プロジェクトタブ',
  'Add project folder': 'プロジェクトフォルダを追加',
  'Open Project': 'プロジェクトを開く',
  'Open Projects': 'プロジェクトを開く',
  Editing: '編集',
  'Use the edit tool': '編集ツールを使う',
  'In Browser, select a sample and open the editor from the bottom panel. Trim, reverse, and export edits quickly.':
    '「ブラウザ」でサンプルを選び、下部パネルからエディターを開きます。トリミングやリバースを行い、編集結果をすばやく書き出せます。',
  'Browser tab': 'ブラウザタブ',
  'Select sample': 'サンプルを選択',
  'Editor tools': '編集ツール',
  'Open Browser': 'ブラウザを開く',
  '+ Add': '+ 追加',
  'Sample editor': 'サンプルエディター',
};
