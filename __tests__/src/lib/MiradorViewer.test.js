import { onTestFinished } from 'vitest';
import { act, render, screen } from '@tests/utils/test-utils';
import MiradorViewer from '@src/lib/MiradorViewer';
import { setCanvas } from '@src/state/actions';
import parker from '../../fixtures/version-2/parker-ms640.json';
import { http, HttpResponse } from 'msw';
import { server } from '../../mocks/server';
import manifestFixture from '../../fixtures/version-2/001.json';

/** */
import DummyPlugin from '../../integration/components/ValidPluginA.svelte';

describe('MiradorViewer', () => {
  let container;

  beforeEach(async () => {
    server.use(http.get('https://iiif.harvardartmuseums.org/manifests/object/299843', () => HttpResponse.json(manifestFixture)));
    container = document.body.appendChild(document.createElement('div'));
    container.id = 'mirador';
    container.dataset.testid = 'container';
    onTestFinished(() => container.remove());
  });

  describe('constructor', () => {
    it('returns viewer store', () => {
      const instance = new MiradorViewer({});

      act(() => {
        instance.renderInto(container);
        onTestFinished(() => instance.unmount());
      });
      expect(instance.store.dispatch).toBeDefined();
    });
    it('mounts the viewer in its container', () => {
      const instance = new MiradorViewer({});

      act(() => {
        instance.renderInto(container);
        onTestFinished(() => instance.unmount());
      });

      expect(screen.getByTestId('container')).not.toBeEmptyDOMElement();
    });
  });
  it('displays window-scoped transcription regions without loading a plugin', async () => {
    const manifestId = parker.manifest['@id'];
    const [first, second] = parker.manifest.sequences[0].canvases;
    const instance = new MiradorViewer({
      id: container.id,
      windows: [{ id: 'book', manifestId }],
      osdConfig: { drawer: 'html' },
      language: 'en',
    });
    onTestFinished(() => instance.unmount());
    const pages = { 1: [{ x: 20, y: 30, width: 40, height: 120, text: '京都', line: 0 }] };
    act(() => instance.setTranscriptionRegions('book', manifestId, pages));
    expect(await screen.findByRole('button', { name: 'Transcription overlay' })).toBeInTheDocument();
    act(() => instance.highlightTranscriptionLine('book', 2, 0));
    expect(screen.queryByTestId('transcription-overlay')).not.toBeInTheDocument();
    act(() => instance.highlightTranscriptionLine('book', 1, 0));
    expect(screen.getByTestId('transcription-region')).toHaveAttribute('x', '20');
    act(() => instance.store.dispatch(setCanvas('book', second['@id'])));
    expect(screen.queryByRole('button', { name: 'Transcription overlay' })).not.toBeInTheDocument();
    act(() => instance.store.dispatch(setCanvas('book', first['@id'])));
    expect(screen.queryByTestId('transcription-overlay')).not.toBeInTheDocument();
    act(() => instance.highlightTranscriptionLine('book', 1, 0));
    act(() => instance.highlightTranscriptionLine('book', 1, null));
    expect(screen.queryByTestId('transcription-overlay')).not.toBeInTheDocument();
    act(() => instance.setTranscriptionRegions('book', 'different-manifest', pages));
    expect(screen.queryByRole('button', { name: 'Transcription overlay' })).not.toBeInTheDocument();
    act(() => instance.setTranscriptionRegions('book', manifestId, null));
    expect(instance.transcriptions.has('book')).toBe(false);
  });

  describe('processConfig', () => {
    it('transforms config values to actions to dispatch to store', () => {
      const instance = new MiradorViewer(
        {
          catalog: [
            {
              manifestId: 'http://media.nga.gov/public/manifests/nga_highlights.json',
              provider: 'National Gallery of Art',
            },
          ],
          windows: [
            {
              canvasId: 'https://iiif.harvardartmuseums.org/manifests/object/299843/canvas/canvas-47174892',
              manifestId: 'https://iiif.harvardartmuseums.org/manifests/object/299843',
              thumbnailNavigationPosition: 'far-bottom',
            },
            {
              manifestId: 'https://iiif.harvardartmuseums.org/manifests/object/299843',
              view: 'book',
            },
          ],
        },
        {
          plugins: [
            {
              component: DummyPlugin,
              config: {
                foo: 'bar',
              },
              mode: 'add',
              target: 'WindowTopBarPluginArea',
            },
          ],
        },
      );

      act(() => {
        instance.renderInto(container);
        onTestFinished(() => instance.unmount());
      });

      const { windows, catalog, config } = instance.store.getState();
      const windowIds = Object.keys(windows);
      expect(Object.keys(windowIds).length).toBe(2);
      expect(windows[windowIds[0]].canvasId).toBe(
        'https://iiif.harvardartmuseums.org/manifests/object/299843/canvas/canvas-47174892',
      );
      expect(windows[windowIds[1]].canvasId).toBe(undefined);
      expect(windows[windowIds[0]].thumbnailNavigationPosition).toBe('far-bottom');
      expect(windows[windowIds[1]].thumbnailNavigationPosition).toBe(undefined);
      expect(windows[windowIds[0]].view).toBe(undefined);
      expect(windows[windowIds[1]].view).toBe('book');

      expect(catalog.length).toBe(2);
      expect(catalog[0].manifestId).toBe('https://iiif.harvardartmuseums.org/manifests/object/299843');
      expect(catalog[1].manifestId).toBe('http://media.nga.gov/public/manifests/nga_highlights.json');
      expect(catalog[1].provider).toBe('National Gallery of Art');
      expect(config.foo).toBe('bar');
    });

    it('merges translation configs from multiple plugins', () => {
      const instance = new MiradorViewer(
        {},
        {
          plugins: [
            {
              component: DummyPlugin,
              config: {
                translations: {
                  en: {
                    foo: 'bar',
                  },
                },
              },
              mode: 'add',
              target: 'WindowTopBarPluginArea',
            },
            {
              component: DummyPlugin,
              config: {
                translations: {
                  en: {
                    bat: 'bar',
                  },
                },
              },
              mode: 'wrap',
              target: 'Window',
            },
          ],
        },
      );

      const { config } = instance.store.getState();

      expect(config.translations.en).toEqual(
        expect.objectContaining({
          bat: 'bar',
          foo: 'bar',
        }),
      );
    });
  });

  describe('render', () => {
    it('passes props through to the App component', async () => {
      const instance = new MiradorViewer({});
      const plugins = [
        {
          component: DummyPlugin,
          mode: 'wrap',
          target: 'AppProviders',
        },
      ];

      act(() => instance.renderInto(container, { plugins }));

      expect(await screen.findByTestId('valid-plugin-a')).toBeInTheDocument();
    });
  });

  describe('unmount', () => {
    it('unmounts the viewer', () => {
      const instance = new MiradorViewer({});

      act(() => {
        instance.renderInto(container);
        onTestFinished(() => instance.unmount());
      });
      expect(container).not.toBeEmptyDOMElement();
      act(() => {
        instance.unmount();
      });
      expect(container).toBeEmptyDOMElement();
    });
  });
});
