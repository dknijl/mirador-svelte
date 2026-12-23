import { render, screen } from '@tests/utils/test-utils';
import userEvent from '@testing-library/user-event';
import TranscriptionOverlay from '@src/components/TranscriptionOverlay.svelte';

const regions = [
  { x: 300, y: 20, width: 35, height: 40, line: 0, text: '燕' },
  { x: 301, y: 80, width: 32, height: 70, line: 0, text: 'つばめ' },
  { x: 200, y: 10, width: 40, height: 220, line: 1, text: '帰る雁' },
];

function fixture() {
  return {
    canvasWorld: {
      canvasDimensions: [
        { canvas: { id: 'other' } },
        { canvas: { id: 'page', getWidth: () => 800, getHeight: () => 1200 }, x: 400, y: 0, width: 400, height: 600 },
      ],
    },
    canvasId: 'page',
    viewer: {
      viewport: {
        getBoundsNoRotateWithMargins: vi.fn(() => ({ x: 0, y: 0, width: 800, height: 600 })),
        getCenter: () => ({ x: 400, y: 300 }),
        getFlip: vi.fn(() => false),
        getRotation: vi.fn(() => 0),
      },
      addHandler: vi.fn(),
      removeHandler: vi.fn(),
    },
    regions,
    language: 'ja',
  };
}

it('tracks every fragment of a line independently of the text toggle', async () => {
  const user = userEvent.setup();
  const props = fixture();
  const { rerender } = render(TranscriptionOverlay, props);
  const toggle = screen.getByRole('button', { name: '翻刻オーバーレイ' });
  expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(screen.queryByTestId('transcription-overlay')).not.toBeInTheDocument();
  rerender({ ...props, highlightedLine: 0 });
  expect(screen.getAllByTestId('transcription-region')).toHaveLength(2);
  expect(screen.getByTestId('transcription-overlay')).toHaveTextContent(/^$/);
  await user.click(toggle);
  expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getAllByTestId('transcription-region')).toHaveLength(3);
  expect(screen.getAllByText(/燕|つばめ/, { selector: '.active text' })).toHaveLength(2);
  rerender({ ...props, highlightedLine: 1 });
  expect(screen.getByText('帰る雁', { selector: '.active text' })).toBeInTheDocument();
  rerender({ ...props, regions: [] });
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.queryByTestId('transcription-overlay')).not.toBeInTheDocument();
  rerender(props);
  expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByText(/.+/, { selector: '.active text' })).not.toBeInTheDocument();
});

it('maps native pixels to a spread and follows the viewport until unmount', () => {
  const props = fixture();
  const { viewer } = props;
  const { unmount } = render(TranscriptionOverlay, { ...props, highlightedLine: 0 });
  const svg = screen.getByTestId('transcription-overlay');
  expect(svg).toHaveAttribute('viewBox', '0 0 800 600');
  expect(screen.getByTestId('transcription-canvas')).toHaveAttribute('transform', 'translate(400 0) scale(0.5 0.5)');
  const [[event, update]] = viewer.addHandler.mock.calls;
  expect(event).toBe('update-viewport');
  viewer.viewport.getRotation.mockReturnValue(90);
  viewer.viewport.getFlip.mockReturnValue(true);
  viewer.viewport.getBoundsNoRotateWithMargins.mockReturnValue({ x: 100, y: 50, width: 400, height: 300 });
  update();
  expect(svg).toHaveAttribute('viewBox', '100 50 400 300');
  expect(screen.getByTestId('transcription-viewport')).toHaveAttribute(
    'transform',
    'translate(400 300) scale(-1 1) rotate(90) translate(-400 -300)',
  );
  unmount();
  expect(viewer.removeHandler).toHaveBeenCalledWith(event, update);
});

it('ignores invalid regions and canvases outside the active spread', () => {
  const props = fixture();
  const { rerender } = render(TranscriptionOverlay, { ...props, regions: [null, {}, { ...regions[0], width: 0 }] });
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  rerender({ ...props, canvasId: 'not-displayed' });
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
