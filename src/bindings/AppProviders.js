import { setNextCanvas, setPreviousCanvas } from '../state/actions';
import { getConfig, getFocusedWindowId, getTheme, getWorkspace } from '../state/selectors';

export const mapDispatchToProps = { setNextCanvas, setPreviousCanvas };

export const mapStateToProps = (state) => ({
  focusedWindowId: getWorkspace(state).isWorkspaceAddVisible ? undefined : getFocusedWindowId(state),
  language: getConfig(state).language,
  theme: getTheme(state),
  translations: getConfig(state).translations,
});
