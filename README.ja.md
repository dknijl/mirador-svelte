# Kokudor — Svelte で開発した IIIF 画像ビューア

[English](README.md)

Kokudor は [Mirador](https://github.com/ProjectMirador/mirador) からフォークしたプロジェクトです。作者と著作権については [COPYRIGHT](COPYRIGHT) をご覧ください。

## 全画面のショートカット

ビューアを全画面表示にするたびに、右上にショートカット一覧が7秒間表示されます。一覧が消えた後も、選択中の資料をキーでめくれます。

- 次のコマへ進むには `↓`、`j`、`Ctrl+n` のいずれかを押します。
- 前のコマへ戻るには `↑`、`k`、`Ctrl+p` のいずれかを押します。
- `Ctrl++` で画像を拡大し、`Ctrl+-` で縮小します。`Ctrl+=` でも拡大できます。
- `Ctrl+w` で画像全体を表示領域に合わせます。

Mac でも `Ctrl` は Control（⌃）キーです。`⌘N` と `⌘P` はブラウザの操作に使えます。

Windows ではビューアの「全画面」ボタンを押すと、ブラウザにキーボード操作の許可を要求します。ブラウザがキーをビューアに渡さない場合は、`Ctrl+n` で新しいウィンドウが開き、`Ctrl+p` で印刷画面が開き、`Ctrl+w` でタブが閉じることがあります。その場合は `↓` と `↑` でコマをめくり、ツールバーの「ズームを戻す」で画像全体を表示できます。

見開き表示では見開き単位で移動します。文字入力中や日本語の変換中はコマが移動しません。

## 翻刻オーバーレイと行のハイライト

ウィンドウに座標付きの翻刻を登録すると、該当するコマで画像右上の「翻刻」ボタンから縦書きの翻刻を重ねられます。座標と幅・高さの単位は IIIF Canvas の原寸ピクセルです。コマ番号は1始まり、行番号は0始まりです。同じ行の見出しと本文には同じ行番号を指定します。

```js
const manifestId = 'https://example.org/book/manifest';
const reader = Kokudor.viewer({ id: 'kokudor', windows: [{ id: 'book', manifestId }] });
reader.setTranscriptionRegions('book', manifestId, {
  1: [
    { line: 0, x: 320, y: 50, width: 40, height: 80, text: '京都' },
    { line: 0, x: 320, y: 140, width: 40, height: 80, text: 'の町' },
  ],
});
reader.highlightTranscriptionLine('book', 1, 0);
```

オーバーレイがオフでも行を強調できます。マウスが行を離れたら `highlightTranscriptionLine('book', 1, null)` で解除します。表示中のコマ以外への指定は無視されます。`setTranscriptionRegions('book', manifestId, null)` で登録を解除できます。座標と翻刻はビューアごとに保持し、ワークスペースのエクスポートには含めません。

ボタンの上端は CSS 変数 `--kokudor-transcription-top` で調整できます。選択中の背景と文字には `--kokudor-transcription-bg` と `--kokudor-transcription-fg` をセットで指定します。

## 書誌内の翻刻検索

`TranscriptionPanel` を `CompanionArea` に追加すると、ビューアの右側に目次と検索欄を表示できます。アプリ側で書誌ごとに公開対象の翻刻全文を用意し、1始まりのコマ番号をキーとする `pages` と、コマ順の見出し `headings` を渡します。空の `pages` ではパネルを表示しません。目次がない場合は検索欄が直接開きます。

`京都|江戸` と入力すると、どちらかの語を含むコマを先頭から順に表示します。1コマにつき最初の一致箇所を抜粋し、選択したコマに移動します。検索語はブラウザ内で照合し、サーバーには送信しません。

```js
import { TranscriptionPanel, getCanvasIndex, getCanvases, setCanvas, viewer } from 'kokudor';

const manifestId = 'https://example.org/book/manifest';
const pages = { 1: '京都の町', 3: '江戸の町' };
const headings = [{ page: 1, title: '巻一' }, { page: 3, title: '巻二' }];
const panel = {
  target: 'CompanionArea',
  mode: 'add',
  component: TranscriptionPanel,
  mapStateToProps(state, props) {
    const { position, windowId, store } = props;
    if (position !== 'right' || windowId !== 'book' || state.windows[windowId]?.manifestId !== manifestId) return {};
    return {
      pages,
      headings,
      currentPage: getCanvasIndex(state, props) + 1,
      language: state.config.language,
      onSelect(page) {
        const canvas = getCanvases(store.getState(), props)[page - 1];
        if (canvas) store.dispatch(setCanvas(windowId, canvas.id));
      },
    };
  },
};
viewer({ id: 'kokudor', language: 'ja', windows: [{ id: 'book', manifestId }] }, [panel]);
```

## Svelte・Vue・React に埋め込む

1. このリポジトリのルートで Kokudor をビルドします。

   ```sh
   npm ci
   npm run build
   ```

2. `dist/kokudor.min.js` をアプリの静的ファイル用ディレクトリ（SvelteKit なら `static/`、Vite や Next.js なら `public/`）にコピーします。同じ場所に以下の内容を `kokudor.html` として保存し、`manifestId` に表示したい資料の IIIF マニフェスト URL を指定します。

   ```html
   <!doctype html>
   <meta charset="utf-8">
   <title>Kokudor</title>
   <div id="kokudor" style="position: absolute; inset: 0"></div>
   <script src="./kokudor.min.js"></script>
   <script src="./viewer-init.js"></script>
   ```

   次の初期化コードを同じディレクトリに `viewer-init.js` として保存します。

   ```js
   Kokudor.viewer({
     id: 'kokudor',
     windows: [{ manifestId: 'https://kokusho.nijl.ac.jp/biblio/200013800/manifest' }],
   });
   ```

3. 以下の iframe を Svelte のマークアップ、Vue のテンプレート、または React の JSX に貼り付けます。アプリをサブパスで公開する場合は、`src` を公開先に合わせてください。

   ```html
   <iframe src="/kokudor.html" title="Kokudor" width="100%" height="600"></iframe>
   ```

## 埋め込み時のセキュリティ設定

接続先と共有範囲は、`Kokudor.viewer` を呼び出すアプリ側で設定します。[設定例](README.md#security-settings-for-embedded-viewers)の URL は、自分の環境に合わせて変更してください。オリジンにはスキームと必要に応じてポート番号を含め、パスや末尾のスラッシュは付けません。

- **IIIF 認証**は既定で無効です。発行元と画像サーバーが同じオリジンでも、`auth.tokenServiceOrigins` にトークン発行先の完全な HTTPS URL と、送信を許可する画像サーバーの HTTPS オリジンを指定します。無効なオリジンが含まれる項目は使えません。ログインとログアウトのサービスは発行元と同じオリジンに置きます。応答の待ち時間は 60 秒です。更新時は対応表全体を指定し、認証を無効にするには空のオブジェクトを渡します。
- **JSON の取得**では、Cookie、フックが追加した独自ヘッダーやリクエスト本文を送れるのは `requests.credentialOrigins` に明示した HTTPS オリジンだけです。それ以外は GET で取得し、フックのヘッダーは `Accept` と `Accept-Language` だけを残します。この 2 つのヘッダーや URL に秘密情報を含めないでください。IIIF トークンは別途判定します。認証情報を送る場合や接続先を限定する場合は、リダイレクト先の最終 URL を指定してください。
- **資料の取得先**を限定するには `requests.allowedOrigins` を指定します。画像や動画、検索候補も対象です。この設定を使うと説明文中の画像は非表示になります。画像だけを非表示にする場合は `requests.allowInlineImages` を `false` にします。
- **ワークスペースの共有**では、配置や表示中のページ、目録の URL を保存します。認証情報、アプリの設定、キャッシュ、プラグイン固有の設定は引き継ぎません。共有可能なマニフェスト、キャンバス、目録のオリジンは `workspaceShareOrigins` で限定できます。公開可否は URL だけでは判断できないため、コピー前に内容を確認してください。認証情報、クエリ、フラグメントを含む URL は使えません。上限はウィンドウ 50 個、目録 500 件、JSON 100 万文字です。外部から受け取った JSON は取り込み画面で読み込んでください。

### ビューアのレスポンスに CSP を設定する

[Netlify の設定](netlify.toml)では、スクリプト、フレーム、埋め込み元を同一オリジンに制限します。Svelte のインラインスタイルと、公開資料の HTTPS 配信先は許可します。公開デモでは外部の認証サービスを無効にしています。

別のサーバーから配信する場合は、ビューアのレスポンスに CSP ヘッダーを設定してください。ログインが必要なサイトでは、ビューアを別オリジンに置き、[ヘッダーの例](README.md#enforce-csp-on-the-viewer-response)を参考に埋め込み元、認証フレーム、画像タイル、メディアなどの配信先を限定してください。検証環境では実際のレスポンスヘッダー、ログイン、有効期限切れ、ログアウト、ビューア 2 つの同時使用を確認します。プラグインはアプリと同じ権限で動きます。CI のジョブ概要には配布用 JavaScript のハッシュ値を記録します。
