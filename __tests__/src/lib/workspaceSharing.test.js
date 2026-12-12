import { mapStateToProps } from '@src/bindings/WorkspaceExport';
import { mapDispatchToProps } from '@src/bindings/WorkspaceImport';
import { configReducer } from '@src/state/reducers/config';
import { workspaceReducer } from '@src/state/reducers/workspace';
import settings from '@src/config/settings';

const manifestId = 'https://museum.example.org/book';
const windows = {
  left: { id: 'left', manifestId, canvasId: `${manifestId}/p1`, view: 'book', initialViewerConfig: { custom: 'private' } },
  right: { id: 'right', manifestId, canvasId: `${manifestId}/p2` },
};
const state = {
  workspace: {
    windowIds: ['left', 'right'],
    type: 'mosaic',
    layout: { type: 'tabs', tabs: ['left', 'right'], activeTabIndex: 1 },
  },
  windows,
  viewers: { right: { x: 5, y: 4, zoom: 2 } },
  manifests: {},
  catalog: [{ manifestId, label: 'private' }],
  accessTokens: { value: 'private' },
  config: { ...settings, export: { ...settings.export, accessTokens: true }, requests: { apiKey: 'private' } },
};

it('shares a versioned view without application settings, plugin fields or tokens', () => {
  const { exportableState } = mapStateToProps(state);
  const text = JSON.stringify(exportableState);
  expect(text).not.toContain('private');
  expect(exportableState.workspaceVersion).toBe(1);
  const action = mapDispatchToProps.importConfig(JSON.parse(text));
  expect(action.state.workspace).toMatchObject(state.workspace);
  expect(action.state.viewers).toEqual(state.viewers);
  expect(action.state.windows.left).toMatchObject({ manifestId, canvasId: windows.left.canvasId, view: 'book' });
  expect(action.state.windows.right.canvasId).toBe(windows.right.canvasId);
});

it('keeps host control of legacy imports and ignores cached or privileged state', () => {
  const action = mapDispatchToProps.importConfig({
    ...state,
    config: { auth: { tokenServiceOrigins: {} }, requests: { prefetchNextImageInfo: true }, export: { accessTokens: true } },
    workspace: { ...state.workspace, allowNewWindows: true },
    manifests: { cached: { id: 'https://unused.example.org' } },
  });
  expect(configReducer(settings, action)).toEqual(settings);
  expect(workspaceReducer({ allowNewWindows: false }, action).allowNewWindows).toBe(false);
  expect(action.state).not.toHaveProperty('manifests');
  expect(action.state).not.toHaveProperty('accessTokens');
});

it.each([
  { workspaceVersion: 2 },
  { workspace: { windowIds: ['missing'] } },
  { workspace: { windowIds: ['left', 'right'], layout: { type: 'tabs', tabs: ['unknown'] } } },
  { windows: { left: { ...windows.left, manifestId: 'file:///fixture' }, right: windows.right } },
  { windows: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [i, { id: String(i), manifestId }])) },
])('rejects invalid imports before dispatch', (change) => {
  expect(() => mapDispatchToProps.importConfig({ ...state, ...change })).toThrow();
});

it('does not offer a clipboard export containing a signed link', () => {
  const left = { ...windows.left, manifestId: `${manifestId}?signature=private` };
  expect(mapStateToProps({ ...state, windows: { ...windows, left } }).exportableState).toBeNull();
});

it('honors a host restriction on the public origins that can be shared', () => {
  const config = { ...state.config, workspaceShareOrigins: ['https://public.example.org'] };
  expect(mapStateToProps({ ...state, config }).exportableState).toBeNull();
});
