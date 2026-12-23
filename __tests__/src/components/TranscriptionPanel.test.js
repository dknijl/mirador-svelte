import { render, screen } from '@tests/utils/test-utils';
import userEvent from '@testing-library/user-event';
import TranscriptionPanel, { searchTranscriptions } from '@src/components/TranscriptionPanel.svelte';

const pages = { 2: '京都で京都を訪ねる', 9: '江戸の町', 15: '江戸と京都', 16: 'a.b[0]' };
const headings = [
  { page: 2, title: '巻一' },
  { page: 9, title: '巻二' },
];

describe('TranscriptionPanel', () => {
  it('matches literal alternatives once per page, including sparse pages and supplementary characters', () => {
    expect(searchTranscriptions(pages, ' 京都 | | 江戸|京都|').map((hit) => hit.page)).toEqual([2, 9, 15]);
    expect(searchTranscriptions(pages, ' | | ')).toEqual([]);
    expect(searchTranscriptions(pages, 'a.b[0]')).toEqual([{ page: 16, before: '', match: 'a.b[0]', after: '' }]);
    expect(searchTranscriptions({ 4: `${'𠮷'.repeat(30)}雪月花` }, '雪|雪月')).toEqual([
      { page: 4, before: `…${'𠮷'.repeat(16)}`, match: '雪月', after: '花' },
    ]);
  });

  it('does not show a panel without transcription text', () => {
    render(TranscriptionPanel, { pages: {}, headings });
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('selects chapter starts and search results by page number', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(TranscriptionPanel, { pages, headings, currentPage: 7, onSelect });
    expect(screen.getByRole('button', { name: '巻一 (2)' })).toHaveAttribute('aria-current', 'location');
    await user.click(screen.getByRole('button', { name: '巻二 (9)' }));
    expect(onSelect).toHaveBeenCalledWith(9);
    await user.click(screen.getByRole('button', { name: '翻刻テキストの検索' }));
    await user.type(screen.getByRole('searchbox'), '京都|江戸{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('3コマに一致');
    await user.click(screen.getByRole('button', { name: /コマ15/ }));
    expect(onSelect).toHaveBeenLastCalledWith(15);
  });

  it('opens search directly without headings and reports no matches', async () => {
    const user = userEvent.setup();
    render(TranscriptionPanel, { pages, language: 'en' });
    await user.type(screen.getByRole('searchbox'), '大阪{Enter}');
    expect(screen.getByRole('status')).toHaveTextContent('No matches found.');
  });
});
