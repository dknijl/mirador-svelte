<script module>
  // Return one excerpt per canvas, in reading order. Treat every term literally.
  export function searchTranscriptions(pages, query) {
    const terms = [
      ...new Set(
        query
          .split('|')
          .map((term) => term.trim())
          .filter(Boolean),
      ),
    ];
    if (!terms.length) return [];
    const hits = [];
    for (const [page, text] of Object.entries(pages)) {
      let index = -1;
      let match = '';
      for (const term of terms) {
        const start = text.indexOf(term);
        if (start !== -1 && (index === -1 || start < index || (start === index && term.length > match.length))) {
          index = start;
          match = term;
        }
      }
      if (index < 0) continue;
      const before = Array.from(text.slice(Math.max(0, index - 34), index));
      const end = index + match.length;
      const after = Array.from(text.slice(end, end + 50));
      hits.push({
        page: Number(page),
        before: (before.length > 16 ? '…' : '') + before.slice(-16).join(''),
        match,
        after: after.slice(0, 24).join('') + (after.length > 24 ? '…' : ''),
      });
    }
    return hits;
  }
</script>

<script>
  let { position = 'right', pages, headings = [], currentPage, onSelect, language = 'ja' } = $props();

  const en = $derived(language !== 'ja');
  const contentsLabel = $derived(en ? 'Contents' : '目次');
  const searchLabel = $derived(en ? 'Search transcription' : '翻刻テキストの検索');
  const available = $derived(position === 'right' && pages && Object.keys(pages).length > 0);
  const active = $derived(headings.findLastIndex((heading) => heading.page <= currentPage));
  let searching = $state(false);
  let input = $state('');
  let query = $state('');
  let expanded = $state(false);
  const showSearch = $derived(searching || !headings.length);
  const results = $derived(query ? searchTranscriptions(pages, query) : []);

  function revealCurrent(button) {
    const list = button.parentElement;
    const row = button.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    if (row.top < bounds.top || row.bottom > bounds.bottom) {
      list.scrollTop += row.top - bounds.top - list.clientHeight / 3;
    }
  }

  function select(page) {
    onSelect(page);
    expanded = false;
  }

  function submit(event) {
    event.preventDefault();
    query = input.split('|').some((term) => term.trim()) ? input : '';
  }
</script>

{#if available}
  <aside class={['transcription-panel', { expanded }]} aria-label={searchLabel}>
    <button type="button" class="toggle" aria-expanded={expanded} onclick={() => (expanded = !expanded)}>
      {expanded ? (en ? 'Close' : '閉じる') : headings.length ? (en ? 'Contents / Search' : '目次・検索') : searchLabel}
    </button>
    <div class="panel">
      <div class="tabs">
        {#if headings.length}
          <button type="button" aria-pressed={!showSearch} onclick={() => (searching = false)}>{contentsLabel}</button>
        {/if}
        <button type="button" aria-pressed={showSearch} onclick={() => (searching = true)}>{searchLabel}</button>
      </div>
      {#if showSearch}
        <form role="search" onsubmit={submit}>
          <div class="fields">
            <input
              type="search"
              aria-label={searchLabel}
              bind:value={input}
              oninput={(event) => {
                if (event.currentTarget.value !== query) query = '';
              }}
            />
            <button type="submit">{en ? 'Search' : '検索'}</button>
          </div>
          <small>
            {en ? 'Use | to find either term, e.g. Kyoto|Edo' : '「|」で区切ると、いずれかの語を検索できます。例：京都|江戸'}
          </small>
        </form>
        {#if query}
          <p role="status">
            {#if results.length}
              {en ? `${results.length} matching images` : `${results.length}コマに一致`}
            {:else}
              {en ? 'No matches found.' : '該当するコマはありません。'}
            {/if}
          </p>
          <div class="list">
            {#each results as hit (hit.page)}
              <button
                type="button"
                class="hit"
                aria-current={currentPage === hit.page ? 'page' : undefined}
                onclick={() => select(hit.page)}
              >
                <strong>{en ? 'Image ' : 'コマ'}{hit.page}</strong>
                <span>{hit.before}<mark>{hit.match}</mark>{hit.after}</span>
              </button>
            {/each}
          </div>
        {/if}
      {:else}
        <div class="list">
          {#each headings as heading, i (i)}
            <button
              type="button"
              {@attach i === active ? revealCurrent : undefined}
              aria-current={i === active ? 'location' : undefined}
              onclick={() => select(heading.page)}
            >
              {heading.title} ({heading.page})
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </aside>
{/if}

<style>
  .transcription-panel {
    --link: var(--mirador-transcription-link, #345786);
    color: var(--mirador-transcription-text, #292929);
    font-size: 14px;
    line-height: 1.5;
    text-align: start;
    min-height: 0;
    z-index: 3;
  }
  .panel {
    background: var(--mirador-transcription-background, white);
    display: flex;
    flex-direction: column;
    width: clamp(250px, 22cqw, 360px);
    height: 100%;
    overflow: auto;
  }
  button,
  input {
    box-sizing: border-box;
    font: inherit;
    color: inherit;
  }
  button {
    border: none;
    cursor: pointer;
    background: transparent;
    padding: 0;
  }
  button:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: -2px;
  }
  .tabs,
  .fields {
    display: flex;
  }
  .tabs button {
    flex: 1 1 auto;
    text-align: center;
    background: #656565;
    color: #fff;
    font-weight: bold;
    padding: 8px 4px;
  }
  .tabs button[aria-pressed='true'] {
    background: transparent;
    color: inherit;
  }
  .list {
    overscroll-behavior: contain;
    overflow-y: auto;
    padding: 6px 10px;
  }
  .list button {
    display: block;
    width: 100%;
    color: var(--link);
    text-align: start;
    overflow-wrap: anywhere;
  }
  .list button:hover {
    text-decoration: underline;
  }
  .list button[aria-current] {
    font-weight: 700;
  }
  form,
  p {
    padding: 8px 10px 0;
    margin: 0;
  }
  input {
    min-width: 0;
    width: 100%;
    background: transparent;
    border: 1px solid #888;
    padding: 4px;
  }
  .fields button,
  .toggle {
    background: var(--link);
    color: white;
    text-align: center;
    padding: 6px 10px;
    white-space: nowrap;
  }
  small,
  strong {
    display: block;
    margin-top: 4px;
  }
  .hit {
    padding-bottom: 6px;
    border-bottom: 1px solid #ccc;
  }
  mark {
    background: #ffe285;
    color: #222;
  }
  .toggle {
    display: none;
  }
  @container (max-width: 800px) {
    .transcription-panel {
      position: absolute;
      top: 0;
      right: 0;
      max-height: 100%;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }
    .transcription-panel:not(.expanded) {
      top: auto;
      bottom: 64px;
      right: 8px;
    }
    .toggle {
      display: block;
      border-radius: 4px;
    }
    .panel {
      width: min(320px, 95cqw);
    }
    .list button {
      min-height: 40px;
    }
    .transcription-panel:not(.expanded) .panel {
      display: none;
    }
  }
</style>
