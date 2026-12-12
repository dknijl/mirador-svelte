import { all, call, cancelled, delay, put, race, select, take, takeEvery } from 'redux-saga/effects';
import { Utils } from 'manifesto.js';
import normalizeUrl from 'normalize-url';
import { approvedTokenService } from '../../lib/iiif';
import { allowedResource, requestOptions, validToken } from '../../lib/iiifSecurity';
import ActionTypes from '../actions/action-types';
import {
  resetAuthenticationState,
  receiveManifest,
  receiveManifestFailure,
  removeInfoResponse,
  receiveInfoResponse,
  receiveInfoResponseFailure,
  receiveDegradedInfoResponse,
  receiveSearch,
  receiveSearchFailure,
  receiveAnnotation,
  receiveAnnotationFailure,
} from '../actions';
import {
  getConfig,
  getManifests,
  getRequestsConfig,
  getAccessTokens,
  selectInfoResponse,
  selectInfoResponses,
} from '../selectors';

/** Normalize a caught error (e.g. DOMException, TypeError) to a plain, serializable string. */
function stringifyError(error) {
  return typeof error === 'object' ? String(error) : error;
}

/** */
function fetchWrapper(url, options, { success, degraded, failure }) {
  return fetch(url, options)
    .then((response) =>
      response
        .json()
        .then((json) => {
          if (response.status === 401) return (degraded || success)({ json, response });
          if (response.ok) return success({ json, response });
          return failure({ error: response.statusText, json, response });
        })
        .catch((error) => {
          // Error responses (4xx/5xx) often have a body that isn't valid JSON
          // only surface the raw parse error when the response was otherwise ok,
          // where it points to an actual unexpected JSON body bug.
          if (!response.ok) {
            const location = url.split(/[?#]/, 1)[0];
            return failure({ error: `${response.status} ${response.statusText}: ${location}`, response });
          }
          return failure({ error, response });
        }),
    )
    .catch((error) => failure({ error }));
}

/** */
function* fetchIiifResource(url, options, { success, degraded, failure }, token) {
  const requests = yield select(getRequestsConfig);
  const { preprocessors = [], postprocessors = [] } = requests;
  const controller = new AbortController();

  try {
    const processed = preprocessors.reduce((acc, f) => f(url, acc) || acc, options);

    const reqOptions = requestOptions(url, processed, requests, token);
    reqOptions.signal = reqOptions.signal ? AbortSignal.any([reqOptions.signal, controller.signal]) : controller.signal;
    let action = yield call(fetchWrapper, url, reqOptions, { degraded, failure, success });
    action = postprocessors.reduce((acc, f) => f(url, acc) || acc, action);
    return action;
  } catch (error) {
    return failure({ error });
  } finally {
    if (yield cancelled()) controller.abort();
  }
}

/** */
function* fetchIiifResourceWithAuth(url, iiifResource, options, callbacks) {
  const { degraded, failure, success, logout } = callbacks;
  const token = iiifResource && (yield call(getAccessTokenService, iiifResource, url));
  const tokenServiceId = token?.id;
  const request = call(
    fetchIiifResource,
    url,
    options,
    {
      failure: (arg) => arg,
      success: (arg) => arg,
    },
    token?.json.accessToken,
  );

  const { result, loggedOut } = token
    ? yield race({
        result: request,
        loggedOut: take(
          (action) => action.type === ActionTypes.RESET_AUTHENTICATION_STATE && action.tokenServiceId === tokenServiceId,
        ),
      })
    : { result: yield request };
  if (loggedOut) {
    yield put(logout());
    return;
  }
  const { error, json, response } = result;
  // A session or its approved destinations can change while the request is in flight.
  if (token) {
    if ((yield select(getAccessTokens))[tokenServiceId]?.json !== token.json) return;
    if ((yield call(getAccessTokenService, iiifResource, url))?.id !== tokenServiceId) {
      yield put(logout());
      return;
    }
  }

  // Hard error either requesting the resource or deserializing the JSON.
  if (error) {
    yield put(
      failure({
        error,
        json,
        response,
        tokenServiceId,
      }),
    );
    return;
  }

  const id = json['@id'] || json.id;
  if (response.ok) {
    if (
      normalizeUrl(id, { stripAuthentication: false }) ===
      normalizeUrl(url.replace(/info\.json$/, ''), { stripAuthentication: false })
    ) {
      yield put(success({ json, response, tokenServiceId }));
      return;
    }
  } else if (response.status !== 401) {
    yield put(
      failure({
        error,
        json,
        response,
        tokenServiceId,
      }),
    );

    return;
  }

  // Start attempting some IIIF Auth;
  // First, the IIIF resource we were given may not be authoritative; check if
  // it suggests a different access token service and re-enter the auth workflow
  const authoritativeTokenService = yield call(getAccessTokenService, json, url);
  if (authoritativeTokenService && authoritativeTokenService.id !== tokenServiceId) {
    yield call(fetchIiifResourceWithAuth, url, json, options, callbacks);
    return;
  }

  // Record the response (potentially kicking off other auth flows)
  yield put((degraded || success)({ json, response, tokenServiceId }));
}

/** */
export function* fetchManifest({ manifestId }) {
  const callbacks = {
    failure: ({ error, json, response }) => receiveManifestFailure(manifestId, stringifyError(error)),
    success: ({ json, response }) => receiveManifest(manifestId, json),
  };
  const dispatch = yield call(fetchIiifResource, manifestId, {}, callbacks);
  yield put(dispatch);
}

/** @private */
function* getAccessTokenService(resource, url) {
  const manifestoCompatibleResource = resource && resource.__jsonld ? resource : { ...resource, options: {} };
  const services = Utils.getServices(manifestoCompatibleResource).filter((s) =>
    (s.getProfile() || '').match(/http:\/\/iiif.io\/api\/auth\//),
  );
  if (services.length === 0) return undefined;

  const accessTokens = yield select(getAccessTokens);
  if (!accessTokens) return undefined;

  const config = yield select(getConfig);
  for (let i = 0; i < services.length; i += 1) {
    const authService = services[i];
    const accessTokenService = approvedTokenService(authService, url, config);
    const token = accessTokenService && accessTokens[accessTokenService.id];
    if (!token || token.id !== accessTokenService.id || token.authId !== authService.id) continue;
    if (!validToken(token.json?.accessToken)) continue;
    if (token.expiresAt && token.expiresAt <= Date.now()) {
      yield put(resetAuthenticationState({ authServiceId: token.authId, tokenServiceId: token.id }));
      continue;
    }
    return token;
  }

  return undefined;
}

/** @private */
export function* fetchInfoResponse({ imageResource, infoId, windowId }) {
  let iiifResource = imageResource;
  if (!iiifResource) {
    const previous = yield select(selectInfoResponse, { infoId });
    iiifResource = previous?.json || previous;
  }

  const callbacks = {
    logout: () => removeInfoResponse(infoId),
    degraded: ({ json, response, tokenServiceId }) =>
      receiveDegradedInfoResponse(infoId, json, response.ok, tokenServiceId, windowId),
    failure: ({ error, json, response, tokenServiceId }) =>
      receiveInfoResponseFailure(infoId, stringifyError(error), tokenServiceId),
    success: ({ json, response, tokenServiceId }) => receiveInfoResponse(infoId, json, response.ok, tokenServiceId),
  };

  yield call(fetchIiifResourceWithAuth, `${infoId.replace(/\/$/, '')}/info.json`, iiifResource, {}, callbacks);
}

/** Detect IIIF Auth services in an Image API description without triggering authentication. */
function hasAuthService(value) {
  if (Array.isArray(value)) return value.some(hasAuthService);
  if (!value || typeof value !== 'object') return false;
  const types = [value.type, value['@type'], value.profile].flat();
  return (
    types.some((entry) => typeof entry === 'string' && /iiif\.io\/api\/auth\/|^Auth[A-Z]/i.test(entry)) ||
    hasAuthService(value.service)
  );
}

/** Fetch publicly usable metadata without recording failures or opening an auth flow. */
export function* prefetchPublicInfoResponse(service) {
  const { id } = service;
  if (!/^https?:\/\//i.test(id) || hasAuthService(service.__jsonld)) return;
  const before = yield select(selectInfoResponses);
  if (before[id]) return;
  const controller = new AbortController();
  try {
    const canonicalId = id.replace(/\/+$/, '');
    const url = new URL(canonicalId);
    if (url.username || url.password || url.search || url.hash) return;
    url.pathname += '/info.json';
    const { allowedOrigins } = yield select(getRequestsConfig);
    if (!allowedResource(url.href, allowedOrigins)) return;
    const { response } = yield race({
      response: call(fetch, url.href, {
        cache: 'no-store',
        credentials: 'omit',
        priority: 'low',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        signal: controller.signal,
      }),
      timeout: delay(8000),
    });
    if (!response?.ok) return;
    const { json } = yield race({
      json: call([response, response.json]),
      timeout: delay(1000),
    });
    const actualId = json?.['@id'] || json?.id;
    if (
      typeof actualId !== 'string' ||
      normalizeUrl(actualId, { stripAuthentication: false }) !== normalizeUrl(canonicalId, { stripAuthentication: false }) ||
      !Number.isFinite(json.width) ||
      json.width <= 0 ||
      !Number.isFinite(json.height) ||
      json.height <= 0 ||
      hasAuthService(json)
    )
      return;
    const latest = yield select(selectInfoResponses);
    if (!latest[id]) yield put(receiveInfoResponse(id, json, true));
  } catch {
    // Speculation must not affect the normal request and its error/auth handling.
  } finally {
    controller.abort();
  }
}

/** @private */
export function* fetchSearchResponse({ windowId, companionWindowId, query, searchId }) {
  const callbacks = {
    failure: ({ error, json, response }) => receiveSearchFailure(windowId, companionWindowId, searchId, stringifyError(error)),
    success: ({ json, response }) => receiveSearch(windowId, companionWindowId, searchId, json),
  };
  const { dispatch } = yield race({
    dispatch: call(fetchIiifResource, searchId, {}, callbacks),
    closed: take((action) => action.type === ActionTypes.REMOVE_WINDOW && action.windowId === windowId),
    replaced: take(ActionTypes.IMPORT_MIRADOR_STATE),
  });
  if (dispatch) yield put(dispatch);
}

/** @private */
export function* fetchAnnotation({ targetId, annotationId }) {
  const callbacks = {
    failure: ({ error, json, response }) => receiveAnnotationFailure(targetId, annotationId, stringifyError(error)),
    success: ({ json, response }) => receiveAnnotation(targetId, annotationId, json),
  };
  const dispatch = yield call(fetchIiifResource, annotationId, {}, callbacks);
  yield put(dispatch);
}

/** */
export function* fetchResourceManifest({ manifestId, manifestJson }) {
  if (manifestJson) {
    yield put(receiveManifest(manifestId, manifestJson));
    return;
  }

  if (!manifestId) return;

  const manifests = yield select(getManifests) || {};
  if (!manifests[manifestId]) yield* fetchManifest({ manifestId });
}

/** */
export function* fetchManifests(...manifestIds) {
  const manifests = yield select(getManifests);

  for (let i = 0; i < manifestIds.length; i += 1) {
    const manifestId = manifestIds[i];
    if (!manifests[manifestId]) yield call(fetchManifest, { manifestId });
  }
}

/** */
export default function* iiifSaga() {
  yield all([
    takeEvery(ActionTypes.REQUEST_MANIFEST, fetchManifest),
    takeEvery(ActionTypes.REQUEST_INFO_RESPONSE, fetchInfoResponse),
    takeEvery(ActionTypes.REQUEST_SEARCH, fetchSearchResponse),
    takeEvery(ActionTypes.REQUEST_ANNOTATION, fetchAnnotation),
    takeEvery(ActionTypes.ADD_RESOURCE, fetchResourceManifest),
  ]);
}
