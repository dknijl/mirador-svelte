<script>
  import { useResourcePolicy } from '../svelte/resourcePolicy';
  const policy = useResourcePolicy();
  let { src, alt, fallback, notifyFailure, store, plugins, t, failedImages, fallbackImage, ...rest } = $props();
  let failed = $state(null);
  function error() {
    failed = src;
    notifyFailure?.(src);
  }
</script>

{#if !policy.allows(src) || (failed && src === failed)}{@render fallback?.()}{:else}<img
    {src}
    {alt}
    {...rest}
    referrerpolicy="no-referrer"
    onerror={error}
  />{/if}
