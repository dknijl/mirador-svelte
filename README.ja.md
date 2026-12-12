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

ブラウザがショートカットを優先する環境では、`Ctrl+w` でタブが閉じることがあります。その場合はツールバーの「ズームを戻す」を使ってください。

見開き表示では見開き単位で移動します。文字入力中や日本語の変換中はコマが移動しません。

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
   <script>
     Kokudor.viewer({
       id: 'kokudor',
       windows: [{ manifestId: 'https://kokusho.nijl.ac.jp/biblio/200013800/manifest' }],
     });
   </script>
   ```

3. 以下の iframe を Svelte のマークアップ、Vue のテンプレート、または React の JSX に貼り付けます。アプリをサブパスで公開する場合は、`src` を公開先に合わせてください。

   ```html
   <iframe src="/kokudor.html" title="Kokudor" width="100%" height="600"></iframe>
   ```
