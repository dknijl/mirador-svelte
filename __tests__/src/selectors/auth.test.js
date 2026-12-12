import manifestFixture001 from '../../fixtures/version-2/001.json';
import manifestFixture019 from '../../fixtures/version-2/019.json';
import settings from '@src/config/settings';
import { getAccessTokens, selectCurrentAuthServices } from '@src/state/selectors/auth';

describe('getAccessTokens', () => {
  const state = {
    accessTokens: {
      x: {},
      y: {},
    },
  };

  it('returns the stored access tokens', () => {
    const accessTokens = getAccessTokens(state);

    expect(accessTokens).toEqual(state.accessTokens);
  });
});

describe('selectCurrentAuthServices', () => {
  const issuer = 'https://login.example.org';
  const endpoint = `${issuer}/token`;
  const config = {
    auth: {
      ...settings.auth,
      tokenServiceOrigins: { [endpoint]: ['https://iiif.bodleian.ox.ac.uk', 'https://stacks.stanford.edu'] },
    },
  };
  function service(name, profile = name) {
    return {
      '@id': `${issuer}/${name}`,
      profile: `http://iiif.io/api/auth/1/${profile}`,
      service: [{ '@id': endpoint, profile: 'http://iiif.io/api/auth/1/token' }],
    };
  }
  const resource = { service: [service('external'), service('login')] };
  const externalOnly = { service: [service('external')] };

  const state = {
    auth: {},
    config,
    infoResponses: {
      'https://iiif.bodleian.ox.ac.uk/iiif/image/9cca8fdd-4a61-4429-8ac1-f648764b4d6d': {
        json: resource,
      },
      'https://stacks.stanford.edu/image/iiif/hg676jb4964%2F0380_796-44': {
        json: externalOnly,
      },
    },
    manifests: {
      a: {
        json: manifestFixture001,
      },
      b: {
        json: manifestFixture019,
      },
    },
    windows: {
      noCanvas: {
        manifestId: 'a',
      },
      w: {
        manifestId: 'a',
        visibleCanvases: ['https://iiif.bodleian.ox.ac.uk/iiif/canvas/9cca8fdd-4a61-4429-8ac1-f648764b4d6d.json'],
      },
      x: {
        manifestId: 'b',
        visibleCanvases: ['http://iiif.io/api/presentation/2.0/example/fixtures/canvas/24/c1.json'],
      },
      y: {
        manifestId: 'b',
        visibleCanvases: ['https://purl.stanford.edu/fr426cg9537/iiif/canvas/fr426cg9537_1'],
      },
    },
  };

  it('returns undefined if there is no current canvas', () => {
    expect(selectCurrentAuthServices({ config, manifests: {} }, { windowId: 'noCanvas' })[0]).toBeUndefined();
  });

  it('skips unapproved services even when a response claims an approved image id', () => {
    const restricted = { auth: { ...settings.auth, tokenServiceOrigins: { [endpoint]: ['https://other.example.org'] } } };
    const imageId = Object.keys(state.infoResponses)[0];
    const infoResponses = { [imageId]: { json: { ...resource, id: 'https://other.example.org/item' } } };
    expect(selectCurrentAuthServices({ ...state, config: restricted, infoResponses }, { windowId: 'w' })).toEqual([]);
  });

  it('returns the next auth service to try', () => {
    expect(selectCurrentAuthServices(state, { windowId: 'w' })[0].id).toEqual(`${issuer}/external`);
  });

  it('returns the service if the next auth service is interactive', () => {
    const auth = { [`${issuer}/external`]: { isFetching: false, ok: false } };
    expect(selectCurrentAuthServices({ ...state, auth }, { windowId: 'w' })[0].id).toEqual(`${issuer}/login`);
  });

  it('returns the last attempted auth service if all of them have been tried', () => {
    const auth = {
      [`${issuer}/external`]: { isFetching: false, ok: false },
      [`${issuer}/login`]: { isFetching: false, ok: false },
    };
    expect(selectCurrentAuthServices({ ...state, auth }, { windowId: 'w' })[0].id).toEqual(`${issuer}/login`);
    expect(selectCurrentAuthServices({ ...state, auth }, { windowId: 'x' })[0].id).toEqual(`${issuer}/external`);
    expect(selectCurrentAuthServices({ ...state, auth }, { windowId: 'y' })[0]).toBeUndefined();
  });

  describe('proscribed order', () => {
    let auth = {};
    const orderedState = {
      config,
      infoResponses: {
        'https://iiif.bodleian.ox.ac.uk/iiif/image/9cca8fdd-4a61-4429-8ac1-f648764b4d6d': {
          json: {
            service: [
              service('external'),
              service('kiosk'),
              service('clickthrough'),
              service('login'),
              service('login2', 'login'),
            ],
          },
        },
      },
      manifests: {
        a: {
          json: manifestFixture001,
        },
      },
      windows: {
        w: {
          manifestId: 'a',
          visibleCanvases: ['https://iiif.bodleian.ox.ac.uk/iiif/canvas/9cca8fdd-4a61-4429-8ac1-f648764b4d6d.json'],
        },
      },
    };

    it('returns external first', () => {
      auth = {};
      expect(selectCurrentAuthServices({ ...orderedState, auth }, { windowId: 'w' })[0].id).toEqual(`${issuer}/external`);
    });

    it('returns kiosk next', () => {
      auth = { [`${issuer}/external`]: { isFetching: false, ok: false } };
      expect(selectCurrentAuthServices({ ...orderedState, auth }, { windowId: 'w' })[0].id).toEqual(`${issuer}/kiosk`);
    });

    it('returns clickthrough next', () => {
      auth = {
        [`${issuer}/external`]: { isFetching: false, ok: false },
        [`${issuer}/kiosk`]: { isFetching: false, ok: false },
      };
      expect(selectCurrentAuthServices({ ...orderedState, auth }, { windowId: 'w' })[0].id).toEqual(`${issuer}/clickthrough`);
    });

    it('returns logins last', () => {
      auth = {
        [`${issuer}/clickthrough`]: { isFetching: false, ok: false },
        [`${issuer}/external`]: { isFetching: false, ok: false },
        [`${issuer}/kiosk`]: { isFetching: false, ok: false },
      };
      expect(selectCurrentAuthServices({ ...orderedState, auth }, { windowId: 'w' })[0].id).toEqual(`${issuer}/login`);
    });

    it('returns services within a given type using the order from the manifest', () => {
      auth = {
        [`${issuer}/clickthrough`]: { isFetching: false, ok: false },
        [`${issuer}/external`]: { isFetching: false, ok: false },
        [`${issuer}/kiosk`]: { isFetching: false, ok: false },
        [`${issuer}/login`]: { isFetching: false, ok: false },
      };
      expect(selectCurrentAuthServices({ ...orderedState, auth }, { windowId: 'w' })[0].id).toEqual(`${issuer}/login2`);
    });
  });
});
