import mergeConfig from '../../lib/mergeConfig';
import settings from '../../config/settings';
import ActionTypes from '../actions/action-types';

const initialState = { ...settings };

/**
 * configReducer - does a deep merge of the config
 */
export const configReducer = (state = initialState, action) => {
  switch (action.type) {
    case ActionTypes.UPDATE_CONFIG:
    case ActionTypes.IMPORT_CONFIG:
      return mergeConfig(state, action.config, { replaceArrays: true });
    case ActionTypes.SET_CONFIG:
      return action.config;
    // Shared layouts cannot replace host-owned policy, callbacks or extensions.
    case ActionTypes.IMPORT_MIRADOR_STATE: {
      const mode = action.state.config?.theme?.palette?.mode;
      return ['light', 'dark'].includes(mode) ? mergeConfig(state, { theme: { palette: { mode } } }) : state;
    }
    default:
      return state;
  }
};
