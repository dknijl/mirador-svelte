import { mapStateToProps } from '@src/bindings/WorkspaceExport';
import { mapDispatchToProps } from '@src/bindings/WorkspaceImport';
import { http, HttpResponse } from 'msw';
import { server } from '../../mocks/server';
import manifest from '../../fixtures/version-2/019.json';
import { act, setupIntegrationTestViewer, waitFor } from '@tests/utils/test-utils';
import { expect, it } from 'vitest';
import config from '../mirador-configs/index';

describe('Import/Export state', () => {
  setupIntegrationTestViewer(config);

  it('persists a viewer state after importing', async (context) => {
    const state = context.miradorInstance.store.getState();
    const [windowId] = Object.keys(state.windows);
    const viewerState = { x: 1000, y: 1000, zoom: 0.001 };
    const importedState = { ...state, viewers: { ...state.viewers, [windowId]: viewerState } };

    await act(async () => {
      context.miradorInstance.store.dispatch({
        state: importedState,
        type: 'mirador/IMPORT_MIRADOR_STATE',
      });
    });

    expect(context.miradorInstance.store.getState().viewers[windowId]).toEqual(viewerState);
  });

  // TODO: test the bugfix for the OSD viewer somehow?
});

describe('Portable workspace', () => {
  const manifestId = manifest['@id'];
  const canvasId = manifest.sequences[0].canvases[1]['@id'];
  beforeEach(() => {
    server.use(http.get(manifestId, () => HttpResponse.json(manifest)));
  });
  setupIntegrationTestViewer({
    id: 'mirador',
    windows: [{ manifestId, canvasId }, { manifestId }],
    requests: { allowedOrigins: [new URL(manifestId).origin] },
  });

  it('round-trips actual windows through JSON without changing the host policy', async ({ miradorInstance }) => {
    const { store } = miradorInstance;
    const [left, right] = store.getState().workspace.windowIds;
    await waitFor(() => expect(store.getState().windows[left].canvasId).toBe(canvasId));
    const { exportableState } = mapStateToProps(store.getState());
    expect(exportableState).not.toBeNull();
    const shared = JSON.parse(JSON.stringify(exportableState));
    const original = store.getState().workspace.id;
    const hostPolicy = store.getState().config.requests;
    await act(async () => store.dispatch(mapDispatchToProps.importConfig(shared)));
    await waitFor(() => expect(store.getState().manifests[manifestId]?.json).toBeDefined());
    const restored = store.getState();
    expect(restored.workspace.id).not.toBe(original);
    expect(restored.workspace.windowIds).toEqual([left, right]);
    expect(restored.windows[left].canvasId).toBe(canvasId);
    expect(restored.config.requests).toBe(hostPolicy);
  });
});
