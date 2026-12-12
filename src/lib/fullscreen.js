// Prefer the per-key lock in AppProviders. The fullscreen option also affects Escape.
function needsBrowserKeyboardLock() {
  const platform = navigator.userAgentData?.platform ?? navigator.platform;
  return !navigator.keyboard?.lock && /^Win/.test(platform);
}

async function requestViewerFullscreen(element) {
  if (needsBrowserKeyboardLock()) {
    try {
      await element.requestFullscreen({ keyboardLock: 'browser' });
      return;
    } catch (error) {
      if (error.name !== 'NotSupportedError') throw error;
    }
  }
  await element.requestFullscreen();
}

/** Fullscreen is document-wide, but only the viewer that owns it may exit it. */
export function createFullscreenHandle(getElement) {
  return {
    get active() {
      const element = getElement();
      return Boolean(element && element.ownerDocument.fullscreenElement === element);
    },
    async enter() {
      const element = getElement();
      if (!element || this.active) return;
      if (element.ownerDocument.fullscreenElement) await element.ownerDocument.exitFullscreen();
      await requestViewerFullscreen(element);
    },
    async exit() {
      if (this.active) await getElement().ownerDocument.exitFullscreen();
    },
  };
}

function controlShortcut(key, code) {
  if (key === 'n') return 'next';
  if (key === 'p') return 'previous';
  // An IME can replace the character while leaving the physical key available.
  if (!key || key === 'unidentified' || key === 'process') {
    if (code === 'KeyN') return 'next';
    if (code === 'KeyP') return 'previous';
  }
  if (key === '=') return 'zoomIn';
  if (key === '-') return 'zoomOut';
  if (key === 'w') return 'fit';
  return undefined;
}

/** Match Control literally on every platform. Some layouts require Shift for "+". */
export function fullscreenShortcut(event) {
  if (event.defaultPrevented || event.altKey || event.metaKey) return undefined;
  const key = event.key.toLowerCase();
  if (event.ctrlKey && key === '+') return 'zoomIn';
  if (event.shiftKey) return undefined;
  if (event.ctrlKey) return controlShortcut(key, event.code);

  if (key === 'escape' && needsBrowserKeyboardLock() && !event.target.closest?.('[role="menu"], [role="menubar"]')) {
    return 'exit';
  }

  // Let menus, resize handles and other controls keep their arrow-key behavior.
  if (
    event.key.startsWith('Arrow') &&
    event.target.closest?.(
      '[role="menu"], [role="menubar"], [role="listbox"], [role="combobox"], [role="tree"], [role="tablist"], ' +
        '[role="slider"], .resize-handle, .divider, [data-rfd-drag-handle-draggable-id], video, audio',
    )
  ) {
    return undefined;
  }
  if (key === 'j' || event.key === 'ArrowDown') return 'next';
  if (key === 'k' || event.key === 'ArrowUp') return 'previous';
  return undefined;
}
