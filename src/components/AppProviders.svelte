<script>
  import { onMount } from 'svelte';
  import { createFullscreenHandle } from '../lib/fullscreen';
  let {
    theme,
    language,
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
  function fullscreenChanged() {
    if (fullscreen === handle.active) return;
    fullscreen = handle.active;
    onChange?.(fullscreen, handle);
  }
  function navigateCanvas(event) {
    if (!handle.active || event.defaultPrevented || event.altKey || event.metaKey || event.shiftKey) return;
    const key = event.key.toLowerCase();
    const next = key === (event.ctrlKey ? 'n' : 'j');
    const previous = key === (event.ctrlKey ? 'p' : 'k');
    if (!next && !previous) return;

    const editing = event.isComposing || event.target.closest?.('input, textarea, select, [contenteditable], [role="textbox"]');
    if (editing || !focusedWindowId || root.querySelector('dialog[open]')) {
      // Suppress print and new window without consuming typed characters.
      if (event.ctrlKey) event.preventDefault();
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (next) setNextCanvas(focusedWindowId);
    else setPreviousCanvas(focusedWindowId);
  }
  const palette = $derived(theme?.palette ?? {});
</script>

<svelte:document onfullscreenchange={fullscreenChanged} onkeydowncapture={navigateCanvas} />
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
  .mirador-viewer-root :global(:focus-visible) {
    outline: 2px solid var(--mirador-primary);
    outline-offset: -2px;
  }
</style>
