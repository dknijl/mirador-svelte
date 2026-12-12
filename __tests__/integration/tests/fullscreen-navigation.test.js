import { fireEvent, screen, setupIntegrationTestViewer } from '@tests/utils/test-utils';
import { OSDReferences } from '@src/plugins/OSDReferences';
import { manifest } from '../../fixtures/version-2/parker-ms640.json';
import config from '../mirador-configs/single-van-gogh';

function setFullscreen(element) {
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: element });
  fireEvent(document, new Event('fullscreenchange'));
}

describe('fullscreen canvas shortcuts', () => {
  setupIntegrationTestViewer({ ...config, windows: [config.windows[0], { ...config.windows[0] }] });

  afterEach(() => {
    Reflect.deleteProperty(document, 'fullscreenElement');
    vi.restoreAllMocks();
  });

  it('zooms and fits the focused image while leaving Command and normal mode alone', async () => {
    const windows = await screen.findAllByRole('region', { name: /Window: Cambridge/ });
    const [first, second] = windows.map(({ id }) => OSDReferences.get(id).current.viewport);
    const firstZoom = vi.spyOn(first, 'zoomBy');
    const zoom = vi.spyOn(second, 'zoomBy').mockReturnThis();
    const constrain = vi.spyOn(second, 'applyConstraints').mockReturnThis();
    const fit = vi.spyOn(second, 'fitBounds').mockReturnThis();
    const ctrl = (key, shiftKey = false) => fireEvent.keyDown(document, { key, ctrlKey: true, shiftKey });

    expect(ctrl('w')).toBe(true);
    expect(ctrl('+', true)).toBe(true);
    // eslint-disable-next-line testing-library/no-node-access -- The Fullscreen API identifies the owning element.
    setFullscreen(screen.getByRole('main').closest('.mirador-viewer-root'));
    fireEvent.focusIn(windows[1]);
    expect(fireEvent.keyDown(document, { key: 'w', metaKey: true })).toBe(true);
    expect(ctrl('W', true)).toBe(true);
    expect(fit).not.toHaveBeenCalled();
    expect(ctrl('+', true)).toBe(false);
    expect(ctrl('+')).toBe(false);
    expect(ctrl('=')).toBe(false);
    expect(ctrl('-')).toBe(false);
    expect(zoom.mock.calls).toEqual([[2], [2], [2], [0.5]]);
    expect(constrain).toHaveBeenCalledTimes(4);
    expect(firstZoom).not.toHaveBeenCalled();
    expect(ctrl('w')).toBe(false);
    expect(fit).toHaveBeenCalledWith(expect.objectContaining({ x: 0, y: 0 }), false);
    setFullscreen(null);
    expect(ctrl('w')).toBe(true);
    expect(ctrl('-')).toBe(true);
  });

  it('moves only the focused window and cancels browser commands even at both ends', async ({ miradorInstance }) => {
    const windows = await screen.findAllByRole('region', { name: /Window: Cambridge/ });
    expect(windows).toHaveLength(2);
    const [first, last] = manifest.sequences[0].canvases.map((canvas) => canvas['@id']);
    const current = () => windows.map(({ id }) => miradorInstance.store.getState().windows[id].canvasId);
    const press = (key, ctrlKey = false) => fireEvent.keyDown(document, { key, ctrlKey });

    expect(press('n', true)).toBe(true);
    expect(press('j')).toBe(true);
    expect(press('ArrowDown')).toBe(true);
    expect(current()).toEqual([first, first]);

    // eslint-disable-next-line testing-library/no-node-access -- The Fullscreen API identifies the owning element.
    setFullscreen(screen.getByRole('main').closest('.mirador-viewer-root'));
    fireEvent.focusIn(windows[0]);
    expect(press('ArrowDown')).toBe(false);
    expect(current()).toEqual([last, first]);
    expect(press('ArrowUp')).toBe(false);
    expect(current()).toEqual([first, first]);
    expect(press('p', true)).toBe(false);
    expect(current()).toEqual([first, first]);
    expect(press('j')).toBe(false);
    expect(current()).toEqual([last, first]);
    expect(press('n', true)).toBe(false);
    expect(current()).toEqual([last, first]);
    expect(press('k')).toBe(false);
    expect(current()).toEqual([first, first]);

    fireEvent.focusIn(windows[1]);
    expect(press('n', true)).toBe(false);
    expect(current()).toEqual([first, last]);
    expect(press('p', true)).toBe(false);
    expect(current()).toEqual([first, first]);

    setFullscreen(null);
    expect(press('ArrowUp')).toBe(true);
    expect(press('n', true)).toBe(true);
    expect(press('p', true)).toBe(true);
    expect(current()).toEqual([first, first]);
  });
});
