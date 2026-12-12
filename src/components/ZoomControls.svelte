<script>
  import { createSubscriber } from 'svelte/reactivity';

  let {
    windowId = '',
    updateViewport = () => {},
    viewer = {},
    zoomToWorld = () => {},
    osdViewer = undefined,
    t = (key) => key,
  } = $props();
  const osd = $derived(osdViewer?.current);
  const subscribe = $derived(viewportSubscriber(osd));

  // OpenSeadragon changes the viewport in place, including when the image loads.
  function viewportSubscriber(instance) {
    if (!instance) return;
    return createSubscriber((update) => {
      const events = ['zoom', 'reset-size', 'after-resize', 'rotate'];
      events.forEach((event) => instance.addHandler(event, update));
      return () => events.forEach((event) => instance.removeHandler(event, update));
    });
  }

  const { currentZoom, minZoom, maxZoom } = $derived.by(() => {
    subscribe?.();
    const viewport = osd?.viewport;
    return {
      currentZoom: viewport?.getZoom() ?? viewer?.zoom,
      minZoom: viewport?.getMinZoom(),
      maxZoom: viewport?.getMaxZoom(),
    };
  });

  function zoomIn() {
    updateViewport(windowId, { zoom: maxZoom == null ? currentZoom * 2 : Math.min(currentZoom * 2, maxZoom) });
  }
  function zoomOut() {
    updateViewport(windowId, { zoom: minZoom == null ? currentZoom / 2 : Math.max(currentZoom / 2, minZoom) });
  }
  function rotate() {
    const currentRotation = osd?.viewport?.getRotation() ?? viewer?.rotation ?? 0;
    updateViewport(windowId, { rotation: (((currentRotation + 90) % 360) + 360) % 360 });
  }
</script>

<div class="mirador-zoom-controls">
  <button type="button" aria-label={t('zoomIn')} disabled={maxZoom != null && currentZoom >= maxZoom} onclick={zoomIn}>
    <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12M10 4v12" /></svg>
  </button>
  <button type="button" aria-label={t('zoomOut')} disabled={minZoom != null && currentZoom <= minZoom} onclick={zoomOut}>
    <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 10h12" /></svg>
  </button>
  <button type="button" aria-label={t('zoomReset')} onclick={() => zoomToWorld(false)}>
    <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M4 9 10 3l6 6v8H4Z" /></svg>
  </button>
  <button type="button" aria-label={t('rotate')} onclick={rotate}>
    <svg aria-hidden="true" viewBox="0 0 20 20"><path d="M17 10a7 7 0 1 1-2.05-4.95L17 7m-4 0h4V3" /></svg>
  </button>
</div>

<style>
  .mirador-zoom-controls {
    display: flex;
    flex-direction: row;
    justify-content: center;
  }
  button {
    background: transparent;
    border: 0;
    border-radius: 50%;
    color: inherit;
    cursor: pointer;
    display: grid;
    height: 38px;
    padding: 0;
    place-items: center;
    width: 38px;
  }
  svg {
    fill: none;
    height: 20px;
    stroke: currentColor;
    stroke-linejoin: round;
    stroke-width: 2;
    width: 20px;
  }
  button:hover:not(:disabled) {
    background: rgb(127 127 127 / 18%);
  }
  button:disabled {
    cursor: default;
    opacity: 0.45;
  }
</style>
