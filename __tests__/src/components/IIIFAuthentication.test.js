// Exercise iframe markup and messages without loading the remote auth page.
// @vitest-environment jsdom
import { screen, render, waitFor } from '@tests/utils/test-utils';
import createStore from '@src/state/store';
import {
  addAuthenticationRequest,
  resolveAuthenticationRequest,
  resolveAccessTokenRequest,
  requestInfoResponse,
  resetAuthenticationState as logout,
  updateConfig,
} from '@src/state/actions';
import userEvent from '@testing-library/user-event';
import IIIFAuthentication from '@src/components/IIIFAuthentication.svelte';

/**
 * Helper function to create IIIFAuthentication
 */
function createWrapper(props) {
  return render(IIIFAuthentication, {
    tokenServiceOrigins: { 'https://example.com/token': ['https://example.com'] },
    accessTokenServiceId: 'https://example.com/token',
    authServiceId: 'https://example.com/auth',
    failureDescription: '... and this is why.',
    failureHeader: 'Login failed',
    handleAuthInteraction: () => {},
    isInteractive: true,
    logoutServiceId: 'https://example.com/logout',
    resetAuthenticationState: () => {},
    resolveAccessTokenRequest: () => {},
    resolveAuthenticationRequest: () => {},
    windowId: 'w',
    ...props,
  });
}

