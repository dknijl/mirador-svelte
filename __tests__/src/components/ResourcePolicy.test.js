// @vitest-environment jsdom
import { renderSvelte } from '@tests/utils/render-svelte';
import MediaViewer from '@src/components/MediaViewer.svelte';
import TileSource from '@src/components/TileSource.svelte';
import IIIFAuthentication from '@src/components/IIIFAuthentication.svelte';
import SanitizedHtml from '@src/components/SanitizedHtml.svelte';
import WorkspaceImport from '@src/components/WorkspaceImport.svelte';
import { fireEvent, screen } from '@testing-library/dom';
import { mapDispatchToProps } from '@src/bindings/WorkspaceImport';

const origin = 'https://media.example.org';
const blocked = 'https://other.example.org/image';
const allowed = `${origin}/photo`;
const options = { preloadedState: { config: { requests: { allowedOrigins: [origin] } } } };

it('respects the viewer origin list for tile descriptors, static images and fallbacks', () => {
  const viewer = { addTiledImage: vi.fn() };
  renderSvelte(TileSource, { viewer, tileSource: { id: blocked } }, options);
  renderSvelte(TileSource, { viewer, url: blocked }, options);
  expect(viewer.addTiledImage).not.toHaveBeenCalled();
  renderSvelte(TileSource, { viewer, url: allowed, fallbackImage: blocked }, options);
  expect(viewer.addTiledImage).toHaveBeenCalledTimes(1);
  viewer.addTiledImage.mock.calls[0][0].error();
  expect(viewer.addTiledImage).toHaveBeenCalledTimes(1);
});

it('limits media, subtitles and inline annotation images in curated viewers', () => {
  const resources = [allowed, blocked].map((id) => ({
    id,
    getFormat: () => 'video/mp4',
    getProperty: () => 'en',
    getDefaultLabel: () => 'en',
  }));
  const { container } = renderSvelte(MediaViewer, { tag: 'video', resources, captions: resources }, options);
  expect(container.innerHTML).toContain(allowed);
  expect(container.innerHTML).not.toContain(blocked);
  const html = renderSvelte(SanitizedHtml, { htmlString: `<b>Label</b><img src="${blocked}">`, ruleSet: 'iiif' }, options);
  expect(html.container.innerHTML).not.toContain(blocked);
  expect(screen.getByText('Label')).toHaveProperty('tagName', 'B');
});

it('does not open an auth iframe for a provider excluded by the host', () => {
  renderSvelte(IIIFAuthentication, {
    authServiceId: `${origin}/login`,
    accessTokenServiceId: `${origin}/token`,
    tokenServiceOrigins: {},
    status: 'token',
  });
  expect(screen.queryByTitle('AccessTokenSender')).not.toBeInTheDocument();
});

it('keeps invalid imports in the dialog without committing a state change or starting requests', () => {
  const addError = vi.fn();
  const handleClose = vi.fn();
  const dispatch = vi.fn();
  renderSvelte(WorkspaceImport, {
    open: true,
    handleClose,
    addError,
    importConfig: (data) => dispatch(mapDispatchToProps.importConfig(data)),
  });
  const input = screen.getByRole('textbox');
  const payload = JSON.stringify({ workspace: { windowIds: [] }, windows: {}, padding: ' '.repeat(1_000_000) });
  fireEvent.input(input, { target: { value: payload } });
  fireEvent.click(screen.getByRole('button', { name: 'Import' }));
  expect(addError).toHaveBeenCalledOnce();
  expect(dispatch).not.toHaveBeenCalled();
  expect(handleClose).not.toHaveBeenCalled();
});
