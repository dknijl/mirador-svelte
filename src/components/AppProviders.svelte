<script>
  import { onMount } from 'svelte';
  import { createFullscreenHandle, fullscreenShortcut } from '../lib/fullscreen';
  import { OSDReferences } from '../plugins/OSDReferences';
  import FullscreenShortcuts from './FullscreenShortcuts.svelte';
  let {
    theme,
    language,
    t,
    children,
    disableDrop = false,
    class: className = '',
    onChange,
    focusedWindowId,
    setNextCanvas,
    setPreviousCanvas,
  } = $props();
  let root;
  let fullscreen = $state(false);
  const handle = createFullscreenHandle(() => root);
  onMount(() => {
    fullscreen = handle.active;
    onChange?.(fullscreen, handle);
  });
  $effect(() => {
    if (!fullscreen || !navigator.keyboard?.lock) return;
    const keyboard = navigator.keyboard;
    keyboard.lock(['KeyN', 'KeyP', 'KeyW']).catch(() => {
      // Embedded viewers and browsers without permission still use the keydown handler.
    });
    return () => keyboard.unlock();
  });
  function fullscreenChanged() {
    if (fullscreen === handle.active) return;
    fullscreen = handle.active;
    onChange?.(fullscreen, handle);
  }
  function zoomImage(action) {
    const reference = OSDReferences.get(focusedWindowId);
    const viewer = reference?.current;
    if (!viewer?.viewport || !root.contains(viewer.element)) return;
    if (action === 'fit') reference.zoomToWorld(false);
    else viewer.viewport.zoomBy(action === 'zoomIn' ? 2 : 0.5).applyConstraints();
  }
  function handleShortcut(event) {
    if (!handle.active) return;
    const action = fullscreenShortcut(event);
    if (!action) return;

    const editing =
      event.isComposing ||
      event.key === 'Process' ||
      event.target.closest?.('input, textarea, select, [contenteditable], [role="textbox"]');
    if (editing || (!focusedWindowId && action !== 'exit') || root.querySelector('dialog[open]')) {
      // Suppress browser commands (including closing the tab) even without an image.
      if (event.ctrlKey) event.preventDefault();
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (action === 'exit') handle.exit();
    else if (action === 'next') setNextCanvas(focusedWindowId);
    else if (action === 'previous') setPreviousCanvas(focusedWindowId);
    else zoomImage(action);
  }
  const palette = $derived(theme?.palette ?? {});
</script>

<svelte:document onfullscreenchange={fullscreenChanged} />
<svelte:window onkeydowncapture={handleShortcut} />
<div
  bind:this={root}
  class="mirador-viewer-root fullscreen {className}"
  class:fullscreen-enabled={fullscreen}
  lang={language}
  dir={theme?.direction ?? 'ltr'}
  data-disable-iiif-drop={disableDrop ? '' : undefined}
  style:color-scheme={palette.mode ?? 'light'}
  style:--mirador-divider={palette.divider}
  style:--mirador-error={palette.error?.main}
  style:--mirador-secondary={palette.secondary?.main}
  style:--mirador-secondary-contrast={palette.secondary?.contrastText}
  style:--mirador-text-secondary={palette.text?.secondary}
  style:--mirador-modal-z-index={theme?.zIndex?.modal}
  style:--mirador-primary={palette.primary?.main}
  style:--mirador-paper={palette.background?.paper ?? palette.shades?.main}
  style:--mirador-background={palette.shades?.dark}
  style:--mirador-text={palette.text?.primary ?? (palette.mode === 'dark' ? '#fff' : '#222')}
  style:font-family={theme?.typography?.fontFamily ?? 'Roboto, Arial, sans-serif'}
>
  {@render children?.()}
  {#if fullscreen}
    <FullscreenShortcuts {t} />
  {/if}
</div>

<style>
  .mirador-viewer-root {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    color: var(--mirador-text);
    background: var(--mirador-background);
  }
  .mirador-viewer-root.fullscreen-enabled {
    width: 100%;
    height: 100%;
  }
  .mirador-viewer-root :global(button),
  .mirador-viewer-root :global(input),
  .mirador-viewer-root :global(select) {
    font: inherit;
  }
  .mirador-viewer-root :global(button) {
    cursor: pointer;
  }
  /* Embedding pages can reset the browser's default alignment for icon buttons. */
  .mirador-viewer-root :global(button[aria-label]) {
    text-align: center;
  }
  .mirador-viewer-root :global(:focus-visible) {
    outline: 2px solid var(--mirador-primary);
    outline-offset: -2px;
  }
</style>
