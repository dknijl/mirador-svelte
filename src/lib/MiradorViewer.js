import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { transcriptionContext } from '../svelte/transcriptionContext';
import { getCanvasIndex, getWindow } from '../state/selectors';
import Viewer from '../components/Viewer.svelte';
import { filterValidPlugins } from '../extend/pluginPreprocessing';
import createPluggableStore from '../state/pluggableStore';

export default class MiradorViewer {
  constructor(config, viewerConfig = {}) {
    this.transcriptions = new SvelteMap();
    this.config = config;
    this.plugins = filterValidPlugins(viewerConfig.plugins || []);
    this.store = viewerConfig.store || createPluggableStore(config, this.plugins);
    if (config.id) this.renderInto(document.getElementById(config.id));
  }

  /** Supply public regions by one-based page number, or pass null to remove them. */
  setTranscriptionRegions(windowId, manifestId, regions) {
    if (!regions) {
      this.transcriptions.delete(windowId);
      return;
    }
    this.transcriptions.set(windowId, { manifestId, regions, selection: null });
  }

  /** Highlight a zero-based line in the active canvas. Ignore late events from other pages. */
  highlightTranscriptionLine(windowId, page, line) {
    const book = this.transcriptions.get(windowId);
    const state = this.store.getState();
    if (!book || getWindow(state, { windowId })?.manifestId !== book.manifestId) return;
    if (getCanvasIndex(state, { windowId }) + 1 !== page) return;
    const selection = Number.isInteger(line) && line >= 0 ? { page, line } : null;
    this.transcriptions.set(windowId, { ...book, selection });
  }

  renderInto(container, options = {}) {
    if (!container) throw new Error('The viewer requires a DOM container.');
    this.unmount();
    this.container = container;
    this.root = mount(Viewer, {
      target: container,
      context: new Map([[transcriptionContext, this.transcriptions]]),
      props: { store: this.store, plugins: this.plugins, ...options },
    });
    flushSync();
  }

  unmount() {
    if (!this.root) return;
    unmount(this.root);
    this.root = undefined;
    this.container = undefined;
  }
}
