import { getConfig, getExportableState } from '../state/selectors';
import { maxWorkspaceLength, portableWorkspace } from '../lib/workspaceSharing';

export function mapStateToProps(state) {
  try {
    const snapshot = portableWorkspace(getExportableState(state), getConfig(state).workspaceShareOrigins);
    return { exportableState: JSON.stringify(snapshot, null, 2).length <= maxWorkspaceLength ? snapshot : null };
  } catch {
    return { exportableState: null };
  }
}
