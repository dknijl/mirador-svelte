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
      await element.requestFullscreen();
    },
    async exit() {
      if (this.active) await getElement().ownerDocument.exitFullscreen();
    },
  };
}

/** Match Control literally on every platform. Some layouts require Shift for "+". */
export function fullscreenShortcut(event) {
  if (event.defaultPrevented || event.altKey || event.metaKey) return undefined;
  const key = event.key.toLowerCase();
  if (event.ctrlKey && key === '+') return 'zoomIn';
  if (event.shiftKey) return undefined;
  if (event.ctrlKey) {
    if (key === 'n') return 'next';
    if (key === 'p') return 'previous';
    if (key === '=') return 'zoomIn';
    if (key === '-') return 'zoomOut';
    if (key === 'w') return 'fit';
    return undefined;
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
