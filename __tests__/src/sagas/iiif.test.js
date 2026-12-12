import { select } from 'redux-saga/effects';
import { expectSaga } from 'redux-saga-test-plan';
import {
  fetchAnnotation,
  fetchManifest,
  fetchSearchResponse,
  fetchInfoResponse,
  fetchResourceManifest,
  prefetchPublicInfoResponse,
} from '@src/state/sagas/iiif';
import {
  getConfig,
  getManifests,
  selectInfoResponse,
  selectInfoResponses,
  getAccessTokens,
  getRequestsConfig,
} from '@src/state/selectors';
import { http, HttpResponse } from 'msw';
import { server } from '../../mocks/server';

describe('IIIF sagas', () => {
  const manifestId = 'http://server/prefix/manifestId';
  const searchId = 'http://server/prefix/searchId';
  const annotationId = 'http://server/prefix/annotationId';
  const infoId = 'https://authentication.example.org/prefix/infoId';
  const auth = { tokenServiceOrigins: { 'https://authentication.example.org/token': ['https://authentication.example.org'] } };
  const infoUrl = `${infoId}/info.json`;

  describe('fetchManifest', () => {
    it('fetches a IIIF manifest', () => {
      server.use(http.get(manifestId, () => HttpResponse.json({ data: '12345' }), { once: true }));
      const action = {
        manifestId,
      };

      return expectSaga(fetchManifest, action)
        .provide([[select(getConfig), {}]])
        .put({
          manifestId,
          manifestJson: { data: '12345' },
          type: 'mirador/RECEIVE_MANIFEST',
        })
        .run();
    });

    it('handles failures', () => {
      server.use(http.get(manifestId, () => HttpResponse.html('<h1>Not Json</h1>'), { once: true }));
      const action = {
        manifestId,
      };

      return expectSaga(fetchManifest, action)
        .provide([[select(getConfig), {}]])
        .put.actionType('mirador/RECEIVE_MANIFEST_FAILURE')
        .run();
    });

    it('uses the HTTP status instead of a JSON parsing error for a non-JSON error response body', () => {
      // e.g. a Cantaloupe 404 page, which is plain text, not JSON
      server.use(
        http.get(
          manifestId,
          () =>
            HttpResponse.text('404 Not Found\n\nFailed to resolve jpeg/333026 to /jp2/jpeg/333026.jp2', {
              status: 404,
              statusText: 'Not Found',
            }),
          { once: true },
        ),
      );

      const action = {
        manifestId,
      };

      return expectSaga(fetchManifest, action)
        .provide([[select(getConfig), {}]])
        .put({
          error: `404 Not Found: ${manifestId}`,
          manifestId,
          type: 'mirador/RECEIVE_MANIFEST_FAILURE',
        })
        .run();
    });

    it('supports request configuration preprocessors', async () => {
      const trustedManifest = 'https://collections.example.org/manifest';
      let capturedHeaders;

      server.use(
        http.get(
          trustedManifest,
          ({ request }) => {
            capturedHeaders = request.headers;
            return HttpResponse.json({ data: 'manifest content' });
          },
          { once: true },
        ),
      );

      const action = {
        manifestId: trustedManifest,
      };

      await expectSaga(fetchManifest, action)
        .provide([
          [
            select(getRequestsConfig),
            {
              credentialOrigins: ['https://collections.example.org'],
              preprocessors: [
                (url, options) => ({
                  ...options,
                  headers: { CustomHeader: 'config injected' },
                }),
              ],
            },
          ],
        ])
        .put({
          manifestId: trustedManifest,
          manifestJson: { data: 'manifest content' },
          type: 'mirador/RECEIVE_MANIFEST',
        })
        .run();

      expect(capturedHeaders?.get('customheader')).toBe('config injected');
    });

    it('supports response postprocessors', () => {
      server.use(http.get(manifestId, () => HttpResponse.json({ data: 'original content' }), { once: true }));

      const action = {
        manifestId,
      };

      return expectSaga(fetchManifest, action)
        .provide([
          [
            select(getRequestsConfig),
            {
              postprocessors: [
                (url, responseAction) => {
                  // eslint-disable-next-line no-param-reassign
                  responseAction.manifestJson = { foo: 'modified!' };
                },
              ],
            },
          ],
        ])
        .put({
          manifestId,
          manifestJson: { foo: 'modified!' },
          type: 'mirador/RECEIVE_MANIFEST',
        })
        .run();
    });
  });

  describe('fetchInfoResponse', () => {
    it('fetches a IIIF info response', () => {
      server.use(
        http.get(infoUrl, () => HttpResponse.json({ id: infoId }), {
          once: true,
        }),
      );

      const action = {
        imageResource: {},
        infoId,
      };

      return expectSaga(fetchInfoResponse, action)
        .put({
          infoId,
          infoJson: { id: infoId },
          ok: true,
          tokenServiceId: undefined,
          type: 'mirador/RECEIVE_INFO_RESPONSE',
        })
        .run();
    });

    it('retrieves any previous IIIF info response to try any applicable access tokens', () => {
      server.use(
        http.get(infoUrl, () => HttpResponse.json({ id: infoId }), {
          once: true,
        }),
      );

      const action = {
        infoId,
      };
      const infoResponse = {
        id: 'degradedInfoId',
        service: [
          {
            '@context': 'http://iiif.io/api/auth/1/context.json',
            '@id': 'https://authentication.example.org/login',
            profile: 'http://iiif.io/api/auth/1/login',
            service: [
              {
                '@id': 'https://authentication.example.org/token',
                profile: 'http://iiif.io/api/auth/1/token',
              },
            ],
          },
        ],
      };

      return expectSaga(fetchInfoResponse, action)
        .provide([
          [select(selectInfoResponse, { infoId }), infoResponse],
          [select(getConfig), { auth }],
          [
            select(getAccessTokens),
            {
              'https://authentication.example.org/token': {
                id: 'https://authentication.example.org/token',
                authId: 'https://authentication.example.org/login',
                json: { accessToken: '123' },
              },
            },
          ],
        ])
        .put({
          infoId,
          infoJson: { id: infoId },
          ok: true,
          tokenServiceId: 'https://authentication.example.org/token',
          type: 'mirador/RECEIVE_INFO_RESPONSE',
        })
        .run();
    });

    it('ignores IIIF Auth 2.0 services (which may lack a profile) and uses the v1 access token', () => {
      server.use(
        http.get(infoUrl, () => HttpResponse.json({ id: infoId }), {
          once: true,
        }),
      );

      const action = {
        infoId,
      };
      const infoResponse = {
        id: 'degradedInfoId',
        service: [
          {
            '@context': 'http://iiif.io/api/auth/1/context.json',
            '@id': 'https://authentication.example.org/login',
            profile: 'http://iiif.io/api/auth/1/login',
            service: [
              {
                '@id': 'https://authentication.example.org/token',
                profile: 'http://iiif.io/api/auth/1/token',
              },
            ],
          },
          {
            '@context': 'http://iiif.io/api/auth/2/context.json',
            id: 'https://authentication.example.org/probe',
            type: 'AuthProbeService2',
            service: [
              {
                id: 'https://authentication.example.org/login',
                type: 'AuthAccessService2',
                profile: 'active',
                service: [
                  {
                    id: 'https://authentication.example.org/v2/token',
                    type: 'AuthAccessTokenService2',
                  },
                ],
              },
            ],
          },
        ],
      };

      return expectSaga(fetchInfoResponse, action)
        .provide([
          [select(selectInfoResponse, { infoId }), infoResponse],
          [select(getConfig), { auth }],
          [
            select(getAccessTokens),
            {
              'https://authentication.example.org/token': {
                id: 'https://authentication.example.org/token',
                authId: 'https://authentication.example.org/login',
                json: { accessToken: '123' },
              },
            },
          ],
        ])
        .put({
          infoId,
          infoJson: { id: infoId },
          ok: true,
          tokenServiceId: 'https://authentication.example.org/token',
          type: 'mirador/RECEIVE_INFO_RESPONSE',
        })
        .run();
    });

    it('handles failed requests', () => {
      server.use(http.get(infoUrl, () => HttpResponse.html('<h1>Not Found</h1>'), { once: true }));
      const action = {
        imageResource: {},
        infoId,
      };

      return expectSaga(fetchInfoResponse, action).put.actionType('mirador/RECEIVE_INFO_RESPONSE_FAILURE').run();
    });

    it('handles degraded requests', () => {
      server.use(
        http.get(infoUrl, () => HttpResponse.json({ id: 'http://server/prefix/otherInfoId' }), {
          once: true,
        }),
      );

      const action = {
        imageResource: {},
        infoId,
        windowId: 'window',
      };

      return expectSaga(fetchInfoResponse, action)
        .put({
          infoId,
          infoJson: { id: 'http://server/prefix/otherInfoId' },
          ok: true,
          tokenServiceId: undefined,
          type: 'mirador/RECEIVE_DEGRADED_INFO_RESPONSE',
          windowId: 'window',
        })
        .run();
    });

    it('rerequests documents if the authoritative response suggests a different access token service', () => {
      const degradedInfoResponse = {
        id: 'http://server/prefix/degradedInfoId/info.json',
        service: [
          {
            '@context': 'http://iiif.io/api/auth/1/context.json',
            '@id': 'https://authentication.example.org/login',
            profile: 'http://iiif.io/api/auth/1/login',
            service: [
              {
                '@id': 'https://authentication.example.org/token',
                profile: 'http://iiif.io/api/auth/1/token',
              },
            ],
          },
        ],
      };

      server.use(
        http.get(infoUrl, () => HttpResponse.json(degradedInfoResponse), { once: true }),
        http.get(infoUrl, () => HttpResponse.json({ id: infoId }), {
          once: true,
        }),
      );
      const action = {
        imageResource: {},
        infoId,
      };

      return expectSaga(fetchInfoResponse, action)
        .provide([
          [select(selectInfoResponse, { infoId }), undefined],
          [select(getConfig), { auth }],
          [
            select(getAccessTokens),
            {
              'https://authentication.example.org/token': {
                id: 'https://authentication.example.org/token',
                authId: 'https://authentication.example.org/login',
                json: { accessToken: '123' },
              },
            },
          ],
        ])
        .put({
          infoId,
          infoJson: { id: infoId },
          ok: true,
          tokenServiceId: 'https://authentication.example.org/token',
          type: 'mirador/RECEIVE_INFO_RESPONSE',
        })
        .run();
    });
  });

  describe('prefetchPublicInfoResponse', () => {
    const publicId = 'http://server/prefix/publicImage';
    const publicUrl = `${publicId}/info.json`;
    const infoJson = { '@id': publicId, height: 100, profile: 'http://iiif.io/api/image/2/level2.json', width: 200 };

    const requests = (allEffects) =>
      allEffects.filter((effect) => effect.type === 'CALL' && effect.payload.args[0] === publicUrl);

    it('fetches public metadata without credentials and low priority', async () => {
      server.use(http.get(publicUrl, () => HttpResponse.json(infoJson)));

      const { allEffects, effects } = await expectSaga(prefetchPublicInfoResponse, { __jsonld: {}, id: publicId })
        .provide([[select(selectInfoResponses), {}]])
        .silentRun();

      expect(effects.put.map((effect) => effect.payload.action)).toEqual([
        {
          infoId: publicId,
          infoJson,
          ok: true,
          tokenServiceId: undefined,
          type: 'mirador/RECEIVE_INFO_RESPONSE',
        },
      ]);
      expect(requests(allEffects)).toHaveLength(1);
      expect(requests(allEffects)[0].payload.args[1]).toMatchObject({
        cache: 'no-store',
        credentials: 'omit',
        priority: 'low',
        redirect: 'error',
      });
    });

    it('does not record a 503 so the normal request handles it', async () => {
      server.use(http.get(publicUrl, () => new HttpResponse('Service Unavailable', { status: 503 })));

      const { allEffects } = await expectSaga(prefetchPublicInfoResponse, { __jsonld: {}, id: publicId })
        .provide([[select(selectInfoResponses), {}]])
        .silentRun();

      expect(requests(allEffects)).toHaveLength(1);
      expect(allEffects.filter((effect) => effect.type === 'PUT')).toEqual([]);
    });

    it('does not record a response that points at another image service', async () => {
      server.use(http.get(publicUrl, () => HttpResponse.json({ ...infoJson, '@id': 'http://server/prefix/otherImage' })));

      const { allEffects } = await expectSaga(prefetchPublicInfoResponse, { __jsonld: {}, id: publicId })
        .provide([[select(selectInfoResponses), {}]])
        .silentRun();

      expect(allEffects.filter((effect) => effect.type === 'PUT')).toEqual([]);
    });

    it('does not request metadata that is already in the store', async () => {
      const { allEffects } = await expectSaga(prefetchPublicInfoResponse, { __jsonld: {}, id: publicId })
        .provide([[select(selectInfoResponses), { [publicId]: { isFetching: true } }]])
        .silentRun();

      expect(requests(allEffects)).toEqual([]);
    });

    it('leaves images with an auth service to the normal request', async () => {
      const authService = {
        __jsonld: {
          service: [{ '@id': 'https://authentication.example.org/login', profile: 'http://iiif.io/api/auth/1/login' }],
        },
        id: publicId,
      };

      const { allEffects } = await expectSaga(prefetchPublicInfoResponse, authService)
        .provide([[select(selectInfoResponses), {}]])
        .silentRun();

      expect(requests(allEffects)).toEqual([]);
    });

    it('does not request a service id that carries credentials or a query', async () => {
      const { allEffects } = await expectSaga(prefetchPublicInfoResponse, {
        __jsonld: {},
        id: 'http://server/prefix/image?a=b',
      })
        .provide([[select(selectInfoResponses), {}]])
        .silentRun();

      expect(allEffects.filter((effect) => effect.type === 'CALL' && typeof effect.payload.args[0] === 'string')).toEqual([]);
    });
  });

  describe('fetchSearchResponse', () => {
    it('fetches a IIIF search', () => {
      server.use(http.get(searchId, () => HttpResponse.json({ data: '12345' }), { once: true }));

      const action = {
        companionWindowId: 'companionWindowId',
        query: 'q',
        searchId,
        windowId: 'windowId',
      };

      return expectSaga(fetchSearchResponse, action)
        .put({
          companionWindowId: 'companionWindowId',
          searchId,
          searchJson: { data: '12345' },
          type: 'mirador/RECEIVE_SEARCH',
          windowId: 'windowId',
        })
        .run();
    });

    it('handles failures', () => {
      server.use(http.get(searchId, () => HttpResponse.html('<h1>Not Json</h1>'), { once: true }));
      const action = {
        companionWindowId: 'companionWindowId',
        query: 'q',
        searchId,
        windowId: 'windowId',
      };

      return expectSaga(fetchSearchResponse, action).put.actionType('mirador/RECEIVE_SEARCH_FAILURE').run();
    });
  });

  describe('fetchAnnotation', () => {
    it('fetches a IIIF annotation page', () => {
      server.use(http.get(annotationId, () => HttpResponse.json({ data: '12345' }), { once: true }));
      const action = {
        annotationId,
        targetId: 'targetId',
      };

      return expectSaga(fetchAnnotation, action)
        .put({
          annotationId,
          annotationJson: { data: '12345' },
          targetId: 'targetId',
          type: 'mirador/RECEIVE_ANNOTATION',
        })
        .run();
    });

    it('handles failures', () => {
      server.use(http.get(annotationId, () => HttpResponse.html('<h1>Not Json</h1>'), { once: true }));
      const action = {
        annotationId,
        targetId: 'targetId',
      };

      return expectSaga(fetchAnnotation, action).put.actionType('mirador/RECEIVE_ANNOTATION_FAILURE').run();
    });
  });

  describe('fetchResourceManifest', () => {
    it('eagerly fetches the manifest for a resource', () => {
      server.use(http.get(manifestId, () => HttpResponse.json({ data: '12345' }), { once: true }));
      const action = {
        manifestId,
      };

      return expectSaga(fetchResourceManifest, action)
        .provide([
          [select(getConfig), {}],
          [select(getManifests), {}],
        ])
        .put({
          manifestId,
          manifestJson: { data: '12345' },
          type: 'mirador/RECEIVE_MANIFEST',
        })
        .run();
    });

    it('receives existing manifest data from the action', () => {
      const manifestJson = { data: '12345' };

      const action = {
        manifestId,
        manifestJson,
      };

      return expectSaga(fetchResourceManifest, action)
        .put({
          manifestId,
          manifestJson: { data: '12345' },
          type: 'mirador/RECEIVE_MANIFEST',
        })
        .run();
    });

    it('does nothing if the manifest is already present', () => {
      const action = {
        manifestId,
      };

      return expectSaga(fetchResourceManifest, action)
        .provide([
          [select(getConfig), {}],
          [select(getManifests), { [manifestId]: {} }],
        ])
        .run()
        .then(({ allEffects }) => allEffects.length === 0);
    });
  });
});
