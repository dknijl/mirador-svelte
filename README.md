# Kokudor — An IIIF Image Viewer Built with Svelte

[日本語](README.ja.md)

Kokudor is a fork of [Mirador](https://github.com/ProjectMirador/mirador). See [COPYRIGHT](COPYRIGHT) for authorship and copyright details.

## Fullscreen shortcuts

Each time you enter **Full screen**, a shortcut guide appears in the upper-right corner for seven seconds. The shortcuts stay active in the focused window after the guide disappears.

- Press `↓`, `j`, or `Ctrl+n` to go to the next page.
- Press `↑`, `k`, or `Ctrl+p` to go to the previous page.
- Press `Ctrl++` or `Ctrl+=` to zoom in and `Ctrl+-` to zoom out.
- Press `Ctrl+w` to fit the entire image in the viewer.

On macOS, use Control (⌃) for navigation. Command (⌘) shortcuts stay available to the browser.

Some browsers reserve `Ctrl+w` for closing the tab. Use the **Reset zoom** button in those browsers.

Book view moves one spread at a time. Navigation pauses while you type in a field or compose text with an IME.

## Embed in Svelte, Vue or React

1. Build Kokudor from the root of this repository.

   ```sh
   npm ci
   npm run build
   ```

2. Copy `dist/kokudor.min.js` to your app’s static files directory (`static/` for SvelteKit, `public/` for Vite or Next.js). Save the following as `kokudor.html` beside it. Set `manifestId` to the IIIF manifest you want to display.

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

3. Paste this iframe into your Svelte markup, Vue template or React JSX. Adjust `src` if your app is served under a subpath.

   ```html
   <iframe src="/kokudor.html" title="Kokudor" width="100%" height="600"></iframe>
   ```
