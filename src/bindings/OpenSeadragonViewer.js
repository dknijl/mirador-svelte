import * as actions from '../state/actions';
import {
  getVisibleCanvasNonTiledResources,
  getCurrentCanvas,
  getCanvasIndex,
  getWindow,
  getCanvasLabel,
  getViewer,
  getConfig,
  getCompanionWindowsForContent,
  selectInfoResponses,
  getCurrentCanvasWorld,
} from '../state/selectors';

export const mapStateToProps = (state, { windowId }) => {
  const canvasWorld = getCurrentCanvasWorld(state, { windowId });
  const canvasId = getCurrentCanvas(state, { windowId })?.id;
  const infoResponses = selectInfoResponses(state);
  const imageServiceIds = canvasWorld.canvases.flatMap((c) => c.imageServiceIds);

  return {
    canvasWorld,
    canvasId,
    manifestId: getWindow(state, { windowId })?.manifestId,
    page: getCanvasIndex(state, { windowId }) + 1,
    language: getConfig(state).language,
    drawAnnotations:
      getConfig(state).window.forceDrawAnnotations ||
      getCompanionWindowsForContent(state, { content: 'annotations', windowId }).length > 0 ||
      getCompanionWindowsForContent(state, { content: 'search', windowId }).length > 0,
    infoResponses: imageServiceIds
      .map((id) => infoResponses[id])
      .filter(
        (infoResponse) => infoResponse !== undefined && infoResponse.isFetching === false && infoResponse.error === undefined,
      ),
    label: getCanvasLabel(state, {
      canvasId,
      windowId,
    }),
    nonTiledImages: getVisibleCanvasNonTiledResources(state, { windowId }),
    osdConfig: getConfig(state).osdConfig,
    viewerConfig: getViewer(state, { windowId }),
  };
};

export const mapDispatchToProps = {
  updateViewport: actions.updateViewport,
};
