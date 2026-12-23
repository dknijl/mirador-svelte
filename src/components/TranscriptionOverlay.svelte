<script>
  import listenToViewer from '../lib/listenToViewer';

  let { viewer, canvasWorld, canvasId, regions = [], highlightedLine = null, language = 'en' } = $props();
  let overlay = $state(false);
  const japanese = $derived(language === 'ja');
  const label = $derived(japanese ? '翻刻オーバーレイ' : 'Transcription overlay');
  const placement = $derived.by(() => {
    const frame = canvasWorld.canvasDimensions.find(({ canvas }) => canvas.id === canvasId);
    if (!frame || !(frame.canvas.getWidth() > 0 && frame.canvas.getHeight() > 0)) return null;
    return `translate(${frame.x} ${frame.y}) scale(${frame.width / frame.canvas.getWidth()} ${frame.height / frame.canvas.getHeight()})`;
  });
  const valid = $derived(Array.isArray(regions) ? regions.filter(isRegion) : []);
  const visible = $derived(overlay ? valid : valid.filter((region) => region.line === highlightedLine));

  function isRegion(region) {
    return (
      Number.isInteger(region?.line) &&
      region.line >= 0 &&
      typeof region.text === 'string' &&
      region.text.length > 0 &&
      [region.x, region.y, region.width, region.height].every(Number.isFinite) &&
      region.width > 0 &&
      region.height > 0
    );
  }

  // Use the same viewport as the image. Native IIIF coordinates remain
  // independent of the current zoom, the canvas size and adjacent canvases.
  function followViewport(node) {
    const osd = viewer;
    function update() {
      const view = osd.viewport;
      const bounds = view.getBoundsNoRotateWithMargins(true);
      const center = view.getCenter(true);
      node.setAttribute('viewBox', [bounds.x, bounds.y, bounds.width, bounds.height].join(' '));
      node.firstElementChild.setAttribute(
        'transform',
        `translate(${center.x} ${center.y}) scale(${view.getFlip() ? -1 : 1} 1) rotate(${view.getRotation(true)}) translate(${-center.x} ${-center.y})`,
      );
    }
    update();
    return listenToViewer(osd, 'update-viewport', update);
  }
</script>

{#if viewer && placement && valid.length}
  {#if visible.length}
    <svg
      data-testid="transcription-overlay"
      class="transcription-overlay"
      aria-hidden="true"
      preserveAspectRatio="none"
      {@attach followViewport}
    >
      <g data-testid="transcription-viewport">
        <g data-testid="transcription-canvas" transform={placement}>
          {#each visible as region, i (i)}
            {@const { x, y, width, height, text, line } = region}
            <g data-source-line={line} class={{ active: line === highlightedLine, overlay }}>
              <rect data-testid="transcription-region" {x} {y} {width} {height} vector-effect="non-scaling-stroke" />
              {#if overlay}
                {@const size = Math.min(width * 0.92, height / Array.from(text).length)}
                <text
                  x={x + width / 2}
                  {y}
                  font-size={size}
                  textLength={height}
                  lengthAdjust="spacingAndGlyphs"
                  writing-mode="vertical-rl"
                  text-orientation="upright"
                  lang="ja"
                >
                  {text}
                </text>
              {/if}
            </g>
          {/each}
        </g>
      </g>
    </svg>
  {/if}

  <button
    type="button"
    class="overlay-toggle"
    aria-label={label}
    title={label}
    aria-pressed={overlay}
    onclick={() => (overlay = !overlay)}
  >
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linejoin="round"
    >
      <path d="M1 7 10 2 19 7 10 12Z M1 12 10 17 19 12" />
    </svg>
    {japanese ? '翻刻' : 'Overlay'}
  </button>
{/if}

<style>
  .transcription-overlay {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    pointer-events: none;
  }
  rect {
    fill: #fffaf0;
    fill-opacity: 0.92;
  }
  text {
    fill: #191711;
    font-family: 'Yu Mincho', 'Hiragino Mincho ProN', 'Noto Serif JP', serif;
    font-weight: 600;
  }
  .active rect {
    fill: #ffd946;
    fill-opacity: 0.43;
    stroke: #994000;
    stroke-width: 2;
  }
  .active.overlay rect {
    fill-opacity: 0.96;
  }
  .overlay-toggle {
    position: absolute;
    top: var(--kokudor-transcription-top, 0.5rem);
    right: 0.5rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    min-width: 5.5rem;
    min-height: 2.25rem;
    padding: 0.4rem 0.6rem;
    font: inherit;
    background: var(--mirador-paper, #424242);
    color: var(--mirador-text, #fff);
    border: 0;
    border-radius: 0.3rem;
    box-shadow: 0 0 0 1px #fff6;
    cursor: pointer;
  }
  .overlay-toggle:hover {
    text-decoration: underline;
  }
  .overlay-toggle[aria-pressed='true'] {
    background: var(--kokudor-transcription-bg, var(--mirador-secondary, #105b62));
    color: var(--kokudor-transcription-fg, var(--mirador-secondary-contrast, #fff));
    box-shadow: 0 0 0 2px currentColor;
  }
</style>