describe('IIIFAuthentication', () => {
  let user;
  beforeEach(() => {
    user = userEvent.setup();
  });
  describe('without an auth service', () => {
    it('renders nothing', () => {
      createWrapper({ authServiceId: null });
      expect(screen.queryByRole('button', { name: 'Log in' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });
  describe('with an available auth service', () => {
    it('renders a login bar', async () => {
      const handleAuthInteraction = vi.fn();
      createWrapper({ handleAuthInteraction });
      await user.click(screen.getByRole('button', { name: 'Log in' }));
      expect(handleAuthInteraction).toHaveBeenCalledWith('w', 'https://example.com/auth');
    });
    it('renders nothing for a non-interactive login', () => {
      createWrapper({ isInteractive: false });
      expect(screen.queryByText('Log in')).not.toBeInTheDocument();
    });
  });
  describe('with a failed authentication', () => {
    it('renders with an error message', async () => {
      const handleAuthInteraction = vi.fn();
      createWrapper({ handleAuthInteraction, status: 'failed' });
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      const confirmBtn = screen.getByRole('button', { name: /Retry/ });
      expect(screen.getByText('Login failed')).toBeInTheDocument();
      expect(screen.getByText('Cancel')).toBeInTheDocument();
      expect(screen.getByText('... and this is why.')).toBeInTheDocument();
      await user.click(confirmBtn);
      expect(handleAuthInteraction).toHaveBeenCalledWith('w', 'https://example.com/auth');
    });
  });
  describe('with a failed external authentication', () => {
    it('renders with an error message', async () => {
      const handleAuthInteraction = vi.fn();
      createWrapper({
        accessTokenServiceId: null,
        handleAuthInteraction,
        isInteractive: false,
        status: 'failed',
      });
      await user.click(screen.getByRole('button', { name: /Continue/ }));
      expect(screen.getByText('Login failed')).toBeInTheDocument();
      expect(screen.getByText('... and this is why.')).toBeInTheDocument();
    });
  });
  describe('in the middle of authenticating', () => {
    it('does the IIIF access cookie behavior', async () => {
      const mockWindow = { close: vi.fn(), closed: false };
      const mockWindowOpen = vi.fn(() => mockWindow);
      window.open = mockWindowOpen;
      const resolveCookieMock = vi.fn();
      createWrapper({ resolveAuthenticationRequest: resolveCookieMock, status: 'cookie' });
      expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
      expect(mockWindowOpen).toHaveBeenCalledWith(
        `https://example.com/auth?origin=${encodeURIComponent(window.origin)}`,
        '_blank',
        'centerscreen',
      );
      mockWindow.closed = true;
      await waitFor(() => expect(resolveCookieMock).toHaveBeenCalledTimes(1));
    });
    it('does the IIIF access token behavior', async () => {
      const resolveTokenMock = vi.fn();
      createWrapper({ resolveAccessTokenRequest: resolveTokenMock, status: 'token' });
      expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
      const frame = screen.getByTitle('AccessTokenSender');
      const src = new URL(frame.src);
      const data = { accessToken: 'fixture', messageId: src.searchParams.get('messageId') };
      window.dispatchEvent(new MessageEvent('message', { data, origin: src.origin, source: frame.contentWindow }));
      expect(resolveTokenMock).toHaveBeenCalledWith('https://example.com/auth', 'https://example.com/token', data);
    });
  });
  describe('when logged in', () => {
    it('renders a logout button', async () => {
      const mockWindow = { open: vi.fn() };
      const mockWindowOpen = vi.fn(() => mockWindow);
      window.open = mockWindowOpen;
      const resetAuthenticationState = vi.fn();
      createWrapper({
        logoutConfirm: 'exit',
        openWindow: mockWindowOpen,
        resetAuthenticationState,
        status: 'ok',
      });
      const confirmBtn = await screen.findByRole('button', { name: 'exit' });
      await user.click(confirmBtn);
      await waitFor(() =>
        expect(resetAuthenticationState).toHaveBeenCalledWith({
          authServiceId: 'https://example.com/auth',
          tokenServiceId: 'https://example.com/token',
        }),
      );
    });
    it('renders a logout button for a non-interactive service with a logout service', () => {
      createWrapper({ isInteractive: false, logoutConfirm: 'exit', status: 'ok' });
      expect(screen.getByRole('button', { name: 'exit' })).toBeInTheDocument();
    });
    it('renders nothing for a non-interactive service without a logout service', () => {
      createWrapper({ isInteractive: false, logoutServiceId: null, status: 'ok' });
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });
});

it('carries an iframe result through the store to the mapped image server and stops at logout', async () => {
  const store = createStore();
  const auth = 'https://example.com/auth';
  const token = 'https://example.com/token';
  const target = 'https://images.example.com';
  const image = {
    service: [
      {
        '@id': auth,
        profile: 'http://iiif.io/api/auth/1/login',
        service: [{ '@id': token, profile: 'http://iiif.io/api/auth/1/token' }],
      },
    ],
  };
  const tokenServiceOrigins = { [token]: [target] };
  store.dispatch(updateConfig({ auth: { tokenServiceOrigins } }));
  store.dispatch(addAuthenticationRequest('w', auth));
  store.dispatch(resolveAuthenticationRequest(auth, token));
  const view = createWrapper({
    status: 'token',
    tokenServiceOrigins,
    resolveAccessTokenRequest: (...args) => store.dispatch(resolveAccessTokenRequest(...args)),
  });
  const frame = screen.getByTitle('AccessTokenSender');
  const src = new URL(frame.src);
  const data = { accessToken: 'test-only', expiresIn: 120, messageId: src.searchParams.get('messageId') };
  window.dispatchEvent(new MessageEvent('message', { data, origin: src.origin, source: frame.contentWindow }));
  expect(store.getState().accessTokens[token].expiresAt).toBeGreaterThan(Date.now());
  view.unmount();

  const requests = [];
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
    requests.push([new URL(url).origin, new Headers(options.headers).has('Authorization')]);
    return Response.json({ id: url.replace('/info.json', '') });
  });
  try {
    store.dispatch(requestInfoResponse(`${target}/one`, image, 'w'));
    store.dispatch(requestInfoResponse('https://other.example.com/two', image, 'w'));
    await waitFor(() => expect(store.getState().infoResponses[`${target}/one`]?.json).toBeDefined());
    store.dispatch(logout({ authServiceId: auth, tokenServiceId: token }));
    store.dispatch(requestInfoResponse(`${target}/three`, image, 'w'));
    await waitFor(() => expect(store.getState().infoResponses[`${target}/three`]?.json).toBeDefined());
    expect(requests).toEqual([
      [target, true],
      ['https://other.example.com', false],
      [target, false],
    ]);
  } finally {
    fetch.mockRestore();
  }
});

it.each([undefined, {}, { 'https://example.com/token': ['http://example.com'] }, { 'https://example.com/token': ['*'] }])(
  'requires an approved token endpoint and HTTPS audience before opening login or a token frame (%j)',
  (tokenServiceOrigins) => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      createWrapper({ tokenServiceOrigins, status: 'cookie' });
      createWrapper({ tokenServiceOrigins, status: 'token' });
      expect(open).not.toHaveBeenCalled();
      expect(screen.queryByTitle('AccessTokenSender')).not.toBeInTheDocument();
    } finally {
      open.mockRestore();
    }
  },
);
