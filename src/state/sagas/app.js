import { all, call, put, takeEvery, takeLatest } from 'redux-saga/effects';
import { v4 as uuid } from 'uuid';
import { fetchManifests } from './iiif';
import { fetchWindowManifest } from './windows';
import { addWindow } from '../actions';
import ActionTypes from '../actions/action-types';

/** */
export function* importState(action) {
  const jobs = [
    ...Object.entries(action.state.windows || {}).map(([_, window]) =>
      call(fetchWindowManifest, { id: window.id, payload: window }),
    ),
    ...Object.entries(action.state.manifests || {})
      .filter(([_, manifest]) => !manifest.json)
      .map(([_, manifest]) => call(fetchManifests, manifest.id)),
  ];
  // Keep large imports from starting every manifest load at once.
  for (let offset = 0; offset < jobs.length; offset += 6) yield all(jobs.slice(offset, offset + 6));
}

/** Add windows from the imported config */
export function* importConfig({ config: { thumbnailNavigation, windows } }) {
  if (!windows || windows.length === 0) return;

  const thunks = yield all(
    windows.map((miradorWindow) => {
      const windowId = `window-${uuid()}`;
      // loadedManifest is not an officially documented/supported window setting --
      // prefer manifestId (see the example window config in config/settings.js).
      // It's only read here for backwards compatibility with older configs that
      // may already set it.
      const manifestId = miradorWindow.manifestId || miradorWindow.loadedManifest;

      return call(addWindow, {
        // these are default values ...
        id: windowId,
        manifestId,
        thumbnailNavigationPosition: thumbnailNavigation && thumbnailNavigation.defaultPosition,
        // ... overridden by values from the window configuration ...
        ...miradorWindow,
      });
    }),
  );

  yield all(thunks.map((thunk) => put(thunk)));
}

/** */
export function* fetchCollectionManifests(action) {
  const { dialogCollectionPath, manifestId } = action;
  yield call(fetchManifests, manifestId, ...dialogCollectionPath);
}

/** */
export default function* appSaga() {
  yield all([
    takeLatest(ActionTypes.IMPORT_MIRADOR_STATE, importState),
    takeEvery(ActionTypes.IMPORT_CONFIG, importConfig),
    takeEvery(ActionTypes.SHOW_COLLECTION_DIALOG, fetchCollectionManifests),
  ]);
}
