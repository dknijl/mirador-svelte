import { fireEvent, screen, setupIntegrationTestViewer } from '@tests/utils/test-utils';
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
  });

  it('moves only the focused window and cancels browser commands even at both ends', async ({ miradorInstance }) => {
    const windows = await screen.findAllByRole('region', { name: /Window: Cambridge/ });
    expect(windows).toHaveLength(2);
    const [first, last] = manifest.sequences[0].canvases.map((canvas) => canvas['@id']);
    const current = () => windows.map(({ id }) => miradorInstance.store.getState().windows[id].canvasId);
    const press = (key, ctrlKey = false) => fireEvent.keyDown(document, { key, ctrlKey });

    expect(press('n', true)).toBe(true);
    expect(press('j')).toBe(true);
    expect(current()).toEqual([first, first]);

    // eslint-disable-next-line testing-library/no-node-access -- The Fullscreen API identifies the owning element.
    setFullscreen(screen.getByRole('main').closest('.mirador-viewer-root'));
    fireEvent.focusIn(windows[0]);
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
    expect(press('n', true)).toBe(true);
    expect(press('p', true)).toBe(true);
    expect(current()).toEqual([first, first]);
  });
});
