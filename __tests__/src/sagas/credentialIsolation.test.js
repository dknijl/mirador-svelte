import createStore from '@src/state/store';
import { runSaga, stdChannel } from 'redux-saga';
import { fetchInfoResponse, fetchManifest } from '@src/state/sagas/iiif';
import { accessTokensReducer } from '@src/state/reducers/accessTokens';
import {
  resolveAuthenticationRequest,
  updateConfig,
  receiveAccessToken,
  receiveInfoResponse,
  resetAuthenticationState,
} from '@src/state/actions';

const issuer = 'https://login.example.org';
const tokenId = `${issuer}/token`;
const authId = `${issuer}/login`;
const imageResource = {
  service: [
    {
      '@id': authId,
      profile: 'http://iiif.io/api/auth/1/login',
      service: [{ '@id': tokenId, profile: 'http://iiif.io/api/auth/1/token' }],
    },
  ],
};
const token = { id: tokenId, authId, json: { accessToken: 'fixture' } };
const allowed = 'https://images.example.org';
const policy = { tokenServiceOrigins: { [tokenId]: [allowed] } };

async function load(origin, auth, requests, current = token) {
  const infoId = `${origin}/image`;
  const state = { accessTokens: { [tokenId]: current }, config: { auth, requests } };
  const dispatch = vi.fn();
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ id: infoId }));
  await runSaga({ dispatch, getState: () => state }, fetchInfoResponse, { imageResource, infoId }).toPromise();
  expect(fetch).toHaveBeenCalledTimes(1);
  const options = fetch.mock.calls[0][1];
  return { options, authorization: new Headers(options.headers).get('authorization'), action: dispatch.mock.calls[0][0] };
}

afterEach(() => vi.restoreAllMocks());

it.each([
  [issuer, { tokenServiceOrigins: { [tokenId]: [issuer] } }],
  [allowed, policy],
])('sends a bearer token only to its approved HTTPS audience %s', async (origin, auth) => {
  const result = await load(origin, auth, { preprocessors: [() => ({ headers: { 'X-Test': 'ok' }, redirect: 'follow' })] });
  expect(result.authorization).toBe('Bearer fixture');
  expect(result.options.redirect).toBe('error');
  expect(result.action.tokenServiceId).toBe(tokenId);
});

it.each([
  [issuer, undefined],
  [allowed, undefined],
  [allowed, { tokenServiceOrigins: Object.create(policy.tokenServiceOrigins) }],
  [allowed, { tokenServiceOrigins: { [tokenId]: ['*'] } }],
  [allowed, { tokenServiceOrigins: { [tokenId]: [`${allowed}/`] } }],
  [issuer, policy],
  [`${allowed}:444`, policy],
  ['http://images.example.org', policy],
  [allowed, policy, { ...token, authId: 'unrelated' }],
])('keeps an unapproved recipient anonymous %s', async (origin, auth, entry) => {
  const result = await load(origin, auth, undefined, entry);
  expect(result.authorization).toBeNull();
  expect(result.action.tokenServiceId).toBeUndefined();
  expect(result.options.credentials).toBe('omit');
});

it('enforces the public policy after request hooks', async () => {
  const config = { requests: { preprocessors: [() => ({ credentials: 'include', headers: [['authorization', 'fixture']] })] } };
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({}));
  await runSaga({ dispatch: vi.fn(), getState: () => ({ config }) }, fetchManifest, { manifestId: allowed }).toPromise();
  const options = fetch.mock.calls[0][1];
  expect(options.credentials).toBe('omit');
  expect(new Headers(options.headers).has('authorization')).toBe(false);
});

it('leaves a logged-out session closed on late token and image results', () => {
  const cleared = accessTokensReducer(
    { [tokenId]: token },
    resetAuthenticationState({ authServiceId: authId, tokenServiceId: tokenId }),
  );
  expect(accessTokensReducer(cleared, receiveAccessToken(authId, tokenId, token.json))).toEqual({});
  expect(accessTokensReducer(cleared, receiveInfoResponse('image', {}, true, tokenId))).toEqual({});
});

it('honors an explicit JSON origin list before starting a request', async () => {
  const config = { requests: { allowedOrigins: [issuer] } };
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({}));
  const dispatch = vi.fn();
  await runSaga({ dispatch, getState: () => ({ config }) }, fetchManifest, { manifestId: allowed }).toPromise();
  expect(fetch).not.toHaveBeenCalled();
  expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'mirador/RECEIVE_MANIFEST_FAILURE' }));
});

it('does not reuse expired credentials', async () => {
  const result = await load(allowed, policy, undefined, { ...token, expiresAt: Date.now() - 1 });
  expect(result.authorization).toBeNull();
});

it('does not apply an in-flight authenticated response after logout', async () => {
  const infoId = `${allowed}/image`;
  const state = { accessTokens: { [tokenId]: token }, config: { auth: policy } };
  const dispatch = vi.fn();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    state.accessTokens = {};
    return Response.json({ id: infoId });
  });
  await runSaga({ dispatch, getState: () => state }, fetchInfoResponse, { imageResource, infoId }).toPromise();
  expect(dispatch).not.toHaveBeenCalled();
});

