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

- **IIIF Auth** requires HTTPS. Login and logout must share the token endpoint's origin. By default a token can authorize image metadata only on that origin. An explicit `tokenServiceOrigins` map replaces this default. Use the exact token service URL as the key. An empty map disables these providers. Token frames wait up to 60 seconds for one matching reply.
- **JSON requests** omit browser credentials and remove Authorization headers by default. Set `credentialOrigins` only for HTTPS origins that need host-supplied credentials. Hooks must scope any custom secrets themselves. IIIF bearer tokens are added separately after the hooks run. Credentialed requests and requests with an explicit origin list reject redirects. Use final URLs.
- **Public browsing** allows HTTP and HTTPS resources by default. `allowedOrigins` limits initial resource destinations, including images, media and autocomplete. Configuring this list also disables inline HTML images. Set `allowInlineImages: false` to suppress them in an open viewer. Browser-managed media, redirects, plugin traffic and tile requests also need a deployment Content Security Policy.
- **Workspace sharing** copies a versioned view with window positions, canvas references and catalog URLs. The clipboard format omits session data, cached manifests, host configuration and plugin-specific settings. Review the preview before sharing. Only share public identifiers. Set `workspaceShareOrigins` to restrict manifest, canvas and catalog references. The viewer cannot infer whether a URL is private. It rejects links containing credentials, queries or fragments, and limits clipboard workspaces to 50 windows, 500 catalog entries and 1,000,000 characters. Compatible older layouts import with local policy intact. Use the workspace dialog for untrusted JSON. Raw Redux actions and plugins are trusted application code.

For account portals, serve the viewer on a separate origin and restrict embedding with `frame-ancestors` on the viewer response. Netlify preview headers include a report-only policy. Test the intended parent, scripts, login, media and tile hosts in staging before enforcing a site-specific policy. Move the inline initialization above to an approved script when using a strict script policy. Review plugins as privileged dependencies. CI records the tested JavaScript bundle digests in the job summary for release comparison.
