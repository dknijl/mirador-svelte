import isPlainObject from 'lodash/isPlainObject';

const maxWindows = 50;
export const maxWorkspaceLength = 1_000_000;

function check(valid) {
  if (!valid) throw new Error('Invalid or unsupported workspace');
}

function identifier(id) {
  check(typeof id === 'string' && id.length > 0 && id.length <= 256 && !(id in Object.prototype));
  return id;
}

// Portable workspaces use durable public references, never embedded content or signed URLs.
function reference(value, origins) {
  check(typeof value === 'string' && value.length <= 8192 && URL.canParse(value));
  const url = new URL(value);
  check(['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !url.search && !url.hash);
  check(origins === undefined || (Array.isArray(origins) && origins.includes(url.origin)));
  return value;
}

function fields(source, names, type) {
  const result = {};
  for (const name of names) {
    const value = source?.[name];
    if (value == null) continue;
    check(type === 'number' ? Number.isFinite(value) : typeof value === type);
    result[name] = value;
  }
  return result;
}

function layoutNode(node, remaining, depth = 0) {
  check(depth <= maxWindows);
  if (typeof node === 'string') {
    check(remaining.delete(node));
    return node;
  }
  check(isPlainObject(node));
  if (node.type === 'tabs') {
    const { tabs, activeTabIndex = 0 } = node;
    check(Array.isArray(tabs) && Number.isInteger(activeTabIndex) && activeTabIndex >= 0 && activeTabIndex < tabs.length);
    for (const id of tabs) check(remaining.delete(id));
    return { type: 'tabs', tabs, activeTabIndex };
  }
  const { direction, children = [node.first, node.second] } = node;
  check(['row', 'column'].includes(direction) && Array.isArray(children) && children.length >= 2);
  const split = { type: 'split', direction, children: children.map((child) => layoutNode(child, remaining, depth + 1)) };
  const weights = node.splitPercentages ?? (node.splitPercentage != null && [node.splitPercentage, 100 - node.splitPercentage]);
  if (weights) {
    check(
      Array.isArray(weights) &&
        weights.length === children.length &&
        weights.every((n) => Number.isFinite(n) && n > 0 && n <= 100),
    );
    split.splitPercentages = weights;
  }
  return split;
}

function portableWindow(window, id, state, companions, origins) {
  check(isPlainObject(window) && window.id === id);
  const { companionWindowIds = [] } = window;
  check(Array.isArray(companionWindowIds) && companionWindowIds.length <= 32);
  for (const key of companionWindowIds) {
    const panel = state.companionWindows?.[identifier(key)];
    check(isPlainObject(panel) && !Object.hasOwn(companions, key));
    // eslint-disable-next-line no-param-reassign
    companions[key] = {
      id: key,
      windowId: id,
      ...fields(panel, ['content', 'position'], 'string'),
      ...fields(panel, ['default'], 'boolean'),
    };
  }
  const result = {
    id,
    companionWindowIds,
    manifestId: reference(window.manifestId, origins),
    ...fields(window, ['view', 'sideBarPanel'], 'string'),
    ...fields(window, ['sideBarOpen', 'companionAreaOpen', 'maximized', 'highlightAllAnnotations'], 'boolean'),
    ...fields(window, ['rotation', 'thumbnailColumns'], 'number'),
  };
  if (window.canvasId) result.canvasId = reference(window.canvasId, origins);
  if (companionWindowIds.includes(window.thumbnailNavigationId)) result.thumbnailNavigationId = window.thumbnailNavigationId;
  return result;
}

/** Project both legacy and versioned snapshots into the same small, data-only format. */
export function portableWorkspace(state, origins) {
  check(isPlainObject(state) && (state.workspaceVersion === undefined || state.workspaceVersion === 1));
  check(isPlainObject(state.workspace) && isPlainObject(state.windows));
  const { windowIds, type = 'mosaic', layout, focusedWindowId } = state.workspace;
  check(Array.isArray(windowIds) && windowIds.length <= maxWindows && new Set(windowIds).size === windowIds.length);
  check(windowIds.length === Object.keys(state.windows).length && ['mosaic', 'elastic'].includes(type));
  const workspace = { windowIds, type };
  if (focusedWindowId && windowIds.includes(focusedWindowId)) workspace.focusedWindowId = focusedWindowId;
  if (layout != null) workspace.layout = layoutNode(layout, new Set(windowIds));
  const result = { workspaceVersion: 1, workspace, windows: {}, viewers: {}, elasticLayout: {}, companionWindows: {} };
  for (const id of windowIds) {
    const window = state.windows[identifier(id)];
    result.windows[id] = portableWindow(window, id, state, result.companionWindows, origins);
    const viewer = state.viewers?.[id];
    if (viewer)
      result.viewers[id] = {
        ...fields(viewer, ['x', 'y', 'zoom', 'rotation'], 'number'),
        ...fields(viewer, ['flip'], 'boolean'),
      };
    const box = state.elasticLayout?.[id];
    if (box) result.elasticLayout[id] = { windowId: id, ...fields(box, ['x', 'y', 'width', 'height'], 'number') };
  }
  const { catalog = [] } = state;
  check(Array.isArray(catalog) && catalog.length <= 500);
  result.catalog = catalog.map((item) => ({ manifestId: reference(item.manifestId, origins) }));
  return result;
}
