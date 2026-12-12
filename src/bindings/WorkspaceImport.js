import { portableWorkspace } from '../lib/workspaceSharing';
import * as actions from '../state/actions';

export const mapDispatchToProps = {
  addError: actions.addError,
  importConfig: (snapshot) => actions.importMiradorState(portableWorkspace(snapshot)),
};
