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

On Windows, the viewer's **Full screen** button requests keyboard control from the browser. If the browser keeps these shortcuts, `Ctrl+n` may open a window, `Ctrl+p` may open the print dialog, and `Ctrl+w` may close the tab. In that case, use `↓` and `↑` to turn pages and **Reset zoom** to fit the image.

Book view moves one spread at a time. Navigation pauses while you type in a field or compose text with an IME.

## Transcription overlay and line highlighting

Register regions on a viewer instance after creating a window. The built-in **Overlay** button appears on pages with valid regions. The image stays draggable while text is shown. The coordinates are native IIIF canvas pixels. Pages start at 1 and lines start at 0. Give all fragments of one line the same line number.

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

Pass `null` as the last argument to clear the highlight or remove the registered regions, respectively. Highlights also work with the overlay off. The viewer ignores highlights for inactive pages. Regions stay local to the viewer and are excluded from workspace exports. Use the CSS custom property `--kokudor-transcription-top` to position the button below other controls. Set `--kokudor-transcription-bg` and `--kokudor-transcription-fg` together to style its pressed state.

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
   <script src="./viewer-init.js"></script>
   ```

   Save the initialization code as `viewer-init.js` in the same directory.

   ```js
   Kokudor.viewer({
     id: 'kokudor',
     windows: [{ manifestId: 'https://kokusho.nijl.ac.jp/biblio/200013800/manifest' }],
   });
   ```

3. Paste this iframe into your Svelte markup, Vue template or React JSX. Adjust `src` if your app is served under a subpath.

   ```html
   <iframe src="/kokudor.html" title="Kokudor" width="100%" height="600"></iframe>
   ```

## Security settings for embedded viewers

Configure trust in the application that calls `Kokudor.viewer`. The following example permits a separate image server for one IIIF Auth token service. Replace the example URLs with your own. Origin entries include the scheme and any non-default port, with no path or trailing slash.

```js
Kokudor.viewer({
  id: 'kokudor',
  windows: [{ manifestId: 'https://collections.example.org/book/manifest' }],
  auth: {
    tokenServiceOrigins: {
      'https://login.example.org/token': ['https://images.example.org'],
    },
  },
  requests: {
    allowedOrigins: ['https://collections.example.org', 'https://images.example.org'],
    credentialOrigins: [],
    allowInlineImages: false,
  },
  workspaceShareOrigins: ['https://collections.example.org'],
});
```

- **IIIF Auth is opt-in.** Map each exact HTTPS token endpoint to the HTTPS image origins it may authorize, including when the provider and image server share an origin. Missing or empty maps disable sign-in. An invalid origin disables the entry. Login and logout must share the token endpoint’s origin. Token frames wait up to 60 seconds for one matching reply. Supply the complete map on updates because it replaces previous grants.
- **Host credentials are separate.** Only exact HTTPS origins in `requests.credentialOrigins` can receive browser credentials, custom headers or request bodies from hooks. Other JSON requests use GET and keep only `Accept` and `Accept-Language` from hook headers. Keep secrets out of these headers and URLs. IIIF bearer tokens are added separately after hooks. Use final URLs because credentialed requests and requests with an explicit origin list reject redirects.
- **Public browsing** allows HTTP and HTTPS resources by default. `allowedOrigins` limits initial resource destinations, including images, media and autocomplete. Configuring this list also disables inline HTML images. Set `allowInlineImages: false` to suppress them in an open viewer. Browser-managed media, redirects, plugin traffic and tile requests also need a deployment Content Security Policy.
- **Workspace sharing** copies a versioned view with window positions, canvas references and catalog URLs. The clipboard format omits session data, cached manifests, host configuration and plugin-specific settings. Review the preview before sharing. Only share public identifiers. Set `workspaceShareOrigins` to restrict manifest, canvas and catalog references. The viewer cannot infer whether a URL is private. It rejects links containing credentials, queries or fragments, and limits clipboard workspaces to 50 windows, 500 catalog entries and 1,000,000 characters. Compatible older layouts import with local policy intact. Use the workspace dialog for untrusted JSON. Raw Redux actions and plugins are trusted application code.

### Enforce CSP on the viewer response

The [Netlify policy](netlify.toml) enforces same-origin scripts, frames and embedding. It permits inline styles for Svelte and HTTPS resources for public browsing. The public demos do not grant any external authentication provider access. Applications that serve the bundle elsewhere must set their own response header.

For a protected viewer hosted separately from its parent, adapt the following header to the example above. Replace the parent, token frame and resource origins with approved hosts. Include every required tile and media origin. Keep the initialization script local.

```http
Content-Security-Policy: default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-ancestors https://portal.example.org; frame-src https://login.example.org; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://collections.example.org https://images.example.org; img-src 'self' https://images.example.org data: blob:; media-src 'self' https://images.example.org blob:
```

In staging, check the actual response headers, sign-in, expiry, logout and two concurrent viewers. Review plugins as privileged dependencies. CI records the tested JavaScript bundle digests in the job summary for release comparison.
