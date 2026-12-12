<script>
  import { onMount } from 'svelte';

  let { t = (key) => key } = $props();
  let visible = $state(true);

  onMount(() => {
    const timer = setTimeout(() => (visible = false), 7000);
    return () => clearTimeout(timer);
  });
</script>

{#if visible}
  <div class="shortcuts" role="status">
    <table>
      <thead>
        <tr>
          <td></td>
          <td>
            <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
              <rect x="1.5" y="5" width="21" height="14" rx="2" />
              <path d="M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1M8 15h8" />
            </svg>
          </td>
          <th scope="col">Vim</th>
          <th scope="col">Emacs</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">{t('nextCanvas')}</th>
          <td><kbd>↓</kbd></td>
          <td><kbd>j</kbd></td>
          <td><kbd>Ctrl+n</kbd></td>
        </tr>
        <tr>
          <th scope="row">{t('previousCanvas')}</th>
          <td><kbd>↑</kbd></td>
          <td><kbd>k</kbd></td>
          <td><kbd>Ctrl+p</kbd></td>
        </tr>
      </tbody>
      <tbody>
        <tr>
          <th scope="row" colspan="3">{t('zoomIn')}</th>
          <td><kbd>Ctrl++</kbd></td>
        </tr>
        <tr>
          <th scope="row" colspan="3">{t('zoomOut')}</th>
          <td><kbd>Ctrl+-</kbd></td>
        </tr>
        <tr>
          <th scope="row" colspan="3">{t('zoomReset', { context: 'fit' })}</th>
          <td><kbd>Ctrl+w</kbd></td>
        </tr>
      </tbody>
    </table>
  </div>
{/if}

<style>
  .shortcuts {
    position: absolute;
    top: calc(16px + env(safe-area-inset-top, 0px));
    right: calc(16px + env(safe-area-inset-right, 0px));
    z-index: calc(var(--mirador-modal-z-index, 1300) + 1);
    pointer-events: none;
    user-select: none;
    color: white;
    background: rgb(20 24 31 / 93%);
    border: 1px solid rgb(255 255 255 / 20%);
    border-radius: 10px;
    box-shadow: 0 4px 16px rgb(0 0 0 / 24%);
    padding: 6px 8px 10px;
    max-width: calc(100% - 32px);
    box-sizing: border-box;
  }
  table {
    border-collapse: collapse;
    font-size: 14px;
    line-height: 1.4;
    text-align: center;
  }
  th,
  td {
    padding: 4px 6px;
    font-weight: 500;
  }
  thead {
    color: #c4d2e4;
    font-size: 12px;
  }
  tbody + tbody {
    border-top: 1px solid rgb(255 255 255 / 20%);
  }
  tbody + tbody tr:first-child > * {
    padding-top: 8px;
  }
  svg {
    display: block;
    margin: auto;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
  }
  th[scope='row'] {
    text-align: start;
    overflow-wrap: anywhere;
  }
  kbd {
    display: inline-block;
    min-width: 1em;
    direction: ltr;
    font:
      600 13px/20px ui-monospace,
      monospace;
    padding: 1px 7px;
    border: 1px solid rgb(255 255 255 / 30%);
    border-bottom-width: 2px;
    border-radius: 5px;
    background: rgb(255 255 255 / 10%);
    white-space: nowrap;
  }
</style>
