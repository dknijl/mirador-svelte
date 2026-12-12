// @vitest-environment jsdom
import AccessTokenSender from '@src/components/AccessTokenSender.svelte';
import { renderSvelte } from '@tests/utils/render-svelte';

const url = 'https://login.example.org/token?collection=1';

function exchange() {
  const handleAccessTokenMessage = vi.fn();
  const view = renderSvelte(AccessTokenSender, { handleAccessTokenMessage, url });
  const frame = view.getByTitle('AccessTokenSender');
  const src = new URL(frame.src);
  const data = { accessToken: 'fixture', messageId: src.searchParams.get('messageId') };
  const reply = (overrides = {}) =>
    window.dispatchEvent(new MessageEvent('message', { data, origin: src.origin, source: frame.contentWindow, ...overrides }));
  return { ...view, data, frame, handleAccessTokenMessage, reply, src };
}

describe('AccessTokenSender', () => {
  it.each([undefined, 'bad', 'http://example.org/token', 'https://user@example.org/token'])(
    'skips invalid endpoints %s',
    (endpoint) => {
      const { queryByTitle } = renderSvelte(AccessTokenSender, { url: endpoint });
      expect(queryByTitle('AccessTokenSender')).not.toBeInTheDocument();
    },
  );

  it('binds each single-use response to its own frame, origin and request', () => {
    const a = exchange();
    const b = exchange();
    expect(a.src.searchParams.get('origin')).toBe(window.origin);
    expect(a.src.searchParams.get('collection')).toBe('1');
    expect(a.data.messageId).toBeTruthy();
    expect(a.data.messageId).not.toEqual(b.data.messageId);
    a.reply({ origin: 'https://other.example.org' });
    a.reply({ source: b.frame.contentWindow });
    a.reply({ data: b.data });
    a.reply({ data: { ...a.data, accessToken: 1 } });
    a.reply({ data: { ...a.data, expiresIn: -1 } });
    expect(a.handleAccessTokenMessage).not.toHaveBeenCalled();
    expect(b.handleAccessTokenMessage).not.toHaveBeenCalled();
    a.reply();
    a.reply();
    expect(a.handleAccessTokenMessage).toHaveBeenCalledExactlyOnceWith(a.data);
    b.reply({ data: { error: 'missingCredentials', messageId: b.data.messageId } });
    expect(b.handleAccessTokenMessage).toHaveBeenCalledTimes(1);
  });

  it('expires the transaction and releases its listener on unmount', () => {
    vi.useFakeTimers();
    try {
      const a = exchange();
      const b = exchange();
      b.unmount();
      vi.advanceTimersByTime(60_001);
      a.reply();
      expect(a.handleAccessTokenMessage).toHaveBeenCalledExactlyOnceWith({ error: 'timeout' });
      expect(b.handleAccessTokenMessage).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
