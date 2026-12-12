import { fireEvent, screen, setupIntegrationTestViewer } from '@tests/utils/test-utils';
import config from '../mirador-configs/single-van-gogh';

describe('Viewer controls in an embedded page', () => {
  setupIntegrationTestViewer(config);

  it('keeps icons centered and text menu items aligned after a host button reset', async ({ onTestFinished }) => {
    const reset = document.createElement('style');
    reset.textContent = 'button { text-align: left; padding: 0; }';
    document.head.append(reset);
    onTestFinished(() => reset.remove());

    await screen.findByRole('region', { name: /Window: Cambridge/ });
    for (const name of ['Zoom in', 'Zoom out', 'Reset zoom', 'Rotate', 'Full screen']) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveStyle({ display: 'grid', placeItems: 'center', padding: '0px' });
    }
    expect(getComputedStyle(screen.getByRole('tab', { name: 'Information' })).textAlign).toBe('center');
    for (const button of screen.getAllByRole('button', { name: 'Next item' })) {
      expect(getComputedStyle(button).textAlign).toBe('center');
    }

    fireEvent.click(screen.getByRole('button', { name: 'Workspace settings' }));
    const language = getComputedStyle(screen.getByRole('menuitem', { name: 'Language' }));
    const workspace = getComputedStyle(screen.getByRole('menuitem', { name: 'Select workspace type' }));
    expect(language.textAlign).toBe('start');
    expect(language.paddingLeft).toBe(workspace.paddingLeft);
  });
});