it('aborts an obsolete metadata request when its saga is cancelled', async () => {
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}));
  const task = runSaga({ dispatch: vi.fn(), getState: () => ({ config: {} }) }, fetchManifest, { manifestId: allowed });
  task.cancel();
  await task.toPromise();
  expect(fetch.mock.calls[0][1].signal?.aborted).toBe(true);
});

it('retains explicitly approved host credentials and disables redirects', async () => {
  const config = {
    requests: {
      credentialOrigins: [allowed],
      preprocessors: [() => ({ credentials: 'include', headers: { Authorization: 'Fixture' } })],
    },
  };
  const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({}));
  await runSaga({ dispatch: vi.fn(), getState: () => ({ config }) }, fetchManifest, { manifestId: allowed }).toPromise();
  const options = fetch.mock.calls[0][1];
  expect(options).toMatchObject({ credentials: 'include', redirect: 'error' });
  expect(new Headers(options.headers).get('Authorization')).toBe('Fixture');
});

it('clears a failed exchange rather than leaving a pending token request', () => {
  const status = accessTokensReducer({}, resolveAuthenticationRequest(authId, tokenId, { ok: false }));
  expect(status[tokenId].isFetching).toBe(false);
});

it('cancels only the matching in-flight authenticated load on logout and releases the loading state', async () => {
  const infoId = `${allowed}/book`;
  const channel = stdChannel();
  const state = { accessTokens: { [tokenId]: token }, config: { auth: policy } };
  const dispatch = vi.fn();
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}));
  const task = runSaga({ dispatch, channel, getState: () => state }, fetchInfoResponse, { imageResource, infoId });
  try {
    channel.put(resetAuthenticationState({ authServiceId: authId, tokenServiceId: 'unrelated' }));
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(false);
    channel.put(resetAuthenticationState({ authServiceId: authId, tokenServiceId: tokenId }));
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
    expect(dispatch).toHaveBeenCalledWith({ type: 'mirador/REMOVE_INFO_RESPONSE', infoId });
  } finally {
    task.cancel();
    await task.toPromise();
  }
});

it.each([[undefined], [[]], [[issuer]], [[`${allowed}:444`]], [['*']]])(
  'keeps hook secrets off unapproved requests (%j)',
  async (origins) => {
    const { options, authorization } = await load(allowed, undefined, {
      credentialOrigins: origins,
      preprocessors: [
        () => ({
          credentials: 'include',
          headers: { Authorization: 'fixture', 'X-Api-Key': 'fixture', Accept: 'application/json' },
          method: 'POST',
          body: 'fixture',
        }),
      ],
    });
    expect(options.credentials).toBe('omit');
    expect(authorization).toBeNull();
    expect(new Headers(options.headers).has('x-api-key')).toBe(false);
    expect(new Headers(options.headers).get('accept')).toBe('application/json');
    expect(options.body).toBeUndefined();
    expect(options.method).not.toBe('POST');
  },
);

it('keeps host credentials separate from a mapped IIIF bearer token', async () => {
  const result = await load(allowed, policy, {
    preprocessors: [() => ({ credentials: 'include', headers: { 'X-Api-Key': 'fixture' } })],
  });
  expect(result.authorization).toBe('Bearer fixture');
  expect(result.options.credentials).toBe('omit');
  expect(new Headers(result.options.headers).has('x-api-key')).toBe(false);
});

it('isolates two viewers and revokes an existing grant when the host clears its mapping', async () => {
  const viewers = [createStore(), createStore()];
  for (const viewer of viewers) {
    viewer.dispatch(resolveAuthenticationRequest(authId, tokenId));
    viewer.dispatch(receiveAccessToken(authId, tokenId, token.json));
  }
  const [first, second] = viewers;
  first.dispatch(updateConfig({ auth: policy }));
  const infoId = `${allowed}/book`;
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ id: infoId }));
  const request = (viewer) => runSaga(viewer, fetchInfoResponse, { infoId, imageResource }).toPromise();
  await Promise.all(viewers.map(request));
  first.dispatch(updateConfig({ auth: { tokenServiceOrigins: {} } }));
  await request(first);
  expect(fetch.mock.calls.map(([, options]) => new Headers(options.headers).has('Authorization'))).toEqual([true, false, false]);
  expect(second.getState().config.auth.tokenServiceOrigins).toEqual({});
});

it('discards a late image response after its audience is revoked', async () => {
  const infoId = `${allowed}/book`;
  const state = { accessTokens: { [tokenId]: token }, config: { auth: policy } };
  const dispatch = vi.fn();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
    state.config.auth = { tokenServiceOrigins: {} };
    return Response.json({ id: infoId });
  });
  await runSaga({ dispatch, getState: () => state }, fetchInfoResponse, { imageResource, infoId }).toPromise();
  expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'mirador/REMOVE_INFO_RESPONSE', infoId });
});
