/* eslint-disable testing-library/no-node-access -- The fullscreen API operates on document and DOM element identity. */
import { createFullscreenHandle } from '@src/lib/fullscreen';
import { fireEvent, screen } from '@testing-library/dom';
import { act, render, markup } from '@tests/utils/test-utils';
import AppProviders from '@src/components/AppProviders.svelte';

describe('viewer fullscreen', () => {
  let element;
  let handle;
  beforeEach(() => {
    element = document.createElement('div');
    element.requestFullscreen = vi.fn().mockResolvedValue();
    document.exitFullscreen = vi.fn().mockResolvedValue();
    document.fullscreenElement = null;
    handle = createFullscreenHandle(() => element);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete document.exitFullscreen;
    delete document.fullscreenElement;
  });
  it('requests only the conflicting keys for its own fullscreen session and releases them on exit', () => {
    const keyboard = { lock: vi.fn().mockResolvedValue(), unlock: vi.fn() };
    vi.stubGlobal('navigator', { keyboard });
    const view = render(AppProviders);
    document.fullscreenElement = element;
    fireEvent(document, new Event('fullscreenchange'));
    expect(keyboard.lock).not.toHaveBeenCalled();
    document.fullscreenElement = view.container.querySelector('.mirador-viewer-root');
    fireEvent(document, new Event('fullscreenchange'));
    expect(keyboard.lock).toHaveBeenCalledExactlyOnceWith(['KeyN', 'KeyP', 'KeyW']);
    document.fullscreenElement = null;
    fireEvent(document, new Event('fullscreenchange'));
    expect(keyboard.unlock).toHaveBeenCalledOnce();
  });

  it('still handles delivered Control shortcuts when the browser declines keyboard lock', async () => {
    const keyboard = { lock: vi.fn().mockRejectedValue(new Error('Not allowed')), unlock: vi.fn() };
    vi.stubGlobal('navigator', { keyboard });
    const setNextCanvas = vi.fn();
    const view = render(AppProviders, { focusedWindowId: 'one', setNextCanvas });
    document.fullscreenElement = view.container.querySelector('.mirador-viewer-root');
    fireEvent(document, new Event('fullscreenchange'));
    await Promise.resolve();
    expect(fireEvent.keyDown(document, { key: 'n', ctrlKey: true })).toBe(false);
    expect(setNextCanvas).toHaveBeenCalledOnce();
    view.unmount();
  });
  it('shows the shortcut guide for seven seconds on each fullscreen entry and hides it immediately on exit', () => {
    vi.useFakeTimers();
    const setNextCanvas = vi.fn();
    const setPreviousCanvas = vi.fn();
    const view = render(AppProviders, { focusedWindowId: 'one', setNextCanvas, setPreviousCanvas });
    const root = view.container.querySelector('.mirador-viewer-root');
    const fullscreen = (target) => {
      document.fullscreenElement = target;
      fireEvent(document, new Event('fullscreenchange'));
    };
    const advance = (ms) => act(() => vi.advanceTimersByTime(ms));

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fullscreen(element);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    fullscreen(root);
    expect(screen.getByRole('row', { name: 'Next item ↓ j Ctrl+n' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Previous item ↑ k Ctrl+p' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Zoom in Ctrl++' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Zoom out Ctrl+-' })).toBeInTheDocument();
    expect(screen.getByRole('row', { name: 'Fit to screen Ctrl+w' })).toBeInTheDocument();
    advance(2000);
    fullscreen(null);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    fullscreen(root);
    advance(6999);
    expect(screen.getByRole('status')).toBeInTheDocument();
    advance(1);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(root).toHaveClass('fullscreen-enabled');

    // On macOS, Control still navigates after the guide disappears. Command belongs to the browser.
    expect(fireEvent.keyDown(root, { key: 'n', metaKey: true })).toBe(true);
    expect(fireEvent.keyDown(root, { key: 'p', metaKey: true })).toBe(true);
    expect(fireEvent.keyDown(root, { key: 'n', ctrlKey: true })).toBe(false);
    expect(setNextCanvas).toHaveBeenCalledExactlyOnceWith('one');
    expect(fireEvent.keyDown(root, { key: 'p', ctrlKey: true })).toBe(false);
    expect(setPreviousCanvas).toHaveBeenCalledExactlyOnceWith('one');
  });
  it('starts inactive and requests fullscreen on its viewer', async () => {
    expect(handle.active).toBe(false);
    await handle.enter();
    expect(element.requestFullscreen).toHaveBeenCalledOnce();
    expect(document.exitFullscreen).not.toHaveBeenCalled();
  });
  it('falls back to ordinary fullscreen only when the keyboard lock option is unsupported', async () => {
    vi.stubGlobal('navigator', { userAgentData: { platform: 'Windows' } });
    element.requestFullscreen.mockRejectedValueOnce(new DOMException('Unsupported mode', 'NotSupportedError'));
    await handle.enter();
    expect(element.requestFullscreen.mock.calls).toEqual([[{ keyboardLock: 'browser' }], []]);

    const denied = new DOMException('Denied', 'NotAllowedError');
    element.requestFullscreen.mockClear().mockRejectedValueOnce(denied);
    await expect(handle.enter()).rejects.toBe(denied);
    expect(element.requestFullscreen).toHaveBeenCalledOnce();
  });

  it('prefers locking just the conflicting keys when the browser supports it', async () => {
    vi.stubGlobal('navigator', { platform: 'Win32', keyboard: { lock: vi.fn() } });
    await handle.enter();
    expect(element.requestFullscreen).toHaveBeenCalledExactlyOnceWith();
  });

  it('keeps single Escape available to exit fullscreen when Windows uses browser keyboard lock', () => {
    vi.stubGlobal('navigator', { platform: 'Win32' });
    const view = render(AppProviders, {
      children: markup('<div role="menu"><button role="menuitem">Item</button></div>'),
    });
    const root = view.container.querySelector('.mirador-viewer-root');
    document.fullscreenElement = root;
    fireEvent(document, new Event('fullscreenchange'));
    expect(fireEvent.keyDown(screen.getByRole('menuitem'), { key: 'Escape' })).toBe(true);
    expect(fireEvent.keyDown(root, { key: 'Escape', isComposing: true })).toBe(true);
    expect(document.exitFullscreen).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(root, { key: 'Escape' })).toBe(false);
    expect(document.exitFullscreen).toHaveBeenCalledOnce();
  });

  it('uses the physical key when Windows does not report a letter, without navigating during composition', () => {
    const setNextCanvas = vi.fn();
    const setPreviousCanvas = vi.fn();
    const view = render(AppProviders, { focusedWindowId: 'one', setNextCanvas, setPreviousCanvas });
    document.fullscreenElement = view.container.querySelector('.mirador-viewer-root');
    fireEvent(document, new Event('fullscreenchange'));
    const ctrl = (key, code, extra = {}) => fireEvent.keyDown(window, { key, code, ctrlKey: true, ...extra });
    expect(ctrl('Unidentified', 'KeyN')).toBe(false);
    expect(ctrl('Unidentified', 'KeyP')).toBe(false);
    expect(ctrl('Process', 'KeyP', { isComposing: true })).toBe(false);
    expect(ctrl('Unidentified', 'KeyN', { shiftKey: true })).toBe(true);
    expect(ctrl('c', 'KeyP')).toBe(true);
    expect(setNextCanvas).toHaveBeenCalledExactlyOnceWith('one');
    expect(setPreviousCanvas).toHaveBeenCalledExactlyOnceWith('one');
  });
  it('exits an existing fullscreen element before entering', async () => {
    document.fullscreenElement = document.body;
    await handle.enter();
    expect(document.exitFullscreen).toHaveBeenCalledBefore(element.requestFullscreen);
  });
  it('only exits fullscreen when its own viewer is active', async () => {
    await handle.exit();
    expect(document.exitFullscreen).not.toHaveBeenCalled();
    document.fullscreenElement = element;
    expect(handle.active).toBe(true);
    await handle.exit();
    expect(document.exitFullscreen).toHaveBeenCalledOnce();
  });
  it('leaves typing, composition and unrelated shortcuts alone in the fullscreen viewer', () => {
    const move = vi.fn();
    const props = { focusedWindowId: 'one', setNextCanvas: move, setPreviousCanvas: move };
    const view = render(AppProviders, {
      ...props,
      children: markup('<div><input aria-label="Search"><div role="menu"><button role="menuitem">Item</button></div></div>'),
    });
    document.fullscreenElement = view.container.querySelector('.mirador-viewer-root');
    fireEvent(document, new Event('fullscreenchange'));
    const input = screen.getByRole('textbox');
    expect(fireEvent.keyDown(input, { key: 'j' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: 'k' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: 'n', ctrlKey: true })).toBe(false);
    expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true);
    expect(fireEvent.keyDown(screen.getByRole('menuitem'), { key: 'ArrowUp' })).toBe(true);
    expect(fireEvent.keyDown(document, { key: 'ArrowDown', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(document, { key: 'j', isComposing: true })).toBe(true);
    expect(fireEvent.keyDown(document, { key: 'j', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(document, { key: 'n' })).toBe(true);
    expect(fireEvent.keyDown(document, { key: 'n', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(fireEvent.keyDown(document, { key: 'k', altKey: true })).toBe(true);
    expect(move).not.toHaveBeenCalled();
  });
  it('updates the fullscreen class on document changes', () => {
    const onChange = vi.fn();
    const view = render(AppProviders, { onChange, class: 'my-class', children: markup('<span>content</span>') });
    const root = view.container.querySelector('.fullscreen');
    expect(onChange).toHaveBeenCalledWith(false, expect.objectContaining({ active: false }));
    const viewerHandle = onChange.mock.calls[0][1];
    expect(root).toHaveClass('fullscreen', 'my-class');
    expect(root).toContainElement(screen.getByText('content'));
    expect(root).not.toHaveClass('fullscreen-enabled');
    document.fullscreenElement = root;
    fireEvent(document, new Event('fullscreenchange'));
    expect(root).toHaveClass('fullscreen-enabled');
    expect(root).toHaveStyle({ height: '100%', width: '100%' });
    expect(onChange).toHaveBeenLastCalledWith(true, viewerHandle);
    document.fullscreenElement = null;
    fireEvent(document, new Event('fullscreenchange'));
    expect(onChange).toHaveBeenLastCalledWith(false, viewerHandle);
  });
});
